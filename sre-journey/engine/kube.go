package main

// O cluster de verdade: uma máquina da fase pode ser um nó k3s (tipo: k3s).
// A engine sobe o k3s num container, entrega o kubectl e um kubeconfig às
// outras máquinas (sem contexto escolhido: escolher o cluster é a primeira
// coisa que você faz) e observa a API do Kubernetes a cada segundo. O
// viewport desenha o que a API diz; nada aqui é simulado.

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"gopkg.in/yaml.v3"
)

const (
	k3sImage    = "rancher/k3s:v1.31.4-k3s1"
	kubeContext = "sj" // o contexto que o jogador escolhe: kubectl config use-context sj
	kubeCluster = "sj-k3s"
	kubeVolume  = "sre-journey-kubectl" // o binário do k3s (é o kubectl) uma vez só, para todas as máquinas
	kubeBinDir  = "/opt/sj-kube"
)

// As imagens que o k3s precisa sem internet, na versão acima. Vão do Docker
// do host para o containerd do k3s (airgap): sobe rápido e funciona offline.
var k3sAirgap = []string{"rancher/mirrored-pause:3.6", "rancher/mirrored-coredns-coredns:1.12.0"}

// KubeObj é um objeto da API, só com o que o viewport desenha.
type KubeObj struct {
	Kind     string            `json:"kind"`
	NS       string            `json:"ns,omitempty"`
	Name     string            `json:"name"`
	UID      string            `json:"uid"`
	Owner    string            `json:"owner,omitempty"` // uid do dono (ownerReferences controller)
	Labels   map[string]string `json:"labels,omitempty"`
	Selector map[string]string `json:"selector,omitempty"` // Service: spec.selector; Deployment/RS: matchLabels
	Status   string            `json:"status"`
	Ready    int               `json:"ready"`
	Desired  int               `json:"desired"`
	Restarts int               `json:"restarts,omitempty"`
	Node     string            `json:"node,omitempty"`
	IP       string            `json:"ip,omitempty"`
	Ports    []int             `json:"ports,omitempty"`
	Image    string            `json:"image,omitempty"`
	Revision string            `json:"revision,omitempty"`
	Created  int64             `json:"created"`
}

type KubeEvent struct {
	Type    string `json:"type"` // Normal | Warning
	Reason  string `json:"reason"`
	Message string `json:"message"`
	Kind    string `json:"kind"`
	NS      string `json:"ns"`
	Name    string `json:"name"`
	T       int64  `json:"t"`
}

// KubeState vai no snapshot: o cluster como a API vê, e para onde o seu
// kubectl está apontando (contexto e namespace), que é para onde o viewport vai.
type KubeState struct {
	Up        bool        `json:"up"`
	Fase      string      `json:"fase"` // subindo | pronto | erro
	Erro      string      `json:"erro,omitempty"`
	Cluster   string      `json:"cluster"`
	Maquina   string      `json:"maquina"` // o nó da fase onde o k3s roda
	Context   string      `json:"context"`
	Namespace string      `json:"namespace"`
	De        string      `json:"de,omitempty"` // a máquina de onde veio o último kubectl config
	Objetos   []KubeObj   `json:"objetos"`
	Eventos   []KubeEvent `json:"eventos"`
	Trafego   []KubeHop   `json:"trafego"`
}

// KubeHop é uma requisição de verdade entre Pods, tirada do log de acesso de
// quem recebeu (o formato comum: "IP - - [data] "GET /x HTTP/1.1" 200 -").
// De é o Pod dono do IP de origem; vazio quando veio de fora do cluster.
type KubeHop struct {
	De      string `json:"de,omitempty"`
	DeIP    string `json:"deIP"`
	Para    string `json:"para"`
	NS      string `json:"ns"`
	Metodo  string `json:"metodo"`
	Caminho string `json:"caminho"`
	Status  int    `json:"status"`
	Ms      int    `json:"ms,omitempty"` // quando o servidor anota "12ms" no fim
	T       int64  `json:"t"`
}

type kube struct {
	mu    sync.Mutex
	st    KubeState
	api   *http.Client
	url   string
	cfg   kubeconfig // o do k3s, com os certificados do admin
	sig   string     // assinatura do último estado, para só avisar quando muda
	nodes map[string]string
	visto map[string]time.Time // último instante de log lido, por Pod
	hops  []KubeHop
}

// ---------- kubeconfig ----------

type kubeconfig struct {
	APIVersion string `yaml:"apiVersion"`
	Kind       string `yaml:"kind"`
	Clusters   []struct {
		Name    string `yaml:"name"`
		Cluster struct {
			Server string `yaml:"server"`
			CA     string `yaml:"certificate-authority-data"`
		} `yaml:"cluster"`
	} `yaml:"clusters"`
	Users []struct {
		Name string `yaml:"name"`
		User struct {
			Cert string `yaml:"client-certificate-data"`
			Key  string `yaml:"client-key-data"`
		} `yaml:"user"`
	} `yaml:"users"`
	Contexts []struct {
		Name    string `yaml:"name"`
		Context struct {
			Cluster   string `yaml:"cluster"`
			User      string `yaml:"user"`
			Namespace string `yaml:"namespace"`
		} `yaml:"context"`
	} `yaml:"contexts"`
	Current string `yaml:"current-context"`
}

// contextoAtual lê do kubeconfig do jogador para onde o kubectl aponta.
func contextoAtual(b []byte) (ctxName, ns string) {
	var c kubeconfig
	if yaml.Unmarshal(b, &c) != nil {
		return "", ""
	}
	for _, x := range c.Contexts {
		if x.Name == c.Current {
			return c.Current, x.Context.Namespace
		}
	}
	return c.Current, ""
}

// kubeconfigDoJogador: o cluster do jogo com o nome do jogo, o admin, e um
// contexto pronto mas não escolhido. Sem current-context, o kubectl não sabe
// com quem falar até você mandar `kubectl config use-context sj`.
func kubeconfigDoJogador(admin kubeconfig, maquina string) string {
	return kubeconfigCom(admin, maquina, kubeCluster, kubeContext)
}

// nomesDoCluster: o prod da Nuvenzinha tem nome de empresa, não de laboratório.
func nomesDoCluster(prod bool) (cluster, contexto string) {
	if prod {
		return prodCluster, prodContexto
	}
	return kubeCluster, kubeContext
}

func kubeconfigCom(admin kubeconfig, maquina, cluster, contexto string) string {
	if len(admin.Clusters) == 0 || len(admin.Users) == 0 {
		return ""
	}
	return fmt.Sprintf(`apiVersion: v1
kind: Config
clusters:
- name: %s
  cluster:
    server: https://%s:6443
    certificate-authority-data: %s
users:
- name: admin
  user:
    client-certificate-data: %s
    client-key-data: %s
contexts:
- name: %s
  context:
    cluster: %s
    user: admin
current-context: ""
`, cluster, maquina, admin.Clusters[0].Cluster.CA, admin.Users[0].User.Cert, admin.Users[0].User.Key, contexto, cluster)
}

func clienteDaAPI(c kubeconfig) (*http.Client, error) {
	if len(c.Clusters) == 0 || len(c.Users) == 0 {
		return nil, fmt.Errorf("kubeconfig do k3s sem cluster ou usuário")
	}
	dec := func(s string) []byte { b, _ := base64.StdEncoding.DecodeString(s); return b }
	cert, err := tls.X509KeyPair(dec(c.Users[0].User.Cert), dec(c.Users[0].User.Key))
	if err != nil {
		return nil, err
	}
	pool := x509.NewCertPool()
	pool.AppendCertsFromPEM(dec(c.Clusters[0].Cluster.CA))
	return &http.Client{Timeout: 4 * time.Second, Transport: &http.Transport{
		TLSClientConfig: &tls.Config{Certificates: []tls.Certificate{cert}, RootCAs: pool},
	}}, nil
}

// ---------- subir o cluster ----------

// k3s: o nó é um Kubernetes de verdade; o prod (prod.go) é um k3s que fica.
func (n LevelNode) k3s() bool { return n.Tipo == "k3s" || n.Tipo == "prod" }

// A config do containerd do k3s, igual à que ele gera, com uma linha a mais:
// restrict_oom_score_adj. O kubelet pede oom_score_adj -998 para o sandbox
// de cada Pod, e em máquinas que não deixam baixar esse valor (VMs aninhadas,
// containers dentro de containers) o Pod nunca sai de ContainerCreating.
// Com a linha, o Pod herda o valor do containerd e sobe em qualquer lugar.
const containerdTmpl = `version = 2

[plugins."io.containerd.internal.v1.opt"]
  path = "/var/lib/rancher/k3s/agent/containerd"
[plugins."io.containerd.grpc.v1.cri"]
  stream_server_address = "127.0.0.1"
  stream_server_port = "10010"
  enable_selinux = false
  enable_unprivileged_ports = true
  enable_unprivileged_icmp = true
  device_ownership_from_security_context = false
  sandbox_image = "rancher/mirrored-pause:3.6"
  restrict_oom_score_adj = true

[plugins."io.containerd.grpc.v1.cri".containerd]
  snapshotter = "overlayfs"
  disable_snapshot_annotations = true

[plugins."io.containerd.grpc.v1.cri".cni]
  bin_dir = "/bin"
  conf_dir = "/var/lib/rancher/k3s/agent/etc/cni/net.d"

[plugins."io.containerd.grpc.v1.cri".containerd.runtimes.runc]
  runtime_type = "io.containerd.runc.v2"

[plugins."io.containerd.grpc.v1.cri".containerd.runtimes.runc.options]
  SystemdCgroup = false

[plugins."io.containerd.grpc.v1.cri".registry]
  config_path = "/var/lib/rancher/k3s/agent/etc/containerd/certs.d"
`

func k3sSpec(ln LevelNode) NodeSpec {
	return NodeSpec{
		Name: ln.Nome, Image: k3sImage, Network: netName, IP: ln.IP, MemMB: ln.mem(), CPUs: ln.cpus(),
		Privileged: true,
		Binds:      []string{kubeVolume + ":" + kubeBinDir},
		Antes:      map[string]string{"/var/lib/rancher/k3s/agent/etc/containerd/config.toml.tmpl": containerdTmpl},
		Cmd: []string{"server", "--node-name=" + ln.Nome, "--tls-san=" + ln.Nome, "--tls-san=" + ln.IP,
			"--disable=traefik,metrics-server,local-storage", "--disable-network-policy", "--write-kubeconfig-mode=644"},
	}
}

// clusterLoop espera o k3s, prepara as máquinas e observa a API até a fase acabar.
func (g *Game) clusterLoop(ctx context.Context, n *node, outras []*node) {
	k := g.kube
	set := func(f func(*KubeState)) { k.mu.Lock(); f(&k.st); k.mu.Unlock(); g.changed() }
	falhou := func(err error) {
		set(func(s *KubeState) { s.Fase, s.Erro = "erro", err.Error() })
		log.Printf("cluster: %v", err)
	}

	var raw string
	for i := 0; ; i++ {
		c, cancel := context.WithTimeout(ctx, 3*time.Second)
		out, code, _ := g.docker.Run(c, n.id, "cat", "/etc/rancher/k3s/k3s.yaml")
		cancel()
		if code == 0 && strings.Contains(out, "client-key-data") {
			raw = out
			break
		}
		if i > 90 || ctx.Err() != nil {
			falhou(fmt.Errorf("o k3s não subiu em 90 s"))
			return
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(time.Second):
		}
	}
	var cfg kubeconfig
	if err := yaml.Unmarshal([]byte(raw), &cfg); err != nil {
		falhou(err)
		return
	}
	api, err := clienteDaAPI(cfg)
	if err != nil {
		falhou(err)
		return
	}
	k.mu.Lock()
	k.api, k.cfg, k.url = api, cfg, "https://"+n.spec.IP+":6443"
	k.mu.Unlock()

	// o kubectl de todo mundo: o próprio binário do k3s, num volume compartilhado
	// (no proot o kubectl já está montado em toda máquina: Proot.K3s)
	pr, ehProot := g.docker.(*Proot)
	c, cancel := context.WithTimeout(ctx, 60*time.Second)
	if !ehProot {
		if _, code, err := g.docker.Run(c, n.id, "cp", "/bin/k3s", kubeBinDir+"/kubectl"); err != nil || code != 0 {
			log.Printf("cluster: copiando o kubectl: %v (código %d)", err, code)
		}
	}
	ehProd := n.spec.Labels["sre-journey-prod"] != ""
	nomeCluster, nomeContexto := nomesDoCluster(ehProd)
	cfgJogador := kubeconfigCom(cfg, n.spec.Name, nomeCluster, nomeContexto)
	for _, o := range outras {
		_, _, _ = g.docker.Run(c, o.id, "sh", "-c", "mkdir -p /root/.kube && ln -sf "+kubeBinDir+"/kubectl /usr/local/bin/kubectl")
		_ = g.docker.PutFile(c, o.id, "/root/.kube", "config", []byte(cfgJogador))
		g.lerContexto(c, o)
		go g.vigiarKubeconfig(ctx, o)
	}
	cancel()
	set(func(s *KubeState) { s.Fase = "pronto" })
	g.emit(Event{Kind: "kube", Node: n.spec.Name, OK: true, Text: "cluster " + nomeCluster + " no ar: kubectl config use-context " + nomeContexto})

	switch {
	case ehProot:
		// sem containerd: os Pods vão para o kubelet da engine
		if err := g.ligarKubeletProot(ctx, pr, n, cfg); err != nil {
			falhou(err)
			return
		}
	case !ehProd:
		// o prod importa as dele uma vez só, no bootstrap (prod.go)
		go g.importarImagens(ctx, n)
	}

	t := time.NewTicker(time.Second)
	defer t.Stop()
	for {
		g.observarAPI(ctx)
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}

// importarImagens leva ao containerd do k3s as imagens que ele usaria da
// internet, mais a imagem das máquinas do jogo (para os seus Deployments).
func (g *Game) importarImagens(ctx context.Context, n *node) {
	c, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()
	refs := append([]string{}, k3sAirgap...)
	refs = append(refs, g.image)
	for _, r := range refs {
		if ok, _ := g.docker.ImageExists(c, r); !ok {
			if err := g.docker.ImagePull(c, r); err != nil {
				log.Printf("cluster: baixando %s: %v", r, err)
			}
		}
	}
	tar, err := g.docker.ImageSave(c, refs...)
	if err != nil {
		log.Printf("cluster: exportando imagens: %v", err)
		return
	}
	defer tar.Close()
	out, code, err := g.docker.RunStdin(c, n.id, tar, "ctr", "-n", "k8s.io", "images", "import", "-")
	if err != nil || code != 0 {
		log.Printf("cluster: importando imagens: %v %s", err, out)
		return
	}
	// as fases escrevem a imagem das máquinas pelo nome antigo (node:0.1):
	// o nó ganha esse nome como apelido da imagem atual
	for _, apelido := range imagensApelido(g.image) {
		if out, code, err := g.docker.Run(c, n.id, "ctr", "-n", "k8s.io", "images", "tag", "--force", "docker.io/"+g.image, apelido); err != nil || code != 0 {
			log.Printf("cluster: apelido %s: %v %s", apelido, err, out)
		}
	}
	g.emit(Event{Kind: "kube", Node: n.spec.Name, OK: true, Text: fmt.Sprintf("cluster: %d imagens prontas no nó (sem internet)", len(refs))})
}

var reKubeConfig = regexp.MustCompile(`\b(kubectl\s+config|kubens|kubectx)\b|\bkubectl\b.*\s(-n|--namespace)[ =]`)

// vigiarKubeconfig: o viewport segue o kubeconfig, não um comando. Qualquer
// coisa que mude o arquivo (kubectl config, kubens, kubectx, o editor, um
// sed, um script) move a dimensão. Um exec só por máquina, que imprime uma
// linha quando o arquivo muda (data com nanossegundos e tamanho).
func (g *Game) vigiarKubeconfig(ctx context.Context, n *node) {
	const vigia = `a=; while :; do b=$(stat -L -c '%y %s' /root/.kube/config 2>/dev/null); [ "$b" != "$a" ] && { a=$b; echo mudou; }; sleep 0.25; done`
	for ctx.Err() == nil {
		_ = g.docker.Stream(ctx, n.id, func(string) { g.lerContexto(ctx, n) }, "sh", "-c", vigia)
		select { // a máquina reiniciou ou o exec caiu: tenta de novo
		case <-ctx.Done():
		case <-time.After(2 * time.Second):
		}
	}
}

// lerContexto relê o kubeconfig de uma máquina: é assim que "kubectl config
// use-context" e "set-context --namespace" movem o viewport.
func (g *Game) lerContexto(ctx context.Context, n *node) {
	if g.kube == nil {
		return
	}
	out, code, err := g.docker.Run(ctx, n.id, "cat", "/root/.kube/config")
	if err != nil || code != 0 {
		return
	}
	ctxName, ns := contextoAtual([]byte(out))
	k := g.kube
	k.mu.Lock()
	mudou := k.st.Context != ctxName || k.st.Namespace != ns
	k.st.Context, k.st.Namespace, k.st.De = ctxName, ns, n.spec.Name
	k.mu.Unlock()
	if mudou {
		txt := "kubectl sem contexto"
		if ctxName != "" {
			txt = "kubectl → contexto " + ctxName
			if ns != "" {
				txt += ", namespace " + ns
			}
		}
		g.emit(Event{Kind: "kube", Node: n.spec.Name, OK: true, Text: txt})
		g.changed()
	}
}

// ---------- observar a API ----------

type metaAPI struct {
	Name              string            `json:"name"`
	Namespace         string            `json:"namespace"`
	UID               string            `json:"uid"`
	Labels            map[string]string `json:"labels"`
	Annotations       map[string]string `json:"annotations"`
	CreationTimestamp time.Time         `json:"creationTimestamp"`
	DeletionTimestamp *time.Time        `json:"deletionTimestamp"`
	OwnerReferences   []struct {
		UID        string `json:"uid"`
		Controller bool   `json:"controller"`
	} `json:"ownerReferences"`
}

func (m metaAPI) obj(kind string) KubeObj {
	o := KubeObj{Kind: kind, NS: m.Namespace, Name: m.Name, UID: m.UID, Labels: m.Labels, Created: m.CreationTimestamp.UnixMilli()}
	for _, r := range m.OwnerReferences {
		if r.Controller {
			o.Owner = r.UID
		}
	}
	return o
}

func (g *Game) listar(ctx context.Context, caminho string, out any) error {
	k := g.kube
	k.mu.Lock()
	api, base := k.api, k.url
	k.mu.Unlock()
	req, _ := http.NewRequestWithContext(ctx, "GET", base+caminho, nil)
	resp, err := api.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return fmt.Errorf("%s: %s %s", caminho, resp.Status, b)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func (g *Game) observarAPI(ctx context.Context) {
	c, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	var objs []KubeObj

	var nss struct {
		Items []struct {
			Metadata metaAPI
			Status   struct{ Phase string }
		}
	}
	if err := g.listar(c, "/api/v1/namespaces", &nss); err != nil {
		g.kube.mu.Lock()
		g.kube.st.Up = false
		g.kube.mu.Unlock()
		return
	}
	for _, x := range nss.Items {
		o := x.Metadata.obj("Namespace")
		o.Status = x.Status.Phase
		objs = append(objs, o)
	}

	var nodes struct {
		Items []struct {
			Metadata metaAPI
			Status   struct {
				Conditions []struct{ Type, Status string }
				Addresses  []struct{ Type, Address string }
			}
		}
	}
	if g.listar(c, "/api/v1/nodes", &nodes) == nil {
		for _, x := range nodes.Items {
			o := x.Metadata.obj("Node")
			o.Status = "NotReady"
			for _, cd := range x.Status.Conditions {
				if cd.Type == "Ready" && cd.Status == "True" {
					o.Status = "Ready"
				}
			}
			for _, a := range x.Status.Addresses {
				if a.Type == "InternalIP" {
					o.IP = a.Address
				}
			}
			objs = append(objs, o)
		}
	}

	var deps struct {
		Items []struct {
			Metadata metaAPI
			Spec     struct {
				Replicas *int
				Selector struct{ MatchLabels map[string]string }
				Template struct {
					Spec struct{ Containers []struct{ Image string } }
				}
			}
			Status struct {
				ReadyReplicas, UpdatedReplicas, AvailableReplicas int
				Conditions                                        []struct{ Type, Status, Reason string }
			}
		}
	}
	if g.listar(c, "/apis/apps/v1/deployments", &deps) == nil {
		for _, x := range deps.Items {
			o := x.Metadata.obj("Deployment")
			o.Desired = valor(x.Spec.Replicas, 1)
			o.Ready = x.Status.ReadyReplicas
			o.Selector = x.Spec.Selector.MatchLabels
			if cs := x.Spec.Template.Spec.Containers; len(cs) > 0 {
				o.Image = cs[0].Image
			}
			o.Status = "Progressing"
			if o.Ready >= o.Desired {
				o.Status = "Healthy"
			}
			for _, cd := range x.Status.Conditions {
				if cd.Type == "Progressing" && cd.Reason == "ProgressDeadlineExceeded" {
					o.Status = "Degraded"
				}
			}
			objs = append(objs, o)
		}
	}

	var rss struct {
		Items []struct {
			Metadata metaAPI
			Spec     struct {
				Replicas *int
				Selector struct{ MatchLabels map[string]string }
				Template struct {
					Spec struct{ Containers []struct{ Image string } }
				}
			}
			Status struct{ ReadyReplicas int }
		}
	}
	if g.listar(c, "/apis/apps/v1/replicasets", &rss) == nil {
		for _, x := range rss.Items {
			o := x.Metadata.obj("ReplicaSet")
			o.Desired = valor(x.Spec.Replicas, 1)
			o.Ready = x.Status.ReadyReplicas
			o.Selector = x.Spec.Selector.MatchLabels
			o.Revision = x.Metadata.Annotations["deployment.kubernetes.io/revision"]
			if cs := x.Spec.Template.Spec.Containers; len(cs) > 0 {
				o.Image = cs[0].Image
			}
			o.Status = "Progressing"
			if o.Desired == 0 {
				o.Status = "Old"
			} else if o.Ready >= o.Desired {
				o.Status = "Healthy"
			}
			objs = append(objs, o)
		}
	}

	var pods struct {
		Items []struct {
			Metadata metaAPI
			Spec     struct {
				NodeName   string
				Containers []struct {
					Image string
					Ports []struct{ ContainerPort int }
				}
			}
			Status struct {
				Phase, PodIP      string
				ContainerStatuses []podCS
			}
		}
	}
	if g.listar(c, "/api/v1/pods", &pods) == nil {
		for _, x := range pods.Items {
			o := x.Metadata.obj("Pod")
			o.Node, o.IP = x.Spec.NodeName, x.Status.PodIP
			o.Desired = len(x.Spec.Containers)
			for _, ct := range x.Spec.Containers {
				for _, p := range ct.Ports {
					o.Ports = append(o.Ports, p.ContainerPort)
				}
			}
			if len(x.Spec.Containers) > 0 {
				o.Image = x.Spec.Containers[0].Image
			}
			o.Status, o.Ready, o.Restarts = statusDoPod(x.Status.Phase, x.Metadata.DeletionTimestamp != nil, x.Spec.NodeName, x.Status.ContainerStatuses)
			objs = append(objs, o)
		}
	}

	var svcs struct {
		Items []struct {
			Metadata metaAPI
			Spec     struct {
				Selector  map[string]string
				ClusterIP string
				Type      string
				Ports     []struct{ Port int }
			}
		}
	}
	if g.listar(c, "/api/v1/services", &svcs) == nil {
		for _, x := range svcs.Items {
			o := x.Metadata.obj("Service")
			o.Selector, o.IP, o.Status = x.Spec.Selector, x.Spec.ClusterIP, x.Spec.Type
			for _, p := range x.Spec.Ports {
				o.Ports = append(o.Ports, p.Port)
			}
			objs = append(objs, o)
		}
	}

	var evs struct {
		Items []struct {
			Type, Reason, Message string
			InvolvedObject        struct{ Kind, Namespace, Name string }
			LastTimestamp         *time.Time
			EventTime             *time.Time
			Metadata              metaAPI
		}
	}
	var eventos []KubeEvent
	if g.listar(c, "/api/v1/events?limit=200", &evs) == nil {
		for _, x := range evs.Items {
			t := x.Metadata.CreationTimestamp
			if x.LastTimestamp != nil {
				t = *x.LastTimestamp
			} else if x.EventTime != nil {
				t = *x.EventTime
			}
			eventos = append(eventos, KubeEvent{Type: x.Type, Reason: x.Reason, Message: x.Message, Kind: x.InvolvedObject.Kind,
				NS: x.InvolvedObject.Namespace, Name: x.InvolvedObject.Name, T: t.UnixMilli()})
		}
		sort.Slice(eventos, func(i, j int) bool { return eventos[i].T > eventos[j].T })
		if len(eventos) > 30 {
			eventos = eventos[:30]
		}
	}

	sort.Slice(objs, func(i, j int) bool {
		a, b := objs[i], objs[j]
		if a.Kind != b.Kind {
			return a.Kind < b.Kind
		}
		if a.NS != b.NS {
			return a.NS < b.NS
		}
		return a.Name < b.Name
	})
	hops := g.observarTrafego(c, objs)
	sig, _ := json.Marshal([]any{objs, eventos, hops})
	k := g.kube
	k.mu.Lock()
	mudou := string(sig) != k.sig || !k.st.Up
	k.sig = string(sig)
	k.st.Up, k.st.Objetos, k.st.Eventos, k.st.Trafego = true, objs, eventos, hops
	k.mu.Unlock()
	if mudou {
		g.changed()
	}
}

// ---------- tráfego ----------

// O log de acesso no formato comum, que o http.server do Python, o nginx e o
// Apache escrevem. O tempo de resposta é opcional: " 12ms" no fim da linha.
var reAcesso = regexp.MustCompile(`^(\S+) \S+ \S+ \[[^\]]*\] "(\S+) (\S+)[^"]*" (\d{3}) \S+(?: (\d+)ms)?`)

// janela de tráfego que vai no snapshot e que o juiz olha
const janelaTrafego = 8 * time.Second

// lerAcesso transforma linhas "timestamp linha" (kubectl logs --timestamps)
// em hops novos, depois de `desde`. Devolve o último instante visto.
func lerAcesso(log string, desde time.Time) (hops []KubeHop, ultimo time.Time) {
	ultimo = desde
	for _, ln := range strings.Split(log, "\n") {
		ts, resto, ok := strings.Cut(ln, " ")
		if !ok {
			continue
		}
		t, err := time.Parse(time.RFC3339Nano, ts)
		if err != nil || !t.After(desde) {
			continue
		}
		ultimo = t
		m := reAcesso.FindStringSubmatch(resto)
		if m == nil {
			continue
		}
		st, _ := strconv.Atoi(m[4])
		ms, _ := strconv.Atoi(m[5])
		hops = append(hops, KubeHop{DeIP: m[1], Metodo: m[2], Caminho: m[3], Status: st, Ms: ms, T: t.UnixMilli()})
	}
	return hops, ultimo
}

// observarTrafego lê, pela API, o log recente de cada Pod rodando fora do
// kube-system e junta numa janela curta. Quem é a origem sai do IP.
func (g *Game) observarTrafego(ctx context.Context, objs []KubeObj) []KubeHop {
	k := g.kube
	porIP := map[string]string{}
	var pods []KubeObj
	for _, o := range objs {
		if o.Kind != "Pod" || o.IP == "" {
			continue
		}
		porIP[o.IP] = o.Name
		if o.NS != "kube-system" && o.Status == "Running" && len(pods) < 24 {
			pods = append(pods, o)
		}
	}
	type res struct {
		pod  KubeObj
		hops []KubeHop
		t    time.Time
	}
	k.mu.Lock()
	if k.visto == nil {
		k.visto = map[string]time.Time{}
	}
	desde := map[string]time.Time{}
	for _, p := range pods {
		desde[p.UID] = k.visto[p.UID]
	}
	k.mu.Unlock()
	agora := time.Now()
	out := make(chan res, len(pods))
	var wg sync.WaitGroup
	for _, p := range pods {
		wg.Add(1)
		go func(p KubeObj) {
			defer wg.Done()
			d := desde[p.UID]
			if d.IsZero() {
				d = agora.Add(-janelaTrafego)
			}
			txt, err := g.texto(ctx, fmt.Sprintf("/api/v1/namespaces/%s/pods/%s/log?timestamps=true&sinceSeconds=10&limitBytes=262144", p.NS, p.Name))
			if err != nil {
				return
			}
			h, t := lerAcesso(txt, d)
			out <- res{p, h, t}
		}(p)
	}
	wg.Wait()
	close(out)

	k.mu.Lock()
	defer k.mu.Unlock()
	for r := range out {
		k.visto[r.pod.UID] = r.t
		for _, h := range r.hops {
			h.Para, h.NS, h.De = r.pod.Name, r.pod.NS, porIP[h.DeIP]
			k.hops = append(k.hops, h)
		}
	}
	corte := agora.Add(-janelaTrafego).UnixMilli()
	vivos := k.hops[:0]
	for _, h := range k.hops {
		if h.T >= corte {
			vivos = append(vivos, h)
		}
	}
	sort.SliceStable(vivos, func(i, j int) bool { return vivos[i].T < vivos[j].T })
	if len(vivos) > 120 {
		vivos = vivos[len(vivos)-120:]
	}
	k.hops = vivos
	return append([]KubeHop{}, vivos...)
}

func (g *Game) texto(ctx context.Context, caminho string) (string, error) {
	k := g.kube
	k.mu.Lock()
	api, base := k.api, k.url
	k.mu.Unlock()
	req, _ := http.NewRequestWithContext(ctx, "GET", base+caminho, nil)
	resp, err := api.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	b, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode != 200 {
		return "", fmt.Errorf("%s: %s", caminho, resp.Status)
	}
	return string(b), err
}

// doDeployment: o Pod web-7944bd8dd6-s8qx2 é do Deployment web.
func doDeployment(pod, dep string) bool {
	if dep == "" {
		return true
	}
	if !strings.HasPrefix(pod, dep+"-") {
		return false
	}
	// web-xxxxxxxxx-yyyyy: dois pedaços depois do nome
	return strings.Count(pod[len(dep)+1:], "-") == 1
}

// checarTrafego: "o cliente chamou a loja e deu certo" (ou deu 5xx, com erro).
func (g *Game) checarTrafego(c Check, desde time.Time) bool {
	if g.kube == nil {
		return false
	}
	g.kube.mu.Lock()
	defer g.kube.mu.Unlock()
	for _, h := range g.kube.hops {
		if h.T <= desde.UnixMilli() || (c.Namespace != "" && h.NS != c.Namespace) || !doDeployment(h.De, c.De) || !doDeployment(h.Para, c.Para) || h.De == "" && c.De != "" {
			continue
		}
		if c.Erro == (h.Status >= 500) && (c.Erro || h.Status < 400) {
			return true
		}
	}
	return false
}

type podCS struct {
	Ready        bool
	RestartCount int
	State        struct {
		Waiting    *struct{ Reason string }
		Terminated *struct{ Reason string }
		Running    *struct{}
	}
}

// statusDoPod resume o Pod como o `kubectl get pods` faria.
func statusDoPod(phase string, apagando bool, node string, cs []podCS) (status string, ready, restarts int) {
	status = phase
	for _, c := range cs {
		if c.Ready {
			ready++
		}
		restarts += c.RestartCount
		switch {
		case c.State.Waiting != nil && c.State.Waiting.Reason != "":
			status = c.State.Waiting.Reason
		case c.State.Terminated != nil && c.State.Terminated.Reason != "":
			status = c.State.Terminated.Reason
		}
	}
	if phase == "Pending" && len(cs) == 0 {
		status = "Pending"
		if node != "" {
			status = "ContainerCreating"
		}
	}
	if apagando {
		status = "Terminating"
	}
	return status, ready, restarts
}

func valor(p *int, padrao int) int {
	if p == nil {
		return padrao
	}
	return *p
}

// ---------- juiz ----------

// checarKube: "deployment/web no namespace loja com 3 réplicas prontas".
func (g *Game) checarKube(c Check) bool {
	if g.kube == nil {
		return false
	}
	kind, name, _ := strings.Cut(c.Recurso, "/")
	g.kube.mu.Lock()
	defer g.kube.mu.Unlock()
	for _, o := range g.kube.st.Objetos {
		if !strings.EqualFold(o.Kind, kind) || o.Name != name || (c.Namespace != "" && o.NS != c.Namespace) {
			continue
		}
		return (c.Replicas == 0 || o.Ready >= c.Replicas) && (c.Desejadas == 0 || o.Desired == c.Desejadas)
	}
	return false
}

// checarAPI: qualquer objeto da API do cluster (caminho REST), conferido por
// regex no JSON; com ausente, o objeto não pode existir (404).
// Ex.: /api/v1/namespaces/loja/configmaps/loja-config com regex "LOJA_COR".
func (g *Game) checarAPI(ctx context.Context, c Check) bool {
	if !g.kubePronto() {
		return false
	}
	out, err := g.texto(ctx, c.Caminho)
	if err != nil {
		return c.Ausente && strings.Contains(err.Error(), "404")
	}
	return !c.Ausente && regexp.MustCompile(c.Regex).MatchString(out)
}

// checarLogs: o que os Pods de um rótulo escreveram (a execução atual ou a
// anterior, a que morreu), conferido por regex.
func (g *Game) checarLogs(ctx context.Context, c Check) bool {
	if !g.kubePronto() {
		return false
	}
	var pods struct {
		Items []struct{ Metadata struct{ Name string } }
	}
	base := "/api/v1/namespaces/" + c.Namespace + "/pods"
	if g.listar(ctx, base+"?labelSelector="+url.QueryEscape(c.Seletor), &pods) != nil {
		return false
	}
	re := regexp.MustCompile(c.Regex)
	for _, p := range pods.Items {
		for _, q := range []string{"", "&previous=true"} {
			if txt, err := g.texto(ctx, base+"/"+p.Metadata.Name+"/log?limitBytes=262144"+q); err == nil && re.MatchString(txt) {
				return true
			}
		}
	}
	return false
}

func (g *Game) kubePronto() bool {
	if g.kube == nil {
		return false
	}
	g.kube.mu.Lock()
	defer g.kube.mu.Unlock()
	return g.kube.api != nil
}

func (g *Game) checarContexto(c Check) bool {
	if g.kube == nil {
		return false
	}
	g.kube.mu.Lock()
	defer g.kube.mu.Unlock()
	return g.kube.st.Context == c.Contexto && (c.Namespace == "" || g.kube.st.Namespace == c.Namespace)
}

func (g *Game) kubeSnapshot() *KubeState {
	if g.kube == nil {
		return nil
	}
	g.kube.mu.Lock()
	defer g.kube.mu.Unlock()
	s := g.kube.st
	if s.Objetos == nil {
		s.Objetos = []KubeObj{}
	}
	if s.Eventos == nil {
		s.Eventos = []KubeEvent{}
	}
	if s.Trafego == nil {
		s.Trafego = []KubeHop{}
	}
	return &s
}

// imagensApelido: os nomes antigos da imagem das máquinas que as fases ainda
// usam nos manifestos (image: docker.io/sre-journey/node:0.1). A node:0.9 das
// fases é de propósito uma imagem que não existe: essa nunca vira apelido.
func imagensApelido(atual string) []string {
	const antigo = "docker.io/sre-journey/node:0.1"
	if "docker.io/"+atual == antigo {
		return nil
	}
	return []string{antigo}
}
