package main

import (
	"strings"
	"testing"
	"time"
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

func TestLerAcesso(t *testing.T) {
	log := "2026-12-03T20:00:01.100000000Z 10.42.0.9 - - [03/Dec/2026 20:00:01] \"GET /produtos HTTP/1.1\" 200 - 14ms\n" +
		"2026-12-03T20:00:01.200000000Z servindo na porta 80\n" +
		"2026-12-03T20:00:02.000000000Z 10.42.0.7 - - [03/Dec/2026 20:00:02] \"GET / HTTP/1.1\" 502 -\n"
	desde, _ := time.Parse(time.RFC3339, "2026-12-03T20:00:01Z")
	hops, ultimo := lerAcesso(log, desde)
	if len(hops) != 2 || hops[0].DeIP != "10.42.0.9" || hops[0].Ms != 14 || hops[0].Caminho != "/produtos" || hops[1].Status != 502 {
		t.Fatalf("%+v", hops)
	}
	if again, _ := lerAcesso(log, ultimo); len(again) != 0 {
		t.Fatalf("leu de novo: %+v", again)
	}
}

func TestDoDeployment(t *testing.T) {
	for _, c := range []struct {
		pod, dep string
		ok       bool
	}{
		{"web-7944bd8dd6-s8qx2", "web", true},
		{"web-api-7944bd8dd6-s8qx2", "web", false},
		{"web-api-7944bd8dd6-s8qx2", "web-api", true},
		{"loja-1", "", true},
	} {
		if doDeployment(c.pod, c.dep) != c.ok {
			t.Errorf("%s / %s", c.pod, c.dep)
		}
	}
}

func TestImagensApelido(t *testing.T) {
	if a := imagensApelido("sre-journey/node:0.3"); len(a) != 1 || a[0] != "docker.io/sre-journey/node:0.1" {
		t.Fatalf("a imagem atual tem que responder pelo nome que as fases usam: %v", a)
	}
	if a := imagensApelido("sre-journey/node:0.1"); len(a) != 0 {
		t.Fatalf("sem apelido para ela mesma: %v", a)
	}
}
