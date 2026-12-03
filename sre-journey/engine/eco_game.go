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

func (g *Game) estrelas() int {
	n := 0
	for _, s := range g.progress {
		n += s
	}
	return n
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
		emFase := g.level != nil && g.status == "running" && !g.completed
		corre := olhando && g.eco.Fim == nil && g.eco.Entrevista == nil && (emFase || g.eco.TemProd())
		mudou := corre != g.eco.Correndo
		g.eco.Correndo = corre
		var avisos []string
		if corre {
			dia := int(g.eco.Dia)
			avisos = g.eco.Avancar(1/SegundosPorDia, rng)
			mudou = true
			if int(g.eco.Dia) != dia || len(avisos) > 0 {
				g.salvarEco()
			}
		}
		g.mu.Unlock()
		for _, a := range avisos {
			g.emit(Event{Kind: "grana", OK: !strings.HasPrefix(a, "BAD") && !strings.Contains(a, "banco"), Text: a})
		}
		if mudou {
			g.changed()
		}
	}
}

// pagarEntrega: chamar com g.mu travado, quando a fase acaba.
func (g *Game) pagarEntrega(l *Level, estrelas int) Entrega {
	en := g.eco.Entrega(l, estrelas)
	g.salvarEco()
	return en
}

// EcoSnap é o que a UI recebe: o estado e o que dá para fazer com ele.
type EcoSnap struct {
	*Eco
	Estrelas int           `json:"estrelas"`
	CargoAt  Cargo         `json:"cargoAtual"`
	Proximo  *Cargo        `json:"proximo,omitempty"`
	Elegivel bool          `json:"elegivel"`
	Catalogo []TipoMaquina `json:"catalogo"`
	Limite   float64       `json:"limite"`
	Vida     float64       `json:"custoDeVida"`
	SegDia   float64       `json:"segundosPorDia"`
}

// ecoJSON: chamar com g.mu travado. Serializa já, para o snapshot não
// correr junto com o relógio.
func (g *Game) ecoJSON() json.RawMessage {
	s := EcoSnap{Eco: g.eco, Estrelas: g.estrelas(), CargoAt: Cargos[g.eco.Cargo], Catalogo: Catalogo, Limite: LimiteCheque, Vida: CustoDeVida, SegDia: SegundosPorDia}
	if alvo, ok := g.eco.ProximoCargo(s.Estrelas); alvo > 0 {
		c := Cargos[alvo]
		s.Proximo, s.Elegivel = &c, ok && g.eco.EsperaAte <= g.eco.Dia
	}
	b, _ := json.Marshal(s)
	return b
}

// ---------- API ----------

func (s *Server) economia(w http.ResponseWriter, r *http.Request) {
	g := s.g
	var body struct {
		Produto   string `json:"produto"`
		Tipo      string `json:"tipo"`
		Delta     int    `json:"delta"`
		Respostas []int  `json:"respostas"`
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
		res, err = g.eco.ComecaEntrevista(g.estrelas(), g.banco, rand.New(rand.NewSource(time.Now().UnixNano())))
	case "entrevista/responder":
		res, err = g.eco.Responder(body.Respostas)
	case "recomecar":
		if g.eco.Fim == nil {
			err = fmt.Errorf("ainda dá para virar o jogo: recomeçar só depois do bad ending")
		} else {
			g.eco = g.eco.Recomecar()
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
