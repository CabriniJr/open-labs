package main

// O catálogo de habilidades e os capítulos (habilidades.yaml). Capítulo é o
// cargo: muda a escala e os temas; a barra de XP anda dentro dele. Habilidade
// é o que a fase ensina e o plantão revisa.

import (
	_ "embed"

	"gopkg.in/yaml.v3"
)

//go:embed habilidades.yaml
var habilidadesYAML []byte

type Capitulo struct {
	ID     string `yaml:"id" json:"id"`
	Titulo string `yaml:"titulo" json:"titulo"`
	Ico    string `yaml:"ico" json:"ico"`
	Cargo  string `yaml:"cargo" json:"cargo"`
	XPDe   int    `yaml:"xp_de" json:"xpDe"`
	XPAte  int    `yaml:"xp_ate" json:"xpAte"`
	Ensina string `yaml:"ensina" json:"ensina"`
}

type Habilidade struct {
	ID       string `yaml:"id" json:"id"`
	Nome     string `yaml:"nome" json:"nome"`
	Area     string `yaml:"area" json:"area"`
	Capitulo string `yaml:"capitulo" json:"capitulo"`
}

var Capitulos, Habilidades = func() ([]Capitulo, []Habilidade) {
	var c struct {
		Capitulos   []Capitulo   `yaml:"capitulos"`
		Habilidades []Habilidade `yaml:"habilidades"`
	}
	if err := yaml.Unmarshal(habilidadesYAML, &c); err != nil {
		panic("habilidades.yaml: " + err.Error())
	}
	return c.Capitulos, c.Habilidades
}()

func habilidade(id string) (Habilidade, bool) {
	for _, h := range Habilidades {
		if h.ID == id {
			return h, true
		}
	}
	return Habilidade{}, false
}

// capituloIdx: a posição do capítulo (-1 se não existe).
func capituloIdx(id string) int {
	for i, c := range Capitulos {
		if c.ID == id {
			return i
		}
	}
	return -1
}
