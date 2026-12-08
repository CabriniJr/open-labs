package main

import (
	"strings"
	"testing"
)

// Todo modelo renderiza com 20 sementes sem sobrar {{ }}, vira uma fase
// válida, e as habilidades existem e são do capítulo do modelo ou anterior.
func TestModelosDePlantao(t *testing.T) {
	ms, err := carregarPlantoes()
	if err != nil {
		t.Fatal(err)
	}
	if len(ms) == 0 {
		t.Fatal("nenhum modelo")
	}
	for _, m := range ms {
		for _, h := range m.Habilidades {
			hb, ok := habilidade(h)
			if !ok {
				t.Errorf("%s: habilidade %q", m.ID, h)
			} else if capituloIdx(hb.Capitulo) > capituloIdx(m.Capitulo) {
				t.Errorf("%s: %s é de capítulo posterior", m.ID, h)
			}
		}
		if m.Solucao == "" {
			t.Errorf("%s: sem solucao", m.ID)
		}
		for seed := int64(1); seed <= 20; seed++ {
			p, err := m.Gerar(seed)
			if err != nil {
				t.Fatalf("%s semente %d: %v", m.ID, seed, err)
			}
			if strings.Contains(p.Texto, "{{") {
				t.Errorf("%s semente %d: sobrou placeholder", m.ID, seed)
			}
			if err := p.Level.validate(); err != nil {
				t.Errorf("%s semente %d: %v", m.ID, seed, err)
			}
			if p.Level.Modo != "plantao" || len(p.Solucao) == 0 {
				t.Errorf("%s: modo %q, solução %v", m.ID, p.Level.Modo, p.Solucao)
			}
		}
	}
}

func TestMesmaSementeMesmoPlantao(t *testing.T) {
	ms, _ := carregarPlantoes()
	a, _ := ms[0].Gerar(42)
	b, _ := ms[0].Gerar(42)
	c, _ := ms[0].Gerar(43)
	if a.Texto != b.Texto {
		t.Error("mesma semente devia dar o mesmo plantão")
	}
	if a.Texto == c.Texto && len(ms[0].Params) > 0 {
		t.Log("sementes 42 e 43 deram o mesmo texto (possível, mas raro)")
	}
}
