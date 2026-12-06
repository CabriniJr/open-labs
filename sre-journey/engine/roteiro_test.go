package main

import "testing"

func novaNaIfomi(t *testing.T) *Eco {
	t.Helper()
	e := NovaEco()
	e.Cargo = 2
	if !e.ofertar(false) {
		t.Fatal("Júnior I empregado deveria receber a oferta")
	}
	if _, err := e.AceitarEmpresa("ifomi"); err != nil {
		t.Fatal(err)
	}
	return e
}

func TestRoteiroDaIfomiCarrega(t *testing.T) {
	r, err := roteiroDe("ifomi")
	if err != nil || len(r) < 2 {
		t.Fatalf("%v %d", err, len(r))
	}
	for _, ev := range r {
		for _, m := range ev.Tims {
			if (m.Canal == "") == (m.DM == "") || m.Texto == "" {
				t.Errorf("%s: mensagem precisa de canal OU dm, e de texto", ev.ID)
			}
		}
	}
}

func TestAceitarTrazOMarcao(t *testing.T) {
	e := novaNaIfomi(t)
	if e.Empresa != "iFomi" || e.Plataforma.Empresa != "ifomi" {
		t.Fatalf("%+v", e.Plataforma)
	}
	achou := false
	for _, m := range e.Plataforma.Tims {
		achou = achou || (m.DM == "Marcão" && m.Texto != "")
	}
	if !achou {
		t.Fatal("o Marcão chega junto, por DM")
	}
	if e.ofertar(false) {
		t.Fatal("já na iFomi: sem oferta de novo")
	}
}

func TestSaturacaoDisparaUmaVezNoDia2(t *testing.T) {
	e := novaNaIfomi(t)
	e.Dia += 1
	e.passoDaEmpresa()
	if len(e.Plataforma.Ativos) != 0 {
		t.Fatal("cedo demais")
	}
	e.Dia += 1.2
	e.passoDaEmpresa()
	if len(e.Plataforma.Ativos) != 1 || e.Plataforma.Ativos[0].ID != "pipelines-saturaram" {
		t.Fatalf("%+v", e.Plataforma.Ativos)
	}
	e.passoDaEmpresa()
	if len(e.Plataforma.Ativos) != 1 {
		t.Fatal("dispara uma vez só")
	}
	e.Dia += 5
	e.passoDaEmpresa()
	if len(e.Plataforma.Ativos) != 0 {
		t.Fatal("passa com o tempo")
	}
}

func TestDiscoSoComAPecaEEscolha(t *testing.T) {
	e := novaNaIfomi(t)
	e.Dia += 10
	e.passoDaEmpresa()
	for _, a := range e.Plataforma.Ativos {
		if a.ID == "disco-do-prometheus" {
			t.Fatal("sem a peça, o disco dela não enche")
		}
	}
	if err := e.ColocarPeca("observabilidade"); err != nil {
		t.Fatal(err)
	}
	e.Dia += 2.1
	e.passoDaEmpresa()
	if p := e.Plataforma.peca("observabilidade"); p.Saude != 0 {
		t.Fatalf("o disco encheu: saúde %d", p.Saude)
	}
	if _, err := e.EscolherNoEvento("disco-do-prometheus", "disco"); err != nil {
		t.Fatal(err)
	}
	p := e.Plataforma.peca("observabilidade")
	if p.Saude != 100 || p.Extra != 80 {
		t.Fatalf("%+v", p)
	}
	if _, err := e.EscolherNoEvento("disco-do-prometheus", "disco"); err == nil {
		t.Fatal("já escolhido")
	}
}

func TestCalendario(t *testing.T) {
	cases := []struct {
		d          float64
		a, m, dia int
	}{{0, 1, 1, 1}, {29.5, 1, 1, 30}, {30, 1, 2, 1}, {365, 2, 1, 6}}
	for _, c := range cases {
		if a, m, d := calendario(c.d); a != c.a || m != c.m || d != c.dia {
			t.Errorf("%v → %d/%d/%d", c.d, a, m, d)
		}
	}
}

func TestEstouroDoOrcamentoSaiDoBolso(t *testing.T) {
	e := novaNaIfomi(t)
	_ = e.ColocarPeca("observabilidade")
	e.Plataforma.peca("observabilidade").Extra = 80 // 180 + 80 > 200
	antes := e.Caixa
	e.mesDaPlataforma(int(e.Plataforma.DiaEntrada) + 30)
	if e.Caixa != antes-60 {
		t.Fatalf("caixa %v, esperava %v", e.Caixa, antes-60)
	}
}
