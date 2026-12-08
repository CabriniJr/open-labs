package main

import (
	"math/rand"
	"strings"
	"testing"
)

func empregada(cargo int) *Eco {
	e := NovaEco()
	e.contratar(cargo, "Cooperativa Digital", Cargos[cargo].Salario)
	return e
}

func TestTrilhaSoNoSenior(t *testing.T) {
	e := empregada(6) // Pleno II
	if e.PrecisaTrilha() || e.EscolherTrilha(TrilhaGestao) == nil {
		t.Fatal("trilha só se escolhe no Sênior")
	}
	e.Cargo = Senior
	if alvo, _ := e.ProximoCargo(99999); alvo != -1 && alvo != 0 {
		t.Fatalf("sem trilha não há próximo degrau: %d", alvo)
	}
	if !e.PrecisaTrilha() || e.EscolherTrilha("astronauta") == nil {
		t.Fatal("trilha inválida passou")
	}
	if err := e.EscolherTrilha(TrilhaEspecialista); err != nil {
		t.Fatal(err)
	}
	if alvo, ok := e.ProximoCargo(99999); !ok || Cargos[alvo].Trilha != TrilhaEspecialista {
		t.Fatalf("próximo devia ser Staff: %d", alvo)
	}
}

func TestPDIPedeCicloEAvaliacaoBoa(t *testing.T) {
	banco := carregarBanco()
	rng := rand.New(rand.NewSource(1))
	e := empregada(2) // Júnior I; Júnior II pede 3400 XP
	if ok, _ := e.PodePDI(3400); ok {
		t.Fatal("PDI no primeiro dia de casa")
	}
	e.Dia = 31
	if ok, porque := e.PodePDI(3400); ok || !strings.Contains(porque, "avaliação") {
		t.Fatalf("sem avaliação: %v %q", ok, porque)
	}
	e.Avaliacao = &Avaliacao{Dia: 30, Nota: 60}
	if ok, porque := e.PodePDI(3400); ok || !strings.Contains(porque, "70") {
		t.Fatalf("nota baixa: %v %q", ok, porque)
	}
	e.Avaliacao.Nota = 85
	if ok, _ := e.PodePDI(3399); ok {
		t.Fatal("XP a menos")
	}
	en, err := e.ComecaEntrevista("pdi", 3400, banco, rng)
	if err != nil || len(en.Perguntas) != 3 || en.Precisa != 2 || e.Dia != 31 {
		t.Fatalf("PDI: 3 perguntas, passa com 2, não custa dia: %v %+v dia %v", err, en, e.Dia)
	}
	r, _ := e.Responder(append([]int{}, en.certas...), rng)
	if !r.Passou || e.Cargo != 3 || e.Salario != Cargos[3].Salario || e.Empresa != "Cooperativa Digital" {
		t.Fatalf("%+v cargo %d", r, e.Cargo)
	}
	if ok, _ := e.PodePDI(99999); ok {
		t.Fatal("dois PDIs seguidos")
	}
}

func TestEntrevistaForaPodeCustarOEmprego(t *testing.T) {
	banco := carregarBanco()
	demitidas := 0
	for s := int64(0); s < 200; s++ {
		rng := rand.New(rand.NewSource(s))
		e := empregada(2)
		en, err := e.ComecaEntrevista("externa", 3400, banco, rng)
		if err != nil || !en.Risco || en.Empresa == "Cooperativa Digital" {
			t.Fatalf("%v %+v", err, en)
		}
		errado := make([]int, len(en.certas))
		for i, c := range en.certas {
			errado[i] = (c + 1) % len(en.Perguntas[i].Opcoes)
		}
		if r, _ := e.Responder(errado, rng); r.Demitido {
			demitidas++
			if e.Cargo != 0 || e.Salario != 0 {
				t.Fatal("demitida mas ainda empregada")
			}
		}
	}
	if demitidas < 50 || demitidas > 110 { // 40% de 200
		t.Fatalf("demitidas %d de 200", demitidas)
	}
	// passou: troca de empresa com 10% a mais
	rng := rand.New(rand.NewSource(9))
	e := empregada(2)
	en, _ := e.ComecaEntrevista("externa", 3400, banco, rng)
	if r, _ := e.Responder(append([]int{}, en.certas...), rng); !r.Passou || e.Empresa != en.Empresa || e.Salario != Cargos[3].Salario*BonusExterna {
		t.Fatalf("%+v %v", r, e.Salario)
	}
}

func TestAvaliacaoRuimDuasVezesDemite(t *testing.T) {
	e := empregada(2)
	for ciclo := 1; ciclo <= 2; ciclo++ {
		e.Dia = float64(30 * ciclo)
		e.Ciclo.Atrasadas = 4 // 70 − 48
		e.avaliar()
		if e.Avaliacao == nil || e.Avaliacao.Nota >= 50 {
			t.Fatalf("ciclo %d: %+v", ciclo, e.Avaliacao)
		}
	}
	if e.empregado() {
		t.Fatal("duas advertências e continua empregada")
	}
	// ciclo bom tira advertência
	e = empregada(2)
	e.Advertencias = 1
	e.Dia = 30
	e.Ciclo.NoPrazo = 3
	e.avaliar()
	if e.Avaliacao.Nota < 80 || e.Advertencias != 0 {
		t.Fatalf("%+v adv %d", e.Avaliacao, e.Advertencias)
	}
}

func TestSLOQuebradoPesaNaNota(t *testing.T) {
	e := empregada(2)
	p := lojaEmProd(e)
	p.CicloDem, p.CicloAtend = 1000, 950 // 95% < 99%
	if a := e.Previa(); a.Nota >= 70 || len(a.Motivos) == 0 {
		t.Fatalf("%+v", a)
	}
	p.CicloAtend = 999.5
	if a := e.Previa(); a.Nota < 70 {
		t.Fatalf("%+v", a)
	}
}

// força um incidente no produto, sem sorteio
func pegaFogo(e *Eco, p *Produto, tipo int, grande bool) {
	t := TiposIncidente[tipo]
	p.Incidente = &Incidente{Tipo: t.tipo, Nome: t.nome, Sintoma: t.sintoma, Acao: t.acao, AcaoNome: t.acaoNome, Desde: e.Dia, Grande: grande}
	if p.Obs {
		p.Incidente.Detectado, p.Incidente.DetectadoEm = true, e.Dia
	}
}

func TestIncidenteSemObsSoQuandoClienteReclama(t *testing.T) {
	e := empregada(2)
	p := lojaEmProd(e)
	_ = e.Maquinas("f1", "media", 1)
	pegaFogo(e, p, 0, false)
	if _, err := e.Resolver("f1", "rollback", rand.New(rand.NewSource(1))); err == nil {
		t.Fatal("resolveu sem saber")
	}
	e.Dia += DeteccaoCega
	e.incidentes(p, 0.01, rand.New(rand.NewSource(1)))
	if !p.Incidente.Detectado || p.Incidente.Como != "reclamação" {
		t.Fatalf("%+v", p.Incidente)
	}
	dia := e.Dia
	if _, err := e.Resolver("f1", "reiniciar", rand.New(rand.NewSource(1))); err == nil || e.Dia-dia < 1/HorasPorDia-1e-9 {
		t.Fatal("ação errada devia custar tempo")
	}
	if _, err := e.Resolver("f1", "rollback", rand.New(rand.NewSource(1))); err != nil || p.Incidente != nil {
		t.Fatal(err)
	}
	if len(e.Ciclo.Incidentes) != 1 || e.Ciclo.Incidentes[0].MTTR <= mttrBom {
		t.Fatalf("MTTR devia ser ruim: %+v", e.Ciclo.Incidentes)
	}
}

func TestObservabilidadePrecisaSerAprendidaEAlerta(t *testing.T) {
	e := NovaEco()
	p := lojaEmProd(e)
	_ = e.Maquinas("f1", "media", 1)
	if e.Observabilidade("f1", true) == nil {
		t.Fatal("ligou obs sem ter aprendido")
	}
	l := faseTeste()
	l.ID, l.Habilita = "obs", []string{"observabilidade"}
	e.Entrega(l, 3)
	antes := p.custoPorDia(e.Dia)
	if err := e.Observabilidade("f1", true); err != nil || p.custoPorDia(e.Dia) != antes+ObsPrecoDia {
		t.Fatalf("%v %v→%v", err, antes, p.custoPorDia(e.Dia))
	}
	// com obs, o incidente chega como ALERTA na hora
	rng := rand.New(rand.NewSource(1))
	var aviso string
	for k := 0; k < 10000 && p.Incidente == nil; k++ {
		if a := e.incidentes(p, 0.05, rng); len(a) > 0 {
			aviso = a[0]
		}
	}
	if p.Incidente == nil || !p.Incidente.Detectado || !strings.HasPrefix(aviso, "ALERTA") {
		t.Fatalf("%+v %q", p.Incidente, aviso)
	}
}

func TestBotsDoGestorEPlantaoDoEspecialista(t *testing.T) {
	rng := rand.New(rand.NewSource(1))
	g := empregada(10) // Coordenador(a): 2 bots
	g.Trilha = TrilhaGestao
	if g.Bots() != 2 {
		t.Fatalf("bots %d", g.Bots())
	}
	p := lojaEmProd(g)
	_ = g.Maquinas("f1", "media", 1)
	if err := g.EscalarPlantonista("f1", true); err != nil {
		t.Fatal(err)
	}
	p.Obs = true
	pegaFogo(g, p, 1, true)
	g.Dia += TempoBot
	g.incidentes(p, 0.01, rng)
	if p.Incidente != nil || g.Ciclo.Incidentes[0].Quem != "bot" {
		t.Fatal("o bot devia ter resolvido")
	}
	if empregada(2).EscalarPlantonista("f1", true) == nil {
		t.Fatal("júnior não tem bot")
	}

	s := empregada(8) // Staff
	s.Trilha = TrilhaEspecialista
	q := lojaEmProd(s)
	_ = s.Maquinas("f1", "media", 1)
	pegaFogo(s, q, 2, false)
	s.Dia += TempoPlantao
	s.incidentes(q, 0.01, rng)
	if q.Incidente != nil {
		t.Fatal("pequeno: o plantão segura")
	}
	pegaFogo(s, q, 2, true)
	s.Dia += 1
	s.incidentes(q, 0.01, rng)
	if q.Incidente == nil {
		t.Fatal("grande é com o especialista")
	}
}

func TestEspecialistaNaoPagaAFatura(t *testing.T) {
	s := empregada(8)
	s.Trilha = TrilhaEspecialista
	lojaEmProd(s)
	_ = s.Maquinas("f1", "fornada", 3)
	j := empregada(2)
	lojaEmProd(j)
	_ = j.Maquinas("f1", "fornada", 3)
	cs, cj := s.Caixa, j.Caixa
	rng := rand.New(rand.NewSource(1))
	for k := 0; k < 20; k++ { // 1 dia, só o custo
		s.Avancar(0.05, rng)
		j.Avancar(0.05, rng)
	}
	gastoS, gastoJ := cs-s.Caixa, cj-j.Caixa
	if gastoJ-gastoS < 250 { // 3 fornadas = 300/dia
		t.Fatalf("especialista gastou %v, júnior %v", gastoS, gastoJ)
	}
}

// A carreira anda por XP; a promoção para um capítulo novo pede o chefão do
// capítulo atual (quando ele existe).
func TestCarreiraPorXPEChefao(t *testing.T) {
	e := NovaEco()
	e.Cargo = 1 // Estagiário, capítulo ifomi
	if alvo, ok := e.ProximoCargo(2399); Cargos[alvo].Nome != "Júnior I" || ok {
		t.Errorf("2399 XP: alvo %s ok %v", Cargos[alvo].Nome, ok)
	}
	if _, ok := e.ProximoCargo(2400); !ok {
		t.Error("2400 XP devia deixar tentar Júnior I")
	}
	e.Empresa, e.Dia = "iFomi", 31
	e.Avaliacao = &Avaliacao{Dia: 30, Nota: 90}
	e.ChefaoPendente = "iFomi"
	if pode, porque := e.PodePDI(2400); pode || !strings.Contains(porque, "chefão") {
		t.Errorf("sem chefão: %v %q", pode, porque)
	}
	g := &Game{eco: e, dominio: NovoDominio(), levels: []*Level{{ID: "c", Capitulo: "ifomi", Chefao: true}}}
	if g.chefaoPendente() != "iFomi" {
		t.Errorf("pendente: %q", g.chefaoPendente())
	}
	g.dominio.Chefoes["ifomi"] = true
	if g.chefaoPendente() != "" {
		t.Error("chefão vencido não trava")
	}
}
