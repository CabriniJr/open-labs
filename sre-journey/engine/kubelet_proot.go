package main

// O kubelet do modo celular: um provider do virtual-kubelet que sobe cada Pod
// como um processo em proot, com a imagem do cache como raiz.

import (
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	dto "github.com/prometheus/client_model/go"
	"github.com/virtual-kubelet/virtual-kubelet/errdefs"
	vknode "github.com/virtual-kubelet/virtual-kubelet/node"
	"github.com/virtual-kubelet/virtual-kubelet/node/api"
	"github.com/virtual-kubelet/virtual-kubelet/node/nodeutil"
	corev1 "k8s.io/api/core/v1"
	"k8s.io/apimachinery/pkg/api/resource"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes"
	corev1listers "k8s.io/client-go/listers/core/v1"
	statsv1alpha1 "k8s.io/kubelet/pkg/apis/stats/v1alpha1"
)

// fonteDeConfig: de onde vêm ConfigMaps e Secrets (no provider, os listers).
type fonteDeConfig interface {
	configMap(ns, nome string) (map[string]string, bool)
	secret(ns, nome string) (map[string][]byte, bool)
}

// specDoPod: o primeiro container do Pod vira o processo. Regras do Docker
// para command/args: command troca o Entrypoint (e descarta o Cmd da
// imagem); args troca só o Cmd.
func specDoPod(pod *corev1.Pod, raiz string, img configImagem, f fonteDeConfig) (SpecPod, erroPre) {
	c := pod.Spec.Containers[0]
	argv := append(append([]string{}, img.Entrypoint...), img.Cmd...)
	if len(c.Command) > 0 {
		argv = append(append([]string{}, c.Command...), c.Args...)
	} else if len(c.Args) > 0 {
		argv = append(append([]string{}, img.Entrypoint...), c.Args...)
	}
	if len(argv) == 0 {
		return SpecPod{}, erroPre{"CreateContainerError", "a imagem não diz o que rodar e o Pod não tem command"}
	}
	env := append([]string{}, img.Env...)
	poe := func(k, v string) {
		for i, kv := range env {
			if strings.HasPrefix(kv, k+"=") {
				env[i] = k + "=" + v
				return
			}
		}
		env = append(env, k+"="+v)
	}
	for _, e := range c.Env {
		switch {
		case e.ValueFrom == nil:
			poe(e.Name, e.Value)
		case e.ValueFrom.ConfigMapKeyRef != nil:
			r := e.ValueFrom.ConfigMapKeyRef
			d, ok := f.configMap(pod.Namespace, r.Name)
			v, tem := d[r.Key]
			if !ok || !tem {
				if r.Optional != nil && *r.Optional {
					continue
				}
				if !ok {
					return SpecPod{}, erroPre{"CreateContainerConfigError", fmt.Sprintf("configmap %q not found", r.Name)}
				}
				return SpecPod{}, erroPre{"CreateContainerConfigError", fmt.Sprintf("couldn't find key %s in ConfigMap %s/%s", r.Key, pod.Namespace, r.Name)}
			}
			poe(e.Name, v)
		case e.ValueFrom.SecretKeyRef != nil:
			r := e.ValueFrom.SecretKeyRef
			d, ok := f.secret(pod.Namespace, r.Name)
			v, tem := d[r.Key]
			if !ok || !tem {
				if r.Optional != nil && *r.Optional {
					continue
				}
				if !ok {
					return SpecPod{}, erroPre{"CreateContainerConfigError", fmt.Sprintf("secret %q not found", r.Name)}
				}
				return SpecPod{}, erroPre{"CreateContainerConfigError", fmt.Sprintf("couldn't find key %s in Secret %s/%s", r.Key, pod.Namespace, r.Name)}
			}
			poe(e.Name, string(v))
		case e.ValueFrom.FieldRef != nil:
			switch e.ValueFrom.FieldRef.FieldPath {
			case "metadata.name":
				poe(e.Name, pod.Name)
			case "metadata.namespace":
				poe(e.Name, pod.Namespace)
			case "status.podIP", "status.hostIP":
				poe(e.Name, "127.0.0.1")
			case "spec.nodeName":
				poe(e.Name, pod.Spec.NodeName)
			}
		}
	}
	poe("HOSTNAME", pod.Name)
	dir := img.WorkingDir
	if c.WorkingDir != "" {
		dir = c.WorkingDir
	}
	return SpecPod{Raiz: raiz, Argv: argv, Env: env, Dir: dir, Reinicio: string(pod.Spec.RestartPolicy)}, erroPre{}
}

// Imagens resolve uma imagem para a pasta no cache (baixando se preciso).
type Imagens interface {
	Pasta(ctx context.Context, ref string) (string, error)
}

type providerProot struct {
	rt     *Runtime
	img    Imagens
	cms    corev1listers.ConfigMapLister
	secs   corev1listers.SecretLister
	mu     sync.Mutex
	pods   map[string]*corev1.Pod // ns/nome → o Pod como o provider o vê
	pre    map[string]erroPre
	avisar func(*corev1.Pod)
}

func chaveDoPod(ns, nome string) string { return ns + "/" + nome }

func errNaoAchou(k string) error { return errdefs.NotFoundf("pod %s não está no nó", k) }

func (p *providerProot) configMap(ns, nome string) (map[string]string, bool) {
	cm, err := p.cms.ConfigMaps(ns).Get(nome)
	if err != nil {
		return nil, false
	}
	return cm.Data, true
}

func (p *providerProot) secret(ns, nome string) (map[string][]byte, bool) {
	s, err := p.secs.Secrets(ns).Get(nome)
	if err != nil {
		return nil, false
	}
	return s.Data, true
}

func (p *providerProot) CreatePod(ctx context.Context, pod *corev1.Pod) error {
	k := chaveDoPod(pod.Namespace, pod.Name)
	pod = pod.DeepCopy()
	p.mu.Lock()
	p.pods[k] = pod
	delete(p.pre, k)
	p.mu.Unlock()
	go p.subir(k, pod)
	return nil
}

// subir resolve a imagem (pode baixar: demora) e liga o processo.
func (p *providerProot) subir(k string, pod *corev1.Pod) {
	falha := func(e erroPre) {
		p.mu.Lock()
		p.pre[k] = e
		p.mu.Unlock()
		log.Printf("kubelet: %s: %s: %s", k, e.Razao, e.Msg)
		p.notificar(k)
	}
	raiz, err := p.img.Pasta(context.Background(), pod.Spec.Containers[0].Image)
	if err != nil {
		falha(erroPre{"ErrImagePull", err.Error()})
		return
	}
	cfg, _ := lerConfigImagem(raiz)
	s, pre := specDoPod(pod, raiz, cfg, p)
	if pre.Razao != "" {
		falha(pre)
		return
	}
	p.mu.Lock()
	_, aindaExiste := p.pods[k]
	p.mu.Unlock()
	if !aindaExiste {
		return
	}
	p.rt.Iniciar(k, s)
	p.notificar(k)
}

// notificar manda ao virtual-kubelet o status atual do Pod.
func (p *providerProot) notificar(k string) {
	p.mu.Lock()
	pod, ok := p.pods[k]
	pre := p.pre[k]
	avisar := p.avisar
	p.mu.Unlock()
	if !ok || avisar == nil {
		return
	}
	pod = pod.DeepCopy()
	pod.Status = statusDoPodProot(pod, pre, p.rt.Estado(k), pod.DeletionTimestamp != nil)
	avisar(pod)
}

func (p *providerProot) UpdatePod(ctx context.Context, pod *corev1.Pod) error {
	p.mu.Lock()
	p.pods[chaveDoPod(pod.Namespace, pod.Name)] = pod.DeepCopy()
	p.mu.Unlock()
	return nil
}

func (p *providerProot) DeletePod(ctx context.Context, pod *corev1.Pod) error {
	k := chaveDoPod(pod.Namespace, pod.Name)
	p.rt.Parar(k)
	p.mu.Lock()
	delete(p.pods, k)
	delete(p.pre, k)
	p.mu.Unlock()
	return nil
}

func (p *providerProot) GetPod(ctx context.Context, ns, nome string) (*corev1.Pod, error) {
	k := chaveDoPod(ns, nome)
	p.mu.Lock()
	pod, ok := p.pods[k]
	pre := p.pre[k]
	p.mu.Unlock()
	if !ok {
		return nil, errNaoAchou(k)
	}
	pod = pod.DeepCopy()
	pod.Status = statusDoPodProot(pod, pre, p.rt.Estado(k), pod.DeletionTimestamp != nil)
	return pod, nil
}

func (p *providerProot) GetPodStatus(ctx context.Context, ns, nome string) (*corev1.PodStatus, error) {
	pod, err := p.GetPod(ctx, ns, nome)
	if err != nil {
		return nil, err
	}
	return &pod.Status, nil
}

func (p *providerProot) chaves() []string {
	p.mu.Lock()
	defer p.mu.Unlock()
	ks := make([]string, 0, len(p.pods))
	for k := range p.pods {
		ks = append(ks, k)
	}
	return ks
}

func (p *providerProot) GetPods(ctx context.Context) ([]*corev1.Pod, error) {
	var out []*corev1.Pod
	for _, k := range p.chaves() {
		ns, nome, _ := strings.Cut(k, "/")
		if pod, err := p.GetPod(ctx, ns, nome); err == nil {
			out = append(out, pod)
		}
	}
	return out, nil
}

// NotifyPods: o virtual-kubelet registra aqui; um laço avisa a cada 2 s
// (pega CrashLoop, reinícios e Pods que terminaram).
func (p *providerProot) NotifyPods(ctx context.Context, f func(*corev1.Pod)) {
	p.mu.Lock()
	p.avisar = f
	p.mu.Unlock()
	go func() {
		t := time.NewTicker(2 * time.Second)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
			for _, k := range p.chaves() {
				p.notificar(k)
			}
		}
	}()
}

func (p *providerProot) GetContainerLogs(ctx context.Context, ns, nome, cont string, o api.ContainerLogOpts) (io.ReadCloser, error) {
	b, err := os.ReadFile(p.rt.Log(chaveDoPod(ns, nome)))
	if err != nil {
		return nil, errNaoAchou(ns + "/" + nome)
	}
	texto := string(b)
	if o.Tail > 0 {
		linhas := strings.SplitAfter(strings.TrimSuffix(texto, "\n"), "\n")
		if o.Tail < len(linhas) {
			linhas = linhas[len(linhas)-o.Tail:]
		}
		texto = strings.Join(linhas, "")
		if !strings.HasSuffix(texto, "\n") && texto != "" {
			texto += "\n"
		}
	}
	return io.NopCloser(strings.NewReader(texto)), nil
}

func (p *providerProot) RunInContainer(ctx context.Context, ns, nome, cont string, cmd []string, a api.AttachIO) error {
	return fmt.Errorf("kubectl exec ainda não existe no modo celular")
}

func (p *providerProot) AttachToContainer(ctx context.Context, ns, nome, cont string, a api.AttachIO) error {
	return fmt.Errorf("kubectl attach não existe no modo celular")
}

func (p *providerProot) GetStatsSummary(context.Context) (*statsv1alpha1.Summary, error) {
	return &statsv1alpha1.Summary{}, nil
}

func (p *providerProot) GetMetricsResource(context.Context) ([]*dto.MetricFamily, error) {
	return nil, nil
}

func (p *providerProot) PortForward(ctx context.Context, ns, pod string, porta int32, s io.ReadWriteCloser) error {
	return fmt.Errorf("kubectl port-forward ainda não existe no modo celular")
}

const nomeDoNoProot = "sj-proot"

func tlsDoKubelet(certPEM, chavePEM []byte) (*tls.Config, error) {
	par, err := tls.X509KeyPair(certPEM, chavePEM)
	if err != nil {
		return nil, fmt.Errorf("certificado do kubelet: %w", err)
	}
	return &tls.Config{Certificates: []tls.Certificate{par}, MinVersion: tls.VersionTLS12}, nil
}

// ligarKubelet registra o nó e serve a API do kubelet (logs) em
// 127.0.0.1:10250 com o certificado assinado pela CA do k3s.
func ligarKubelet(ctx context.Context, cli kubernetes.Interface, rt *Runtime, img Imagens, certPEM, chavePEM []byte) error {
	nfn := func(cfg nodeutil.ProviderConfig) (nodeutil.Provider, vknode.NodeProvider, error) {
		prov := &providerProot{rt: rt, img: img, cms: cfg.ConfigMaps, secs: cfg.Secrets,
			pods: map[string]*corev1.Pod{}, pre: map[string]erroPre{}}
		n := cfg.Node
		n.Labels = map[string]string{"kubernetes.io/hostname": nomeDoNoProot, "kubernetes.io/os": "linux",
			"kubernetes.io/arch": "arm64", "sre-journey/runtime": "proot"}
		recursos := corev1.ResourceList{corev1.ResourceCPU: resource.MustParse("4"),
			corev1.ResourceMemory: resource.MustParse("2Gi"), corev1.ResourcePods: resource.MustParse("30")}
		n.Status.Capacity, n.Status.Allocatable = recursos, recursos
		n.Status.Addresses = []corev1.NodeAddress{{Type: corev1.NodeInternalIP, Address: "127.0.0.1"}, {Type: corev1.NodeHostName, Address: nomeDoNoProot}}
		n.Status.DaemonEndpoints.KubeletEndpoint.Port = 10250
		n.Status.NodeInfo = corev1.NodeSystemInfo{KubeletVersion: "v1.31.4-sj", ContainerRuntimeVersion: "proot://5.1",
			OSImage: "SRE Journey (celular)", OperatingSystem: "linux", Architecture: "arm64"}
		n.Status.Conditions = []corev1.NodeCondition{{Type: corev1.NodeReady, Status: corev1.ConditionTrue, Reason: "KubeletReady",
			Message: "kubelet do SRE Journey: Pods são processos em proot", LastHeartbeatTime: metav1.Now(), LastTransitionTime: metav1.Now()}}
		return prov, vknode.NaiveNodeProvider{}, nil
	}
	tlsCfg, err := tlsDoKubelet(certPEM, chavePEM)
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	n, err := nodeutil.NewNode(nomeDoNoProot, nfn, nodeutil.WithClient(cli), nodeutil.AttachProviderRoutes(mux),
		func(c *nodeutil.NodeConfig) error {
			c.HTTPListenAddr = "127.0.0.1:10250"
			c.TLSConfig = tlsCfg
			c.Handler = mux
			c.NumWorkers = 2
			// o env de ConfigMap/Secret é nosso (specDoPod): é o que gera o
			// CreateContainerConfigError que as fases ensinam
			c.SkipDownwardAPIResolution = true
			return nil
		})
	if err != nil {
		return fmt.Errorf("kubelet: %w", err)
	}
	go func() {
		if err := n.Run(ctx); err != nil && ctx.Err() == nil {
			log.Printf("kubelet: %v", err)
		}
		rt.PararTodos()
	}()
	return n.WaitReady(ctx, time.Minute)
}
