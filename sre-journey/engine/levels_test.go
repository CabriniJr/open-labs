package main

import (
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"testing/fstest"
)

// As fases embutidas precisam carregar, e o roteiro do mentor precisa apontar
// para objetivos que existem.
func TestEmbeddedLevelsLoad(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if len(l.Mentor.Intro) == 0 {
			t.Errorf("%s: mentor sem intro", l.ID)
		}
	}
}

func TestMentorUnknownObjective(t *testing.T) {
	y := `id: x
nos: [{ nome: n1 }]
objetivos: [{ id: a, texto: t, check: { tipo: porta, no: n1, porta: 1 } }]
mentor: { objetivos: { b: oi } }
`
	_, err := LoadLevels(fstest.MapFS{"x.yaml": {Data: []byte(y)}})
	if err == nil || !strings.Contains(err.Error(), `"b"`) {
		t.Fatalf("esperava erro do objetivo b, veio %v", err)
	}
}

func mustSub(t *testing.T) fs.FS {
	sub, err := fs.Sub(levelsFS, "niveis")
	if err != nil {
		t.Fatal(err)
	}
	return sub
}

func TestColetavelSemeiaArquivo(t *testing.T) {
	l := &Level{ID: "x", Nos: []LevelNode{{Nome: "n1"}},
		Objetivos:  []Objective{{ID: "o", Check: Check{Tipo: "porta", No: "n1"}}},
		Coletaveis: []Coletavel{{ID: "caneca-tux", No: "n1", Caminho: ".cofre/.caneca", Conteudo: "oi"}}}
	if err := l.validate(); err != nil {
		t.Fatal(err)
	}
	if l.Arquivos["n1"][".cofre/.caneca"] != "oi" {
		t.Fatalf("arquivo não semeado: %v", l.Arquivos)
	}
	l.Coletaveis[0].No = "fantasma"
	if err := l.validate(); err == nil {
		t.Fatal("coletável em nó inexistente passou")
	}
}

// Toda fase embutida tem o seu capítulo no Livro: nada de fase que pede o que
// ninguém ensinou.
func TestTodaFaseTemCapitulo(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if len(l.Manual) < 2 {
			t.Errorf("%s: o capítulo do Livro precisa de pelo menos 2 páginas, tem %d", l.ID, len(l.Manual))
		}
		for i, p := range l.Manual {
			if p.Titulo == "" || p.Texto == "" {
				t.Errorf("%s: página %d sem título ou texto", l.ID, i+1)
			}
			for _, s := range p.Snippets {
				if s.Cmd == "" {
					t.Errorf("%s: página %q tem snippet sem comando", l.ID, p.Titulo)
				}
				if s.No != "" && !temNo(l, s.No) {
					t.Errorf("%s: snippet %q aponta para a máquina %q, que a fase não tem", l.ID, s.Cmd, s.No)
				}
			}
		}
	}
}

func temNo(l *Level, nome string) bool {
	for _, n := range l.Nos {
		if n.Nome == nome {
			return true
		}
	}
	return false
}

func TestProcessoSubiuEMorreu(t *testing.T) {
	ps := []Proc{{PID: 1, Name: "bash", Args: "bash"}, {PID: 9, Name: "sleep", Args: "sleep 300"}}
	if !temProcesso(ps, `^sleep\b`) {
		t.Fatal("o sleep está rodando")
	}
	if temProcesso(ps[:1], `^sleep\b`) {
		t.Fatal("sem o sleep, não pode achar")
	}
}

func TestArmadilhaPrecisaDeGatilhoEFala(t *testing.T) {
	y := `id: x
nos: [{ nome: a, ip: 10.77.0.11 }]
objetivos: [{ id: o, texto: t, check: { tipo: historico, no: a, regex: x } }]
mentor:
  armadilhas:
    - { fala: [oi] }
`
	if _, err := LoadLevels(fstest.MapFS{"x.yaml": {Data: []byte(y)}}); err == nil {
		t.Fatal("armadilha sem cmd nem saida tinha que falhar")
	}
}

func TestTodaFaseTemCola(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if len(l.Cola) < 3 {
			t.Errorf("%s: a cola precisa de pelo menos 3 linhas", l.ID)
		}
		for _, c := range l.Cola {
			if c.Cmd == "" || c.Faz == "" {
				t.Errorf("%s: linha da cola sem cmd ou faz", l.ID)
			}
		}
	}
}

func TestColaSoComPontosEFaseFeita(t *testing.T) {
	dir := t.TempDir()
	l := &Level{ID: "a", Cola: []ItemCola{{Cmd: "ls", Faz: "lista"}}}
	l2 := &Level{ID: "b", Cola: []ItemCola{{Cmd: "pwd", Faz: "onde"}}}
	g := &Game{levels: []*Level{l, l2}, progress: map[string]int{}, progPath: filepath.Join(dir, "progresso.json")}
	g.carregarColas()
	if g.ComprarCola("a") == nil {
		t.Fatal("fase não concluída: não pode comprar")
	}
	g.progress["a"] = 3
	if err := g.ComprarCola("a"); err != nil {
		t.Fatal(err)
	}
	if g.ComprarCola("a") == nil {
		t.Fatal("comprou duas vezes")
	}
	g.progress["b"] = 0
	c := g.ColasDoJogador()
	if c.Pontos != 3 || c.Gastos != 2 || len(c.Tem["a"]) != 1 || len(c.AVenda) != 0 {
		t.Fatalf("saldo errado: %+v", c)
	}
	g.progress["b"] = 1 // 4 pontos, 2 gastos: dá
	if err := g.ComprarCola("b"); err != nil {
		t.Fatal(err)
	}
	g2 := &Game{levels: g.levels, progress: g.progress, progPath: g.progPath}
	g2.carregarColas()
	if len(g2.ColasDoJogador().Tem) != 2 {
		t.Fatal("não gravou em colas.json")
	}
}

func TestUsuariosSaoSaves(t *testing.T) {
	raiz := t.TempDir()
	// o save solto de antes dos usuários
	_ = os.WriteFile(filepath.Join(raiz, "progresso.json"), []byte(`{"a":3,"b":1}`), 0o644)
	g := &Game{levels: []*Level{{ID: "a"}, {ID: "b"}}, progress: map[string]int{}, raiz: raiz, progPath: filepath.Join(raiz, "progresso.json"), hub: &Hub{dirty: make(chan struct{}, 1)}}
	us := g.Usuarios()
	if len(us) != 1 || us[0].ID != "jogador" || us[0].Estrelas != 4 || us[0].Fases != 2 {
		t.Fatalf("migração: %+v", us)
	}
	p, err := g.CriarUsuario("  João da Silva ", "🐧")
	if err != nil || p.ID != "joao-da-silva" {
		t.Fatalf("criar: %+v %v", p, err)
	}
	if _, err := g.CriarUsuario("joão da silva", "🐧"); err == nil {
		t.Fatal("nome repetido tinha que falhar")
	}
	if err := g.Entrar("joao-da-silva"); err != nil {
		t.Fatal(err)
	}
	if len(g.progress) != 0 || g.usuario != "joao-da-silva" {
		t.Fatal("o save novo começa vazio")
	}
	if err := g.Entrar("jogador"); err != nil || g.progress["a"] != 3 {
		t.Fatalf("voltar ao Jogador: %v %v", err, g.progress)
	}
	if g.Entrar("../etc") == nil {
		t.Fatal("id com barra tinha que falhar")
	}
}

// O comando que o Livro ensina tem que valer na fase: cada snippet do capítulo
// que bate com o tema de um objetivo de histórico (o mesmo programa e
// subcomando) precisa passar na regex desse objetivo.
func TestOLivroEnsinaOQueAFasePede(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	casos := map[string][]string{ // fase → comandos do Livro que precisam fechar objetivo
		"k8s-05-quando-cai":    {"kubectl describe pod -l app=api", "kubectl logs deploy/site", "kubectl get pods"},
		"k8s-04-service":       {"kubectl get pods --show-labels", "kubectl get service,endpoints web", "curl -s localhost:8080 | head -3"},
		"k8s-03-deployment":    {"kubectl get deploy,rs,pods", "kubectl delete pod web-6d8f9c7b5-x2kqp"},
		"linux-processos":      {"ps aux", "jobs"},
		"linux-rede":           {"ip a", "ping -c 2 node-2", "getent hosts node-2"},
		"linux-arquivos":       {"cat /etc/os-release"},
		"linux-01-ola-maquina": {"hostname", "whoami", "pwd", "ls --help"},
	}
	for _, l := range ls {
		for _, cmd := range casos[l.ID] {
			ok := false
			for _, o := range l.Objetivos {
				if o.Check.Tipo == "historico" && regexp.MustCompile(o.Check.Regex).MatchString(cmd) {
					ok = true
				}
			}
			if !ok {
				t.Errorf("%s: o Livro ensina %q e nenhum objetivo aceita", l.ID, cmd)
			}
		}
	}
}

func TestTodaPaginaDizOQueAnotar(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		for _, p := range l.Manual {
			if len(p.Anotar) < 2 {
				t.Errorf("%s / %s: a página precisa dizer o que anotar (≥ 2 itens)", l.ID, p.Titulo)
			}
		}
	}
}
