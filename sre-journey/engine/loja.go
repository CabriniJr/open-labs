package main

// A loja do seu canto (loja.yaml): itens comprados com a grana do tycoon e
// postos na sua mesa. Comprar desconta do caixa e entra no extrato; os itens
// e onde você os pôs ficam na economia (Eco.Itens, Eco.Decor) e sobrevivem ao
// Recomeçar, como as certificações: o que você conquistou não volta.
//
// Também vão para o canto os quadros das certificações (id "cert:<id>"): não
// se compram, se ganham passando na prova.

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"gopkg.in/yaml.v3"
)

//go:embed loja.yaml
var lojaYAML []byte

type ItemLoja struct {
	ID     string  `yaml:"id" json:"id"`
	Nome   string  `yaml:"nome" json:"nome"`
	Desc   string  `yaml:"desc" json:"desc"`
	Preco  float64 `yaml:"preco" json:"preco"`
	W      int     `yaml:"w" json:"w"`
	H      int     `yaml:"h" json:"h"`
	Parede bool    `yaml:"parede" json:"parede,omitempty"`
	Chao   bool    `yaml:"chao" json:"chao,omitempty"`
}

// Posto: um item no canto, em pixels da cena, a partir do canto de cima à esquerda.
type Posto struct {
	ID string `json:"id"`
	X  int    `json:"x"`
	Y  int    `json:"y"`
}

// o tamanho do canto (a garagem e o seu canto na empresa têm o mesmo)
const CantoW, CantoH = 64, 40

var catalogoLoja = func() []ItemLoja {
	var l []ItemLoja
	if err := yaml.Unmarshal(lojaYAML, &l); err != nil {
		panic("loja.yaml: " + err.Error())
	}
	return l
}()

func itemDaLoja(id string) (ItemLoja, bool) {
	for _, it := range catalogoLoja {
		if it.ID == id {
			return it, true
		}
	}
	return ItemLoja{}, false
}

// Comprar: paga à vista, do caixa. Sem crédito: a loja não aceita cheque especial.
func (e *Eco) Comprar(id string) error {
	it, ok := itemDaLoja(id)
	if !ok {
		return fmt.Errorf("item %q não existe", id)
	}
	if e.Caixa < it.Preco {
		return fmt.Errorf("faltam %s para o %s: a loja não aceita cheque especial", brl(it.Preco-e.Caixa), strings.ToLower(it.Nome))
	}
	e.Caixa -= it.Preco
	e.lanca("Loja: "+it.Nome, -it.Preco)
	if e.Itens == nil {
		e.Itens = map[string]int{}
	}
	e.Itens[id]++
	return nil
}

// quantos deste item você tem para pôr no canto
func (e *Eco) quantos(id string) int {
	if c, ok := strings.CutPrefix(id, "cert:"); ok {
		if _, tem := e.Certificados[c]; tem {
			return 1
		}
		return 0
	}
	return e.Itens[id]
}

// Decorar: troca o arranjo inteiro do canto. Cada item só entra quantas vezes
// você tem, e tem de caber no canto.
func (e *Eco) Decorar(d []Posto) error {
	if len(d) > 60 {
		return fmt.Errorf("item demais no canto")
	}
	usados := map[string]int{}
	for _, p := range d {
		w, h := 12, 9 // o quadro de certificado
		if it, ok := itemDaLoja(p.ID); ok {
			w, h = it.W, it.H
		} else if !strings.HasPrefix(p.ID, "cert:") {
			return fmt.Errorf("item %q não existe", p.ID)
		}
		usados[p.ID]++
		if usados[p.ID] > e.quantos(p.ID) {
			return fmt.Errorf("você não tem %q para pôr no canto", p.ID)
		}
		if p.X < 0 || p.Y < 0 || p.X+w > CantoW || p.Y+h > CantoH {
			return fmt.Errorf("%q não cabe ali", p.ID)
		}
	}
	e.Decor = append([]Posto(nil), d...)
	return nil
}

// GET /api/loja: o catálogo, o que você tem e o arranjo do canto.
// POST /api/loja/comprar/<id> · POST /api/loja/decor {decor: [...]}
func (s *Server) loja(w http.ResponseWriter, r *http.Request) {
	g := s.g
	caminho := strings.TrimPrefix(r.URL.Path, "/api/loja")
	if r.Method == "GET" && (caminho == "" || caminho == "/") {
		g.mu.Lock()
		certs := []string{}
		for id := range g.eco.Certificados {
			certs = append(certs, id)
		}
		res := map[string]any{"itens": catalogoLoja, "tem": g.eco.Itens, "decor": g.eco.Decor, "certificados": certs,
			"caixa": g.eco.Caixa, "canto": map[string]int{"w": CantoW, "h": CantoH}}
		g.mu.Unlock()
		writeJSON(w, res)
		return
	}
	if r.Method != "POST" {
		http.Error(w, "use GET ou POST", http.StatusMethodNotAllowed)
		return
	}
	var err error
	g.mu.Lock()
	switch {
	case strings.HasPrefix(caminho, "/comprar/"):
		id := strings.TrimPrefix(caminho, "/comprar/")
		if err = g.eco.Comprar(id); err == nil {
			it, _ := itemDaLoja(id)
			defer g.emit(Event{Kind: "loja", OK: true, Text: it.Nome})
		}
	case caminho == "/decor":
		var body struct {
			Decor []Posto `json:"decor"`
		}
		if err = json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<14)).Decode(&body); err == nil {
			err = g.eco.Decorar(body.Decor)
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
	writeJSON(w, map[string]bool{"ok": true})
}
