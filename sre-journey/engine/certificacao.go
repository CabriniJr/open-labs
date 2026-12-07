// Certificações: trilhas fora do tycoon com o mesmo fluxo de ensino (aula em
// par, desafio, prova), mais fundas que a campanha. Passar na prova dá a
// certificação: aura para o jogador e conhecimento (capacidades).
package main

import (
	_ "embed"
	"fmt"
	"net/http"
	"sort"

	"gopkg.in/yaml.v3"
)

//go:embed certificacoes.yaml
var certificacoesYAML []byte

type Certificacao struct {
	ID        string   `yaml:"id" json:"id"`
	Sigla     string   `yaml:"sigla" json:"sigla"`
	Titulo    string   `yaml:"titulo" json:"titulo"`
	Emissor   string   `yaml:"emissor" json:"emissor"`
	Descricao string   `yaml:"descricao" json:"descricao"`
	Aura      int      `yaml:"aura" json:"aura"`
	Habilita  []string `yaml:"habilita" json:"habilita,omitempty"`
	// requer: outra certificação que precisa estar obtida (a prova dela com
	// 3 estrelas) antes da primeira fase desta abrir
	Requer string `yaml:"requer" json:"requer,omitempty"`
	Fases     []string `yaml:"fases" json:"fases"`
}

var certificacoes = func() []Certificacao {
	var cs []Certificacao
	if err := yaml.Unmarshal(certificacoesYAML, &cs); err != nil {
		panic(fmt.Sprintf("certificacoes.yaml: %v", err))
	}
	return cs
}()

func certificacaoPorID(id string) *Certificacao {
	for i := range certificacoes {
		if certificacoes[i].ID == id {
			return &certificacoes[i]
		}
	}
	return nil
}

func (e *Eco) aprenderCert(c *Certificacao) {
	for _, h := range c.Habilita {
		if e.Capacidades == nil {
			e.Capacidades = map[string]bool{}
		}
		e.Capacidades[h] = true
	}
}

// Certificar grava a certificação (uma vez só). Devolve nil se já tinha.
func (e *Eco) Certificar(id string) *Certificacao {
	c := certificacaoPorID(id)
	if c == nil {
		return nil
	}
	if _, ja := e.Certificados[id]; ja {
		return nil
	}
	if e.Certificados == nil {
		e.Certificados = map[string]float64{}
	}
	e.Certificados[id] = e.Dia
	e.aprenderCert(c)
	e.lanca("Certificação: "+c.Titulo+" ("+c.Sigla+")", 0)
	return c
}

// AuraDoJogador: a soma das certificações que ele tem.
func (e *Eco) AuraDoJogador() int {
	t := 0
	for id := range e.Certificados {
		if c := certificacaoPorID(id); c != nil {
			t += c.Aura
		}
	}
	return t
}

// validarCertificacoes: cada trilha aponta para fases que existem, que dizem
// pertencer a ela, e a última (e só ela) é a prova.
func validarCertificacoes(levels []*Level) error {
	por := map[string]*Level{}
	for _, l := range levels {
		por[l.ID] = l
	}
	vistas := map[string]bool{}
	antes := map[string]bool{}
	for _, c := range certificacoes {
		if c.Requer != "" && !antes[c.Requer] {
			return fmt.Errorf("certificação %s: requer %q, que precisa vir antes na lista", c.ID, c.Requer)
		}
		antes[c.ID] = true
		if c.ID == "" || c.Sigla == "" || c.Aura <= 0 || len(c.Fases) < 2 {
			return fmt.Errorf("certificação %q: precisa de id, sigla, aura e pelo menos aula + prova", c.ID)
		}
		for i, id := range c.Fases {
			l := por[id]
			if l == nil {
				return fmt.Errorf("certificação %s: fase %s não existe", c.ID, id)
			}
			if l.Certificacao != c.ID {
				return fmt.Errorf("certificação %s: a fase %s diz certificacao %q", c.ID, id, l.Certificacao)
			}
			if l.Prova != (i == len(c.Fases)-1) {
				return fmt.Errorf("certificação %s: só a última fase (%s) é a prova", c.ID, c.Fases[len(c.Fases)-1])
			}
			if l.Prova && (l.TempoMax == 0 || l.emPar()) {
				return fmt.Errorf("certificação %s: a prova precisa de tempo_max e não pode ser em par", c.ID)
			}
			vistas[id] = true
		}
	}
	for _, l := range levels {
		if l.Certificacao != "" && !vistas[l.ID] {
			return fmt.Errorf("fase %s diz certificacao %q mas não está na lista dela", l.ID, l.Certificacao)
		}
		if l.Certificacao != "" && (l.Tutorial > 0 || l.Projeto != "") {
			return fmt.Errorf("fase %s: certificação é fora do tycoon (sem tutorial e sem projeto)", l.ID)
		}
	}
	return nil
}

// ---------- API ----------

type PassoCert struct {
	ID       string `json:"id"`
	Titulo   string `json:"titulo"`
	Papel    string `json:"papel"` // aula | desafio | prova
	Estrelas int    `json:"estrelas"`
	Aberta   bool   `json:"aberta"`
	TempoMax int    `json:"tempoMax,omitempty"`
}

type CertInfo struct {
	Certificacao
	Passos []PassoCert `json:"passos"`
	Obtida bool        `json:"obtida"`
	Dia    float64     `json:"dia,omitempty"`
}

type CertsResp struct {
	Certificacoes []CertInfo `json:"certificacoes"`
	Aura          int        `json:"aura"`
}

func (g *Game) Certificacoes() CertsResp {
	g.mu.Lock()
	defer g.mu.Unlock()
	cargo := 1
	if g.eco != nil {
		cargo = g.eco.Cargo
	}
	travas := destravasNa(g.levels, g.progress, cargo, g.unlockAll, g.empresaAtual())
	idx := map[string]int{}
	for i, l := range g.levels {
		idx[l.ID] = i
	}
	out := CertsResp{}
	for _, c := range certificacoes {
		ci := CertInfo{Certificacao: c}
		for _, id := range c.Fases {
			i := idx[id]
			l := g.levels[i]
			papel := "desafio"
			if l.emPar() {
				papel = "aula"
			} else if l.Prova {
				papel = "prova"
			}
			ci.Passos = append(ci.Passos, PassoCert{ID: l.ID, Titulo: l.Titulo, Papel: papel, Estrelas: g.progress[l.ID], Aberta: travas[i] == "", TempoMax: l.TempoMax})
		}
		if g.eco != nil {
			if d, ok := g.eco.Certificados[c.ID]; ok {
				ci.Obtida, ci.Dia = true, d
			}
		}
		out.Certificacoes = append(out.Certificacoes, ci)
	}
	sort.SliceStable(out.Certificacoes, func(i, j int) bool { return out.Certificacoes[i].Obtida && !out.Certificacoes[j].Obtida })
	if g.eco != nil {
		out.Aura = g.eco.AuraDoJogador()
	}
	return out
}

func (s *Server) certificacoesAPI(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, s.g.Certificacoes())
}

// certRequerOk: a certificação que esta requer já foi obtida (a prova dela
// com 3 estrelas). Sem requer, sempre.
func certRequerOk(c *Certificacao, progress map[string]int) bool {
	if c == nil || c.Requer == "" {
		return true
	}
	r := certificacaoPorID(c.Requer)
	return r != nil && progress[r.Fases[len(r.Fases)-1]] >= 3
}
