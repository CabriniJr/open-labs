package main

// A economia ligada ao jogo: o relógio, o que fase e entrevista mudam no
// bolso, o console da nuvem e o que vai no snapshot.

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
)

//go:embed entrevistas.yaml
var entrevistasYAML []byte

func carregarBanco() []Questao {
	var b []Questao
	if err := yaml.Unmarshal(entrevistasYAML, &b); err != nil {
		log.Fatalf("entrevistas.yaml: %v", err)
	}
	return b
}

func (g *Game) ecoPath() string { return filepath.Join(filepath.Dir(g.progPath), "economia.json") }

func (g *Game) carregarEco() {
	g.eco = NovaEco()
	b, err := os.ReadFile(g.ecoPath())
	if err != nil {
		return
	}
	var e Eco
	if json.Unmarshal(b, &e) != nil {
		return
	}
	if e.Pago == nil {
		e.Pago = map[string]float64{}
	}
	if e.Entrevista != nil && len(e.Entrevista.certas) == 0 {
		e.Entrevista = nil // o gabarito não vai para o disco: entrevista interrompida, perdida
	}
	for _, p := range e.Produtos {
		if p.Maquinas == nil {
			p.Maquinas = map[string]int{}
		}
	}
	g.eco = &e
}

// aprendeu: o que as fases já feitas ensinaram vira capacidade em prod. O
// conhecimento sobrevive ao Recomeçar (as estrelas também).
func (g *Game) aprendeu() {
	for _, l := range g.levels {
		if g.progress[l.ID] > 0 {
			for _, c := range l.Habilita {
				if g.eco.Capacidades == nil {
					g.eco.Capacidades = map[string]bool{}
				}
				g.eco.Capacidades[c] = true
			}
		}
	}
	for id := range g.eco.Certificados {
		if c := certificacaoPorID(id); c != nil {
			g.eco.aprenderCert(c)
		}
	}
}

// salvarEco: chamar com g.mu travado.
func (g *Game) salvarEco() {
	if g.progPath == "" {
		return
	}
	b, err := json.MarshalIndent(g.eco, "", " ")
	if err != nil {
		return
	}
	_ = os.MkdirAll(filepath.Dir(g.progPath), 0o755)
	_ = os.WriteFile(g.ecoPath(), b, 0o644)
}

// estrelas: as da campanha. Certificação é estudo e não conta para cargo.
func (g *Game) estrelas() int {
	cert := map[string]bool{}
	for _, l := range g.levels {
		if l.Certificacao != "" {
			cert[l.ID] = true
		}
	}
	n := 0
	for id, s := range g.progress {
		if !cert[id] {
			n += s
		}
	}
	return n
}

// gastarTempo: um comando digitado numa máquina da fase custa horas de
// trabalho (tempo.go). Só conta com a fase rodando.
func (g *Game) gastarTempo(node, cmd string) {
	a := custoDe(cmd)
	g.mu.Lock()
	// a POC em par é aula: não gasta horas
	if g.level == nil || g.level.emPar() || g.level.Certificacao != "" || g.status != "running" || g.completed || g.eco.Fim != nil || g.eco.Entrevista != nil {
		g.mu.Unlock()
		return
	}
	if g.rng == nil {
		g.rng = rng()
	}
	avisos := g.eco.Trabalhar(a.Horas, g.rng)
	restam := g.eco.HorasRestantes()
	g.salvarEco()
	g.mu.Unlock()
	g.emit(Event{Kind: "tempo", Node: node, OK: true, Text: fmt.Sprintf("%s · %s (restam %s hoje)", a.Nome, fmtHoras(a.Horas), fmtHoras(restam))})
	for _, s := range avisos {
		g.emit(Event{Kind: "grana", OK: !avisoRuim(s), Text: s})
	}
	g.changed()
}

// relogio: um segundo real por vez. O tempo só anda com alguém olhando e com
// algo em jogo: uma fase em andamento ou máquinas ligadas em prod.
func (g *Game) relogio() {
	rng := rand.New(rand.NewSource(time.Now().UnixNano()))
	t := time.NewTicker(time.Second)
	defer t.Stop()
	for range t.C {
		olhando := g.hub.n() > 0
		g.mu.Lock()
		emFase := g.level != nil && !g.level.emPar() && g.level.Certificacao == "" && g.status == "running" && !g.completed
		// na Faculdade o tempo não corre: estudar não tem limite nem custa horas
		corre := olhando && g.estudando == "" && g.eco.Fim == nil && g.eco.Entrevista == nil && (emFase || g.eco.TemProd())
		mudou := corre != g.eco.Correndo
		g.eco.Correndo = corre
		var avisos []string
		if corre {
			dia := int(g.eco.Dia)
			avisos = g.eco.Avancar(1/segundosParadoDia, rng) // parado: devagar
			mudou = true
			if int(g.eco.Dia) != dia || len(avisos) > 0 {
				g.salvarEco()
			}
		}
		if g.avisarRevisao(time.Now()) {
			mudou = true
		}
		g.mu.Unlock()
		for _, a := range avisos {
			g.emit(Event{Kind: "grana", OK: !avisoRuim(a), Text: a})
		}
		if mudou {
			g.changed()
		}
	}
}

// pagarEntrega: chamar com g.mu travado, quando a fase acaba.
func (g *Game) pagarEntrega(l *Level, estrelas int) Entrega {
	tinha := g.eco.Contas
	en := g.eco.Entrega(l, estrelas)
	// o tutorial é estudo, não emprego: as contas fixas chegam quando ele acaba
	fimTutorial := true
	for _, x := range g.levels {
		if x.Tutorial > 0 && g.progress[x.ID] == 0 && x.ID != l.ID {
			fimTutorial = false
		}
	}
	if !tinha && fimTutorial {
		g.eco.Contas = true
		g.eco.lanca("Acabou a moleza: você saiu de casa", 0)
		msg := fmt.Sprintf("Acabou a moleza: você saiu de casa. Agora tem aluguel, internet e celular todo mês (%s) e o mercado é por sua conta.", brl(g.eco.TotalContas()))
		// depois da comemoração da fase, senão ela passa por cima
		go func() { time.Sleep(7 * time.Second); g.emit(Event{Kind: "grana", OK: false, Text: msg}) }()
	}
	g.salvarEco()
	return en
}

// EcoSnap é o que a UI recebe: o estado e o que dá para fazer com ele.
type EcoSnap struct {
	*Eco
	Estrelas      int           `json:"estrelas"`
	XP            int           `json:"xp"`
	CargoAt       Cargo         `json:"cargoAtual"`
	Proximo       *Cargo        `json:"proximo,omitempty"`
	Elegivel      bool          `json:"elegivel"`
	PDI           bool          `json:"pdi"`
	PorquePDI     string        `json:"porquePDI,omitempty"`
	PrecisaTrilha bool          `json:"precisaTrilha"`
	Previa        *Avaliacao    `json:"previa,omitempty"`
	Bots          int           `json:"bots"`
	ObsLiberada   bool          `json:"obsLiberada"`
	ObsPreco      float64       `json:"obsPreco"`
	Cargos        []Cargo       `json:"cargos"`
	Catalogo      []TipoMaquina `json:"catalogo"`
	Limite        float64       `json:"limite"`
	Vida          float64       `json:"custoDeVida"`
	Contas        float64       `json:"contasMes"`
	HorasDia      float64       `json:"horasDia"`
	SegHora       float64       `json:"segundosPorHora"`
	Restam        float64       `json:"horasRestantes"`
}

// ecoJSON: chamar com g.mu travado. Serializa já, para o snapshot não
// correr junto com o relógio.
func (g *Game) ecoJSON() json.RawMessage {
	g.eco.ChefaoPendente = g.chefaoPendente()
	s := EcoSnap{Eco: g.eco, Estrelas: g.estrelas(), XP: g.xp(), CargoAt: Cargos[g.eco.Cargo], Catalogo: Catalogo, Limite: LimiteCheque, Vida: g.eco.custoDeVida(), Contas: g.eco.TotalContas(), HorasDia: HorasPorDia, SegHora: SegundosPorHora, Restam: g.eco.HorasRestantes()}
	if alvo, ok := g.eco.ProximoCargo(s.XP); alvo > 0 {
		c := Cargos[alvo]
		s.Proximo, s.Elegivel = &c, ok && g.eco.EsperaAte <= g.eco.Dia
	}
	s.CargoAt.Salario = g.eco.salarioAtual() // o negociado, não o da tabela
	s.PDI, s.PorquePDI = g.eco.PodePDI(s.XP)
	s.PrecisaTrilha, s.Bots, s.Cargos = g.eco.PrecisaTrilha(), g.eco.Bots(), Cargos
	s.ObsLiberada, s.ObsPreco = g.eco.Capacidades["observabilidade"], ObsPrecoDia
	if g.eco.empregado() {
		p := g.eco.Previa()
		s.Previa = &p
	}
	b, _ := json.Marshal(s)
	return b
}

// ---------- API ----------

// avisoRuim: o balão sai vermelho (alerta, reclamação, demissão, quebra)
func avisoRuim(a string) bool {
	for _, p := range []string{"BAD", "ALERTA", "Cliente reclamou", "Você foi demitido", "Demitido"} {
		if strings.HasPrefix(a, p) {
			return true
		}
	}
	return strings.Contains(a, "banco") || strings.Contains(a, "Advertência")
}

func rng() *rand.Rand { return rand.New(rand.NewSource(time.Now().UnixNano())) }

func (s *Server) economia(w http.ResponseWriter, r *http.Request) {
	g := s.g
	var body struct {
		Produto   string `json:"produto"`
		Tipo      string `json:"tipo"` // máquina, ou entrevista: externa | pdi
		Delta     int    `json:"delta"`
		Respostas []int  `json:"respostas"`
		Acao      string `json:"acao"` // resolver: rollback | reiniciar | circuit
		On        bool   `json:"on"`   // obs, plantonista
		Trilha    string `json:"trilha"`
	}
	if r.Method != "POST" {
		http.Error(w, "use POST", http.StatusMethodNotAllowed)
		return
	}
	if r.ContentLength > 0 {
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<14)).Decode(&body); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
	}
	g.mu.Lock()
	var res any
	var err error
	switch strings.TrimPrefix(r.URL.Path, "/api/eco/") {
	case "maquinas":
		err = g.eco.Maquinas(body.Produto, body.Tipo, body.Delta)
	case "reservar":
		err = g.eco.Reservar(body.Produto)
	case "entrevista":
		if g.eco.Cargo == 0 && !g.tutorialFeito() && !g.unlockAll {
			err = fmt.Errorf("a vaga de Estagiário pede o tutorial inteiro: termine as fases do tutorial primeiro")
			break
		}
		g.eco.ChefaoPendente = g.chefaoPendente()
		res, err = g.eco.ComecaEntrevista(body.Tipo, g.xp(), g.banco, rng())
	case "entrevista/responder":
		var r ResultadoEntrevista
		r, err = g.eco.Responder(body.Respostas, rng())
		res = r
		switch {
		case err != nil:
		case r.Demitido:
			defer g.emit(Event{Kind: "grana", OK: false, Text: "Demitido: o Marcão viu seu \"open to work\""})
		case r.Passou:
			defer g.emit(Event{Kind: "grana", OK: true, Text: r.Fala})
		}
	case "trilha":
		err = g.eco.EscolherTrilha(body.Trilha)
	case "obs":
		err = g.eco.Observabilidade(body.Produto, body.On)
	case "plantonista":
		err = g.eco.EscalarPlantonista(body.Produto, body.On)
	case "resolver":
		var msg string
		msg, err = g.eco.Resolver(body.Produto, body.Acao, rng())
		if err == nil {
			defer g.emit(Event{Kind: "grana", OK: true, Text: msg})
		} else if strings.HasPrefix(err.Error(), "não resolveu") {
			defer g.emit(Event{Kind: "grana", OK: false, Text: "Ação errada: " + err.Error()})
		}
	case "recomecar":
		if g.eco.Fim == nil {
			err = fmt.Errorf("ainda dá para virar o jogo: recomeçar só depois do bad ending")
		} else {
			g.eco = g.eco.Recomecar()
			g.aprendeu()
		}
	default:
		g.mu.Unlock()
		http.NotFound(w, r)
		return
	}
	if err == nil {
		g.salvarEco()
	}
	g.mu.Unlock()
	g.changed()
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if res == nil {
		res = map[string]bool{"ok": true}
	}
	writeJSON(w, res)
}
