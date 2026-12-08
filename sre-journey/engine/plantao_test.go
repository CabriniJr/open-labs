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

func TestAgendadorEscolhe(t *testing.T) {
	ms := []*ModeloPlantao{
		{ID: "a", Habilidades: []string{"linux-texto"}, Capitulo: "garagem"},
		{ID: "b", Habilidades: []string{"rede-portas"}, Capitulo: "garagem"},
		{ID: "k", Habilidades: []string{"k8s-probes"}, Capitulo: "roxinho"},
		{ID: "pc", Habilidades: []string{"container-dentro"}, Capitulo: "ifomi", SoNoPC: true},
	}
	d := NovoDominio()
	agora := dia0
	// nada visto: nada a escolher
	if m := escolherPlantao(ms, d, 1, false, agora); m != nil {
		t.Fatalf("sem nada visto escolheu %s", m.ID)
	}
	d.Hab["linux-texto"] = &EstadoHab{Estagio: Praticada, Caixa: 2, Proxima: agora.AddDate(0, 0, 5)}
	d.Hab["rede-portas"] = &EstadoHab{Estagio: Praticada, Caixa: 1, Proxima: agora.AddDate(0, 0, -2)}
	d.Hab["k8s-probes"] = &EstadoHab{Estagio: Vista, Proxima: agora.AddDate(0, 0, -9)}
	d.Hab["container-dentro"] = &EstadoHab{Estagio: Vista, Proxima: agora.AddDate(0, 0, -9)}
	// k8s é de capítulo fechado (só 1 aberto): ignora; rede-portas está vencida
	if m := escolherPlantao(ms, d, 1, false, agora); m == nil || m.ID != "b" {
		t.Fatalf("esperava b, veio %v", m)
	}
	// com 2 capítulos abertos e no celular: container-dentro (só PC) fica fora
	if m := escolherPlantao(ms, d, 2, true, agora); m == nil || m.ID != "b" {
		t.Fatalf("no celular esperava b, veio %v", m)
	}
	// nada vencido: a praticada com a menor caixa
	d.Hab["rede-portas"].Proxima = agora.AddDate(0, 0, 3)
	if m := escolherPlantao(ms, d, 1, false, agora); m == nil || m.ID != "b" {
		t.Fatalf("menor caixa: esperava b, veio %v", m)
	}
}
