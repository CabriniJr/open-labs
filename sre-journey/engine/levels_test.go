package main

import (
	"encoding/json"
	"fmt"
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
		"prod-01-logs": {"kubectl logs deploy/nginx --tail=3", "kubectl -n loja logs deploy/nginx --tail=10",
			"kubectl logs -l app=nginx --since=1m --tail=-1 | wc -l", "kubectl -n loja logs --since=5m -l app=nginx",
			"kubectl logs -l app=nginx --since=1m --tail=-1 | grep -c ' 404 '", "timeout 5 kubectl logs -f -l app=nginx --tail=0 | grep ' 404 '"},
		"prod-02-gitops": {"kubectl -n argocd get applications", "kubectl -n gitea port-forward svc/gitea 3000:3000 &", "git diff",
			"kubectl -n loja scale deploy/nginx --replicas=5",
			"kubectl -n loja get events --field-selector involvedObject.kind=Deployment,involvedObject.name=nginx --sort-by=.lastTimestamp | tail -4"},
		"prod-03-black-friday": {"kubectl -n loja logs -l app=nginx --since=1m --tail=-1 | grep ' 504 ' | tail -2", "git show --stat HEAD", "git show HEAD"},
		"k8s-05-quando-cai":         {"kubectl describe pod -l app=api", "kubectl logs deploy/site", "kubectl get pods"},
		"k8s-04-service":            {"kubectl get pods --show-labels", "kubectl get service,endpoints web", "curl -s localhost:8080 | head -3"},
		"k8s-03-deployment":         {"kubectl get deploy,rs,pods", "kubectl delete pod web-6d8f9c7b5-x2kqp"},
		"linux-processos":           {"ps aux", "jobs", "ps -ef", "ps -A", "ps aux | grep sleep", "sudo ps aux"},
		"linux-rede":                {"ip a", "ping -c 2 node-2", "getent hosts node-2"},
		"linux-arquivos":            {"cat /etc/os-release", "ls -a", "ls -la ~", "ls -A", "cd projetos && cat notas.txt", "cd projetos; less notas.txt"},
		"tour-go-3-rotas":           {"curl localhost:8080/saude", "curl -i localhost:8080/nada", "curl 'localhost:8080/ola?nome=Ana'"},
		"linux-nano":                {"nano loja.conf", "cat loja.conf", "nano ./loja.conf", "nano -l loja.conf"},
		"linux-01-ola-maquina":      {"hostname", "whoami", "pwd", "ls --help"},
		"linux-texto":               {"awk '$9 == 500' logs/acesso.log", "wc -l logs/acesso.log", "grep -c '\" 500 ' logs/acesso.log", "grep '\" 500 ' logs/acesso.log | wc -l"},
		"linux-permissoes":          {"id", `su deploy -c "cat /root/segredo.env"`, "sudo -u deploy cat /root/segredo.env", "su - deploy"},
		"linux-ambiente":            {"env", "echo $PATH", "which python3", "export LOJA_NOME=Cooperativa", "LOJA_NOME=Cooperativa; export LOJA_NOME"},
		"linux-recursos":            {"free -m", "ps aux --sort=-%cpu | head -3", "df -h /", "du -sh dados/*"},
		"linux-container":           {"cat /proc/1/cmdline | tr '\\0' ' '", "lsns", "cat /sys/fs/cgroup/memory.max"},
		"linux-quando-cai":          {"tail -4 loja/loja.log", "ss -ltnp"},
		"tour-go-1-programa":        {"cd ~/tour && go run ola.go", "go run ola.go", "./ola", "~/tour/ola", "go build ola.go && ./ola"},
		"tour-go-2-servidor":        {"go run relogio.go", "go build -o relogio relogio.go && ./relogio > relogio.log &", "jobs", "curl -i localhost:8080", "go doc net/http.HandleFunc", "./web", "nohup ~/tour/relogio > relogio.log &", "~/tour/web"},
		"linux-02-primeiro-servico": {"go doc net/http.ListenAndServe", "go doc net/http", "go doc http.ListenAndServe", "ss -ltnp"},
	}
	for _, l := range ls {
		for _, cmd := range casos[l.ID] {
			ok := false
			for _, o := range l.Objetivos {
				if o.Check.Tipo == "historico" && historicoConfere(cmd, o.Check.Regex) {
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

// As respostas da fase de texto (erros.txt e culpado.txt) têm que bater com o
// log que a fase entrega: se alguém mexer no log, o teste avisa.
func TestRespostasDoLogDeAcesso(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if l.ID != "linux-texto" {
			continue
		}
		log := l.Arquivos["node-1"]["logs/acesso.log"]
		erros, por := 0, map[string]int{}
		for _, ln := range strings.Split(strings.TrimSpace(log), "\n") {
			if strings.Contains(ln, `" 500 `) {
				erros++
				por[strings.Fields(ln)[0]]++
			}
		}
		top, n := "", 0
		for ip, c := range por {
			if c > n {
				top, n = ip, c
			}
		}
		for _, o := range l.Objetivos {
			re := regexp.MustCompile(o.Check.Regex)
			switch o.ID {
			case "erros":
				if !re.MatchString(fmt.Sprint(erros)) {
					t.Errorf("erros.txt: o log tem %d linhas com 500 e a regex é %s", erros, o.Check.Regex)
				}
			case "culpado":
				if !re.MatchString(top) {
					t.Errorf("culpado.txt: o IP com mais 500 é %s e a regex é %s", top, o.Check.Regex)
				}
			}
		}
		if strings.Count(log, "500") == erros {
			t.Error("o log precisa da pegadinha: 500 também no tamanho da resposta")
		}
		return
	}
	t.Fatal("fase linux-texto não encontrada")
}

func TestPreparoEModoValidados(t *testing.T) {
	base := func() *Level {
		return &Level{ID: "x", Nos: []LevelNode{{Nome: "node-1"}}, Objetivos: []Objective{{ID: "a", Check: Check{Tipo: "arquivo", No: "node-1", Caminho: "a"}}}}
	}
	l := base()
	l.Preparo = map[string][]string{"node-9": {"true"}}
	if l.validate() == nil {
		t.Error("preparo num nó que não existe deveria falhar")
	}
	l = base()
	l.Objetivos[0].Check.Modo = "rw-"
	if l.validate() == nil {
		t.Error("modo que não é octal deveria falhar")
	}
	l = base()
	l.Objetivos[0].Check.Modo = "600"
	if err := l.validate(); err != nil {
		t.Errorf("modo 600 deveria valer: %v", err)
	}
}

// Fase nova entrando no meio da campanha não tranca o que o jogador já fez.
func TestFaseFeitaContinuaAberta(t *testing.T) {
	g := &Game{levels: []*Level{{ID: "a"}, {ID: "nova"}, {ID: "b"}, {ID: "c"}}, progress: map[string]int{"a": 3, "b": 2}}
	ab := map[string]bool{}
	for _, li := range g.Levels() {
		ab[li.ID] = li.Unlocked
	}
	if !ab["nova"] || !ab["b"] || !ab["c"] {
		t.Errorf("destravadas: %v (nova, b e c deveriam estar abertas)", ab)
	}
}

// O tutorial anda em ordem; desafio só depois do tutorial e do emprego.
func TestTutorialDepoisEntrevistaDepoisDesafios(t *testing.T) {
	lv := []*Level{{ID: "t1", Tutorial: 1}, {ID: "d1"}, {ID: "t2", Tutorial: 2}, {ID: "d2"}}
	tr := destravas(lv, map[string]int{}, 0, false)
	if tr[0] != "" || tr[2] != TravaAnterior || tr[1] != TravaTutorial {
		t.Fatalf("começo: %v", tr)
	}
	tr = destravas(lv, map[string]int{"t1": 1, "t2": 3}, 0, false)
	if tr[1] != TravaEntrevista || tr[3] != TravaEntrevista {
		t.Fatalf("tutorial feito, desempregado: %v", tr)
	}
	tr = destravas(lv, map[string]int{"t1": 1, "t2": 3}, 1, false)
	if tr[1] != "" || tr[3] != TravaAnterior {
		t.Fatalf("empregado: %v", tr)
	}
	if tr = destravas(lv, map[string]int{}, 0, true); tr[3] != "" {
		t.Fatalf("tudo liberado: %v", tr)
	}
}

// As fases do tutorial são oito (a garagem: desde 2026-12-08 o Kubernetes é
// do Júnior), numeradas 1..8 sem buraco. A parte 1
// (terminal: olá, arquivos, nano, processos) é jogada só no terminal; os dois
// três tours por Go entram antes do primeiro servidor, para a curva não dar salto.
func TestTutorialTemDezFases(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	vistos := map[int]string{}
	for _, l := range ls {
		if l.Tutorial > 0 {
			if o, ok := vistos[l.Tutorial]; ok {
				t.Errorf("tutorial %d repetido: %s e %s", l.Tutorial, o, l.ID)
			}
			vistos[l.Tutorial] = l.ID
		} else {
			if l.Pedido == nil {
				t.Errorf("%s é desafio e não tem pedido (quem pede e por quê)", l.ID)
			}
			if projetoPorID(l.Projeto) == nil && l.Certificacao == "" { // certificação é fora do tycoon
				t.Errorf("%s é desafio e o projeto %q não existe em projetos.yaml", l.ID, l.Projeto)
			}
		}
	}
	for i := 1; i <= 8; i++ {
		if vistos[i] == "" {
			t.Errorf("falta a fase %d do tutorial", i)
		}
	}
	if vistos[9] != "" {
		t.Errorf("tutorial com mais de oito fases: %s", vistos[9])
	}
}

// A parte 1 do tutorial é só terminal (o Workspace vem depois), e nenhuma fase
// dela pode mandar usar o editor, o viewport ou o rack, que não estão na tela.
func TestParteUmSoTerminal(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	proibido := regexp.MustCompile(`(?i)\bno editor\b|editor à esquerda|Ctrl\+S|workspace|viewport|\brack\b|\bLED\b|no 3D`)
	for _, l := range ls {
		parte1 := l.Tutorial >= 1 && l.Tutorial <= 4
		if parte1 != (l.Interface == "terminal") {
			t.Errorf("%s: tutorial %d com interface %q (parte 1 = 1..4 só terminal)", l.ID, l.Tutorial, l.Interface)
		}
		if !parte1 {
			continue
		}
		b, _ := json.Marshal(struct {
			O any
			M any
			D any
		}{l.Objetivos, l.Mentor, l.Dicas})
		if m := proibido.Find(b); m != nil {
			t.Errorf("%s (só terminal) fala de %q nos objetivos, no mentor ou nas dicas", l.ID, m)
		}
	}
}

// Projeto de cargo acima tranca; cada projeto anda sozinho, em ordem.
func TestProjetosPorCargo(t *testing.T) {
	lv := []*Level{{ID: "a1", Projeto: "plantao-coop"}, {ID: "r1", Projeto: "deploy-de-sexta"}, {ID: "a2", Projeto: "plantao-coop"}, {ID: "k1", Projeto: "loja-no-cluster"}}
	tr := destravas(lv, map[string]int{}, 1, false)
	// loja-no-cluster (Kubernetes) é do Júnior desde a escada de 2026-12-08
	if tr[0] != "" || tr[1] != TravaCargo || tr[2] != TravaAnterior || tr[3] != TravaCargo {
		t.Fatalf("estagiário: %v", tr)
	}
	tr = destravas(lv, map[string]int{"a1": 2}, cargoDoNome("Júnior I"), false)
	if tr[1] != "" || tr[2] != "" {
		t.Fatalf("júnior I: %v", tr)
	}
}

func TestCatalogoDeProjetos(t *testing.T) {
	if len(Projetos) == 0 {
		t.Fatal("sem projetos")
	}
	if _, err := lerProjetos([]byte("- {id: x, titulo: X, case: c, area: release, nivel: Rei}")); err == nil {
		t.Error("nivel que não é cargo deveria falhar")
	}
	for _, id := range []string{"deploy-de-sexta", "o-cofre", "dez-minutos"} {
		if projetoPorID(id) == nil {
			t.Errorf("falta o projeto %s (release, segurança, devex)", id)
		}
	}
}

// Quem usa um componente vem depois de quem produz (senão nunca é o seu).
func TestKitUsaDepoisDeProduzir(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	visto := map[string]bool{}
	for _, l := range ls {
		for _, id := range l.Usa {
			if !visto[id] {
				t.Errorf("%s usa %q, que nenhuma fase anterior produz", l.ID, id)
			}
		}
		if l.Produz != nil {
			visto[l.Produz.ID] = true
		}
	}
}

// A sua versão do componente entra por cima da que a fase traria.
func TestArquivosComKit(t *testing.T) {
	dir := t.TempDir()
	g := &Game{progPath: dir + "/progresso.json"}
	l := &Level{ID: "x", Nos: []LevelNode{{Nome: "node-1"}}, Usa: []string{"srv"},
		Arquivos: map[string]map[string]string{"node-1": {"site/main.go": "da fase", "outro": "fica"}}}
	if got := g.arquivosDo(l, "node-1")["site/main.go"]; got != "da fase" {
		t.Fatalf("sem kit: %q", got)
	}
	_ = os.MkdirAll(g.kitDir(), 0o755)
	b, _ := json.Marshal(ItemDoKit{Componente: Componente{ID: "srv", No: "node-9", Caminho: "site"}, Arquivos: map[string]string{"site/main.go": "o seu"}})
	_ = os.WriteFile(g.kitDir()+"/srv.json", b, 0o644)
	a := g.arquivosDo(l, "node-1")
	if a["site/main.go"] != "o seu" || a["outro"] != "fica" {
		t.Fatalf("com kit: %v", a)
	}
}

// A corrente de peças: um projeto só reusa o que uma fase ou um projeto
// anterior deixou no kit (como montar com blocos que você já construiu).
func TestProjetosReusamPecasQueExistem(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	existe := map[string]bool{}
	for _, l := range ls {
		if l.Produz != nil {
			existe[l.Produz.Titulo] = true
		}
	}
	for _, p := range Projetos {
		for _, u := range p.Usa {
			if !existe[u] {
				t.Errorf("projeto %s usa %q, que nada antes dele deixa no kit", p.ID, u)
			}
		}
		for _, x := range p.Pecas {
			existe[x] = true
		}
	}
}

// TestFaseAlinhadaComASkill: o que a skill sre-journey-fase manda, conferido
// em toda fase. Cada página ensina o conceito E mostra (snippets que o
// jogador cola ou a demo na tela do Marcão); toda demonstração tem legenda
// (nota) e saída; o capítulo fecha ligando o conceito à plataforma; os erros
// previsíveis têm armadilha; fase com duas máquinas comuns abre na lente Rede.
func TestFaseAlinhadaComASkill(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		for i, p := range l.Manual {
			if len(p.Snippets)+len(p.Demo) == 0 {
				t.Errorf("%s: a página %q não tem demonstração (snippets ou demo)", l.ID, p.Titulo)
			}
			for _, s := range append(append([]Snippet{}, p.Snippets...), p.Demo...) {
				if strings.TrimSpace(s.Nota) == "" {
					t.Errorf("%s: página %q, %q sem nota (é a legenda do Marcão na demonstração)", l.ID, p.Titulo, s.Cmd)
				}
			}
			for _, s := range p.Demo {
				if strings.TrimSpace(s.Saida) == "" {
					t.Errorf("%s: página %q, demo %q sem saída", l.ID, p.Titulo, s.Cmd)
				}
			}
			if i == len(l.Manual)-1 {
				quer := "Na nuvem"
				if l.Ato > 0 {
					quer = "Em produção"
				}
				if p.Titulo != quer {
					t.Errorf("%s: a última página é %q; no ato %d ela se chama %q", l.ID, p.Titulo, l.Ato, quer)
				}
			}
		}
		if n := len(l.Mentor.Armadilhas); n < 2 {
			t.Errorf("%s: %d armadilha(s); escreva pelo menos 2 erros previsíveis do conceito", l.ID, n)
		}
		comuns := 0
		for _, n := range l.Nos {
			if !n.k3s() {
				comuns++
			}
		}
		if comuns >= 2 && !l.temCluster() && l.Viewport != "rede" {
			t.Errorf("%s: duas máquinas conversando abrem na lente rede (viewport: rede)", l.ID)
		}
	}
}

// Links da doc oficial só https; figura tem que existir em web/public/figuras.
func TestLinksEFigurasDoLivro(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		for _, p := range l.Manual {
			for _, k := range p.Links {
				if !linkSeguro(k.URL) || k.Titulo == "" {
					t.Errorf("%s / %s: link inválido %q", l.ID, p.Titulo, k.URL)
				}
			}
			if p.Figura != "" {
				if _, err := os.Stat("../web/public/figuras/" + p.Figura + ".svg"); err != nil {
					t.Errorf("%s / %s: figura %s não existe", l.ID, p.Titulo, p.Figura)
				}
				if p.Legenda == "" {
					t.Errorf("%s / %s: figura sem legenda", l.ID, p.Titulo)
				}
			}
		}
	}
}

func TestLinkSeguro(t *testing.T) {
	for s, ok := range map[string]bool{"https://prometheus.io/docs/": true, "http://x.io": false, "file:///etc/passwd": false, "javascript:alert(1)": false, "https://": false, "https://a@b.io": false} {
		if linkSeguro(s) != ok {
			t.Errorf("%s: esperava %v", s, ok)
		}
	}
}

// Cada trecho de um destaque tem que estar na linha, na ordem listada.
func TestDestaquesBatemComALinha(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		for _, p := range l.Manual {
			for _, d := range p.Destaques {
				resto := d.Linha
				for _, pt := range d.Partes {
					i := strings.Index(resto, pt.Trecho)
					if pt.Trecho == "" || pt.Nota == "" || i < 0 {
						t.Errorf("%s / %s: trecho %q fora de ordem ou ausente em %q", l.ID, p.Titulo, pt.Trecho, d.Linha)
						break
					}
					resto = resto[i+len(pt.Trecho):]
				}
			}
		}
	}
}

// Save de antes dos tours: o tutorial antigo feito continua valendo, e as
// fases novas do tutorial ficam abertas (não trancam a campanha).
func TestSaveAntigoContinuaComTutorialFeito(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	prog := map[string]int{}
	for _, id := range tutorialAntigo {
		prog[id] = 3
	}
	if !tutorialCompleto(ls, prog) {
		t.Fatal("tutorial antigo feito tem que contar como feito")
	}
	tv := destravasNa(ls, prog, 1, false, "")
	for i, l := range ls {
		if l.ID == "tour-go-1-programa" && tv[i] != "" {
			t.Errorf("fase nova do tutorial trancada num save antigo: %q", tv[i])
		}
		if l.ID == "linux-texto" && tv[i] == TravaTutorial {
			t.Errorf("campanha trancou pelo tutorial num save antigo")
		}
	}
	delete(prog, "k8s-04-service")
	if tutorialCompleto(ls, prog) {
		t.Fatal("tutorial pela metade não conta")
	}
}

func TestEtiquetaInexistenteNaoCarrega(t *testing.T) {
	y := `id: x
capitulo: garagem
ensina: [nao-existe]
nos: [{ nome: n1 }]
objetivos: [{ id: a, texto: t, check: { tipo: porta, no: n1, porta: 1 } }]
mentor: { intro: [oi] }
`
	_, err := LoadLevels(fstest.MapFS{"x.yaml": {Data: []byte(y)}})
	if err == nil || !strings.Contains(err.Error(), "nao-existe") {
		t.Fatalf("esperava erro da habilidade, veio %v", err)
	}
}

// A escada (2026-12-08): o tutorial termina na garagem; Kubernetes é do
// Júnior (Roxinho) e a observabilidade da iFomi abre para o Estagiário.
func TestEscadaDosCapitulos(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if l.Tutorial > 0 && l.Capitulo != "garagem" {
			t.Errorf("%s: tutorial fora da garagem (%s)", l.ID, l.Capitulo)
		}
	}
	if n := nivelDoProjeto("obs-ifomi"); Cargos[n].Nome != "Estagiário" {
		t.Errorf("obs-ifomi abre em %s", Cargos[n].Nome)
	}
	if n := nivelDoProjeto("loja-no-cluster"); Cargos[n].Nome != "Júnior I" {
		t.Errorf("loja-no-cluster abre em %s", Cargos[n].Nome)
	}
	// dentro do projeto loja-no-cluster, a primeira fase é a de entrar no cluster
	var primeira string
	for _, l := range ls {
		if l.Projeto == "loja-no-cluster" {
			primeira = l.ID
			break
		}
	}
	if primeira != "k8s-01-entrando-no-cluster" {
		t.Errorf("loja-no-cluster começa em %s", primeira)
	}
}
