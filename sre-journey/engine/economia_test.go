package main

import (
	"math"
	"math/rand"
	"testing"
)

func faseTeste() *Level {
	l := &Level{ID: "f1", Titulo: "Fase 1", Ato: 0, TempoMax: 300}
	return l
}

func TestEntregaPagaQualidadeEPrazo(t *testing.T) {
	e := NovaEco()
	l := faseTeste() // vale 900, prazo ceil(300/240)+1 = 3 dias
	e.ComecaEntrega("f1")
	e.Dia += 1.5 // metade do prazo: bônus
	en := e.Entrega(l, 3)
	if en.PrazoDias != 3 || en.Prazo != 1.15 || en.Valor != 1035 {
		t.Fatalf("%+v", en)
	}
	if e.Caixa != CaixaInicial+1035 {
		t.Fatalf("caixa %v", e.Caixa)
	}
	// refazer com nota pior não paga nada; melhor que a melhor, só a diferença
	e.ComecaEntrega("f1")
	e.Dia += 30 // 27 dias de atraso: piso de 0,4
	if en := e.Entrega(l, 1); en.Valor != 0 || en.Prazo != 0.4 {
		t.Fatalf("pagou de novo: %+v", en)
	}
}

func TestFatorPrazo(t *testing.T) {
	for _, c := range []struct{ dias, prazo, f float64 }{{2, 10, 1.15}, {10, 10, 1}, {11, 10, 0.92}, {12.5, 10, 0.76}, {40, 10, 0.4}} {
		if got := fatorPrazo(c.dias, c.prazo); math.Abs(got-c.f) > 1e-9 {
			t.Errorf("%v/%v = %v, quer %v", c.dias, c.prazo, got, c.f)
		}
	}
}

func TestCustoDeVidaEBadEnding(t *testing.T) {
	e := NovaEco()
	rng := rand.New(rand.NewSource(1))
	var avisos []string
	for i := 0; i < 400 && e.Fim == nil; i++ {
		avisos = append(avisos, e.Avancar(1, rng)...)
	}
	if e.Fim == nil {
		t.Fatalf("sem renda, devia quebrar: caixa %v dia %v", e.Caixa, e.Dia)
	}
	if e.Caixa >= LimiteCheque {
		t.Fatalf("quebrou cedo: %v", e.Caixa)
	}
	// depois do fim, o tempo não anda
	dia := e.Dia
	e.Avancar(1, rng)
	if e.Dia != dia {
		t.Fatal("o relógio andou depois do fim")
	}
	n := e.Recomecar()
	if n.Fim != nil || n.Caixa != CaixaInicial || n.Partidas != 1 {
		t.Fatalf("%+v", n)
	}
}

func TestSalarioCaiNoDia30(t *testing.T) {
	e := NovaEco()
	e.Cargo = 1 // estagiário
	rng := rand.New(rand.NewSource(1))
	e.Avancar(29.5, rng)
	antes := e.Caixa
	e.Avancar(0.6, rng)
	if e.Caixa-antes < Cargos[1].Salario-CustoTutorial-1 {
		t.Fatalf("salário não caiu: %v → %v", antes, e.Caixa)
	}
}

func lojaEmProd(e *Eco) *Produto {
	l := faseTeste()
	l.Produto = &ProdutoSpec{Nome: "Loja", Demanda: 10, Crescimento: 0.04, ReceitaMil: 0.25}
	e.Entrega(l, 3)
	return e.produto("f1")
}

func TestProdSemCapacidadePerdeReputacao(t *testing.T) {
	e := NovaEco()
	p := lojaEmProd(e)
	if p == nil || e.TemProd() {
		t.Fatal("produto deveria entrar em prod sem máquinas")
	}
	if err := e.Maquinas("f1", "pao", 1); err != nil {
		t.Fatal(err)
	}
	rng := rand.New(rand.NewSource(7))
	for i := 0; i < 20; i++ {
		e.Avancar(0.05, rng)
	}
	repBoa := p.Rep
	if p.Erro != 0 || p.ReceitaDia <= 0 {
		t.Fatalf("1 micro aguenta 10 req/s: %+v", p)
	}
	// metade da capacidade necessária no pico: erro e reputação caindo
	p.Base = 40
	for i := 0; i < 40; i++ {
		e.Avancar(0.05, rng)
	}
	if p.Rep >= repBoa {
		t.Fatalf("reputação devia cair: %v → %v", repBoa, p.Rep)
	}
}

func TestDemandaParaNoMercado(t *testing.T) {
	e := NovaEco()
	p := lojaEmProd(e) // mercado padrão: 10× a demanda inicial = 100
	_ = e.Maquinas("f1", "fornada", 2)
	rng := rand.New(rand.NewSource(2))
	for i := 0; i < 400; i++ {
		e.Avancar(1, rng)
		e.Caixa = 1e6     // não quebrar no meio do teste
		p.Incidente = nil // aqui só interessa o mercado: alguém sempre resolve
	}
	if p.Base > 100.5 || p.Base < 60 {
		t.Fatalf("base %v: devia crescer e parar perto de 100", p.Base)
	}
}

func TestReservaBarateiaEPrendeOCompromisso(t *testing.T) {
	e := NovaEco()
	p := lojaEmProd(e)
	_ = e.Maquinas("f1", "media", 2)
	cheio := p.custoPorDia(e.Dia)
	if err := e.Reservar("f1"); err != nil {
		t.Fatal(err)
	}
	if got := p.custoPorDia(e.Dia); math.Abs(got-cheio*(1-DescontoReserva)) > 1e-9 {
		t.Fatalf("reserva: %v, cheio %v", got, cheio)
	}
	// desligar não livra do compromisso
	_ = e.Maquinas("f1", "media", -2)
	if p.custoPorDia(e.Dia) == 0 {
		t.Fatal("reservada desligada ainda é paga")
	}
	if e.Reservar("f1") == nil {
		t.Fatal("reserva dupla")
	}
}

func TestEntrevista(t *testing.T) {
	banco := carregarBanco()
	if len(banco) < 20 {
		t.Fatalf("banco pequeno: %d", len(banco))
	}
	for i, q := range banco {
		if q.Certa < 0 || q.Certa >= len(q.Opcoes) || q.Nivel < 1 || q.Nivel >= len(Cargos) || q.Feedback == "" {
			t.Fatalf("pergunta %d inválida: %+v", i, q)
		}
	}
	e := NovaEco()
	rng := rand.New(rand.NewSource(3))
	if _, err := e.ComecaEntrevista("externa", 0, banco, rng); err == nil {
		t.Fatal("sem XP não devia ter entrevista")
	}
	en, err := e.ComecaEntrevista("externa", 1200, banco, rng)
	if err != nil || len(en.Perguntas) != perguntasPorEntrevista || en.Para != 1 {
		t.Fatalf("%v %+v", err, en)
	}
	// embaralhou: em 20 entrevistas, a certa não fica sempre na posição 0
	pos := map[int]bool{}
	for k := 0; k < 20; k++ {
		x := NovaEco()
		y, _ := x.ComecaEntrevista("externa", 1200, banco, rng)
		for i, q := range y.Perguntas {
			pos[y.certas[i]] = true
			if q.Opcoes[y.certas[i]] == "" {
				t.Fatal("opção certa vazia")
			}
		}
	}
	if len(pos) < 3 {
		t.Fatalf("certas só nas posições %v", pos)
	}
	for _, q := range en.Perguntas {
		if q.Nivel > 1 {
			t.Fatalf("pergunta de nível %d para estagiário", q.Nivel)
		}
	}
	errado := make([]int, len(en.Perguntas))
	for i, c := range en.certas {
		errado[i] = (c + 1) % len(en.Perguntas[i].Opcoes)
	}
	r, _ := e.Responder(errado, rng)
	if r.Passou || e.Cargo != 0 || e.EsperaAte <= e.Dia {
		t.Fatalf("%+v", r)
	}
	if _, err := e.ComecaEntrevista("externa", 1200, banco, rng); err == nil {
		t.Fatal("devia esperar o RH ligar")
	}
	e.Dia = e.EsperaAte
	en, _ = e.ComecaEntrevista("externa", 1200, banco, rng)
	r, _ = e.Responder(append([]int{}, en.certas...), rng)
	if !r.Passou || e.Cargo != 1 || r.Salario != Cargos[1].Salario {
		t.Fatalf("%+v", r)
	}
}

func TestBRL(t *testing.T) {
	for v, s := range map[float64]string{0: "R$ 0", 1234.4: "R$ 1.234", -2000: "-R$ 2.000", 1500000: "R$ 1.500.000"} {
		if brl(v) != s {
			t.Errorf("%v: %s", v, brl(v))
		}
	}
}

func TestContasChegamDepoisDoTutorial(t *testing.T) {
	e := NovaEco()
	rng := rand.New(rand.NewSource(1))
	if e.custoDeVida() != CustoTutorial || e.TotalContas() != 0 {
		t.Fatal("tutorial devia ser barato")
	}
	e.Contas = true
	e.Caixa = 5000
	e.Avancar(29.5, rng)
	antes := e.Caixa
	e.Avancar(0.6, rng) // dia 30: contas do mês
	if math.Abs(antes-e.Caixa-(CustoDeVida+e.TotalContas())) > 1 {
		t.Fatalf("contas: %v → %v", antes, e.Caixa)
	}
}
