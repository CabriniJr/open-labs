package main

// O plantão relâmpago (spec 2026-12-08): um incidente curto sorteado entre
// as habilidades que você já viu, com revisão espaçada. O modelo
// (plantoes/*.yaml) tem parâmetros sorteados por semente; o texto do YAML é
// renderizado (text/template) ANTES do parse, e vira uma fase comum com
// Modo "plantao", que roda pelo motor de sempre (PC, tablet, celular).

import (
	"bytes"
	"embed"
	"fmt"
	"io/fs"
	"math/rand"
	"sort"
	"strings"
	"text/template"

	"gopkg.in/yaml.v3"
)

// ModoPlantao: a fase gerada de um modelo de plantão.
const ModoPlantao = "plantao"

//go:embed plantoes/*.yaml
var plantoesFS embed.FS

type ModeloPlantao struct {
	ID          string               `yaml:"id"`
	Habilidades []string             `yaml:"habilidades"`
	Capitulo    string               `yaml:"capitulo"`
	TempoAlvo   int                  `yaml:"tempo_alvo"`
	SoNoPC      bool                 `yaml:"so_no_pc"`
	Params      map[string]yaml.Node `yaml:"params"`
	Texto       string               `yaml:"-"` // o YAML cru, com {{ }}
	Solucao     string               `yaml:"-"` // não vazio: o modelo tem solucao
}

// o que sai do render (o YAML já sem {{ }})
type corpoPlantao struct {
	Alerta    string                       `yaml:"alerta"`
	Nos       []LevelNode                  `yaml:"nos"`
	Preparo   map[string][]string          `yaml:"preparo"`
	Arquivos  map[string]map[string]string `yaml:"arquivos"`
	Objetivos []Objective                  `yaml:"objetivos"`
	Dica      string                       `yaml:"dica"`
	Solucao   map[string][]string          `yaml:"solucao"`
}

type Plantao struct {
	Modelo  *ModeloPlantao
	Semente int64
	Texto   string
	Alerta  string
	Level   *Level
	Solucao map[string][]string
}

// funções do template: campo "4:10" 1 → "10" (pares casados num parâmetro só)
var funcoesPlantao = template.FuncMap{
	"campo": func(s string, i int) string {
		p := strings.Split(s, ":")
		if i < len(p) {
			return p[i]
		}
		return ""
	},
}

func carregarPlantoes() ([]*ModeloPlantao, error) {
	sub, _ := fs.Sub(plantoesFS, "plantoes")
	files, err := fs.Glob(sub, "*.yaml")
	if err != nil {
		return nil, err
	}
	var out []*ModeloPlantao
	for _, f := range files {
		b, err := fs.ReadFile(sub, f)
		if err != nil {
			return nil, err
		}
		var m ModeloPlantao
		if err := yaml.Unmarshal(cabecalho(b), &m); err != nil {
			return nil, fmt.Errorf("plantão %s: %w", f, err)
		}
		m.Texto = string(b)
		if bytes.Contains(b, []byte("\nsolucao:")) {
			m.Solucao = "sim"
		}
		if m.ID == "" || len(m.Habilidades) == 0 || capituloIdx(m.Capitulo) < 0 {
			return nil, fmt.Errorf("plantão %s: precisa de id, habilidades e capítulo", f)
		}
		if m.TempoAlvo == 0 {
			m.TempoAlvo = 180
		}
		out = append(out, &m)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}

// cabecalho: só as chaves de topo que não usam template (id, habilidades,
// capitulo, tempo_alvo, so_no_pc e params com o que vem indentado abaixo).
func cabecalho(b []byte) []byte {
	var out bytes.Buffer
	dentro := false
	for _, ln := range bytes.Split(b, []byte("\n")) {
		if len(ln) > 0 && ln[0] != ' ' && ln[0] != '#' && ln[0] != '-' {
			k := string(bytes.SplitN(ln, []byte(":"), 2)[0])
			dentro = k == "id" || k == "habilidades" || k == "capitulo" || k == "tempo_alvo" || k == "so_no_pc" || k == "params"
		}
		if dentro {
			out.Write(ln)
			out.WriteByte('\n')
		}
	}
	return out.Bytes()
}

// sortear: o valor de cada parâmetro para a semente. Faixa {de, ate} vira
// inteiro; lista vira um item dela.
func (m *ModeloPlantao) sortear(seed int64) (map[string]any, error) {
	rng := rand.New(rand.NewSource(seed))
	nomes := make([]string, 0, len(m.Params))
	for k := range m.Params {
		nomes = append(nomes, k)
	}
	sort.Strings(nomes) // ordem fixa: a mesma semente dá o mesmo sorteio
	v := map[string]any{}
	for _, k := range nomes {
		n := m.Params[k]
		switch n.Kind {
		case yaml.MappingNode:
			var f struct{ De, Ate int }
			if err := n.Decode(&f); err != nil || f.Ate < f.De {
				return nil, fmt.Errorf("param %s: use { de, ate }", k)
			}
			v[k] = f.De + rng.Intn(f.Ate-f.De+1)
		case yaml.SequenceNode:
			var l []string
			if err := n.Decode(&l); err != nil || len(l) == 0 {
				return nil, fmt.Errorf("param %s: lista vazia", k)
			}
			v[k] = l[rng.Intn(len(l))]
		default:
			return nil, fmt.Errorf("param %s: use faixa ou lista", k)
		}
	}
	return v, nil
}

// Gerar: o plantão desta semente, já como fase.
func (m *ModeloPlantao) Gerar(seed int64) (*Plantao, error) {
	v, err := m.sortear(seed)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", m.ID, err)
	}
	t, err := template.New(m.ID).Funcs(funcoesPlantao).Option("missingkey=error").Parse(m.Texto)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", m.ID, err)
	}
	var buf bytes.Buffer
	if err := t.Execute(&buf, v); err != nil {
		return nil, fmt.Errorf("%s: %w", m.ID, err)
	}
	var c corpoPlantao
	if err := yaml.Unmarshal(buf.Bytes(), &c); err != nil {
		return nil, fmt.Errorf("%s (render): %w", m.ID, err)
	}
	l := &Level{
		ID: fmt.Sprintf("plantao:%s:%d", m.ID, seed), Ato: 99, AtoTitulo: "Plantão", Titulo: "🚨 Plantão relâmpago",
		Briefing: c.Alerta, Nos: c.Nos, Preparo: c.Preparo, Arquivos: c.Arquivos, Objetivos: c.Objetivos,
		TempoMax: m.TempoAlvo, Modo: ModoPlantao, Interface: "terminal", Capitulo: m.Capitulo, Pratica: m.Habilidades,
		Mentor: Mentor{Intro: []string{c.Alerta}},
	}
	if c.Dica != "" {
		l.Dicas = []string{c.Dica}
	}
	return &Plantao{Modelo: m, Semente: seed, Texto: buf.String(), Alerta: c.Alerta, Level: l, Solucao: c.Solucao}, nil
}
