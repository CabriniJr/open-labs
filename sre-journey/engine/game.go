package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"math/rand"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"gopkg.in/yaml.v3"
)

const (
	netName   = "sj-net"
	netSubnet = "10.77.0.0/24"
	netGW     = "10.77.0.1" // é por aqui que o navegador do jogo entra na rede
)

// ---------- fases ----------

type Level struct {
	ID        string                       `yaml:"id" json:"id"`
	Ato       int                          `yaml:"ato" json:"ato"`
	AtoTitulo string                       `yaml:"ato_titulo" json:"atoTitulo"`
	Ordem     int                          `yaml:"ordem" json:"ordem"`
	Titulo    string                       `yaml:"titulo" json:"titulo"`
	Briefing  string                       `yaml:"briefing" json:"briefing"`
	Nos       []LevelNode                  `yaml:"nos" json:"nos"`
	Arquivos  map[string]map[string]string `yaml:"arquivos" json:"-"`
	// comandos que preparam a máquina antes do desafio (depois dos arquivos):
	// um processo comendo CPU, um disco cheio, um serviço velho na porta
	Preparo map[string][]string `yaml:"preparo" json:"-"`
	// downloads grandes (máquina → arquivos), feitos uma vez só e guardados
	// no volume sj-cache (/var/cache/sj), conferidos pelo sha256 (baixar.go)
	Baixar map[string][]Download `yaml:"baixar" json:"-"`
	// máquina → destino → anexo (engine/anexos), ver anexos.go
	Anexos      map[string]map[string]string `yaml:"anexos" json:"-"`
	Objetivos   []Objective                  `yaml:"objetivos" json:"objetivos"`
	Dicas       []string                     `yaml:"dicas" json:"-"`
	TempoMax    int                          `yaml:"tempo_max" json:"tempoMax"`
	Conclusao   string                       `yaml:"conclusao" json:"conclusao"`
	Desbloqueia string                       `yaml:"desbloqueia" json:"desbloqueia"`
	// posição no tutorial (1..6; 0 = desafio do trabalho, que só abre depois
	// do tutorial e da entrevista de Estagiário) e quem pede o desafio
	Tutorial int     `yaml:"tutorial" json:"tutorial,omitempty"`
	Pedido   *Pedido `yaml:"pedido" json:"pedido,omitempty"`
	// o projeto (projetos.yaml) do desafio: o case real e o cargo mínimo
	Projeto string `yaml:"projeto" json:"projeto,omitempty"`
	// o kit (kit.go): o que a fase deixa com você e o que ela reusa seu
	Produz     *Componente `yaml:"produz" json:"produz,omitempty"`
	Usa        []string    `yaml:"usa" json:"usa,omitempty"`
	Mentor     Mentor      `yaml:"mentor" json:"mentor"`
	Coletaveis []Coletavel `yaml:"coletaveis" json:"-"`
	// lente com que o viewport abre a fase: fisico (padrão) ou rede
	Viewport string `yaml:"viewport" json:"viewport"`
	// lentes das dimensões do cluster que a fase libera: nome → objetivo que
	// destrava ("" = desde o começo). Ex.: planos: estoque
	Lentes map[string]string `yaml:"lentes" json:"lentes,omitempty"`
	// par: a POC guiada pelo Marcão (par.go); vazio: desafio normal
	Modo string `yaml:"modo" json:"modo,omitempty"`
	// prod_falha: o commit ruim que o engine empurra no prod ao abrir a fase
	ProdFalha *ProdFalha `yaml:"prod_falha" json:"-"`
	// interface: terminal = a fase é jogada só no terminal (o começo do
	// tutorial, antes de o jogador ganhar o Workspace). Vazio = o Workspace.
	Interface string `yaml:"interface" json:"interface,omitempty"`
	// certificação (certificacao.go): a trilha fora do tycoon a que a fase
	// pertence; prova: a última, sem dica, sem cola e no tempo
	Certificacao string `yaml:"certificacao" json:"certificacao,omitempty"`
	Prova        bool   `yaml:"prova" json:"prova,omitempty"`
	// a fase como trabalho: quanto paga e em quantos dias (padrão: pelo ato e
	// pelo tempo das três estrelas) e, se tiver, o produto que vai para prod
	Entrega struct {
		Valor     float64 `yaml:"valor" json:"valor,omitempty"`
		PrazoDias float64 `yaml:"prazo_dias" json:"prazoDias,omitempty"`
	} `yaml:"entrega" json:"entrega"`
	Produto *ProdutoSpec `yaml:"produto" json:"produto,omitempty"`
	// o que a fase te ensina a pôr em prod (ex.: observabilidade)
	Habilita []string `yaml:"habilita" json:"habilita,omitempty"`
	// o capítulo do Livro: abre antes da fase e fica no Livro para sempre
	Manual []Pagina `yaml:"manual" json:"manual,omitempty"`
	// a cola da fase: comprada com estrelas depois de concluir (colas.go)
	Cola []ItemCola `yaml:"cola" json:"-"`
	// O gameloop (spec 2026-12-08): o capítulo (= cargo) da fase, as
	// habilidades que ela ensina (viram "vista") e pratica (contam como
	// prática), e se é o chefão do capítulo (libera a promoção).
	Capitulo string   `yaml:"capitulo" json:"capitulo,omitempty"`
	Ensina   []string `yaml:"ensina" json:"ensina,omitempty"`
	Pratica  []string `yaml:"pratica" json:"pratica,omitempty"`
	Chefao   bool     `yaml:"chefao" json:"chefao,omitempty"`
}

// Pagina é uma página do Livro: o conceito, o porquê e os comandos de exemplo.
type Pagina struct {
	Titulo   string    `yaml:"titulo" json:"titulo"`
	Texto    string    `yaml:"texto" json:"texto"`
	Snippets []Snippet `yaml:"snippets" json:"snippets,omitempty"`
	// o que o Marcão fala nesta página, na Faculdade (sem isso, ele aponta os termos em negrito)
	Marcao string `yaml:"marcao" json:"marcao,omitempty"`
	// o que vale escrever no caderno de papel: no desafio o Livro fecha
	Anotar []string `yaml:"anotar" json:"anotar,omitempty"`
	// a demonstração na tela do Marcão, quando o conceito não cabe nas máquinas
	// da fase (o cluster da firma, o notebook dele): ele faz, você assiste. Não
	// cola no terminal. Na Faculdade/PDI vem depois dos snippets da página.
	Demo []Snippet `yaml:"demo" json:"demo,omitempty"`
	// a documentação oficial do assunto: o jogo ensina o caminho, a doc é a fonte
	Links []Link `yaml:"links" json:"links,omitempty"`
	// um desenho que explica (web/public/figuras/<nome>.svg) e a legenda dele
	Figura  string `yaml:"figura" json:"figura,omitempty"`
	Legenda string `yaml:"legenda" json:"legenda,omitempty"`
	// marca-texto: uma linha de terminal com as partes circuladas, uma por vez
	Destaques []Destaque `yaml:"destaques" json:"destaques,omitempty"`
}

// Destaque é uma linha (prompt, comando, saída) com trechos explicados.
// Os trechos aparecem na linha na ordem em que estão listados.
type Destaque struct {
	Linha  string  `yaml:"linha" json:"linha"`
	Partes []Parte `yaml:"partes" json:"partes"`
}

// Parte é um pedaço exato da linha e o que ele quer dizer.
type Parte struct {
	Trecho string `yaml:"trecho" json:"trecho"`
	Nota   string `yaml:"nota" json:"nota"`
}

// Link é uma referência externa (só https), aberta no navegador do sistema.
type Link struct {
	Titulo string `yaml:"titulo" json:"titulo"`
	URL    string `yaml:"url" json:"url"`
}

// Snippet é um comando de exemplo com a saída que ele costuma dar e o que olhar nela.
type Snippet struct {
	Cmd   string `yaml:"cmd" json:"cmd"`
	No    string `yaml:"no" json:"no,omitempty"`
	Saida string `yaml:"saida" json:"saida,omitempty"`
	Nota  string `yaml:"nota" json:"nota,omitempty"`
}

// Coletavel é um arquivo escondido numa máquina da fase (um ponto no começo do
// nome, uma pasta que ninguém abre). Quem acha com `ls -a` e lê com cat, less,
// head ou tail leva o item: a engine confere no histórico de verdade e guarda
// em conquistas.json como "item-<id>". O cliente sabe que item é cada id.
type Coletavel struct {
	ID       string `yaml:"id"`
	No       string `yaml:"no"`
	Caminho  string `yaml:"caminho"`
	Conteudo string `yaml:"conteudo"`
	re       *regexp.Regexp
}

var coletavelID = regexp.MustCompile(`^[a-z0-9-]{1,34}$`)

// leitura: o comando lê o arquivo pelo nome (com ou sem caminho na frente).
func readsFile(name string) *regexp.Regexp {
	return regexp.MustCompile(`^\s*(sudo\s+)?(cat|less|more|head|tail|bat|nl|tac|vi|vim|nano)\b.*(^|[\s/'"])` + regexp.QuoteMeta(name) + `($|[\s'"|;>&])`)
}

// Mentor é o roteiro do colega sênior que fica no canto da tela: o que ele diz
// quando a fase começa, quando cada objetivo fecha e quando algo acontece de
// verdade nas máquinas. Ele explica o que a pessoa acabou de ver; não resolve.
type Mentor struct {
	Intro     []string          `yaml:"intro" json:"intro"`
	Objetivos map[string]string `yaml:"objetivos" json:"objetivos"`
	// chaves: listen, aceita, recusada, processo. {no}, {porta} e {de} são
	// trocados pelos valores do evento.
	Eventos   map[string]string `yaml:"eventos" json:"eventos"`
	Perguntas []Pergunta        `yaml:"perguntas" json:"perguntas"`
	// os erros comuns desta fase e a dica certa para cada um: o Marcão fala na
	// hora em que o comando (cmd) ou a saída do terminal (saida) bate
	Armadilhas []Armadilha `yaml:"armadilhas" json:"armadilhas,omitempty"`
}

// Armadilha é um erro previsível do conceito da fase. A dica aponta o caminho
// sem dar a resposta inteira.
type Armadilha struct {
	Cmd   string   `yaml:"cmd" json:"cmd,omitempty"`     // regex no comando digitado
	Saida string   `yaml:"saida" json:"saida,omitempty"` // regex no que o terminal mostrou
	Fala  []string `yaml:"fala" json:"fala"`
	// boa: o jogador fez o certo e viu o que devia ver (um Killed, um
	// Permission denied de propósito). O Marcão comenta, mas não conta erro.
	Boa bool `yaml:"boa" json:"boa,omitempty"`
}

type Pergunta struct {
	Pergunta string   `yaml:"pergunta" json:"pergunta"`
	Resposta []string `yaml:"resposta" json:"resposta"`
}

type LevelNode struct {
	Nome  string  `yaml:"nome" json:"nome"`
	IP    string  `yaml:"ip" json:"ip"`
	MemMB int     `yaml:"memoria_mb" json:"memoriaMB"`
	CPUs  float64 `yaml:"cpus" json:"cpus"`
	// tipo: k3s faz desta máquina um nó Kubernetes de verdade (ver kube.go);
	// systemd sobe a máquina com o systemd como processo 1 (systemctl e
	// journalctl de verdade, ver systemd.go)
	Tipo string `yaml:"tipo" json:"tipo,omitempty"`
}

// Padrões pensados para caber num notebook de 16 GB (ver docs/jogo/design.md).
const defaultNodeMemMB, defaultNodeCPUs = 384, 1.0

func (n LevelNode) mem() int {
	if n.MemMB > 0 {
		return n.MemMB
	}
	if n.prod() {
		return 4096 // o k3s com a plataforma inteira (mede ~1,3 GB; folga para a loja crescer)
	}
	if n.k3s() {
		return 1024 // o control plane inteiro do k3s, mais os seus Pods
	}
	return defaultNodeMemMB
}

func (n LevelNode) cpus() float64 {
	if n.CPUs > 0 {
		return n.CPUs
	}
	return defaultNodeCPUs
}

// MemMB é quanto a fase reserva, somando o limite de cada máquina.
func (l *Level) MemMB() int {
	t := 0
	for _, n := range l.Nos {
		t += n.mem()
	}
	return t
}

type Objective struct {
	ID    string `yaml:"id" json:"id"`
	Texto string `yaml:"texto" json:"texto"`
	Check Check  `yaml:"check" json:"-"`
	// modo par: o que o Marcão pede neste passo e a dica se você travar
	Fala string `yaml:"fala" json:"fala,omitempty"`
	Dica string `yaml:"dica" json:"dica,omitempty"`
}

type Check struct {
	Tipo    string `yaml:"tipo"` // historico | arquivo | porta | http | navegador | kube | contexto
	No      string `yaml:"no"`
	De      string `yaml:"de"`
	Regex   string `yaml:"regex"`
	Caminho string `yaml:"caminho"`
	Porta   int    `yaml:"porta"`
	URL     string `yaml:"url"`
	Status  int    `yaml:"status"`
	Contem  string `yaml:"contem"`
	// kube: um recurso da API ("deployment/web") e quantas réplicas prontas
	Recurso   string `yaml:"recurso"`
	Namespace string `yaml:"namespace"`
	Replicas  int    `yaml:"replicas"`  // prontas (status)
	Desejadas int    `yaml:"desejadas"` // pedidas (spec): "escale para 3"
	// contexto: para onde o kubectl do jogador aponta
	Contexto string `yaml:"contexto"`
	// trafego: requisições vistas nos logs dos Pods, de um Deployment para outro
	Para string `yaml:"para"`
	Erro bool   `yaml:"erro"` // true: só conta resposta 5xx
	// só começa a valer depois deste objetivo (quebrar → consertar)
	Depois string `yaml:"depois"`
	// processo: algum processo da máquina com a linha de comando batendo na
	// regex; com ausente, nenhum (subiu → matou)
	Ausente bool `yaml:"ausente"`
	// arquivo: as permissões em octal ("600"), conferidas com stat
	Modo string `yaml:"modo"`
	// logs: os Pods com este rótulo (app=web)
	Seletor string `yaml:"seletor"`
	// arquivo: só as N últimas linhas contam (o que chegou depois da correção)
	Ultimas int `yaml:"ultimas"`
	// arquivo: esta regex NÃO pode aparecer (o CPF que tinha que sumir)
	Sem string `yaml:"sem"`
	// arquivo: o caminho é uma pasta / pode ser executado (o estado, não o
	// comando: mkdir -p ou mkdir, chmod +x ou chmod 755, tanto faz)
	Dir        bool `yaml:"dir"`
	Executavel bool `yaml:"executavel"`
	// arquivo: a linha "chave=valor" do arquivo tem que valer o mesmo que a
	// saída do comando na máquina (o kernel muda de computador para
	// computador; a resposta certa é a da máquina, não uma regex fixa)
	Chave   string `yaml:"chave"`
	Comando string `yaml:"comando"`
}

// conteudoConfere: tem o que precisa (regex) e não tem o que não pode (sem).
func conteudoConfere(out, regex, sem string) bool {
	if strings.TrimSpace(out) == "" {
		return false
	}
	if regex != "" && !regexp.MustCompile(regex).MatchString(out) {
		return false
	}
	return sem == "" || !regexp.MustCompile(sem).MatchString(out)
}

func LoadLevels(fsys fs.FS) ([]*Level, error) {
	files, err := fs.Glob(fsys, "*.yaml")
	if err != nil {
		return nil, err
	}
	var out []*Level
	for _, f := range files {
		b, err := fs.ReadFile(fsys, f)
		if err != nil {
			return nil, err
		}
		if textoDoCelular {
			b = paraOCelular(b)
		}
		var l Level
		if err := yaml.Unmarshal(b, &l); err != nil {
			return nil, fmt.Errorf("%s: %w", f, err)
		}
		if err := l.validate(); err != nil {
			return nil, fmt.Errorf("%s: %w", f, err)
		}
		out = append(out, &l)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Ato != out[j].Ato {
			return out[i].Ato < out[j].Ato
		}
		return out[i].Ordem < out[j].Ordem
	})
	if err := validarCertificacoes(out); err != nil {
		return nil, err
	}
	return out, nil
}

func (l *Level) validate() error {
	if l.ID == "" || len(l.Nos) == 0 || len(l.Objetivos) == 0 {
		return fmt.Errorf("fase precisa de id, nos e objetivos")
	}
	if l.Interface != "" && l.Interface != "terminal" {
		return fmt.Errorf("interface %q: use terminal (ou nada)", l.Interface)
	}
	for no, m := range l.Anexos {
		for _, nome := range m {
			if _, err := anexo(nome); err != nil {
				return fmt.Errorf("máquina %s: %w", no, err)
			}
		}
	}
	for no, ds := range l.Baixar {
		achou := false
		for _, n := range l.Nos {
			achou = achou || n.Nome == no
		}
		if !achou {
			return fmt.Errorf("baixar: a máquina %s não existe na fase", no)
		}
		for _, d := range ds {
			if err := d.validar(); err != nil {
				return err
			}
		}
	}
	if err := validarPar(l); err != nil {
		return err
	}
	if c := l.Produz; c != nil {
		switch {
		case !idValido(c.ID) || c.Titulo == "":
			return fmt.Errorf("produz: id (a-z, 0-9, -) e titulo são obrigatórios")
		case !l.temNo(c.No):
			return fmt.Errorf("produz: a máquina %q não existe na fase", c.No)
		case c.Caminho == "" || path.IsAbs(c.Caminho) || strings.Contains(c.Caminho, ".."):
			return fmt.Errorf("produz: caminho relativo a /root, sem ..")
		}
	}
	for _, id := range l.Usa {
		if !idValido(id) {
			return fmt.Errorf("usa: id %q inválido", id)
		}
	}
	names := map[string]bool{}
	temK3s := false
	for _, n := range l.Nos {
		names[n.Nome] = true
		temK3s = temK3s || n.k3s()
		if n.Tipo != "" && !n.k3s() && !n.systemd() {
			return fmt.Errorf("nó %s: tipo %q desconhecido (k3s, prod ou systemd)", n.Nome, n.Tipo)
		}
		// o prod é um container só, de todas as fases: o nome e o IP não mudam
		if n.prod() && (n.Nome != prodNome || n.IP != prodIP) {
			return fmt.Errorf("nó %s: o prod se chama %q e tem o IP %s", n.Nome, prodNome, prodIP)
		}
		if l.ProdFalha != nil && !l.temProd() {
			return fmt.Errorf("prod_falha pede uma máquina tipo: prod")
		}
		if f := l.ProdFalha; f != nil && (f.Autor == "" || f.Email == "" || f.Mensagem == "" || f.Script == "") {
			return fmt.Errorf("prod_falha: autor, email, mensagem e script são obrigatórios")
		}
		// o nó do k3s não tem bash, e o prod é de todas as fases: o que a fase
		// muda nele vai pela estação, com kubectl (ou um commit no Gitea)
		if n.prod() && (len(l.Preparo[n.Nome]) > 0 || len(l.Arquivos[n.Nome]) > 0) {
			return fmt.Errorf("nó %s: o prod não leva preparo nem arquivos; mude pela estação, com kubectl ou git", n.Nome)
		}
	}
	for _, o := range l.Objetivos {
		c := o.Check
		switch c.Tipo {
		case "historico", "arquivo":
			if _, err := regexp.Compile(c.Regex); err != nil {
				return fmt.Errorf("objetivo %s: regex: %w", o.ID, err)
			}
			if _, err := regexp.Compile(c.Sem); err != nil {
				return fmt.Errorf("objetivo %s: sem: %w", o.ID, err)
			}
		case "comando":
			if strings.TrimSpace(c.Comando) == "" {
				return fmt.Errorf("objetivo %s: comando precisa do campo comando", o.ID)
			}
			if _, err := regexp.Compile(c.Regex); err != nil {
				return fmt.Errorf("objetivo %s: regex: %w", o.ID, err)
			}
		case "porta", "navegador", "pasta":
		case "processo":
			if _, err := regexp.Compile(c.Regex); err != nil || c.Regex == "" {
				return fmt.Errorf("objetivo %s: processo precisa de regex válida", o.ID)
			}
		case "api", "logs":
			if !temK3s {
				return fmt.Errorf("objetivo %s: %s pede uma máquina tipo: k3s", o.ID, c.Tipo)
			}
			if _, err := regexp.Compile(c.Regex); err != nil {
				return fmt.Errorf("objetivo %s: regex: %w", o.ID, err)
			}
			if c.Tipo == "api" && !strings.HasPrefix(c.Caminho, "/api") {
				return fmt.Errorf("objetivo %s: caminho %q: use o caminho REST, ex. /api/v1/namespaces/loja/configmaps/x", o.ID, c.Caminho)
			}
			if c.Tipo == "logs" && (c.Namespace == "" || c.Seletor == "") {
				return fmt.Errorf("objetivo %s: logs precisa de namespace e seletor (ex. app=web)", o.ID)
			}
			continue
		case "kube", "contexto", "trafego":
			if !temK3s {
				return fmt.Errorf("objetivo %s: %s pede uma máquina tipo: k3s", o.ID, c.Tipo)
			}
			if c.Tipo == "kube" && !strings.Contains(c.Recurso, "/") {
				return fmt.Errorf("objetivo %s: recurso %q: use tipo/nome, ex. deployment/web", o.ID, c.Recurso)
			}
			continue
		case "http":
			if !names[c.De] {
				return fmt.Errorf("objetivo %s: nó de origem %q não existe", o.ID, c.De)
			}
			continue
		default:
			return fmt.Errorf("objetivo %s: tipo %q desconhecido", o.ID, c.Tipo)
		}
		if !names[c.No] {
			return fmt.Errorf("objetivo %s: nó %q não existe", o.ID, c.No)
		}
	}
	for no := range l.Preparo {
		if !names[no] {
			return fmt.Errorf("preparo: nó %q não existe", no)
		}
	}
	for _, o := range l.Objetivos {
		if m := o.Check.Modo; m != "" && !regexp.MustCompile(`^[0-7]{3,4}$`).MatchString(m) {
			return fmt.Errorf("objetivo %s: modo %q: use octal, ex. 600", o.ID, m)
		}
	}
	for i, a := range l.Mentor.Armadilhas {
		if (a.Cmd == "" && a.Saida == "") || len(a.Fala) == 0 {
			return fmt.Errorf("armadilha %d: precisa de cmd ou saida, e de fala", i+1)
		}
		// cmd e saida são gatilhos independentes (qualquer um dispara): juntos
		// parecem um "e" e viram um "ou", o Marcão fala na hora errada
		if a.Cmd != "" && a.Saida != "" {
			return fmt.Errorf("armadilha %d: use cmd OU saida (cada um dispara sozinho)", i+1)
		}
		for _, r := range []string{a.Cmd, a.Saida} {
			if _, err := regexp.Compile(r); err != nil {
				return fmt.Errorf("armadilha %d: regex: %w", i+1, err)
			}
		}
	}
	if p := l.Produto; p != nil && (p.Nome == "" || p.Demanda <= 0 || p.ReceitaMil <= 0 || p.Crescimento < 0 || (p.Mercado != 0 && p.Mercado < p.Demanda)) {
		return fmt.Errorf("produto: precisa de nome, demanda > 0, receita_mil > 0 e mercado ≥ demanda")
	}
	switch l.Viewport {
	case "", "fisico", "rede", "docker", "k8s":
	default:
		return fmt.Errorf("viewport %q: use fisico, rede, docker ou k8s", l.Viewport)
	}
	for i := range l.Coletaveis {
		c := &l.Coletaveis[i]
		if !coletavelID.MatchString(c.ID) || !names[c.No] || c.Caminho == "" {
			return fmt.Errorf("coletável %q: precisa de id [a-z0-9-], nó existente e caminho", c.ID)
		}
		if l.Arquivos == nil {
			l.Arquivos = map[string]map[string]string{}
		}
		if l.Arquivos[c.No] == nil {
			l.Arquivos[c.No] = map[string]string{}
		}
		l.Arquivos[c.No][c.Caminho] = c.Conteudo
		c.re = readsFile(path.Base(c.Caminho))
	}
	ids := map[string]bool{}
	for _, o := range l.Objetivos {
		ids[o.ID] = true
	}
	for _, o := range l.Objetivos {
		if o.Check.Depois != "" && !ids[o.Check.Depois] {
			return fmt.Errorf("objetivo %s: depois %q não existe", o.ID, o.Check.Depois)
		}
	}
	for nome, obj := range l.Lentes {
		if nome != "arvore" && nome != "planos" {
			return fmt.Errorf("lente %q desconhecida (arvore, planos)", nome)
		}
		if obj != "" && !ids[obj] {
			return fmt.Errorf("lente %s: objetivo %q não existe", nome, obj)
		}
	}
	for id := range l.Mentor.Objetivos {
		if !ids[id] {
			return fmt.Errorf("mentor: objetivo %q não existe", id)
		}
	}
	for k := range l.Mentor.Eventos {
		switch k {
		case "listen", "aceita", "recusada", "processo":
		default:
			return fmt.Errorf("mentor: evento %q desconhecido (listen, aceita, recusada, processo)", k)
		}
	}
	if l.Capitulo != "" && capituloIdx(l.Capitulo) < 0 {
		return fmt.Errorf("capítulo %q não existe (habilidades.yaml)", l.Capitulo)
	}
	for _, h := range append(append([]string{}, l.Ensina...), l.Pratica...) {
		if _, ok := habilidade(h); !ok {
			return fmt.Errorf("habilidade %q não existe (habilidades.yaml)", h)
		}
	}
	return nil
}

// ---------- jogo ----------

type Game struct {
	rng       *rand.Rand // da economia; usar com mu travado
	dominio   *Dominio   // XP e domínio por habilidade (dominio_game.go)
	plantao   *Plantao   // o plantão relâmpago em andamento (plantao.go)
	docker    Maquinas
	image     string
	levels    []*Level
	progPath  string
	raiz      string // ~/.sre-journey: onde moram os usuários (usuarios.go)
	estudando string // a fase cuja aula está aberta (Faculdade): o relógio para
	usuario   string // o save em uso; "" = o save solto de antes dos usuários
	sandbox   *node  // a máquina livre (ver sandbox.go); nil = desligada
	unlockAll bool
	memMaxMB  int // teto de RAM para todas as máquinas do jogo
	hub       *Hub

	mu        sync.Mutex
	status    string // idle | starting | running | error
	errMsg    string
	level     *Level
	nodes     map[string]*node
	done      map[string]bool
	doneAt    map[string]time.Time // quando cada objetivo caiu (depois: só vale o que veio depois)
	hints     int
	started   time.Time
	completed bool
	stars     int
	visited   map[string]bool // "nó:porta" aberto no navegador do jogo
	httpWant  map[string]bool // "de>nó:porta" a conferir pelo juiz
	cancel    context.CancelFunc
	progress  map[string]int
	medals    map[string]int64 // conquistas: id → quando (unix)
	colas     map[string]int64 // colas compradas: fase → quando (unix)
	sshFeito  map[string]int64 // máquinas já alcançadas por ssh: nome → quando (ssh.go)
	kube      *kube            // só nas fases com um nó k3s
	eco       *Eco             // a grana, o cargo e prod (economia.json)
	banco     []Questao        // perguntas das entrevistas
}

func NewGame(d Maquinas, image string, levels []*Level, progPath string, unlockAll bool, memMaxMB int) *Game {
	g := &Game{docker: d, image: image, levels: levels, progPath: progPath, unlockAll: unlockAll, memMaxMB: memMaxMB,
		status: "idle", progress: map[string]int{}, raiz: filepath.Dir(progPath)}
	g.hub = NewHub(g)
	if b, err := os.ReadFile(progPath); err == nil {
		_ = json.Unmarshal(b, &g.progress)
	}
	g.medals = map[string]int64{}
	if b, err := os.ReadFile(g.medalsPath()); err == nil {
		_ = json.Unmarshal(b, &g.medals)
	}
	g.carregarEco()
	g.carregarDominio()
	g.carregarColas()
	g.carregarSSH()
	g.aprendeu()
	g.banco = carregarBanco()
	go g.relogio()
	return g
}

// As conquistas ficam ao lado do progresso, em conquistas.json. A regra de
// cada uma mora no cliente (é jogo, não segurança); a engine só guarda.
func (g *Game) medalsPath() string { return filepath.Join(filepath.Dir(g.progPath), "conquistas.json") }

var medalID = regexp.MustCompile(`^[a-z0-9-]{1,40}$`)

func (g *Game) Medals() map[string]int64 {
	g.mu.Lock()
	defer g.mu.Unlock()
	out := make(map[string]int64, len(g.medals))
	for k, v := range g.medals {
		out[k] = v
	}
	return out
}

// Award grava a conquista; devolve false se já existia.
func (g *Game) Award(id string) (bool, error) {
	if !medalID.MatchString(id) {
		return false, fmt.Errorf("id de conquista inválido")
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if _, ok := g.medals[id]; ok {
		return false, nil
	}
	g.medals[id] = time.Now().Unix()
	b, _ := json.MarshalIndent(g.medals, "", "  ")
	_ = os.MkdirAll(filepath.Dir(g.progPath), 0o755)
	return true, os.WriteFile(g.medalsPath(), b, 0o644)
}

// collect confere se o comando leu um coletável da fase atual naquele nó.
func (g *Game) collect(node, cmd string) {
	g.mu.Lock()
	l := g.level
	g.mu.Unlock()
	if l == nil {
		return
	}
	for _, c := range l.Coletaveis {
		if c.No != node || !c.re.MatchString(cmd) {
			continue
		}
		if novo, err := g.Award("item-" + c.ID); err == nil && novo {
			g.emit(Event{Kind: "coletavel", Node: node, OK: true, Text: c.ID})
		}
	}
}

func (g *Game) findLevel(id string) *Level {
	if g.plantao != nil && g.plantao.Level.ID == id {
		return g.plantao.Level
	}
	for _, l := range g.levels {
		if l.ID == id {
			return l
		}
	}
	return nil
}

// Pedido: o desafio chega como trabalho. Quem pede e por quê, na voz de quem pede.
type Pedido struct {
	De    string `yaml:"de" json:"de"`
	Texto string `yaml:"texto" json:"texto"`
}

type LevelInfo struct {
	ID        string `json:"id"`
	Ato       int    `json:"ato"`
	AtoTitulo string `json:"atoTitulo"`
	Ordem     int    `json:"ordem"`
	Titulo    string `json:"titulo"`
	Stars     int    `json:"stars"`
	Unlocked  bool   `json:"unlocked"`
	Current   bool   `json:"current"`
	// o capítulo do Livro: só das fases destrancadas (o Livro cresce com você)
	Manual  []Pagina `json:"manual,omitempty"`
	TemCola bool     `json:"temCola,omitempty"`
	// para a Faculdade mostrar o que o desafio vai pedir antes de começar
	Briefing  string      `json:"briefing,omitempty"`
	Objetivos []string    `json:"objetivos,omitempty"`
	Tutorial  int         `json:"tutorial,omitempty"`
	Pedido    *Pedido     `json:"pedido,omitempty"`
	Projeto   string      `json:"projeto,omitempty"`
	Produz    *Componente `json:"produz,omitempty"`
	Usa       []string    `json:"usa,omitempty"`
	// por que está trancada, quando está: tutorial | entrevista | cargo | anterior
	Trava string `json:"trava,omitempty"`
	// a lente da fase e se ela tem cluster: a demonstração desenha igual ao viewport
	Viewport     string `json:"viewport,omitempty"`
	Cluster      bool   `json:"cluster,omitempty"`
	Prod         bool   `json:"prod,omitempty"` // a fase usa o prod da Nuvenzinha (prod.go)
	Modo         string `json:"modo,omitempty"`
	Interface    string `json:"interface,omitempty"`
	Certificacao string `json:"certificacao,omitempty"`
	Prova        bool   `json:"prova,omitempty"`
	TempoMax     int    `json:"tempoMax,omitempty"`
	Capitulo     string `json:"capitulo,omitempty"`
	Chefao       bool   `json:"chefao,omitempty"`
}

// TRAVA_*: por que uma fase ainda não abriu.
const (
	TravaTutorial   = "tutorial"   // o desafio espera o tutorial acabar
	TravaEntrevista = "entrevista" // tutorial feito, falta passar na entrevista de Estagiário
	TravaCargo      = "cargo"      // o projeto é de um cargo acima do seu
	TravaAnterior   = "anterior"   // a fase anterior (do tutorial ou do projeto) não foi feita
	TravaEmpresa    = "empresa"    // projeto de outra empresa: abre quando você trabalhar lá
)

// semTycoon: no celular não tem empresa nem entrevista; os desafios abrem
// com o tutorial feito e a fase anterior do projeto.
var semTycoon bool

// destravas: quem está aberto. O tutorial anda em ordem; os desafios só
// depois do tutorial e de estar empregado, cada projeto a partir do cargo
// dele e, dentro do projeto, em ordem. Fase já feita nunca tranca.
func destravas(levels []*Level, progress map[string]int, cargo int, tudo bool) []string {
	return destravasNa(levels, progress, cargo, tudo, "")
}

// destravasNa: igual, sabendo em que empresa você trabalha (projeto com
// empresa: só abre lá).
func destravasNa(levels []*Level, progress map[string]int, cargo int, tudo bool, empresa string) []string {
	trava := make([]string, len(levels))
	tutorialFeito := tutorialCompleto(levels, progress)
	prevTut := true
	prevProj := map[string]bool{}
	prevCert := map[string]bool{}
	for _, c := range certificacoes { // a primeira fase de quem requer outra certificação
		if c.Requer != "" {
			prevCert[c.ID] = certRequerOk(&c, progress)
		}
	}
	for i, l := range levels {
		feita := progress[l.ID] > 0
		if l.Certificacao != "" { // fora do tycoon: só o tutorial e a fase anterior da trilha
			antesCert, ok := prevCert[l.Certificacao]
			switch {
			case tudo || feita:
			case !tutorialFeito:
				trava[i] = TravaTutorial
			case ok && !antesCert:
				trava[i] = TravaAnterior
			}
			prevCert[l.Certificacao] = feita
			continue
		}
		antes, ok := prevProj[l.Projeto]
		if !ok {
			antes = true
		}
		switch {
		case tudo || feita:
		case l.Tutorial > 0 && !prevTut:
			trava[i] = TravaAnterior
		case l.Tutorial == 0 && !tutorialFeito:
			trava[i] = TravaTutorial
		case l.Tutorial == 0 && semTycoon && !antes:
			trava[i] = TravaAnterior
		case l.Tutorial == 0 && semTycoon:
		case l.Tutorial == 0 && cargo < 1:
			trava[i] = TravaEntrevista
		case l.Tutorial == 0 && cargo < nivelDoProjeto(l.Projeto):
			trava[i] = TravaCargo
		case l.Tutorial == 0 && empresaDoProjeto(l.Projeto) != "" && empresaDoProjeto(l.Projeto) != empresa:
			trava[i] = TravaEmpresa
		case l.Tutorial == 0 && !antes:
			trava[i] = TravaAnterior
		}
		if l.Tutorial > 0 {
			prevTut = feita
		} else {
			prevProj[l.Projeto] = feita
		}
	}
	return trava
}

// O tutorial de antes dos tours por Go (2026-12-05). Quem terminou essas seis
// continua com o tutorial feito: as fases novas ficam abertas, para jogar
// quando quiser, e nada da campanha tranca.
var tutorialAntigo = []string{"linux-01-ola-maquina", "linux-arquivos", "linux-processos",
	"linux-02-primeiro-servico", "k8s-01-entrando-no-cluster", "k8s-04-service"}

// tutorialCompleto: todas as fases do tutorial feitas, ou o tutorial antigo.
func tutorialCompleto(levels []*Level, progress map[string]int) bool {
	antigo := true
	for _, id := range tutorialAntigo {
		antigo = antigo && progress[id] > 0
	}
	if antigo {
		return true
	}
	for _, l := range levels {
		if l.Tutorial > 0 && progress[l.ID] == 0 {
			return false
		}
	}
	return true
}

// TutorialFeito: todas as fases do tutorial com estrela.
func (g *Game) TutorialFeito() bool {
	g.mu.Lock()
	defer g.mu.Unlock()
	return g.tutorialFeito()
}

func (g *Game) tutorialFeito() bool { return tutorialCompleto(g.levels, g.progress) }

func (g *Game) Levels() []LevelInfo {
	g.mu.Lock()
	defer g.mu.Unlock()
	var out []LevelInfo
	cargo := 1
	if g.eco != nil {
		cargo = g.eco.Cargo
	}
	travas := destravasNa(g.levels, g.progress, cargo, g.unlockAll, g.empresaAtual())
	for i, l := range g.levels {
		s := g.progress[l.ID]
		li := LevelInfo{ID: l.ID, Ato: l.Ato, AtoTitulo: l.AtoTitulo, Ordem: l.Ordem, Titulo: l.Titulo,
			Stars: s, Unlocked: travas[i] == "", Trava: travas[i], Current: g.level != nil && g.level.ID == l.ID,
			Tutorial: l.Tutorial, Pedido: l.Pedido, Projeto: l.Projeto, Produz: l.Produz, Usa: l.Usa,
			Viewport: l.Viewport, Cluster: l.temCluster(), Prod: l.temProd(), Modo: l.Modo, Interface: l.Interface, Certificacao: l.Certificacao, Prova: l.Prova, TempoMax: l.TempoMax, Capitulo: l.Capitulo, Chefao: l.Chefao}
		if li.Unlocked {
			li.Manual = l.Manual
			li.Briefing = l.Briefing
			for _, o := range l.Objetivos {
				li.Objetivos = append(li.Objetivos, o.Texto)
			}
		}
		li.TemCola = len(l.Cola) > 0
		out = append(out, li)
	}
	return out
}

// StartLevel derruba o que existia e sobe as máquinas reais da fase.
func (g *Game) StartLevel(id string) error {
	g.mu.Lock()
	l := g.findLevel(id)
	g.mu.Unlock()
	if l == nil {
		return fmt.Errorf("fase %q não existe", id)
	}
	if need := l.MemMB(); g.memMaxMB > 0 && need > g.memMaxMB {
		return fmt.Errorf("a fase %q reserva %d MB de RAM, acima do teto de %d MB (flag -memoria-max-mb)", id, need, g.memMaxMB)
	}
	for _, li := range g.Levels() {
		if l.Modo != ModoPlantao && li.ID == id && !li.Unlocked {
			return fmt.Errorf("fase %q ainda está trancada", id)
		}
	}
	g.mu.Lock()
	if g.cancel != nil {
		g.cancel()
	}
	ctx, cancel := context.WithCancel(context.Background())
	g.cancel = cancel
	g.status, g.errMsg = "starting", ""
	if g.level != nil && g.level.Modo == ModoPlantao && !g.completed && g.level.ID != id {
		g.pagarPlantao(false) // trocou de fase no meio: é desistência
	}
	g.level = l
	g.nodes = map[string]*node{}
	g.done, g.visited, g.httpWant = map[string]bool{}, map[string]bool{}, map[string]bool{}
	g.doneAt = map[string]time.Time{}
	g.hints, g.completed, g.stars = 0, false, 0
	if g.eco != nil {
		g.eco.ComecaEntrega(l.ID)
	}
	g.kube = nil
	for _, ln := range l.Nos {
		if ln.k3s() {
			nomeCluster, _ := nomesDoCluster(ln.prod())
			g.kube = &kube{st: KubeState{Fase: "subindo", Cluster: nomeCluster, Maquina: ln.Nome}}
		}
	}
	g.mu.Unlock()
	g.changed()

	go func() {
		if err := g.boot(ctx, l); err != nil {
			log.Printf("fase %s: %v", l.ID, err)
			g.mu.Lock()
			g.status, g.errMsg = "error", err.Error()
			g.mu.Unlock()
			g.changed()
		}
	}()
	return nil
}

func (g *Game) boot(ctx context.Context, l *Level) error {
	c, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()
	ok, err := g.docker.ImageExists(c, g.image)
	if err != nil {
		return fmt.Errorf("não consegui falar com o Docker: %w", err)
	}
	if !ok {
		// primeira vez (jogo baixado pronto): constrói a imagem embutida no binário
		g.emit(Event{Kind: "info", Text: "montando a imagem das máquinas (só da primeira vez, leva uns minutos)"})
		cb, cancelB := context.WithTimeout(ctx, 20*time.Minute)
		err := g.docker.ImageBuild(cb, g.image, nil)
		cancelB()
		if err != nil {
			return fmt.Errorf("não consegui montar a imagem %s: %w", g.image, err)
		}
		g.emit(Event{Kind: "info", Text: "imagem das máquinas pronta"})
		// o prazo de 90 s vale para subir a fase, não para montar a imagem:
		// num ARM (tablet) a montagem leva minutos e o prazo já teria vencido
		cancel()
		c, cancel = context.WithTimeout(ctx, 90*time.Second)
		defer cancel()
	}
	if err := g.docker.RemoveLabeled(c); err != nil {
		return err
	}
	if err := g.docker.EnsureNetwork(c, netName, netSubnet, netGW); err != nil {
		return err
	}
	var cluster *node
	var outras []*node
	_, trancadas := sshTrancadas(l)
	hosts := map[string]string{}
	for _, ln := range l.Nos {
		if ln.IP != "" {
			hosts[ln.Nome] = ln.IP
		}
	}
	for _, ln := range l.Nos {
		spec := NodeSpec{Name: ln.Nome, Image: g.image, Network: netName, IP: ln.IP, MemMB: ln.mem(), CPUs: ln.cpus(), Hosts: hosts}
		if ln.k3s() {
			spec = k3sSpec(ln)
			if ln.prod() {
				spec = prodSpec(ln)
			}
			g.prepararKernel(c)
			if ok, _ := g.docker.ImageExists(c, k3sImage); !ok {
				g.emit(Event{Kind: "info", Text: "baixando " + k3sImage + " (só da primeira vez)"})
				if err := g.docker.ImagePull(c, k3sImage); err != nil {
					return fmt.Errorf("baixando o k3s: %w", err)
				}
			}
		} else {
			spec.Systemd = ln.systemd()
			spec.Binds = []string{cacheVolume + ":" + cacheDir}
			if g.kube != nil {
				spec.Binds = append(spec.Binds, kubeVolume+":"+kubeBinDir+":ro")
			}
		}
		var id string
		var err error
		if ln.prod() {
			// o prod já pode existir (de outra fase): reaproveita e garante a plataforma
			if id, spec, err = g.subirProd(c, ln); err != nil {
				return err
			}
			cp, cancelP := context.WithTimeout(ctx, 20*time.Minute)
			err = g.plataformaProd(cp, id)
			if err == nil && l.ProdFalha != nil {
				err = g.falhaProd(cp, id, l.ProdFalha)
			}
			cancelP()
			if err != nil {
				return fmt.Errorf("prod: %w", err)
			}
		} else if id, err = g.docker.CreateNode(c, spec); err != nil {
			return fmt.Errorf("subindo %s: %w", ln.Nome, err)
		}
		if spec.Systemd {
			if err := g.esperarSystemd(c, id); err != nil {
				return fmt.Errorf("subindo %s: %w", ln.Nome, err)
			}
		}
		n := &node{spec: spec, id: id, st: estadoInicial(ln, spec)}
		_, isDocker := g.docker.(*Docker)
		n.ssh = isDocker && slices.Contains(trancadas, ln.Nome)
		for p, content := range g.arquivosDo(l, ln.Nome) {
			full := p
			if !path.IsAbs(full) {
				full = path.Join("/root", p)
			}
			if _, _, err := g.docker.Run(c, id, "mkdir", "-p", path.Dir(full)); err != nil {
				return err
			}
			if err := g.docker.PutFile(c, id, path.Dir(full), path.Base(full), []byte(content)); err != nil {
				return fmt.Errorf("semeando %s em %s: %w", p, ln.Nome, err)
			}
		}
		if err := g.baixar(ctx, id, ln.Nome, l.Baixar[ln.Nome]); err != nil {
			return err
		}
		for _, cmd := range l.Preparo[ln.Nome] {
			if _, _, err := g.docker.Run(c, id, "bash", "-c", cmd); err != nil {
				return fmt.Errorf("preparando %s: %w", ln.Nome, err)
			}
		}
		g.mu.Lock()
		g.nodes[ln.Nome] = n
		g.mu.Unlock()
		go g.probeLoop(ctx, n)
		if ln.k3s() {
			cluster = n
			continue // o nó do cluster você opera pelo kubectl, não por shell
		}
		outras = append(outras, n)
		// o código de saída de cada comando (a sequência de acertos); sem ele, o jogo segue
		_, _, _ = g.docker.Run(c, id, "bash", "-c", ganchoSaidas)
		go g.packetLoop(ctx, n)
		go g.historyLoop(ctx, n)
	}
	if cluster != nil {
		go g.clusterLoop(ctx, cluster, outras)
	}
	if err := g.prepararSSH(c, outras); err != nil {
		return err
	}
	g.mu.Lock()
	g.status = "running"
	g.started = time.Now()
	g.mu.Unlock()
	g.emit(Event{Kind: "level", OK: true, Text: fmt.Sprintf("mundo pronto: %d máquinas na rede %s", len(l.Nos), netName)})
	g.changed()
	go g.judgeLoop(ctx)
	return nil
}

func (g *Game) Stop() {
	g.mu.Lock()
	if g.level != nil && g.level.Modo == ModoPlantao && !g.completed {
		g.pagarPlantao(false)
	}
	if g.cancel != nil {
		g.cancel()
	}
	g.mu.Unlock()
	c, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	_ = g.docker.RemoveLabeled(c)
	_ = g.docker.RemoveNamed(c, sandboxNome)
	g.DesligarProd(c) // desliga, não apaga: o prod continua no volume
}

func (g *Game) node(name string) *node {
	g.mu.Lock()
	defer g.mu.Unlock()
	if name == sandboxNome && g.sandbox != nil {
		return g.sandbox // terminal, editor e gopls valem também na sandbox
	}
	return g.nodes[name]
}

func (g *Game) nameOf(ip string) string {
	if ip == netGW {
		return "navegador"
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	for _, n := range g.nodes {
		if n.spec.IP == ip {
			return n.spec.Name
		}
	}
	return ip
}

func (g *Game) emit(e Event) {
	e.T = time.Now().UnixMilli()
	// uma conexão aceita pede ao juiz que confira a resposta HTTP de verdade
	if e.Kind == "conn" && e.OK {
		g.mu.Lock()
		if g.httpWant != nil {
			g.httpWant[fmt.Sprintf("%s>%s:%d", e.From, e.Node, e.Port)] = true
		}
		g.mu.Unlock()
	}
	g.hub.Event(e)
}

func (g *Game) changed() { g.hub.Dirty() }

func (g *Game) Visit(nodeName string, port int) {
	g.mu.Lock()
	if g.visited != nil {
		g.visited[fmt.Sprintf("%s:%d", nodeName, port)] = true
	}
	g.mu.Unlock()
}

func (g *Game) Hint() (string, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.level == nil {
		return "", fmt.Errorf("nenhuma fase em andamento")
	}
	if g.level.Prova {
		return "", fmt.Errorf("é prova: sem dica, só você e o caderno")
	}
	if g.hints >= len(g.level.Dicas) {
		return "", fmt.Errorf("acabaram as dicas")
	}
	h := g.level.Dicas[g.hints]
	g.hints++
	go g.changed()
	return h, nil
}

// ---------- juiz ----------

func (g *Game) judgeLoop(ctx context.Context) {
	t := time.NewTicker(1500 * time.Millisecond)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
		g.judge(ctx)
	}
}

func (g *Game) judge(ctx context.Context) {
	g.mu.Lock()
	l, completed := g.level, g.completed
	g.mu.Unlock()
	if l == nil || completed {
		return
	}
	history := map[string]string{}
	newly := false
	for _, o := range l.Objetivos {
		g.mu.Lock()
		already := g.done[o.ID] || (o.Check.Depois != "" && !g.done[o.Check.Depois]) ||
			(l.emPar() && o.ID != proximoPasso(l, g.done)) // no par, um passo de cada vez
		g.mu.Unlock()
		if already {
			continue
		}
		if g.check(ctx, o.Check, history) {
			g.mu.Lock()
			g.done[o.ID] = true
			g.doneAt[o.ID] = time.Now()
			g.mu.Unlock()
			newly = true
			g.emit(Event{Kind: "objective", OK: true, Text: o.Texto})
		}
	}
	if !newly {
		return
	}
	g.mu.Lock()
	all := true
	for _, o := range l.Objetivos {
		all = all && g.done[o.ID]
	}
	if all {
		g.completed = true
		g.stars = 1
		// no par não tem estrela nem entrega: é aula (fica 1 para marcar feita)
		if !l.emPar() && g.hints == 0 {
			g.stars++
		}
		if !l.emPar() && (l.TempoMax == 0 || time.Since(g.started) <= time.Duration(l.TempoMax)*time.Second) {
			g.stars++
		}
		var certificou *Certificacao
		if g.eco != nil && l.Prova && g.stars == 3 {
			certificou = g.eco.Certificar(l.Certificacao)
		}
		if certificou != nil {
			defer g.emit(Event{Kind: "certificado", OK: true, Text: fmt.Sprintf("Certificado: %s (%s), +%d de aura", certificou.Titulo, certificou.Sigla, certificou.Aura)})
		} else if l.Prova {
			defer g.emit(Event{Kind: "info", Text: "Prova concluída fora do tempo: a certificação pede o tempo da prova. Pode refazer."})
		}
		if g.eco != nil && !l.emPar() && l.Certificacao == "" && l.Modo != ModoPlantao { // certificação não é trabalho: não paga
			en := g.pagarEntrega(l, g.stars)
			defer g.emit(Event{Kind: "grana", OK: true, Text: fmt.Sprintf("Entrega paga: %s (qualidade %.0f%%, prazo %.0f%%)", brl(en.Valor), en.Qualidade*100, en.Prazo*100)})
		}
		if l.Modo != ModoPlantao && g.stars > g.progress[l.ID] {
			g.progress[l.ID] = g.stars
			if b, err := json.MarshalIndent(g.progress, "", "  "); err == nil {
				_ = os.MkdirAll(filepath.Dir(g.progPath), 0o755)
				_ = os.WriteFile(g.progPath, b, 0o644)
			}
		}
		var ganhoXP int
		if l.Modo == ModoPlantao {
			ganhoXP = g.pagarPlantao(true)
		} else {
			ganhoXP = g.pagarXPFase(l, g.stars)
		}
		if certificou != nil {
			ganhoXP += g.pagarXPCertificacao(l.Certificacao)
		}
		if ganhoXP > 0 {
			defer g.emit(Event{Kind: "xp", OK: true, Text: fmt.Sprintf("+%d XP", ganhoXP)})
		}
	}
	stars := g.stars
	var capturar *node
	if all && l.Produz != nil {
		capturar = g.nodes[l.Produz.No]
	}
	g.mu.Unlock()
	if all {
		if l.emPar() {
			g.emit(Event{Kind: "level", OK: true, Text: "POC pronta"})
		} else if l.Modo == ModoPlantao {
			g.emit(Event{Kind: "level", OK: true, Text: "plantão resolvido"})
		} else {
			g.emit(Event{Kind: "level", OK: true, Text: fmt.Sprintf("fase concluída: %d estrela(s)", stars)})
		}
	}
	if capturar != nil {
		go func(n *node) {
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			it, err := g.capturarComponente(ctx, l, n.id)
			if err != nil {
				log.Printf("kit: %v", err)
				return
			}
			g.emit(Event{Kind: "kit", OK: true, Node: it.No, Text: fmt.Sprintf("Novo no kit: %s (%d arquivo(s))", it.Titulo, len(it.Arquivos))})
		}(capturar)
	}
	g.changed()
}

func (g *Game) check(ctx context.Context, c Check, history map[string]string) bool {
	cctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	switch c.Tipo {
	case "porta":
		n := g.node(c.No)
		if n == nil {
			return false
		}
		n.mu.Lock()
		defer n.mu.Unlock()
		ouvindo := false
		for _, p := range n.st.Listen {
			if p == c.Porta {
				ouvindo = true
			}
		}
		if c.Ausente { // liberou a porta: a máquina de pé e ninguém nela
			return n.st.Up && !ouvindo
		}
		return ouvindo
	case "navegador":
		g.mu.Lock()
		defer g.mu.Unlock()
		return g.visited[fmt.Sprintf("%s:%d", c.No, c.Porta)]
	case "processo":
		n := g.node(c.No)
		if n == nil {
			return false
		}
		n.mu.Lock()
		defer n.mu.Unlock()
		// máquina fora do ar não tem processo nenhum, mas isso não é "você matou"
		return n.st.Up && temProcesso(n.st.Procs, c.Regex) != c.Ausente
	case "historico":
		n := g.node(c.No)
		if n == nil {
			return false
		}
		h, ok := history[c.No]
		if !ok {
			h, _ = g.lerHistorico(cctx, n)
			history[c.No] = h
		}
		return historicoConfere(h, c.Regex)
	case "pasta":
		n := g.node(c.No)
		return n != nil && g.checarPasta(cctx, n, c.Caminho)
	case "comando":
		n := g.node(c.No)
		return n != nil && g.checarComando(cctx, n, c)
	case "arquivo":
		n := g.node(c.No)
		if n == nil {
			return false
		}
		p := c.Caminho
		if !path.IsAbs(p) {
			p = path.Join("/root", p)
		}
		if c.Ausente { // o arquivo tem que ter sumido
			_, code, err := g.docker.Run(cctx, n.id, "test", "-e", p)
			return err == nil && code == 1
		}
		if c.Dir || c.Executavel {
			teste := "-d"
			if c.Executavel {
				teste = "-x"
			}
			_, code, err := g.docker.Run(cctx, n.id, "test", teste, p)
			if err != nil || code != 0 || c.Executavel && func() bool { _, cd, _ := g.docker.Run(cctx, n.id, "test", "-f", p); return cd != 0 }() {
				return false
			}
			if c.Regex == "" && c.Modo == "" {
				return true
			}
		}
		if c.Modo != "" {
			out, code, err := g.docker.Run(cctx, n.id, "stat", "-c", "%a", p)
			if err != nil || code != 0 || strings.TrimSpace(out) != c.Modo {
				return false
			}
			if c.Regex == "" {
				return true
			}
		}
		if c.Chave != "" {
			return g.checarChave(cctx, n, p, c)
		}
		ler := []string{"cat", p}
		if c.Ultimas > 0 {
			ler = []string{"tail", "-n", fmt.Sprint(c.Ultimas), p}
		}
		out, code, err := g.docker.Run(cctx, n.id, ler...)
		return err == nil && code == 0 && conteudoConfere(out, c.Regex, c.Sem)
	case "http":
		return g.checkHTTP(cctx, c)
	case "kube":
		return g.checarKube(c)
	case "contexto":
		return g.checarContexto(c)
	case "api":
		return g.checarAPI(cctx, c)
	case "logs":
		return g.checarLogs(cctx, c)
	case "trafego":
		g.mu.Lock()
		desde := g.doneAt[c.Depois]
		g.mu.Unlock()
		return g.checarTrafego(c, desde)
	}
	return false
}

// checkHTTP só roda depois que o jogador fez a conexão de verdade (o tcpdump
// viu); aí o juiz repete a requisição, de uma porta reservada, e confere.
func (g *Game) checkHTTP(ctx context.Context, c Check) bool {
	u, err := url.Parse(c.URL)
	if err != nil {
		return false
	}
	port, _ := strconv.Atoi(u.Port())
	if port == 0 {
		port = 80
	}
	target := g.nameOf(u.Hostname())
	key := fmt.Sprintf("%s>%s:%d", c.De, target, port)
	g.mu.Lock()
	want := g.httpWant[key]
	delete(g.httpWant, key)
	g.mu.Unlock()
	from := g.node(c.De)
	if from == nil {
		return false
	}
	// no proot não tem tcpdump: vale o curl que o jogador digitou na origem
	if _, ok := g.docker.(*Proot); ok && !want {
		h, _ := g.lerHistorico(ctx, from)
		want = historicoConfere(h, `\bcurl\b.*\b`+regexp.QuoteMeta(u.Host)+`\b`)
	}
	if !want {
		return false
	}
	out, _, err := g.docker.Run(ctx, from.id, "curl", "-s", "-m", "3",
		"--local-port", fmt.Sprintf("%d-%d", judgePortLo, judgePortHi), "-w", "\n%{http_code}", c.URL)
	if err != nil {
		return false
	}
	out = strings.TrimRight(out, "\n")
	i := strings.LastIndex(out, "\n")
	body, code := "", out
	if i >= 0 {
		body, code = out[:i], out[i+1:]
	}
	want200 := c.Status
	if want200 == 0 {
		want200 = 200
	}
	return code == strconv.Itoa(want200) && (c.Contem == "" || strings.Contains(strings.ToLower(body), strings.ToLower(c.Contem)))
}

// ---------- o que vai para a UI ----------

type ObjState struct {
	ID    string `json:"id"`
	Texto string `json:"texto"`
	Done  bool   `json:"done"`
	Fala  string `json:"fala,omitempty"` // modo par
	Dica  string `json:"dica,omitempty"`
}

type LevelState struct {
	*Level
	Objetivos  []ObjState `json:"objetivos"`
	Dicas      []string   `json:"dicas"`
	DicasTotal int        `json:"dicasTotal"`
	Completed  bool       `json:"completed"`
	Stars      int        `json:"stars"`
	StartedAt  int64      `json:"startedAt"`
	// só os ids: onde cada um está escondido é o jogo
	Coletaveis []string `json:"coletaveis"`
}

type Snapshot struct {
	Type   string          `json:"type"`
	Status string          `json:"status"`
	Error  string          `json:"error,omitempty"`
	Level  *LevelState     `json:"level"`
	Nodes  []NodeState     `json:"nodes"`
	Gw     string          `json:"gateway"`
	Kube   *KubeState      `json:"kube,omitempty"` // só nas fases com cluster
	Eco    json.RawMessage `json:"eco,omitempty"`
	MemMax int             `json:"memMaxMB"` // teto do jogo
}

func (g *Game) Snapshot() Snapshot {
	g.mu.Lock()
	defer g.mu.Unlock()
	s := Snapshot{Type: "state", Status: g.status, Error: g.errMsg, Gw: netGW, Nodes: []NodeState{}, MemMax: g.memMaxMB}
	if g.eco != nil {
		s.Eco = g.ecoJSON()
	}
	if g.level != nil {
		ls := &LevelState{Level: g.level, Dicas: append([]string{}, g.level.Dicas[:g.hints]...), DicasTotal: dicasDaFase(g.level),
			Completed: g.completed, Stars: g.stars}
		for _, c := range g.level.Coletaveis {
			ls.Coletaveis = append(ls.Coletaveis, c.ID)
		}
		if !g.started.IsZero() {
			ls.StartedAt = g.started.UnixMilli()
		}
		for _, o := range g.level.Objetivos {
			ls.Objetivos = append(ls.Objetivos, ObjState{ID: o.ID, Texto: o.Texto, Done: g.done[o.ID], Fala: o.Fala, Dica: o.Dica})
		}
		s.Level = ls
		s.Kube = g.kubeSnapshot()
		for _, ln := range g.level.Nos {
			if n := g.nodes[ln.Nome]; n != nil {
				n.mu.Lock()
				st := n.st
				if st.Procs == nil {
					st.Procs = []Proc{}
				}
				if st.Listen == nil {
					st.Listen = []int{}
				}
				n.mu.Unlock()
				st.Trancada = g.trancada(n)
				s.Nodes = append(s.Nodes, st)
			} else {
				st := estadoInicial(ln, NodeSpec{Name: ln.Nome, Image: g.image, Network: netName, CPUs: ln.cpus()})
				st.Procs, st.Listen = []Proc{}, []int{}
				s.Nodes = append(s.Nodes, st)
			}
		}
	}
	return s
}

// temProcesso: algum processo com a linha de comando (ou o nome) batendo na regex.
func temProcesso(ps []Proc, re string) bool {
	r := regexp.MustCompile(re)
	for _, p := range ps {
		if r.MatchString(p.Args) || r.MatchString(p.Name) {
			return true
		}
	}
	return false
}

// temCluster: a fase sobe um k3s (o viewport e a demonstração desenham o cluster).
func (l *Level) temCluster() bool {
	for _, n := range l.Nos {
		if n.k3s() {
			return true
		}
	}
	return false
}

// dicasDaFase: quantas dicas a fase oferece (a prova não oferece nenhuma).
func dicasDaFase(l *Level) int {
	if l.Prova {
		return 0
	}
	return len(l.Dicas)
}
