package main

// A carreira: emprego, avaliação, promoção e demissão.
//
// Dois jeitos de subir: o PDI com o seu gerente (o Marcão, por enquanto), que
// é seguro mas só sai com avaliação boa no ciclo; ou a entrevista em outro
// lugar, que paga mais e não depende do gerente, mas, se você reprovar
// empregado, o Marcão pode ver o seu "open to work" e aí já era.
//
// A cada 30 dias tem avaliação: SLOs de prod, prazo das entregas e quanto os
// incidentes demoraram. Nota ruim é advertência; duas, demissão.
//
// Depois de Sênior a carreira bifurca: gestão (um time de bots plantonistas
// para escalar nos produtos) ou especialista (a empresa paga a fatura e o
// plantão segura os incidentes pequenos; você só entra nos grandes).

import (
	"fmt"
	"math"
	"math/rand"
	"sort"
	"strings"
)

type Cargo struct {
	Nome    string  `json:"nome"`
	XP      int     `json:"xp"`      // para poder tentar (spec 2026-12-08: era estrela)
	Salario float64 `json:"salario"` // por mês, de tabela
	Trilha  string  `json:"trilha,omitempty"`
}

const (
	Senior             = 7
	TrilhaEspecialista = "especialista"
	TrilhaGestao       = "gestao"
)

var Cargos = []Cargo{
	{"Desempregado", 0, 0, ""},
	{"Estagiário", 1200, 1600, ""},
	{"Júnior I", 2400, 3200, ""},
	{"Júnior II", 3400, 4500, ""},
	{"Júnior III", 4400, 6000, ""},
	{"Pleno I", 5600, 8500, ""},
	{"Pleno II", 7000, 11000, ""},
	{"Sênior", 8800, 15000, ""},
	{"Staff", 11000, 22000, TrilhaEspecialista},
	{"Principal", 14000, 30000, TrilhaEspecialista},
	{"Coordenador(a)", 11000, 20000, TrilhaGestao},
	{"Gerente de Engenharia", 14000, 28000, TrilhaGestao},
}

// proximoDe: o cargo seguinte. Em Sênior depende da trilha (-1: escolha antes).
func proximoDe(cargo int, trilha string) int {
	switch {
	case cargo < Senior:
		return cargo + 1
	case cargo == Senior && trilha == TrilhaEspecialista:
		return 8
	case cargo == Senior && trilha == TrilhaGestao:
		return 10
	case cargo == Senior:
		return -1
	case cargo == 8:
		return 9
	case cargo == 10:
		return 11
	}
	return 0
}

// ProximoCargo: o cargo em jogo e se o XP deixa tentar.
func (e *Eco) ProximoCargo(xp int) (int, bool) {
	alvo := proximoDe(e.Cargo, e.Trilha)
	if alvo <= 0 {
		return 0, false
	}
	return alvo, xp >= Cargos[alvo].XP
}

func (e *Eco) PrecisaTrilha() bool { return e.Cargo == Senior && e.Trilha == "" }

func (e *Eco) EscolherTrilha(t string) error {
	if !e.PrecisaTrilha() {
		return fmt.Errorf("a escolha de trilha é em Sênior, e só uma vez")
	}
	if t != TrilhaEspecialista && t != TrilhaGestao {
		return fmt.Errorf("trilha: especialista ou gestao")
	}
	e.Trilha = t
	e.lanca("Escolheu a trilha de "+map[string]string{TrilhaEspecialista: "especialista", TrilhaGestao: "gestão"}[t], 0)
	return nil
}

func (e *Eco) empregado() bool { return e.Cargo > 0 }
func (e *Eco) especialista() bool {
	return e.empregado() && Cargos[e.Cargo].Trilha == TrilhaEspecialista
}
func (e *Eco) gestor() bool { return e.empregado() && Cargos[e.Cargo].Trilha == TrilhaGestao }

// Bots: quantos plantonistas o seu time tem (gestão).
func (e *Eco) Bots() int {
	switch e.Cargo {
	case 10:
		return 2
	case 11:
		return 4
	}
	return 0
}

func (e *Eco) salarioAtual() float64 {
	if !e.empregado() {
		return 0
	}
	if e.Salario > 0 {
		return e.Salario
	}
	return Cargos[e.Cargo].Salario
}

func (e *Eco) contratar(cargo int, empresa string, salario float64) {
	e.Cargo, e.Empresa, e.Salario = cargo, empresa, math.Round(salario)
	e.Advertencias = 0
	e.UltimaPromocao = e.Dia
	e.novoCiclo()
}

func (e *Eco) demitir(motivo string) {
	e.lanca("Demitido: "+motivo, 0)
	e.Cargo, e.Empresa, e.Salario, e.Advertencias = 0, "", 0, 0
	for _, p := range e.Produtos {
		p.Plantonista = false
	}
	e.novoCiclo()
}

// ---------- avaliação ----------

type IncidenteFeito struct {
	Produto string  `json:"produto"`
	Nome    string  `json:"nome"`
	MTTR    float64 `json:"mttr"` // dias
	Quem    string  `json:"quem"` // você | bot | plantão
	Grande  bool    `json:"grande,omitempty"`
}

type Ciclo struct {
	Inicio     float64          `json:"inicio"`
	NoPrazo    int              `json:"noPrazo"`
	Atrasadas  int              `json:"atrasadas"`
	Incidentes []IncidenteFeito `json:"incidentes"`
}

type Avaliacao struct {
	Dia       int      `json:"dia"`
	Nota      int      `json:"nota"`
	Motivos   []string `json:"motivos"`
	Resultado string   `json:"resultado,omitempty"`
}

func (e *Eco) novoCiclo() {
	e.Ciclo = Ciclo{Inicio: e.Dia}
	for _, p := range e.Produtos {
		p.CicloAtend, p.CicloDem = 0, 0
	}
}

const mttrBom = 0.25 // 2 horas de trabalho

func pct(x float64) string { return strings.Replace(fmt.Sprintf("%.2f%%", x*100), ".", ",", 1) }

// Previa: a nota do ciclo até agora, com os motivos (sem efeito nenhum).
func (e *Eco) Previa() Avaliacao {
	a := Avaliacao{Dia: e.hoje(), Nota: 70}
	add := func(v int, m string) { a.Nota += v; a.Motivos = append(a.Motivos, fmt.Sprintf("%+d %s", v, m)) }
	if n := e.Ciclo.NoPrazo; n > 0 {
		add(8*min(n, 3), fmt.Sprintf("%d entrega(s) no prazo", n))
	}
	if n := e.Ciclo.Atrasadas; n > 0 {
		add(-12*n, fmt.Sprintf("%d entrega(s) atrasada(s)", n))
	}
	for _, p := range e.Produtos {
		if p.CicloDem <= 0 {
			continue
		}
		disp := p.CicloAtend / p.CicloDem
		if disp < p.slo() {
			add(-20, fmt.Sprintf("SLO de %s furado: %s (meta %s)", p.Nome, pct(disp), pct(p.slo())))
		} else {
			add(5, fmt.Sprintf("%s dentro do SLO (%s)", p.Nome, pct(disp)))
		}
		if p.Incidente != nil && e.Dia-p.Incidente.Desde > mttrBom && !(e.especialista() && !p.Incidente.Grande) {
			add(-15, fmt.Sprintf("incidente aberto em %s: %s", p.Nome, p.Incidente.Nome))
		}
	}
	for _, i := range e.Ciclo.Incidentes {
		switch {
		case i.Quem == "plantão":
		case i.MTTR > mttrBom:
			add(-10, fmt.Sprintf("%s em %s levou %.0fh", i.Nome, i.Produto, i.MTTR*HorasPorDia))
		default:
			add(3, fmt.Sprintf("%s em %s resolvido em %.0fh", i.Nome, i.Produto, math.Max(1, i.MTTR*HorasPorDia)))
		}
	}
	a.Nota = max(0, min(100, a.Nota))
	return a
}

// avaliar: o fim do ciclo. Chamar na virada do dia 30, 60, ...
func (e *Eco) avaliar() []string {
	if !e.empregado() || e.Dia-e.Ciclo.Inicio < 10 {
		return nil // ciclo curto demais: fica para o próximo
	}
	a := e.Previa()
	var aviso string
	switch {
	case a.Nota >= 80:
		a.Resultado = "Destaque do ciclo. O Marcão te elogiou na daily (constrangedor, mas bom)."
		if e.Advertencias > 0 {
			e.Advertencias--
			a.Resultado += " Uma advertência caiu."
		}
	case a.Nota >= 50:
		a.Resultado = "Dentro do esperado. \"Continua assim, mas dá pra mais.\""
	default:
		e.Advertencias++
		if e.Advertencias >= 2 {
			a.Resultado = "Segunda advertência. O Marcão marcou uma call de 15 minutos com o RH junto."
			aviso = "Você foi demitido. Nota do ciclo: " + fmt.Sprint(a.Nota)
		} else {
			a.Resultado = "Advertência. \"Mais uma dessas e eu não consigo te segurar.\""
		}
	}
	e.Avaliacao = &a
	e.lanca(fmt.Sprintf("Avaliação de desempenho: nota %d", a.Nota), 0)
	avisos := []string{fmt.Sprintf("Avaliação do ciclo: nota %d. %s", a.Nota, a.Resultado)}
	if aviso != "" {
		e.demitir(fmt.Sprintf("duas advertências (nota %d)", a.Nota))
		avisos = append(avisos, aviso)
	}
	e.novoCiclo()
	return avisos
}

// ---------- entrevistas e PDI ----------

type Questao struct {
	Nivel    int      `yaml:"nivel" json:"-"`
	Texto    string   `yaml:"texto" json:"texto"`
	Opcoes   []string `yaml:"opcoes" json:"opcoes"`
	Certa    int      `yaml:"certa" json:"-"`
	Feedback string   `yaml:"feedback" json:"-"`
}

type Entrevista struct {
	Tipo       string    `json:"tipo"` // externa | pdi
	Para       int       `json:"para"`
	Empresa    string    `json:"empresa"`
	Recrutador string    `json:"recrutador"`
	Precisa    int       `json:"precisa"`
	Risco      bool      `json:"risco,omitempty"` // empregado tentando fora
	Perguntas  []Questao `json:"perguntas"`
	certas     []int
	feedbacks  []string
}

type ResultadoEntrevista struct {
	Passou    bool     `json:"passou"`
	Acertos   int      `json:"acertos"`
	Total     int      `json:"total"`
	Cargo     string   `json:"cargo"`
	Salario   float64  `json:"salario"`
	Certas    []int    `json:"certas"`
	Feedbacks []string `json:"feedbacks"`
	Fala      string   `json:"fala"`
	Demitido  bool     `json:"demitido,omitempty"`
}

var empresas = []struct{ nome, recrutador string }{
	{"PagaLogo", "Tati do RH, com um café maior que a cabeça"},
	{"Fintech do Primo", "o primo, de bermuda, na call com a câmera desligada"},
	{"Cooperativa Digital", "Dona Cida, que já viu muito estagiário passar"},
	{"Unicórnio Série A", "um VP de 24 anos que fala \"escalar\" a cada frase"},
	{"Banco Bão", "um comitê de quatro pessoas e um formulário de 12 páginas"},
}

const (
	RiscoExterna = 0.4 // chance do gerente descobrir quando você reprova empregado
	BonusExterna = 1.1 // quem vem de fora negocia melhor
)

// PodePDI diz se o PDI com o gerente está liberado agora, e se não, por quê.
func (e *Eco) PodePDI(xp int) (bool, string) {
	alvo, ok := e.ProximoCargo(xp)
	switch {
	case !e.empregado():
		return false, "PDI é com o seu gerente: precisa estar empregado."
	case e.PrecisaTrilha():
		return false, "Antes do próximo passo: escolha a trilha (gestão ou especialista)."
	case alvo == 0:
		return false, "Topo da carreira. Por enquanto."
	case !ok:
		return false, fmt.Sprintf("Para %s precisa de %d XP (você tem %d).", Cargos[alvo].Nome, Cargos[alvo].XP, xp)
	case e.ChefaoPendente != "":
		return false, fmt.Sprintf("Falta vencer o chefão do capítulo %s: ele está no app Níveis.", e.ChefaoPendente)
	case e.Dia-e.UltimaPromocao < DiasPorMes:
		return false, fmt.Sprintf("PDI é uma vez por ciclo: o próximo é no dia %d.", int(e.UltimaPromocao)+DiasPorMes+1)
	case e.Avaliacao == nil || float64(e.Avaliacao.Dia) <= e.UltimaPromocao+1:
		return false, "O Marcão quer ver uma avaliação de ciclo antes de defender sua promoção."
	case e.Avaliacao.Nota < 70:
		return false, fmt.Sprintf("Com nota %d no último ciclo, o Marcão não consegue defender sua promoção no comitê (precisa de 70).", e.Avaliacao.Nota)
	}
	return true, ""
}

const perguntasPorEntrevista = 5
const acertosParaPassar = 4

func (e *Eco) ComecaEntrevista(tipo string, xp int, banco []Questao, rng *rand.Rand) (*Entrevista, error) {
	if e.Fim != nil {
		return nil, fmt.Errorf("game over: recomece primeiro")
	}
	if e.Entrevista != nil {
		return e.Entrevista, nil
	}
	if tipo == "" {
		tipo = "externa"
	}
	alvo, ok := e.ProximoCargo(xp)
	n, precisa := perguntasPorEntrevista, acertosParaPassar
	en := &Entrevista{Tipo: tipo}
	switch tipo {
	case "pdi":
		if pode, porque := e.PodePDI(xp); !pode {
			return nil, fmt.Errorf("%s", porque)
		}
		n, precisa = 3, 2
		en.Empresa, en.Recrutador = e.Empresa, "Marcão, seu gerente, com a planilha do seu ciclo aberta"
	case "externa":
		switch {
		case e.PrecisaTrilha():
			return nil, fmt.Errorf("antes do próximo passo: escolha a trilha (gestão ou especialista)")
		case alvo == 0:
			return nil, fmt.Errorf("você já está no topo")
		case !ok:
			return nil, fmt.Errorf("para %s precisa de %d XP (você tem %d)", Cargos[alvo].Nome, Cargos[alvo].XP, xp)
		case e.ChefaoPendente != "":
			return nil, fmt.Errorf("falta vencer o chefão do capítulo %s (app Níveis)", e.ChefaoPendente)
		case e.EsperaAte > e.Dia:
			return nil, fmt.Errorf("o RH disse \"a gente te liga\": espere até o dia %d", int(e.EsperaAte)+1)
		}
		var emp = empresas[rng.Intn(len(empresas))]
		for emp.nome == e.Empresa {
			emp = empresas[rng.Intn(len(empresas))]
		}
		en.Empresa, en.Recrutador, en.Risco = emp.nome, emp.recrutador, e.empregado()
	default:
		return nil, fmt.Errorf("tipo: externa ou pdi")
	}
	en.Para, en.Precisa = alvo, precisa
	nivel := min(alvo, 8) // as perguntas vão até o nível de Staff
	var pool []Questao
	for _, p := range banco {
		if p.Nivel <= nivel {
			pool = append(pool, p)
		}
	}
	if len(pool) < n {
		return nil, fmt.Errorf("banco de perguntas pequeno demais para %s", Cargos[alvo].Nome)
	}
	// as mais difíceis que cabem no cargo primeiro, embaralhadas
	rng.Shuffle(len(pool), func(i, j int) { pool[i], pool[j] = pool[j], pool[i] })
	sort.SliceStable(pool, func(i, j int) bool { return pool[i].Nivel > pool[j].Nivel })
	esc := pool[:n]
	rng.Shuffle(len(esc), func(i, j int) { esc[i], esc[j] = esc[j], esc[i] })
	for _, p := range esc {
		// as opções embaralhadas: a certa não pode morar sempre no mesmo lugar
		ordem := rng.Perm(len(p.Opcoes))
		q := p
		q.Opcoes = make([]string, len(p.Opcoes))
		for novo, velho := range ordem {
			q.Opcoes[novo] = p.Opcoes[velho]
			if velho == p.Certa {
				q.Certa = novo
			}
		}
		en.Perguntas = append(en.Perguntas, q)
		en.certas = append(en.certas, q.Certa)
		en.feedbacks = append(en.feedbacks, q.Feedback)
	}
	e.Entrevista = en
	if tipo == "externa" {
		// entrevista fora custa um dia: você inventou uma consulta no dentista
		e.Trabalhar(HorasPorDia, rng)
		e.lanca("Dia perdido indo na entrevista ("+en.Empresa+")", 0)
	}
	return en, nil
}

func (e *Eco) Responder(respostas []int, rng *rand.Rand) (ResultadoEntrevista, error) {
	en := e.Entrevista
	if en == nil {
		return ResultadoEntrevista{}, fmt.Errorf("nenhuma entrevista em andamento")
	}
	r := ResultadoEntrevista{Total: len(en.Perguntas), Certas: en.certas, Feedbacks: en.feedbacks}
	for i, c := range en.certas {
		if i < len(respostas) && respostas[i] == c {
			r.Acertos++
		}
	}
	r.Passou = r.Acertos >= en.Precisa
	e.Entrevista = nil
	switch {
	case r.Passou && en.Tipo == "pdi":
		sal := math.Max(e.salarioAtual(), Cargos[en.Para].Salario)
		e.Cargo, e.Salario, e.UltimaPromocao = en.Para, sal, e.Dia
		r.Cargo, r.Salario = Cargos[e.Cargo].Nome, sal
		r.Fala = fmt.Sprintf("O Marcão defendeu no comitê e passou: agora você é %s. Salário: %s por mês.", r.Cargo, brl(sal))
		e.lanca("Promovido no PDI: "+r.Cargo, 0)
	case r.Passou:
		sal := Cargos[en.Para].Salario
		if e.empregado() {
			sal *= BonusExterna
		}
		saiu := e.Empresa
		e.contratar(en.Para, en.Empresa, sal)
		r.Cargo, r.Salario = Cargos[e.Cargo].Nome, e.Salario
		r.Fala = fmt.Sprintf("A %s te contratou como %s. Salário: %s por mês.", en.Empresa, r.Cargo, brl(e.Salario))
		if saiu != "" {
			r.Fala += " Você pediu as contas na " + saiu + ". O Marcão ficou chateado, mas mandou um emoji de palmas."
		}
		e.lanca("Contratado: "+r.Cargo+" na "+en.Empresa, 0)
	case en.Tipo == "pdi":
		e.UltimaPromocao = e.Dia // próximo PDI só no próximo ciclo
		r.Fala = "\"Ainda não, mas a gente chega lá. Bora montar um plano para o próximo ciclo.\" O PDI volta em 30 dias."
	default:
		e.EsperaAte = e.Dia + 3
		r.Fala = fmt.Sprintf("\"Gostamos muito do seu perfil, mas seguimos com outro candidato.\" Dá para tentar de novo no dia %d.", int(e.EsperaAte)+1)
		if en.Risco && rng.Float64() < RiscoExterna {
			e.demitir("o Marcão viu seu \"open to work\" no LinkedIn")
			r.Demitido = true
			r.Fala += " E tem mais: o Marcão viu seu \"open to work\" no LinkedIn. Você foi desligado(a)."
		}
	}
	return r, nil
}
