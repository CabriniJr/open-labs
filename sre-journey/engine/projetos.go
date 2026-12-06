package main

// Os projetos: a linha de aprendizado depois do tutorial, em cases reais que
// abrem conforme o cargo (engenharia de release, segurança, DevEx…). Cada
// desafio pertence a um projeto; dentro dele as fases abrem em ordem.

import (
	_ "embed"
	"fmt"
	"log"

	"gopkg.in/yaml.v3"
)

//go:embed projetos.yaml
var projetosYAML []byte

type Projeto struct {
	ID      string   `yaml:"id" json:"id"`
	Titulo  string   `yaml:"titulo" json:"titulo"`
	Area    string   `yaml:"area" json:"area"`
	Nivel   string   `yaml:"nivel" json:"nivel"`
	Case    string   `yaml:"case" json:"case"`
	EmBreve []string `yaml:"em_breve" json:"emBreve,omitempty"`
	// open source e local; o que deixa no kit; o que reusa dos anteriores
	Ferramentas []string `yaml:"ferramentas" json:"ferramentas,omitempty"`
	Pecas       []string `yaml:"pecas" json:"pecas,omitempty"`
	Usa         []string `yaml:"usa" json:"usa,omitempty"`
	// projeto de uma empresa (empresas.yaml): só abre trabalhando lá
	Empresa string `yaml:"empresa" json:"empresa,omitempty"`
}

var areasDeProjeto = map[string]bool{"operacao": true, "plataforma": true, "release": true, "automacao": true, "seguranca": true, "devex": true, "observabilidade": true, "sre": true}

// cargoDoNome: o índice em Cargos (-1 se não existe).
func cargoDoNome(nome string) int {
	for i, c := range Cargos {
		if c.Nome == nome {
			return i
		}
	}
	return -1
}

func lerProjetos(b []byte) ([]Projeto, error) {
	var ps []Projeto
	if err := yaml.Unmarshal(b, &ps); err != nil {
		return nil, err
	}
	vistos := map[string]bool{}
	for _, p := range ps {
		switch {
		case p.ID == "" || p.Titulo == "" || p.Case == "":
			return nil, fmt.Errorf("projeto %q: id, titulo e case são obrigatórios", p.ID)
		case vistos[p.ID]:
			return nil, fmt.Errorf("projeto %q repetido", p.ID)
		case cargoDoNome(p.Nivel) < 1:
			return nil, fmt.Errorf("projeto %q: nivel %q não é um cargo", p.ID, p.Nivel)
		case !areasDeProjeto[p.Area]:
			return nil, fmt.Errorf("projeto %q: área %q desconhecida", p.ID, p.Area)
		}
		vistos[p.ID] = true
	}
	return ps, nil
}

// Projetos: o catálogo embutido, na ordem do arquivo (que é a da carreira).
var Projetos = func() []Projeto {
	ps, err := lerProjetos(projetosYAML)
	if err != nil {
		log.Fatalf("projetos.yaml: %v", err)
	}
	return ps
}()

func projetoPorID(id string) *Projeto {
	for i := range Projetos {
		if Projetos[i].ID == id {
			return &Projetos[i]
		}
	}
	return nil
}

// nivelDoProjeto: o cargo mínimo (1 = Estagiário quando o projeto não existe).
func nivelDoProjeto(id string) int {
	if p := projetoPorID(id); p != nil {
		return cargoDoNome(p.Nivel)
	}
	return 1
}

// ProjetoInfo: o que a tela dos Níveis mostra de cada projeto.
type ProjetoInfo struct {
	Projeto
	NivelIdx int  `json:"nivelIdx"`
	Aberto   bool `json:"aberto"` // o seu cargo já alcança
	Fases    int  `json:"fases"`  // quantas fases jogáveis ele tem hoje
}

func (g *Game) ProjetosInfo() []ProjetoInfo {
	g.mu.Lock()
	defer g.mu.Unlock()
	cargo := 1
	if g.eco != nil {
		cargo = g.eco.Cargo
	}
	var out []ProjetoInfo
	for _, p := range Projetos {
		pi := ProjetoInfo{Projeto: p, NivelIdx: cargoDoNome(p.Nivel)}
		pi.Aberto = g.unlockAll || cargo >= pi.NivelIdx
		for _, l := range g.levels {
			if l.Projeto == p.ID {
				pi.Fases++
			}
		}
		out = append(out, pi)
	}
	return out
}

// empresaDoProjeto: a empresa dona do projeto ("" = qualquer uma).
func empresaDoProjeto(id string) string {
	if p := projetoPorID(id); p != nil {
		return p.Empresa
	}
	return ""
}
