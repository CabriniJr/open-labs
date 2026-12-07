package main

import "testing"

func TestSessaoSSH(t *testing.T) {
	casos := map[string]bool{
		"sshd: root@pts/0":                  true,
		"sshd: aluno@notty":                 true,
		"sshd: root [priv]":                 false, // ainda autenticando
		"sshd: /usr/sbin/sshd [listener] 0": false,
		"/usr/sbin/sshd":                    false,
		"ssh node-2":                        false,
	}
	for args, quer := range casos {
		if got := temSessaoSSH([]Proc{{Args: args}}); got != quer {
			t.Errorf("%q: sessão = %v, queria %v", args, got, quer)
		}
	}
}

func TestSSHTrancadas(t *testing.T) {
	l := &Level{Nos: []LevelNode{{Nome: "cluster-1", Tipo: "k3s"}, {Nome: "coletor"}, {Nome: "loja"}, {Nome: "prod", Tipo: "prod"}}}
	p, tr := sshTrancadas(l)
	if p != "coletor" || len(tr) != 1 || tr[0] != "loja" {
		t.Fatalf("primeira=%q trancadas=%v: queria coletor e [loja] (k3s e prod não têm sshd)", p, tr)
	}
	if _, tr := sshTrancadas(&Level{Nos: []LevelNode{{Nome: "node-1"}}}); len(tr) != 0 {
		t.Fatalf("uma máquina só não tranca nada: %v", tr)
	}
}

// A primeira entrada fica guardada por usuário, e só a primeira vale.
func TestSSHEntrouGuarda(t *testing.T) {
	g := &Game{progPath: t.TempDir() + "/progresso.json", status: "idle"}
	g.hub = NewHub(g)
	g.carregarSSH()
	n := &node{spec: NodeSpec{Name: "node-2"}, ssh: true}
	if !g.trancada(n) {
		t.Fatal("antes do ssh o node-2 tinha que estar trancado")
	}
	g.sshEntrou("node-2")
	if g.trancada(n) {
		t.Fatal("depois do ssh a aba tinha que abrir")
	}
	g2 := &Game{progPath: g.progPath}
	g2.carregarSSH()
	if g2.trancada(n) {
		t.Fatal("a entrada não ficou guardada no ssh.json")
	}
}
