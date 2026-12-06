package main

// As colas: o resumo de bolso de cada fase, um comando por linha. Cada
// estrela ganha vira um ponto de estudo; com eles você compra a cola de uma
// fase concluída, e ela é sua para sempre (fica em colas.json, ao lado do
// progresso). Não é atalho para passar de fase: só existe depois dela.

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

// PrecoCola: duas estrelas. Quem faz tudo com três estrelas compra todas e
// ainda sobra; quem passou raspando escolhe as que mais usa.
const PrecoCola = 2

type ItemCola struct {
	Cmd string `yaml:"cmd" json:"cmd"`
	Faz string `yaml:"faz" json:"faz"`
}

type Colas struct {
	Pontos int `json:"pontos"` // estrelas ganhas no total
	Gastos int `json:"gastos"`
	Preco  int `json:"preco"`
	// as compradas, por fase, com o conteúdo; as que existem mas faltam comprar só aparecem pelo id
	Tem    map[string][]ItemCola `json:"tem"`
	AVenda []string              `json:"aVenda"`
}

func (g *Game) colasPath() string { return filepath.Join(filepath.Dir(g.progPath), "colas.json") }

func (g *Game) carregarColas() {
	g.colas = map[string]int64{}
	if b, err := os.ReadFile(g.colasPath()); err == nil {
		_ = json.Unmarshal(b, &g.colas)
	}
}

// ColasDoJogador: o saldo de pontos, as que você tem e as que pode comprar.
func (g *Game) ColasDoJogador() Colas {
	g.mu.Lock()
	defer g.mu.Unlock()
	c := Colas{Preco: PrecoCola, Tem: map[string][]ItemCola{}, AVenda: []string{}}
	for _, s := range g.progress {
		c.Pontos += s
	}
	for _, l := range g.levels {
		if len(l.Cola) == 0 {
			continue
		}
		if _, ok := g.colas[l.ID]; ok {
			c.Gastos += PrecoCola
			c.Tem[l.ID] = l.Cola
		} else if g.progress[l.ID] > 0 {
			c.AVenda = append(c.AVenda, l.ID)
		}
	}
	return c
}

// ComprarCola: só de fase concluída, só com pontos sobrando, uma vez.
func (g *Game) ComprarCola(id string) error {
	l := g.findLevel(id)
	if l == nil || len(l.Cola) == 0 {
		return fmt.Errorf("a fase %q não tem cola", id)
	}
	c := g.ColasDoJogador()
	g.mu.Lock()
	defer g.mu.Unlock()
	if _, ok := g.colas[id]; ok {
		return fmt.Errorf("essa cola já é sua")
	}
	if g.progress[id] == 0 {
		return fmt.Errorf("conclua a fase antes: a cola resume o que você já fez")
	}
	if c.Pontos-c.Gastos < PrecoCola {
		return fmt.Errorf("faltam pontos de estudo: a cola custa %d★ e você tem %d★", PrecoCola, c.Pontos-c.Gastos)
	}
	g.colas[id] = time.Now().Unix()
	b, _ := json.MarshalIndent(g.colas, "", "  ")
	_ = os.MkdirAll(filepath.Dir(g.progPath), 0o755)
	return os.WriteFile(g.colasPath(), b, 0o644)
}
