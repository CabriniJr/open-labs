package main

// O domínio no Game: habilidades.json ao lado do progresso (por usuário),
// XP pago na conclusão de fase, plantão e certificação, e GET /api/progresso.

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"time"
)

func (g *Game) dominioPath() string {
	return filepath.Join(filepath.Dir(g.progPath), "habilidades.json")
}

// carregarDominio: chamar com g.mu travado (ou antes do Game existir para os outros).
func (g *Game) carregarDominio() {
	d := NovoDominio()
	if b, err := os.ReadFile(g.dominioPath()); err == nil && json.Unmarshal(b, d) == nil {
		if d.Hab == nil {
			d.Hab = map[string]*EstadoHab{}
		}
		if d.Pago == nil {
			d.Pago = map[string]int{}
		}
		if d.Chefoes == nil {
			d.Chefoes = map[string]bool{}
		}
		if d.Certs == nil {
			d.Certs = map[string]bool{}
		}
		g.dominio = d
		return
	}
	certs := 0
	if g.eco != nil {
		certs = len(g.eco.Certificados)
	}
	g.dominio = MigrarDasEstrelas(g.levels, g.progress, certs)
	if g.eco != nil {
		for id := range g.eco.Certificados { // map[string]float64: id → dia
			g.dominio.Certs[id] = true
		}
	}
	g.salvarDominio()
}

func (g *Game) salvarDominio() {
	b, err := json.MarshalIndent(g.dominio, "", "  ")
	if err != nil {
		return
	}
	_ = os.MkdirAll(filepath.Dir(g.progPath), 0o755)
	_ = os.WriteFile(g.dominioPath(), b, 0o644)
}

// pagarXPFase: com g.mu travado. Grava e devolve o ganho.
func (g *Game) pagarXPFase(l *Level, estrelas int) int {
	ganho := g.dominio.Fase(l, estrelas, time.Now())
	g.salvarDominio()
	return ganho
}

func (g *Game) pagarXPCertificacao(id string) int {
	ganho := g.dominio.Certificacao(id)
	g.salvarDominio()
	return ganho
}

// xp: com g.mu travado.
func (g *Game) xp() int { return g.dominio.XP }

// ---------- GET /api/progresso ----------

type HabInfo struct {
	Habilidade
	Estagio Estagio `json:"estagio"`
	Caixa   int     `json:"caixa"`
	Proxima int64   `json:"proxima,omitempty"`  // unix
	Ensina  string  `json:"ensinaEm,omitempty"` // id da fase que ensina
}

type ProgressoInfo struct {
	XP        int             `json:"xp"`
	Capitulo  Capitulo        `json:"capitulo"`
	Frac      float64         `json:"frac"`
	Capitulos []Capitulo      `json:"capitulos"`
	Abertos   int             `json:"abertos"` // capítulos abertos (índice do atual + 1)
	Chefoes   map[string]bool `json:"chefoes"`
	Chefao    string          `json:"chefao,omitempty"` // id da fase-chefão do capítulo atual
	Hab       []HabInfo       `json:"hab"`
	Vencidas  int             `json:"vencidas"`
	PagosHoje int             `json:"pagosHoje"`
}

func (g *Game) Progresso() ProgressoInfo {
	g.mu.Lock()
	defer g.mu.Unlock()
	agora := time.Now()
	c, f := CapituloDoXP(g.dominio.XP)
	p := ProgressoInfo{XP: g.dominio.XP, Capitulo: c, Frac: f, Capitulos: Capitulos, Abertos: g.capitulosAbertos(), Chefoes: g.dominio.Chefoes}
	for _, l := range g.levels {
		if l.Chefao && l.Capitulo == c.ID {
			p.Chefao = l.ID
		}
	}
	ensinaEm := map[string]string{}
	for _, l := range g.levels {
		for _, h := range l.Ensina {
			if ensinaEm[h] == "" {
				ensinaEm[h] = l.ID
			}
		}
	}
	for _, h := range Habilidades {
		hi := HabInfo{Habilidade: h, Ensina: ensinaEm[h.ID]}
		if e := g.dominio.Hab[h.ID]; e != nil {
			hi.Estagio, hi.Caixa = e.Estagio, e.Caixa
			if !e.Proxima.IsZero() {
				hi.Proxima = e.Proxima.Unix()
			}
		}
		p.Hab = append(p.Hab, hi)
	}
	sort.SliceStable(p.Hab, func(i, j int) bool { return capituloIdx(p.Hab[i].Capitulo) < capituloIdx(p.Hab[j].Capitulo) })
	p.Vencidas = len(g.dominio.Vencidas(agora))
	if g.dominio.Dia == agora.Format("2006-01-02") {
		p.PagosHoje = g.dominio.PagosDia
	}
	return p
}

// capitulosAbertos: com g.mu travado. Abre o capítulo do XP atual e todos os
// anteriores; o capítulo do cargo também conta (quem já foi promovido).
func (g *Game) capitulosAbertos() int {
	c, _ := CapituloDoXP(g.dominio.XP)
	n := capituloIdx(c.ID) + 1
	if g.eco != nil {
		for i, cp := range Capitulos {
			if Cargos[g.eco.Cargo].Nome == cp.Cargo && i+1 > n {
				n = i + 1
			}
		}
	}
	return n
}

func (s *Server) progresso(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "use GET", http.StatusMethodNotAllowed)
		return
	}
	writeJSON(w, s.g.Progresso())
}

// cargoIdx: a posição do cargo pelo nome (-1 se não existe).
func cargoIdx(nome string) int {
	for i, c := range Cargos {
		if c.Nome == nome {
			return i
		}
	}
	return -1
}

// capituloDoCargo: o capítulo em que o cargo está (o último que começa num
// cargo igual ou abaixo dele).
func capituloDoCargo(cargo int) Capitulo {
	c := Capitulos[0]
	for _, cp := range Capitulos {
		if i := cargoIdx(cp.Cargo); i >= 0 && i <= cargo {
			c = cp
		}
	}
	return c
}

// chefaoPendente: com g.mu travado. O capítulo atual (pelo cargo) cujo chefão
// falta, se o próximo cargo abre um capítulo novo; "" se não trava. Capítulo
// sem chefão escrito ainda não trava.
func (g *Game) chefaoPendente() string {
	if g.eco == nil || g.dominio == nil {
		return ""
	}
	alvo := proximoDe(g.eco.Cargo, g.eco.Trilha)
	if alvo <= 0 {
		return ""
	}
	novo := false
	for _, cp := range Capitulos {
		if cp.Cargo == Cargos[alvo].Nome {
			novo = true
		}
	}
	if !novo {
		return ""
	}
	atual := capituloDoCargo(g.eco.Cargo)
	for _, l := range g.levels {
		if l.Chefao && l.Capitulo == atual.ID && !g.dominio.Chefoes[atual.ID] {
			return atual.Titulo
		}
	}
	return ""
}
