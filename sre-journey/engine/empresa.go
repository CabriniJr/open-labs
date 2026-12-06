// As empresas do tycoon de plataforma (empresas.yaml) e o roteiro de cada
// uma (roteiros/*.yaml).
package main

import (
	_ "embed"
	"embed"
	"fmt"

	"gopkg.in/yaml.v3"
)

//go:embed empresas.yaml
var empresasYAML []byte

//go:embed roteiros/*.yaml
var roteirosFS embed.FS

type TimeSpec struct {
	ID   string   `yaml:"id" json:"id"`
	Nome string   `yaml:"nome" json:"nome"`
	Devs int      `yaml:"devs" json:"devs"`
	Apps []string `yaml:"apps" json:"apps"`
	// a empresa cresce: devs contratados por mês, até o teto
	Cresce  float64 `yaml:"cresce" json:"cresce,omitempty"`
	MaxDevs int     `yaml:"max_devs" json:"maxDevs,omitempty"`
}

// devsNoDia: quantos devs o time tem depois de "desde" dias na empresa.
func (t TimeSpec) devsNoDia(desde float64) int {
	n := t.Devs + int(desde/DiasPorMes*t.Cresce)
	if t.MaxDevs > 0 && n > t.MaxDevs {
		n = t.MaxDevs
	}
	return n
}

type VagaSpec struct {
	ID        string  `yaml:"id" json:"id"`
	Titulo    string  `yaml:"titulo" json:"titulo"`
	Custo     float64 `yaml:"custo" json:"custo"`
	Fase      string  `yaml:"fase" json:"fase"`
	Descricao string  `yaml:"descricao" json:"descricao"`
}

type Empresa struct {
	ID            string     `yaml:"id" json:"id"`
	Nome          string     `yaml:"nome" json:"nome"`
	Parodia       string     `yaml:"parodia" json:"-"`
	CargoMinimo   string     `yaml:"cargo_minimo" json:"cargoMinimo"`
	Salario       float64    `yaml:"salario" json:"salario"`
	Orcamento     float64    `yaml:"orcamento" json:"orcamento"`
	Recrutador    string     `yaml:"recrutador" json:"recrutador"`
	Oferta        string     `yaml:"oferta" json:"-"`
	MarcaoChegada string     `yaml:"marcao_chegada" json:"-"`
	PapelDeParede string     `yaml:"papel_de_parede" json:"papelDeParede,omitempty"`
	// porte: pequena (um andar) | media (um prédio) | multinacional (núcleos).
	// É a escala do que se ensina lá (compose → k8s → arquitetura de carga).
	Porte string `yaml:"porte" json:"porte"`
	Times         []TimeSpec `yaml:"times" json:"times"`
	Vagas         []VagaSpec `yaml:"vagas" json:"vagas"`
	Roteiro       string     `yaml:"roteiro" json:"-"`
}

func (e Empresa) vaga(id string) *VagaSpec {
	for i := range e.Vagas {
		if e.Vagas[i].ID == id {
			return &e.Vagas[i]
		}
	}
	return nil
}

func lerEmpresas(b []byte) ([]Empresa, error) {
	var es []Empresa
	if err := yaml.Unmarshal(b, &es); err != nil {
		return nil, err
	}
	for _, e := range es {
		switch {
		case !idValido(e.ID) || e.Nome == "":
			return nil, fmt.Errorf("empresa %q: id e nome", e.ID)
		case cargoDoNome(e.CargoMinimo) < 1:
			return nil, fmt.Errorf("empresa %s: cargo_minimo %q não existe", e.ID, e.CargoMinimo)
		case e.Porte != "pequena" && e.Porte != "media" && e.Porte != "multinacional":
			return nil, fmt.Errorf("empresa %s: porte %q (pequena | media | multinacional)", e.ID, e.Porte)
		case len(e.Times) == 0 || e.Oferta == "" || e.MarcaoChegada == "":
			return nil, fmt.Errorf("empresa %s: precisa de times, oferta e marcao_chegada", e.ID)
		}
	}
	return es, nil
}

var Empresas = func() []Empresa {
	es, err := lerEmpresas(empresasYAML)
	if err != nil {
		panic("empresas.yaml: " + err.Error())
	}
	return es
}()

func empresaPorID(id string) *Empresa {
	for i := range Empresas {
		if Empresas[i].ID == id {
			return &Empresas[i]
		}
	}
	return nil
}
