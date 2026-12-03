package main

import (
	"strings"
	"testing"
)

func TestContextoAtual(t *testing.T) {
	cfg := `apiVersion: v1
contexts:
- name: sj
  context: { cluster: sj-k3s, user: admin, namespace: loja }
- name: outro
  context: { cluster: x, user: y }
current-context: sj
`
	c, ns := contextoAtual([]byte(cfg))
	if c != "sj" || ns != "loja" {
		t.Fatalf("got %q %q", c, ns)
	}
	c, ns = contextoAtual([]byte(strings.Replace(cfg, "current-context: sj", `current-context: ""`, 1)))
	if c != "" || ns != "" {
		t.Fatalf("sem contexto escolhido: got %q %q", c, ns)
	}
}

func TestKubeconfigDoJogadorComecaSemContexto(t *testing.T) {
	var admin kubeconfig
	admin.Clusters = append(admin.Clusters, admin.Clusters...)
	admin.Clusters = make([]struct {
		Name    string `yaml:"name"`
		Cluster struct {
			Server string `yaml:"server"`
			CA     string `yaml:"certificate-authority-data"`
		} `yaml:"cluster"`
	}, 1)
	admin.Users = make([]struct {
		Name string `yaml:"name"`
		User struct {
			Cert string `yaml:"client-certificate-data"`
			Key  string `yaml:"client-key-data"`
		} `yaml:"user"`
	}, 1)
	out := kubeconfigDoJogador(admin, "cluster-1")
	if c, _ := contextoAtual([]byte(out)); c != "" {
		t.Fatalf("o jogador escolhe o contexto, não a engine: %q", c)
	}
	if !strings.Contains(out, "server: https://cluster-1:6443") || !strings.Contains(out, "- name: sj\n") {
		t.Fatal(out)
	}
}

func TestStatusDoPod(t *testing.T) {
	cs := []podCS{{}}
	cs[0].State.Waiting = &struct{ Reason string }{"CrashLoopBackOff"}
	cs[0].RestartCount = 3
	if s, r, n := statusDoPod("Running", false, "n1", cs); s != "CrashLoopBackOff" || r != 0 || n != 3 {
		t.Fatal(s, r, n)
	}
	if s, _, _ := statusDoPod("Pending", false, "", nil); s != "Pending" {
		t.Fatal(s)
	}
	if s, _, _ := statusDoPod("Pending", false, "n1", nil); s != "ContainerCreating" {
		t.Fatal(s)
	}
	ok := []podCS{{Ready: true}}
	ok[0].State.Running = &struct{}{}
	if s, r, _ := statusDoPod("Running", true, "n1", ok); s != "Terminating" || r != 1 {
		t.Fatal(s, r)
	}
}

func TestReKubeConfig(t *testing.T) {
	for _, c := range []string{"kubectl config use-context sj", "kubectl config set-context --current --namespace=loja", "kubens loja"} {
		if !reKubeConfig.MatchString(c) {
			t.Error(c)
		}
	}
	if reKubeConfig.MatchString("kubectl get pods") {
		t.Error("get pods não muda contexto")
	}
}
