package main

// Prova do kubelet do celular contra um k3s de verdade, no PC: o k3s roda no
// Docker com a rede do host (o apiserver alcança o kubelet em 127.0.0.1:10250)
// e os Pods rodam como sh, sem proot.
//
//	SJ_K3S=1 go test -run TestKubeletContraK3s -v .

import (
	"context"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"gopkg.in/yaml.v3"
	appsv1 "k8s.io/api/apps/v1"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

type imagensDeTeste struct{ dir string }

func (i imagensDeTeste) Pasta(ctx context.Context, ref string) (string, error) {
	if strings.Contains(ref, "0.9") {
		return "", errNaoAchou(ref)
	}
	return i.dir, nil
}

func TestKubeletContraK3s(t *testing.T) {
	if os.Getenv("SJ_K3S") == "" {
		t.Skip("SJ_K3S=1 para subir um k3s no Docker")
	}
	sh := func(args ...string) string {
		out, err := exec.Command(args[0], args[1:]...).CombinedOutput()
		if err != nil {
			t.Fatalf("%v: %v\n%s", args, err, out)
		}
		return string(out)
	}
	exec.Command("docker", "rm", "-f", "sj-teste-k3s").Run()
	sh("docker", "run", "-d", "--name", "sj-teste-k3s", "--privileged", "--network", "host", k3sImage,
		"server", "--disable-agent", "--disable=traefik,servicelb,metrics-server,local-storage",
		"--node-ip=127.0.0.1", "--https-listen-port=16443", "--egress-selector-mode=disabled", "--write-kubeconfig-mode=644")
	defer exec.Command("docker", "rm", "-f", "sj-teste-k3s").Run()

	var raw string
	for i := 0; i < 90; i++ {
		out, _ := exec.Command("docker", "exec", "sj-teste-k3s", "cat", "/etc/rancher/k3s/k3s.yaml").Output()
		if strings.Contains(string(out), "client-key-data") {
			raw = string(out)
			break
		}
		time.Sleep(time.Second)
	}
	if raw == "" {
		t.Fatal("k3s não subiu")
	}
	var cfg kubeconfig
	if err := yaml.Unmarshal([]byte(raw), &cfg); err != nil {
		t.Fatal(err)
	}
	tlsDir := t.TempDir()
	sh("docker", "cp", "sj-teste-k3s:/var/lib/rancher/k3s/server/tls/server-ca.crt", tlsDir)
	sh("docker", "cp", "sj-teste-k3s:/var/lib/rancher/k3s/server/tls/server-ca.key", tlsDir)
	cert, chave, err := certDoKubelet(tlsDir)
	if err != nil {
		t.Fatal(err)
	}
	cli, err := clientsetDe(cfg, "https://127.0.0.1:16443")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	rt := NovoRuntime(t.TempDir(), lancadorDeTeste)
	rt.backoffBase = time.Second
	img := imagensDeTeste{t.TempDir()}
	os.WriteFile(filepath.Join(img.dir, arquivoConfig), []byte(`{"config":{"Cmd":["sh","-c","echo sem-command"]}}`), 0o644)
	if err := ligarKubelet(ctx, cli, rt, img, cert, chave); err != nil {
		t.Fatal(err)
	}

	for i := 0; i < 60; i++ {
		if _, err := cli.CoreV1().ServiceAccounts("default").Get(ctx, "default", metav1.GetOptions{}); err == nil {
			break
		}
		time.Sleep(time.Second)
	}
	um := int32(1)
	dep := func(nome, imagem string, cmd []string) *appsv1.Deployment {
		return &appsv1.Deployment{ObjectMeta: metav1.ObjectMeta{Name: nome},
			Spec: appsv1.DeploymentSpec{Replicas: &um, Selector: &metav1.LabelSelector{MatchLabels: map[string]string{"app": nome}},
				Template: corev1.PodTemplateSpec{ObjectMeta: metav1.ObjectMeta{Labels: map[string]string{"app": nome}},
					Spec: corev1.PodSpec{Containers: []corev1.Container{{Name: nome, Image: imagem, Command: cmd}}}}}}
	}
	for _, d := range []*appsv1.Deployment{
		dep("web", "docker.io/sre-journey/node:0.1", []string{"sh", "-c", "echo oi do pod; sleep 300"}),
		dep("api", "docker.io/sre-journey/node:0.9", []string{"sleep", "300"}),
		dep("cai", "docker.io/sre-journey/node:0.1", []string{"sh", "-c", "echo vou cair; exit 1"}),
	} {
		if _, err := cli.AppsV1().Deployments("default").Create(ctx, d, metav1.CreateOptions{}); err != nil {
			t.Fatal(err)
		}
	}
	estado := func(app string) (corev1.Pod, bool) {
		l, err := cli.CoreV1().Pods("default").List(ctx, metav1.ListOptions{LabelSelector: "app=" + app})
		if err != nil || len(l.Items) == 0 {
			return corev1.Pod{}, false
		}
		return l.Items[0], true
	}
	razao := func(p corev1.Pod) string {
		if len(p.Status.ContainerStatuses) == 0 {
			return string(p.Status.Phase)
		}
		s := p.Status.ContainerStatuses[0].State
		if s.Waiting != nil {
			return s.Waiting.Reason
		}
		if s.Running != nil {
			return "Running"
		}
		return string(p.Status.Phase)
	}
	esperarRazao := func(app, quer string) corev1.Pod {
		t.Helper()
		ultimo := ""
		for i := 0; i < 60; i++ {
			if p, ok := estado(app); ok {
				if ultimo = razao(p); ultimo == quer {
					return p
				}
			}
			time.Sleep(time.Second)
		}
		t.Fatalf("%s: esperava %s, ficou em %q", app, quer, ultimo)
		return corev1.Pod{}
	}
	web := esperarRazao("web", "Running")
	esperarRazao("api", "ErrImagePull")
	esperarRazao("cai", "CrashLoopBackOff")

	// kubectl logs: apiserver → kubelet (127.0.0.1:10250, cert da CA do k3s)
	r, err := cli.CoreV1().Pods("default").GetLogs(web.Name, &corev1.PodLogOptions{}).Stream(ctx)
	if err != nil {
		t.Fatalf("logs pela API: %v", err)
	}
	b, _ := io.ReadAll(r)
	r.Close()
	if !strings.Contains(string(b), "oi do pod") {
		t.Errorf("logs = %q", b)
	}

	// apagar o Pod: o processo morre e o Deployment põe outro no lugar
	if err := cli.CoreV1().Pods("default").Delete(ctx, web.Name, metav1.DeleteOptions{}); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 60; i++ {
		if p, ok := estado("web"); ok && p.Name != web.Name && razao(p) == "Running" {
			if rt.Estado("default/"+web.Name).Existe {
				t.Error("o processo do Pod apagado continua no runtime")
			}
			return
		}
		time.Sleep(time.Second)
	}
	t.Fatal("o Deployment não repôs o Pod apagado")
}
