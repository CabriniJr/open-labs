package main

import "testing"

var pedidos = TimeSpec{ID: "pedidos", Nome: "Pedidos", Devs: 3}

func TestPlacarSemObservabilidadeEhCego(t *testing.T) {
	p := placarDoTime(pedidos, EstadoPlataforma{}, nil)
	if p.Visivel || p.Toil != 12 || p.Deploys != 3 || p.SLA != 99 {
		t.Fatalf("%+v", p)
	}
}

func TestObservabilidadeMelhoraQuemAdotou(t *testing.T) {
	e := EstadoPlataforma{Pecas: []Peca{{ID: "observabilidade", Saude: 100, Times: []string{"pedidos"}}}}
	p := placarDoTime(pedidos, e, nil)
	if !p.Visivel || p.Toil >= 12 || p.Deploys != 4 {
		t.Fatalf("%+v", p)
	}
	outro := placarDoTime(TimeSpec{ID: "pagamentos", Devs: 2}, e, nil)
	if outro.Visivel || outro.Deploys != 3 {
		t.Fatalf("quem não adotou continua no escuro: %+v", outro)
	}
}

func TestEventoDerrubaSLAEAvisaQuemVe(t *testing.T) {
	ev := []EventoAtivo{{ID: "x", Time: "pedidos", SLA: -3.5, Toil: 10}}
	p := placarDoTime(pedidos, EstadoPlataforma{}, ev)
	if p.SLA != 95.5 || p.Toil != 22 || p.Alerta {
		t.Fatalf("sem observabilidade não tem alerta: %+v", p)
	}
	e := EstadoPlataforma{Pecas: []Peca{{ID: "observabilidade", Saude: 100, Times: []string{"pedidos"}}}}
	if p := placarDoTime(pedidos, e, ev); !p.Alerta {
		t.Fatalf("com observabilidade o alerta chega ao time: %+v", p)
	}
}

func TestPecaQuebradaCega(t *testing.T) {
	e := EstadoPlataforma{Pecas: []Peca{{ID: "observabilidade", Saude: 0, Times: []string{"pedidos"}}}}
	if placarDoTime(pedidos, e, nil).Visivel {
		t.Fatal("peça quebrada não mostra nada")
	}
}

func TestCustoEAdocao(t *testing.T) {
	emp := Empresa{Orcamento: 600, Times: []TimeSpec{pedidos, {ID: "pagamentos", Devs: 2}},
		Vagas: []VagaSpec{{ID: "observabilidade", Custo: 180}}}
	e := EstadoPlataforma{Pecas: []Peca{{ID: "observabilidade", Saude: 100, Times: []string{"pedidos"}, Extra: 80}}}
	pe := placarDaEmpresa(emp, e, 0)
	if pe.Custo != 260 || pe.Adocao["observabilidade"] != 0.5 {
		t.Fatalf("%+v", pe)
	}
}

func TestTimeCresceAteOTeto(t *testing.T) {
	ts := TimeSpec{ID: "pedidos", Devs: 3, Cresce: 2, MaxDevs: 10}
	cases := map[float64]int{0: 3, 14: 3, 15: 4, 30: 5, 90: 9, 400: 10}
	for d, want := range cases {
		if got := ts.devsNoDia(d); got != want {
			t.Errorf("dia %v: %d devs, esperava %d", d, got, want)
		}
	}
	emp := Empresa{Times: []TimeSpec{ts}}
	pe := placarDaEmpresa(emp, EstadoPlataforma{}, 30)
	if pe.Times[0].Devs != 5 || pe.Times[0].Toil != 20 {
		t.Fatalf("mais gente, mais toil: %+v", pe.Times[0])
	}
}
