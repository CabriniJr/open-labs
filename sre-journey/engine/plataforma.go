// Os placares da plataforma: o que as peças que você colocou em prod fazem
// pelos times de dev. Simples e determinístico de propósito (é a moldura do
// jogo; o que se aprende de verdade está nas fases). Tudo puro e testado.
package main

// Peca é uma capacidade da plataforma em prod (observabilidade, registry…).
type Peca struct {
	ID    string   `json:"id"`
	Dia   float64  `json:"dia"`             // quando entrou em prod
	Saude int      `json:"saude"`           // 0..100; 0 = quebrada
	Times []string `json:"times,omitempty"` // quem adotou
	Extra float64  `json:"extra,omitempty"` // custo mensal a mais (mais disco, por exemplo)
}

// EventoAtivo é um evento do roteiro em andamento.
type EventoAtivo struct {
	ID      string  `json:"id"`
	Time    string  `json:"time,omitempty"`
	SLA     float64 `json:"sla,omitempty"`
	Toil    float64 `json:"toil,omitempty"`
	FimDia  float64 `json:"fimDia,omitempty"`  // 0 = até alguém escolher o que fazer
	Escolha bool    `json:"escolha,omitempty"` // espera uma escolha no Tims
}

type EstadoPlataforma struct {
	Pecas  []Peca        `json:"pecas"`
	Ativos []EventoAtivo `json:"ativos"`
}

func (e EstadoPlataforma) peca(id string) *Peca {
	for i := range e.Pecas {
		if e.Pecas[i].ID == id {
			return &e.Pecas[i]
		}
	}
	return nil
}

// adotou: a peça está de pé e o time usa.
func (e EstadoPlataforma) adotou(peca, time string) bool {
	p := e.peca(peca)
	if p == nil || p.Saude <= 0 {
		return false
	}
	for _, t := range p.Times {
		if t == time {
			return true
		}
	}
	return false
}

// Placar de um time: o que os devs dele vivem.
type Placar struct {
	Time    string  `json:"time"`
	Nome    string  `json:"nome"`
	Devs    int     `json:"devs"`
	SLA     float64 `json:"sla"`     // o de verdade; o jogo só mostra se Visivel
	Visivel bool    `json:"visivel"` // tem observabilidade adotada e de pé
	Toil    float64 `json:"toil"`    // horas por semana fazendo na mão
	Deploys int     `json:"deploys"` // por semana
	Alerta  bool    `json:"alerta"`  // um problema dele agora, e ele ficou sabendo
	Evento  bool    `json:"evento"`  // um problema dele agora (visto ou não)
}

const (
	slaBase     = 99.0
	toilPorDev  = 4.0 // horas por semana de cada dev fazendo na mão
	deploysBase = 3
)

func placarDoTime(t TimeSpec, e EstadoPlataforma, ativos []EventoAtivo) Placar {
	p := Placar{Time: t.ID, Nome: t.Nome, Devs: t.Devs, SLA: slaBase, Toil: toilPorDev * float64(t.Devs), Deploys: deploysBase}
	if e.adotou("observabilidade", t.ID) {
		p.Visivel = true
		p.Toil *= 0.7 // param de investigar no escuro
		p.Deploys++   // deploy com confiança
	}
	for _, a := range ativos {
		if a.Time != t.ID {
			continue
		}
		p.Evento = true
		p.SLA += a.SLA
		p.Toil += a.Toil
	}
	p.Alerta = p.Evento && p.Visivel
	return p
}

// PlacarEmpresa: o agregado que aparece no topo do app Empresa.
type PlacarEmpresa struct {
	Orcamento float64            `json:"orcamento"`
	Custo     float64            `json:"custo"`
	Adocao    map[string]float64 `json:"adocao"`
	Times     []Placar           `json:"times"`
}

// desde: dias na empresa (os times crescem com o tempo).
func placarDaEmpresa(emp Empresa, e EstadoPlataforma, desde float64) PlacarEmpresa {
	pe := PlacarEmpresa{Orcamento: emp.Orcamento, Adocao: map[string]float64{}}
	for _, t := range emp.Times {
		t.Devs = t.devsNoDia(desde)
		pe.Times = append(pe.Times, placarDoTime(t, e, e.Ativos))
	}
	for _, p := range e.Pecas {
		if v := emp.vaga(p.ID); v != nil {
			pe.Custo += v.Custo
		}
		pe.Custo += p.Extra
		if len(emp.Times) > 0 {
			pe.Adocao[p.ID] = float64(len(p.Times)) / float64(len(emp.Times))
		}
	}
	return pe
}
