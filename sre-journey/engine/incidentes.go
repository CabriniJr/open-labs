package main

// Incidentes de prod: a parte do tycoon que pede ação. Cada um tem sintoma,
// efeito e a ação que resolve. Ninguém resolve o que não vê: sem
// observabilidade no produto, você só fica sabendo quando o cliente reclama
// (horas depois); com ela, o alerta chega na hora. O tempo até resolver
// (MTTR) entra na avaliação do ciclo.

import (
	"fmt"
	"math/rand"
)

type Incidente struct {
	Tipo        string  `json:"tipo"`
	Nome        string  `json:"nome"`
	Sintoma     string  `json:"sintoma"`
	Acao        string  `json:"acao"`
	AcaoNome    string  `json:"acaoNome"`
	Desde       float64 `json:"desde"`
	Grande      bool    `json:"grande,omitempty"`
	Detectado   bool    `json:"detectado"`
	DetectadoEm float64 `json:"detectadoEm,omitempty"`
	Como        string  `json:"como,omitempty"` // alerta | reclamação
}

type tipoIncidente struct{ tipo, nome, sintoma, acao, acaoNome string }

var TiposIncidente = []tipoIncidente{
	{"bug", "Deploy com bug", "uma parte dos pedidos está voltando 500", "rollback", "Fazer rollback do deploy"},
	{"memoria", "Vazamento de memória", "a capacidade derrete com o passar das horas", "reiniciar", "Reiniciar as máquinas"},
	{"dependencia", "Gateway de pagamento lento", "metade das vendas não fecha e a reputação escorre", "circuit", "Ligar o circuit breaker"},
}

const (
	ChanceIncidente = 0.12 // por dia, por produto ligado
	ChanceGrande    = 0.25 // incidente grande: efeito dobrado (o do especialista)
	ObsPrecoDia     = 6.0  // observabilidade por produto
	DeteccaoCega    = 0.4  // dias até o cliente reclamar, sem observabilidade
	TempoBot        = 0.08 // um bot plantonista resolve em ~2h
	TempoPlantao    = 0.15 // o plantão do especialista segura os pequenos
)

// efeitos no atendimento: devolve (multiplicador de capacidade, fração
// perdida dos pedidos atendidos, multiplicador de receita)
func (p *Produto) efeitoIncidente(dia float64) (capX, perda, recX float64) {
	capX, perda, recX = 1, 0, 1
	i := p.Incidente
	if i == nil {
		return
	}
	k := 1.0
	if i.Grande {
		k = 2
	}
	switch i.Tipo {
	case "bug":
		perda = min(0.9, 0.3*k)
	case "memoria":
		capX = max(0.2, 1-(dia-i.Desde)*0.9*k)
	case "dependencia":
		recX = max(0.1, 1-0.5*k)
	}
	return
}

func (e *Eco) incidentes(p *Produto, dt float64, rng *rand.Rand) []string {
	var avisos []string
	i := p.Incidente
	if i == nil {
		if p.capacidade() > 0 && rng.Float64() < ChanceIncidente*dt {
			t := TiposIncidente[rng.Intn(len(TiposIncidente))]
			i = &Incidente{Tipo: t.tipo, Nome: t.nome, Sintoma: t.sintoma, Acao: t.acao, AcaoNome: t.acaoNome, Desde: e.Dia, Grande: rng.Float64() < ChanceGrande}
			p.Incidente = i
			if p.Obs {
				i.Detectado, i.DetectadoEm, i.Como = true, e.Dia, "alerta"
				avisos = append(avisos, fmt.Sprintf("ALERTA %s: %s (%s)", p.Nome, i.Nome, i.Sintoma))
			}
		}
		return avisos
	}
	if !i.Detectado && e.Dia-i.Desde >= DeteccaoCega {
		i.Detectado, i.DetectadoEm, i.Como = true, e.Dia, "reclamação"
		avisos = append(avisos, fmt.Sprintf("Cliente reclamou no Twitter: %s está estranho (%s). Sem observabilidade, você soube agora.", p.Nome, i.Sintoma))
	}
	switch {
	case e.especialista() && !i.Grande && e.Dia-i.Desde >= TempoPlantao:
		avisos = append(avisos, e.resolver(p, "plantão"))
	case e.gestor() && p.Plantonista && i.Detectado && e.Dia-i.DetectadoEm >= TempoBot:
		avisos = append(avisos, e.resolver(p, "bot"))
	}
	return avisos
}

func (e *Eco) resolver(p *Produto, quem string) string {
	i := p.Incidente
	mttr := e.Dia - i.Desde
	p.Incidente = nil
	if e.empregado() {
		e.Ciclo.Incidentes = append(e.Ciclo.Incidentes, IncidenteFeito{Produto: p.Nome, Nome: i.Nome, MTTR: mttr, Quem: quem, Grande: i.Grande})
	}
	e.medir(p)
	return fmt.Sprintf("%s: %s resolvido por %s em %.0fh", p.Nome, i.Nome, quem, max(1, mttr*HorasPorDia))
}

// Resolver: o jogador apertou o botão certo (ou errado).
func (e *Eco) Resolver(produto, acao string, rng *rand.Rand) (string, error) {
	p := e.produto(produto)
	switch {
	case p == nil:
		return "", fmt.Errorf("produto %q não está em prod", produto)
	case p.Incidente == nil:
		return "", fmt.Errorf("nada pegando fogo em %s", p.Nome)
	case !p.Incidente.Detectado:
		return "", fmt.Errorf("você ainda não sabe do incidente")
	case p.Incidente.Acao != acao:
		// ação errada custa uma hora de verdade: o incidente continua (e o MTTR cresce)
		sintoma := p.Incidente.Sintoma
		e.Trabalhar(1, rng)
		return "", fmt.Errorf("não resolveu: o sintoma é \"%s\". Perdeu uma hora tentando", sintoma)
	}
	e.Trabalhar(0.5, rng) // a ação certa também leva meia hora
	if p.Incidente == nil {
		return p.Nome + ": enquanto você agia, alguém já tinha resolvido", nil
	}
	return e.resolver(p, "você"), nil
}

func (e *Eco) Observabilidade(produto string, on bool) error {
	p := e.produto(produto)
	if p == nil {
		return fmt.Errorf("produto %q não está em prod", produto)
	}
	if on && !e.Capacidades["observabilidade"] {
		return fmt.Errorf("você ainda não sabe montar a stack de observabilidade: aprenda numa fase antes de pôr em prod")
	}
	p.Obs = on
	if on && p.Incidente != nil && !p.Incidente.Detectado {
		p.Incidente.Detectado, p.Incidente.DetectadoEm, p.Incidente.Como = true, e.Dia, "alerta"
	}
	e.medir(p)
	return nil
}

func (e *Eco) EscalarPlantonista(produto string, on bool) error {
	p := e.produto(produto)
	if p == nil {
		return fmt.Errorf("produto %q não está em prod", produto)
	}
	if !e.gestor() {
		return fmt.Errorf("plantonista é coisa de quem tem time: trilha de gestão")
	}
	usados := 0
	for _, q := range e.Produtos {
		if q.Plantonista && q != p {
			usados++
		}
	}
	if on && usados >= e.Bots() {
		return fmt.Errorf("seu time tem %d bot(s), todos escalados", e.Bots())
	}
	p.Plantonista = on
	return nil
}
