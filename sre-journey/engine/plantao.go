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
	"net/http"
	"sort"
	"strings"
	"text/template"
	"time"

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

// escolherPlantao: (1) revisão vencida, a mais atrasada primeiro; (2) senão a
// habilidade praticada com a menor caixa; (3) senão uma vista ainda não
// praticada. Só modelos de capítulos abertos (índice < abertos) e, no
// celular, sem os so_no_pc. nil: nada para revisar.
func escolherPlantao(ms []*ModeloPlantao, d *Dominio, abertos int, celular bool, agora time.Time) *ModeloPlantao {
	type cand struct {
		m      *ModeloPlantao
		grupo  int // 1 vencida, 2 praticada, 3 vista
		atraso time.Duration
		caixa  int
	}
	var cs []cand
	for _, m := range ms {
		if capituloIdx(m.Capitulo) >= abertos || (celular && m.SoNoPC) {
			continue
		}
		melhor := cand{m: m, grupo: 9}
		for _, id := range m.Habilidades {
			h := d.Hab[id]
			if h == nil || h.Estagio == Nova {
				continue
			}
			c := cand{m: m, caixa: h.Caixa}
			switch {
			case !h.Proxima.IsZero() && !h.Proxima.After(agora):
				c.grupo, c.atraso = 1, agora.Sub(h.Proxima)
			case h.Estagio >= Praticada:
				c.grupo = 2
			default:
				c.grupo = 3
			}
			if c.grupo < melhor.grupo || (c.grupo == melhor.grupo && (c.atraso > melhor.atraso || c.caixa < melhor.caixa)) {
				melhor = c
			}
		}
		if melhor.grupo < 9 {
			cs = append(cs, melhor)
		}
	}
	if len(cs) == 0 {
		return nil
	}
	sort.SliceStable(cs, func(i, j int) bool {
		a, b := cs[i], cs[j]
		if a.grupo != b.grupo {
			return a.grupo < b.grupo
		}
		if a.atraso != b.atraso {
			return a.atraso > b.atraso
		}
		if a.caixa != b.caixa {
			return a.caixa < b.caixa
		}
		return a.m.ID < b.m.ID
	})
	return cs[0].m
}

var modelosPlantao = func() []*ModeloPlantao {
	ms, err := carregarPlantoes()
	if err != nil {
		panic(err)
	}
	return ms
}()

// celularAtivo: o modo proot (textoDoCelular é ligado por ele em main.go).
func celularAtivo() bool { return textoDoCelular }

type PlantaoInfo struct {
	Vencidas  int      `json:"vencidas"`
	PagosHoje int      `json:"pagosHoje"`
	PorDia    int      `json:"porDia"`
	Sugerido  string   `json:"sugerido,omitempty"` // id do modelo
	Habs      []string `json:"habilidades,omitempty"`
	// só com -plantao-semente (e2e): a solução do plantão em andamento
	Solucao map[string][]string `json:"solucao,omitempty"`
}

// sementePlantao: com -plantao-semente N (e2e), todo plantão usa a semente N
// e o /api/plantao mostra a solução do que está em andamento. 0 = sorteia.
var sementePlantao int64

func (g *Game) InfoPlantao() PlantaoInfo {
	g.mu.Lock()
	defer g.mu.Unlock()
	agora := time.Now()
	pi := PlantaoInfo{Vencidas: len(g.dominio.Vencidas(agora)), PorDia: PlantoesPorDia}
	if g.dominio.Dia == agora.Format("2006-01-02") {
		pi.PagosHoje = g.dominio.PagosDia
	}
	if m := escolherPlantao(modelosPlantao, g.dominio, g.capitulosAbertos(), celularAtivo(), agora); m != nil {
		pi.Sugerido, pi.Habs = m.ID, m.Habilidades
	}
	if sementePlantao != 0 && g.plantao != nil {
		pi.Solucao = g.plantao.Solucao
	}
	return pi
}

// StartPlantao: escolhe, gera com uma semente nova e sobe como fase.
func (g *Game) StartPlantao() (*Plantao, error) {
	g.mu.Lock()
	m := escolherPlantao(modelosPlantao, g.dominio, g.capitulosAbertos(), celularAtivo(), time.Now())
	g.mu.Unlock()
	if m == nil {
		return nil, fmt.Errorf("nada para revisar agora: faça a próxima fase do capítulo")
	}
	seed := time.Now().UnixNano()
	if sementePlantao != 0 {
		seed = sementePlantao
	}
	p, err := m.Gerar(seed)
	if err != nil {
		return nil, err
	}
	g.mu.Lock()
	g.plantao = p
	g.mu.Unlock()
	if err := g.StartLevel(p.Level.ID); err != nil {
		return nil, err
	}
	return p, nil
}

// pagarPlantao: com g.mu travado. passou=false é desistência ou troca de fase.
func (g *Game) pagarPlantao(passou bool) int {
	p := g.plantao
	if p == nil {
		return 0
	}
	g.plantao = nil
	semDica := g.hints == 0
	noTempo := time.Since(g.started) <= time.Duration(p.Modelo.TempoAlvo)*time.Second
	ganho := g.dominio.Plantao(p.Modelo.Habilidades, passou, semDica, noTempo, time.Now())
	g.salvarDominio()
	return ganho
}

func (s *Server) plantao(w http.ResponseWriter, r *http.Request) {
	switch {
	case r.Method == http.MethodGet:
		writeJSON(w, s.g.InfoPlantao())
	case r.Method == http.MethodPost && r.URL.Path == "/api/plantao/comecar":
		p, err := s.g.StartPlantao()
		if err != nil {
			http.Error(w, err.Error(), http.StatusConflict)
			return
		}
		writeJSON(w, map[string]any{"id": p.Level.ID, "alerta": p.Alerta})
	default:
		http.Error(w, "rota de plantão desconhecida", http.StatusNotFound)
	}
}

// avisoDeRevisao: a fala do Marcão quando alguma revisão está atrasada há
// mais de 2 dias ("" se não).
func avisoDeRevisao(d *Dominio, agora time.Time) string {
	n := 0
	for _, h := range d.Hab {
		if !h.Proxima.IsZero() && agora.Sub(h.Proxima) > 48*time.Hour {
			n++
		}
	}
	if n == 0 {
		return ""
	}
	return fmt.Sprintf("Tem %d coisa(s) que você aprendeu e não revisa faz dias. Esquecer é o normal: abre o 🚨 Plantão, são 3 minutos.", n)
}

// avisarRevisao: com g.mu travado. No máximo uma DM do Marcão por dia real,
// e só quando há empresa (o Tims é da empresa). true se mandou.
func (g *Game) avisarRevisao(agora time.Time) bool {
	if g.dominio == nil || g.eco == nil || g.eco.Plataforma == nil {
		return false
	}
	hoje := agora.Format("2006-01-02")
	if g.dominio.Avisou == hoje {
		return false
	}
	txt := avisoDeRevisao(g.dominio, agora)
	if txt == "" {
		return false
	}
	g.eco.Plataforma.msg(MsgTims{DM: "Marcão", De: "Marcão", Texto: txt, Dia: g.eco.Dia})
	g.dominio.Avisou = hoje
	g.salvarDominio()
	g.salvarEco()
	return true
}
