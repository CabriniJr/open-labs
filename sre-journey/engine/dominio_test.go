package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

var dia0 = time.Date(2026, 12, 8, 10, 0, 0, 0, time.UTC)

func TestFaseDaXPEMarcaVista(t *testing.T) {
	d := NovoDominio()
	l := &Level{ID: "f", Ensina: []string{"linux-processos"}, Pratica: []string{"linux-navegacao"}}
	ganho := d.Fase(l, 2, dia0)
	// 100 + 25*2 + 20 (primeira vez em linux-processos) + 20 (linux-navegacao vista pela prática)
	if ganho != 190 || d.XP != 190 {
		t.Fatalf("ganho %d, xp %d", ganho, d.XP)
	}
	if d.Hab["linux-processos"].Estagio != Vista {
		t.Errorf("processos: %+v", d.Hab["linux-processos"])
	}
	if d.Hab["linux-navegacao"].Estagio != Praticada {
		t.Errorf("navegação devia estar praticada: %+v", d.Hab["linux-navegacao"])
	}
	// refazer com 3 estrelas paga só a diferença (25)
	if g := d.Fase(l, 3, dia0); g != 25 {
		t.Errorf("refazer pagou %d", g)
	}
	if g := d.Fase(l, 1, dia0); g != 0 {
		t.Errorf("refazer pior pagou %d", g)
	}
}

func TestPlantaoLeitner(t *testing.T) {
	d := NovoDominio()
	d.Hab["rede-portas"] = &EstadoHab{Estagio: Vista}
	g := d.Plantao([]string{"rede-portas"}, true, true, true, dia0)
	if g != 50 { // 30 + 10 sem dica + 10 no tempo
		t.Errorf("plantão pagou %d", g)
	}
	h := d.Hab["rede-portas"]
	if h.Estagio != Praticada || h.Caixa != 1 || !h.Proxima.Equal(dia0.AddDate(0, 0, 3)) {
		t.Errorf("depois do 1º acerto: %+v", h)
	}
	// errou: caixa desce, volta amanhã, estágio não desce
	d.Plantao([]string{"rede-portas"}, false, false, false, dia0)
	if h.Caixa != 0 || h.Estagio != Praticada || !h.Proxima.Equal(dia0.AddDate(0, 0, 1)) || h.Erros != 1 {
		t.Errorf("depois do erro: %+v", h)
	}
	// quatro acertos seguidos: dominada
	for i := 0; i < 4; i++ {
		d.Plantao([]string{"rede-portas"}, true, true, false, dia0)
	}
	if h.Estagio != Dominada || h.Caixa != 4 {
		t.Errorf("devia estar dominada: %+v", h)
	}
}

func TestPlantaoAntiFarm(t *testing.T) {
	d := NovoDominio()
	d.Hab["linux-texto"] = &EstadoHab{Estagio: Vista}
	total := 0
	for i := 0; i < 7; i++ {
		total += d.Plantao([]string{"linux-texto"}, true, false, false, dia0)
	}
	if total != 5*30 {
		t.Errorf("7 plantões no dia pagaram %d (esperado 150)", total)
	}
	if g := d.Plantao([]string{"linux-texto"}, true, false, false, dia0.AddDate(0, 0, 1)); g != 30 {
		t.Errorf("no dia seguinte pagou %d", g)
	}
}

func TestMigracaoDasEstrelas(t *testing.T) {
	ls := []*Level{
		{ID: "a", Ensina: []string{"linux-processos"}},
		{ID: "b", Ensina: []string{"rede-portas"}},
		{ID: "c", Certificacao: "lep1"},
	}
	d := MigrarDasEstrelas(ls, map[string]int{"a": 3, "c": 3}, 1)
	if d.XP != 175+300 { // fase a com 3★, uma certificação; sem os 20 da primeira vez
		t.Errorf("xp migrado %d", d.XP)
	}
	if d.Hab["linux-processos"].Estagio != Vista || d.Hab["rede-portas"] != nil {
		t.Errorf("domínio migrado: %+v", d.Hab)
	}
}

func TestCapituloDoXP(t *testing.T) {
	if c, f := CapituloDoXP(1800); c.ID != "ifomi" || f != 0.5 {
		t.Errorf("1800 → %s %.2f", c.ID, f)
	}
	if c, f := CapituloDoXP(99999); c.ID != "marcao" || f != 1 {
		t.Errorf("topo → %s %.2f", c.ID, f)
	}
}

// O Game sem save migra das estrelas, grava habilidades.json e paga XP na
// conclusão de uma fase.
func TestGameGuardaODominio(t *testing.T) {
	dir := t.TempDir()
	ls := []*Level{{ID: "a", Capitulo: "garagem", Ensina: []string{"linux-processos"}}}
	_ = os.WriteFile(filepath.Join(dir, "progresso.json"), []byte(`{"a":2}`), 0o644)
	g := NewGame(nil, "img", ls, filepath.Join(dir, "progresso.json"), false, 0)
	if g.dominio.XP != 150 {
		t.Fatalf("migração: %d", g.dominio.XP)
	}
	g.mu.Lock()
	ganho := g.pagarXPFase(ls[0], 3)
	g.mu.Unlock()
	if ganho != 25 {
		t.Errorf("melhorar para 3★ pagou %d", ganho)
	}
	b, err := os.ReadFile(filepath.Join(dir, "habilidades.json"))
	if err != nil || !strings.Contains(string(b), `"xp": 175`) {
		t.Errorf("habilidades.json: %s %v", b, err)
	}
}
