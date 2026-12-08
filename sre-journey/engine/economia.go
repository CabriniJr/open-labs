package main

// A economia do jogo: você começa liso e quer viver de engenharia de
// plataforma. Fase é entrega (paga por qualidade e prazo); entrevista é o
// que muda de cargo e de salário; e o que você entrega vai para prod, que
// aqui NÃO é container de verdade: é um negócio simulado numa nuvem de
// mentira (a Nuvenzinha), com demanda, capacidade, fatura e reputação. É ali
// que entra FinOps. Estourou o cheque especial: bad ending.
//
// Tudo aqui é puro e determinístico dado o *rand.Rand: a engine só chama
// Avancar com o tempo que passou e guarda o estado em economia.json.

import (
	"fmt"
	"math"
	"math/rand"
	"strings"
)

const (
	CaixaInicial    = 250.0  // o que sobrou na conta
	CustoTutorial   = 5.0    // por dia, morando com a família: miojo e o wi-fi do vizinho
	CustoDeVida     = 15.0   // por dia, depois que as contas chegam: mercado, ônibus
	LimiteCheque    = -2000. // abaixo disso: bad ending
	JurosCheque     = 0.01   // ao dia, sobre o saldo negativo
	DiasPorMes      = 30
	DescontoReserva = 0.35 // compromisso de 30 dias na Nuvenzinha
)

// ---------- a nuvem ----------

type TipoMaquina struct {
	ID       string  `json:"id"`
	Nome     string  `json:"nome"`
	PrecoDia float64 `json:"precoDia"`
	Cap      float64 `json:"cap"` // pedidos por segundo que ela aguenta
	Spot     bool    `json:"spot,omitempty"`
	Desc     string  `json:"desc"`
}

var Catalogo = []TipoMaquina{
	{"pao", "pão-de-queijo.micro", 8, 20, false, "1 vCPU, 1 GB. Dá conta do básico."},
	{"media", "média.medio", 28, 90, false, "4 vCPU, 8 GB. Sai mais barato por pedido que 4 micros."},
	{"fornada", "fornada.grande", 100, 400, false, "16 vCPU, 64 GB. Para quando a coisa ficou séria."},
	{"xepa", "xepa.micro (spot)", 2.5, 20, true, "70% mais barata. A Nuvenzinha pode tomar de volta a qualquer hora."},
}

func tipoDe(id string) (TipoMaquina, bool) {
	for _, t := range Catalogo {
		if t.ID == id {
			return t, true
		}
	}
	return TipoMaquina{}, false
}

// ProdutoSpec vem da fase (produto: no YAML): o que a entrega vira em prod.
type ProdutoSpec struct {
	Nome        string  `yaml:"nome" json:"nome"`
	Demanda     float64 `yaml:"demanda" json:"demanda"`         // pedidos/s médios no primeiro dia
	Crescimento float64 `yaml:"crescimento" json:"crescimento"` // ao dia, com reputação boa
	ReceitaMil  float64 `yaml:"receita_mil" json:"receitaMil"`  // R$ por mil pedidos atendidos
	Mercado     float64 `yaml:"mercado" json:"mercado"`         // teto da demanda média (padrão: 10× a inicial)
	SLO         float64 `yaml:"slo" json:"slo"`                 // disponibilidade prometida (padrão 99%)
}

func (p *Produto) slo() float64 {
	if p.SLO > 0 {
		return p.SLO
	}
	return 0.99
}

type Produto struct {
	ID string `json:"id"` // a fase que entregou
	ProdutoSpec
	Desde       float64        `json:"desde"`
	Base        float64        `json:"base"` // demanda média de hoje, sem pico nem evento
	Maquinas    map[string]int `json:"maquinas"`
	Reserva     map[string]int `json:"reserva,omitempty"` // máquinas compromissadas (pagas mesmo desligadas)
	ReservaAte  float64        `json:"reservaAte,omitempty"`
	Rep         float64        `json:"rep"` // reputação 0..100
	Evento      string         `json:"evento,omitempty"`
	EventoAte   float64        `json:"eventoAte,omitempty"`
	EventoX     float64        `json:"eventoX,omitempty"`
	Obs         bool           `json:"obs"`                   // stack de observabilidade ligada
	Plantonista bool           `json:"plantonista,omitempty"` // um bot do seu time (gestão)
	Incidente   *Incidente     `json:"incidente,omitempty"`
	CicloAtend  float64        `json:"cicloAtend"` // pedidos atendidos e pedidos feitos no ciclo (para o SLO)
	CicloDem    float64        `json:"cicloDem"`
	// o agora, para o console
	DemandaAgora float64 `json:"demandaAgora"`
	Capacidade   float64 `json:"capacidade"`
	Erro         float64 `json:"erro"`       // fração de pedidos perdidos
	Utilizacao   float64 `json:"utilizacao"` // demanda / capacidade
	ReceitaDia   float64 `json:"receitaDia"` // no ritmo de agora
	CustoDia     float64 `json:"custoDia"`
	Serie        []Ponto `json:"serie"` // últimos instantes, para o gráfico
	// acumulado do dia, liquidado na virada
	recDia, custoAcum float64
}

type Ponto struct {
	D   float64 `json:"d"`
	Dem float64 `json:"dem"`
	Cap float64 `json:"cap"`
}

// ---------- estado ----------

type Lanc struct {
	Dia   int     `json:"dia"`
	Texto string  `json:"texto"`
	Valor float64 `json:"valor"`
}

type Entrega struct {
	Fase      string  `json:"fase"`
	Valor     float64 `json:"valor"` // o que caiu na conta agora
	Total     float64 `json:"total"` // o que a entrega vale com essa qualidade e prazo
	JaPago    float64 `json:"jaPago"`
	Base      float64 `json:"base"`
	Qualidade float64 `json:"qualidade"`
	Prazo     float64 `json:"prazo"`
	Dias      float64 `json:"dias"`
	PrazoDias float64 `json:"prazoDias"`
	Estrelas  int     `json:"estrelas"`
	Prod      string  `json:"prod,omitempty"` // o produto que entrou em prod
}

type Fim struct {
	Dia    int    `json:"dia"`
	Titulo string `json:"titulo"`
	Texto  string `json:"texto"`
}

type Eco struct {
	Caixa      float64            `json:"caixa"`
	Dia        float64            `json:"dia"`
	Cargo      int                `json:"cargo"`
	Produtos   []*Produto         `json:"produtos"`
	Extrato    []Lanc             `json:"extrato"`
	Pago       map[string]float64 `json:"pago"` // fase → quanto já recebeu por ela
	Inicio     map[string]float64 `json:"inicio,omitempty"`
	Ultima     *Entrega           `json:"ultima,omitempty"`
	Fim        *Fim               `json:"fim,omitempty"`
	EsperaAte  float64            `json:"esperaAte,omitempty"` // próxima entrevista
	Entrevista *Entrevista        `json:"entrevista,omitempty"`
	Partidas   int                `json:"partidas"` // quantas vezes já recomeçou
	Correndo   bool               `json:"correndo"` // o relógio está andando agora
	// carreira (carreira.go)
	Empresa string `json:"empresa,omitempty"`
	// o tycoon de plataforma (roteiro.go): a empresa, as peças, o Tims
	Plataforma     *EstadoEmpresa  `json:"plataforma,omitempty"`
	Salario        float64         `json:"salario,omitempty"` // o negociado (0: o da tabela)
	Advertencias   int             `json:"advertencias"`
	Trilha         string          `json:"trilha,omitempty"`
	UltimaPromocao float64         `json:"ultimaPromocao"`
	Ciclo          Ciclo           `json:"ciclo"`
	Avaliacao      *Avaliacao      `json:"avaliacao,omitempty"`
	Capacidades    map[string]bool `json:"capacidades,omitempty"` // o que você já sabe pôr em prod
	Contas         bool            `json:"contas,omitempty"`      // acabou o tutorial: contas fixas todo mês
	// certificações (certificacao.go): id → dia em que passou na prova
	Certificados map[string]float64 `json:"certificados,omitempty"`
	// o capítulo cujo chefão falta vencer para promover (o Game preenche antes
	// de PodePDI/ComecaEntrevista; não vai para o save)
	ChefaoPendente string `json:"-"`
	// a loja do seu canto (loja.go): o que você comprou e onde pôs
	Itens map[string]int `json:"itens,omitempty"`
	Decor []Posto        `json:"decor,omitempty"`
}

func NovaEco() *Eco {
	e := &Eco{Caixa: CaixaInicial, Pago: map[string]float64{}, Inicio: map[string]float64{}}
	e.lanca("Saldo que sobrou do último bico", CaixaInicial)
	return e
}

func (e *Eco) hoje() int { return int(e.Dia) + 1 }

func (e *Eco) lanca(texto string, v float64) {
	e.Extrato = append(e.Extrato, Lanc{Dia: e.hoje(), Texto: texto, Valor: math.Round(v*100) / 100})
	if len(e.Extrato) > 60 {
		e.Extrato = e.Extrato[len(e.Extrato)-60:]
	}
}

func (e *Eco) TemProd() bool {
	// trabalhando numa empresa do tycoon de plataforma, o calendário anda
	if e.empresaAtual() != nil {
		return true
	}
	for _, p := range e.Produtos {
		for _, n := range p.Maquinas {
			if n > 0 {
				return true
			}
		}
	}
	return false
}

// ---------- entregas ----------

// valorDaFase: o que uma entrega paga com qualidade máxima, no prazo.
func valorDaFase(l *Level) float64 {
	if l.Entrega.Valor > 0 {
		return l.Entrega.Valor
	}
	return 900 + 350*float64(l.Ato)
}

// prazoDaFase em dias de jogo (de 8 horas de trabalho): um dia a cada 4
// minutos do tempo das três estrelas, mais um de folga.
func prazoDaFase(l *Level) float64 {
	if l.Entrega.PrazoDias > 0 {
		return l.Entrega.PrazoDias
	}
	if l.TempoMax > 0 {
		return math.Ceil(float64(l.TempoMax)/240) + 1
	}
	return 5
}

var qualidade = map[int]float64{1: 0.6, 2: 0.85, 3: 1.0}

// fatorPrazo: no prazo paga tudo, na metade do prazo tem bônus, atrasado
// perde 8% por dia, até o cliente pagar só 40%.
func fatorPrazo(dias, prazo float64) float64 {
	switch {
	case dias <= prazo/2:
		return 1.15
	case dias <= prazo:
		return 1
	}
	return math.Max(0.4, 1-0.08*math.Ceil(dias-prazo))
}

func (e *Eco) ComecaEntrega(fase string) {
	if e.Inicio == nil {
		e.Inicio = map[string]float64{}
	}
	e.Inicio[fase] = e.Dia
}

// Entrega paga a fase. Refazer só paga a diferença para a melhor entrega:
// o cliente não paga duas vezes pelo mesmo serviço.
func (e *Eco) Entrega(l *Level, estrelas int) Entrega {
	ini, ok := e.Inicio[l.ID]
	if !ok {
		ini = e.Dia
	}
	dias := e.Dia - ini
	en := Entrega{Fase: l.ID, Base: valorDaFase(l), Qualidade: qualidade[estrelas], Dias: dias, PrazoDias: prazoDaFase(l), Estrelas: estrelas}
	en.Prazo = fatorPrazo(dias, en.PrazoDias)
	en.Total = math.Round(en.Base * en.Qualidade * en.Prazo)
	en.JaPago = e.Pago[l.ID]
	en.Valor = math.Max(0, en.Total-en.JaPago)
	if e.empregado() {
		if en.Prazo >= 1 {
			e.Ciclo.NoPrazo++
		} else {
			e.Ciclo.Atrasadas++
		}
	}
	for _, c := range l.Habilita {
		if e.Capacidades == nil {
			e.Capacidades = map[string]bool{}
		}
		e.Capacidades[c] = true
	}
	if en.Valor > 0 {
		e.Pago[l.ID] = en.Total
		e.Caixa += en.Valor
		e.lanca("Entrega: "+l.Titulo, en.Valor)
	}
	if l.Produto != nil && e.produto(l.ID) == nil {
		p := &Produto{ID: l.ID, ProdutoSpec: *l.Produto, Desde: e.Dia, Base: l.Produto.Demanda, Maquinas: map[string]int{}, Rep: 60}
		e.Produtos = append(e.Produtos, p)
		en.Prod = p.Nome
	}
	e.Ultima = &en
	delete(e.Inicio, l.ID)
	return en
}

func (e *Eco) produto(id string) *Produto {
	for _, p := range e.Produtos {
		if p.ID == id {
			return p
		}
	}
	return nil
}

// ---------- a nuvem: comandos do console ----------

func (e *Eco) Maquinas(produto, tipo string, delta int) error {
	p := e.produto(produto)
	if p == nil {
		return fmt.Errorf("produto %q não está em prod", produto)
	}
	if _, ok := tipoDe(tipo); !ok {
		return fmt.Errorf("tipo %q não existe na Nuvenzinha", tipo)
	}
	n := p.Maquinas[tipo] + delta
	if n < 0 || n > 40 {
		return fmt.Errorf("de 0 a 40 máquinas por tipo")
	}
	p.Maquinas[tipo] = n
	e.medir(p)
	return nil
}

// Reservar: paga 35% menos pelas máquinas de agora durante 30 dias, mesmo
// que desligue. A lição de FinOps: compromisso barateia o que é estável.
func (e *Eco) Reservar(produto string) error {
	p := e.produto(produto)
	if p == nil {
		return fmt.Errorf("produto %q não está em prod", produto)
	}
	if p.ReservaAte > e.Dia {
		return fmt.Errorf("já tem reserva até o dia %d", int(p.ReservaAte)+1)
	}
	p.Reserva = map[string]int{}
	tem := false
	for t, n := range p.Maquinas {
		if tp, _ := tipoDe(t); n > 0 && !tp.Spot {
			p.Reserva[t] = n
			tem = true
		}
	}
	if !tem {
		return fmt.Errorf("nada para reservar: spot não entra e precisa de máquina ligada")
	}
	p.ReservaAte = e.Dia + DiasPorMes
	e.medir(p)
	return nil
}

// ---------- o tempo passando ----------

// pico do dia: madrugada vazia, noite cheia (o pessoal comprando no sofá)
func picoDoDia(dia float64) float64 {
	h := dia - math.Floor(dia)
	return 1 + 0.65*math.Sin(2*math.Pi*(h-0.42))
}

func (p *Produto) custoPorDia(dia float64) float64 {
	c := 0.0
	if p.Obs {
		c += ObsPrecoDia
	}
	reserva := p.ReservaAte > dia
	for _, t := range Catalogo {
		n := p.Maquinas[t.ID]
		r := 0
		if reserva {
			r = p.Reserva[t.ID]
		}
		// as reservadas custam com desconto, ligadas ou não; o que passa disso, preço cheio
		c += float64(r) * t.PrecoDia * (1 - DescontoReserva)
		if n > r {
			c += float64(n-r) * t.PrecoDia
		}
	}
	return c
}

func (p *Produto) capacidade() float64 {
	c := 0.0
	for _, t := range Catalogo {
		c += float64(p.Maquinas[t.ID]) * t.Cap
	}
	return c
}

func (e *Eco) medir(p *Produto) {
	x := 1.0
	if p.EventoAte > e.Dia {
		x = p.EventoX
	}
	p.DemandaAgora = p.Base * picoDoDia(e.Dia) * x
	capX, perda, recX := p.efeitoIncidente(e.Dia)
	p.Capacidade = math.Round(p.capacidade() * capX)
	atendido := math.Min(p.DemandaAgora, p.Capacidade) * (1 - perda)
	p.Erro = 0
	if p.DemandaAgora > 0 {
		p.Erro = 1 - atendido/p.DemandaAgora
	}
	p.Utilizacao = 0
	if p.Capacidade > 0 {
		p.Utilizacao = math.Min(1, p.DemandaAgora/p.Capacidade)
	}
	p.ReceitaDia = atendido * 86400 / 1000 * p.ReceitaMil * recX
	p.CustoDia = p.custoPorDia(e.Dia)
}

// Avancar anda dt dias. Devolve os avisos para o jogador (viram eventos).
func (e *Eco) Avancar(dt float64, rng *rand.Rand) []string {
	if e.Fim != nil || dt <= 0 {
		return nil
	}
	var avisos []string
	antes := int(e.Dia)
	e.Dia += dt
	if e.ofertar(false) {
		avisos = append(avisos, "Tims: proposta nova de emprego na sua DM")
	}
	avisos = append(avisos, e.passoDaEmpresa()...)
	for _, p := range e.Produtos {
		ligado := p.capacidade() > 0
		// eventos: o mundo lá fora
		if p.EventoAte > 0 && p.EventoAte <= e.Dia {
			p.Evento, p.EventoAte, p.EventoX = "", 0, 0
		}
		if ligado && p.Evento == "" && rng.Float64() < 0.07*dt {
			ev := []struct {
				nome string
				x    float64
			}{{"Um influencer postou a loja", 3}, {"Black Friday antecipada", 2.4}, {"Saiu numa newsletter de tecnologia", 1.8}}[rng.Intn(3)]
			p.Evento, p.EventoX, p.EventoAte = ev.nome, ev.x, e.Dia+0.35
			avisos = append(avisos, fmt.Sprintf("%s: %s (×%.1f de tráfego por umas horas)", p.Nome, ev.nome, ev.x))
		}
		if n := p.Maquinas["xepa"]; n > 0 && rng.Float64() < 0.25*dt {
			p.Maquinas["xepa"] = n - 1
			avisos = append(avisos, fmt.Sprintf("%s: a Nuvenzinha tomou de volta uma xepa.micro (é spot, né)", p.Nome))
		}
		avisos = append(avisos, e.incidentes(p, dt, rng)...)
		e.medir(p)
		// reputação: erro derruba rápido, estabilidade sobe devagar
		if ligado || p.DemandaAgora > 0 {
			if p.Erro > 0.02 {
				p.Rep -= p.Erro * 40 * dt
			} else if p.Incidente == nil {
				p.Rep += 3 * dt
			}
			if p.Incidente != nil && p.Incidente.Tipo == "dependencia" {
				p.Rep -= 6 * dt // venda que não fecha também vira reclamação
			}
			p.Rep = math.Max(0, math.Min(100, p.Rep))
		}
		// o SLO do ciclo: pedidos atendidos sobre pedidos feitos
		p.CicloDem += p.DemandaAgora * dt
		p.CicloAtend += p.DemandaAgora * (1 - p.Erro) * dt
		// a demanda cresce com reputação boa (até o tamanho do mercado: logística)
		// e encolhe com reputação ruim
		taxa := p.Crescimento * (p.Rep - 45) / 55
		if taxa > 0 {
			mercado := p.Mercado
			if mercado <= 0 {
				mercado = p.Demanda * 10
			}
			taxa *= math.Max(0, 1-p.Base/mercado)
		}
		p.Base *= 1 + taxa*dt
		p.Base = math.Max(0.5, p.Base)
		p.recDia += p.ReceitaDia * dt
		p.custoAcum += p.CustoDia * dt
		p.Serie = append(p.Serie, Ponto{D: math.Round(e.Dia*1000) / 1000, Dem: math.Round(p.DemandaAgora*10) / 10, Cap: p.Capacidade})
		if len(p.Serie) > 90 {
			p.Serie = p.Serie[len(p.Serie)-90:]
		}
	}
	// viradas de dia: contas, salário, fatura, juros
	for d := antes + 1; d <= int(e.Dia); d++ {
		avisos = append(avisos, e.virada(d)...)
		if e.Fim != nil {
			break
		}
	}
	return avisos
}

// as contas fixas do mês, depois do tutorial
var ContasFixas = []struct {
	Nome  string  `json:"nome"`
	Valor float64 `json:"valor"`
}{{"Aluguel do quartinho", 600}, {"Internet (a do vizinho caiu)", 100}, {"Celular pré-pago", 50}}

func (e *Eco) custoDeVida() float64 {
	if e.Contas {
		return CustoDeVida
	}
	return CustoTutorial
}

// TotalContas por mês (0 no tutorial)
func (e *Eco) TotalContas() float64 {
	if !e.Contas {
		return 0
	}
	t := 0.0
	for _, c := range ContasFixas {
		t += c.Valor
	}
	return t
}

func (e *Eco) virada(d int) []string {
	var avisos []string
	cv := e.custoDeVida()
	e.Caixa -= cv
	if e.Contas {
		e.lanca("Custo de vida (mercado, ônibus)", -cv)
	} else {
		e.lanca("Custo de vida (miojo, morando com a família)", -cv)
	}
	avisos = append(avisos, e.mesDaPlataforma(d)...)
	if e.Contas && d%DiasPorMes == 0 {
		for _, c := range ContasFixas {
			e.Caixa -= c.Valor
			e.lanca(c.Nome, -c.Valor)
		}
		avisos = append(avisos, fmt.Sprintf("Contas do mês pagas: %s (aluguel, internet, celular)", brl(e.TotalContas())))
	}
	for _, p := range e.Produtos {
		if p.recDia > 0.5 {
			e.Caixa += p.recDia
			e.lanca("Receita de prod: "+p.Nome, p.recDia)
		}
		if p.custoAcum > 0.5 {
			if e.especialista() {
				e.lanca(fmt.Sprintf("Fatura Nuvenzinha: %s (%s, paga pela empresa: custo? que custo)", p.Nome, brl(p.custoAcum)), 0)
			} else {
				e.Caixa -= p.custoAcum
				e.lanca("Fatura Nuvenzinha: "+p.Nome, -p.custoAcum)
			}
		}
		p.recDia, p.custoAcum = 0, 0
		if p.ReservaAte > 0 && float64(d) >= p.ReservaAte {
			p.Reserva, p.ReservaAte = nil, 0
			avisos = append(avisos, p.Nome+": a reserva de 30 dias acabou, preço cheio de novo")
		}
	}
	if s := e.salarioAtual(); s > 0 && d%DiasPorMes == 0 {
		e.Caixa += s
		e.lanca("Salário ("+Cargos[e.Cargo].Nome+")", s)
		avisos = append(avisos, fmt.Sprintf("Caiu o salário: %s", brl(s)))
	}
	if d%DiasPorMes == 0 {
		avisos = append(avisos, e.avaliar()...)
	}
	if e.Caixa < 0 {
		j := -e.Caixa * JurosCheque
		e.Caixa -= j
		e.lanca("Juros do cheque especial", -j)
	}
	if e.Caixa < LimiteCheque {
		e.Fim = finalRuim(d, e)
		avisos = append(avisos, e.Fim.Titulo)
	} else if e.Caixa < 0 && e.Caixa-e.custoDeVida()*3 < LimiteCheque {
		avisos = append(avisos, "O banco ligou. Três vezes. Você está quase no limite do cheque especial.")
	}
	return avisos
}

var finais = []Fim{
	{Titulo: "BAD ENDING: pobre e burro '97", Texto: "O cheque especial acabou antes da carreira começar. Você vendeu o notebook, comprou um Celta 2009 e virou motorista de aplicativo. Nota 4,97. Pelo menos agora você entende de rotas."},
	{Titulo: "BAD ENDING: o SRE que não confiava no SLO", Texto: "Prod caiu, a conta caiu, você caiu. Hoje você faz entrega de marmita de bicicleta e monitora o próprio uptime: 6 horas por dia, sem plantão."},
	{Titulo: "BAD ENDING: coach de cloud", Texto: "Sem dinheiro e sem emprego, você abriu um curso: \"Fique rico com Kubernetes em 7 dias\". Vendeu três. Dois pediram reembolso."},
}

func finalRuim(d int, e *Eco) *Fim {
	f := finais[(d+e.Partidas)%len(finais)]
	f.Dia = d
	return &f
}

// Recomecar: bad ending tem replay. O que você aprendeu (as estrelas) fica.
func (e *Eco) Recomecar() *Eco {
	n := NovaEco()
	n.Partidas = e.Partidas + 1
	n.Certificados = e.Certificados     // certificação é conhecimento: sobrevive ao Recomeçar
	n.Itens, n.Decor = e.Itens, e.Decor // o seu canto também: o que você comprou é seu
	return n
}

func brl(v float64) string {
	neg := v < 0
	v = math.Abs(math.Round(v))
	s := fmt.Sprintf("%d", int64(v))
	var b strings.Builder
	for i, c := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteByte('.')
		}
		b.WriteRune(c)
	}
	if neg {
		return "-R$ " + b.String()
	}
	return "R$ " + b.String()
}
