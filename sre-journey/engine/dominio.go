package main

// XP e domínio (spec 2026-12-08), sem Game nem disco: dá para testar sozinho.
// XP só sobe. Domínio por habilidade: nova → vista (fase que ensina) →
// praticada (plantão ou fase que pratica) → dominada (caixa 4 no Leitner).
// Os intervalos são em dias reais: a memória é de verdade.

import "time"

type Estagio int

const (
	Nova Estagio = iota
	Vista
	Praticada
	Dominada
)

// intervalos do Leitner, em dias, pela caixa depois do acerto (caixa 0 = amanhã)
var intervalos = []int{1, 3, 7, 21, 21}

const (
	XPFase         = 100
	XPEstrela      = 25
	XPPrimeiraVez  = 20
	XPPlantao      = 30
	XPSemDica      = 10
	XPNoTempo      = 10
	XPEvento       = 50
	XPCertificacao = 300
	PlantoesPorDia = 5
	CaixaDominada  = 4
)

type EstadoHab struct {
	Estagio Estagio   `json:"estagio"`
	Caixa   int       `json:"caixa"`
	Proxima time.Time `json:"proxima"`
	Erros   int       `json:"erros"`
}

type Dominio struct {
	Avisou string `json:"avisou,omitempty"` // dia real (AAAA-MM-DD) do último aviso de revisão no Tims
	XP  int                   `json:"xp"`
	Hab map[string]*EstadoHab `json:"hab"`
	// estrelas já pagas por fase (refazer paga só a diferença)
	Pago map[string]int `json:"pago"`
	// plantões pagos no dia (data AAAA-MM-DD → quantos)
	Dia      string `json:"dia"`
	PagosDia int    `json:"pagosDia"`
	// fases de chefão vencidas (capítulo → true)
	Chefoes map[string]bool `json:"chefoes"`
	Certs   map[string]bool `json:"certs"`
}

func NovoDominio() *Dominio {
	return &Dominio{Hab: map[string]*EstadoHab{}, Pago: map[string]int{}, Chefoes: map[string]bool{}, Certs: map[string]bool{}}
}

func (d *Dominio) hab(id string) *EstadoHab {
	h := d.Hab[id]
	if h == nil {
		h = &EstadoHab{}
		d.Hab[id] = h
	}
	return h
}

// marca sobe o estágio (nunca desce); devolve o XP de primeira vez.
func (d *Dominio) marca(id string, e Estagio, agora time.Time) int {
	h := d.hab(id)
	ganho := 0
	if h.Estagio == Nova {
		ganho = XPPrimeiraVez
		h.Proxima = agora.AddDate(0, 0, intervalos[0])
	}
	if e > h.Estagio {
		h.Estagio = e
	}
	return ganho
}

// Fase: concluiu uma fase com tantas estrelas. Devolve o XP ganho agora.
func (d *Dominio) Fase(l *Level, estrelas int, agora time.Time) int {
	ganho := 0
	antes, feita := d.Pago[l.ID]
	valor := XPFase + XPEstrela*estrelas
	switch {
	case !feita:
		ganho = valor
		d.Pago[l.ID] = estrelas
	case estrelas > antes:
		ganho = XPEstrela * (estrelas - antes)
		d.Pago[l.ID] = estrelas
	}
	for _, h := range l.Ensina {
		ganho += d.marca(h, Vista, agora)
	}
	for _, h := range l.Pratica {
		ganho += d.marca(h, Praticada, agora)
	}
	if l.Chefao && l.Capitulo != "" {
		d.Chefoes[l.Capitulo] = true
	}
	d.XP += ganho
	return ganho
}

// Plantao: resultado de um plantão relâmpago nas habilidades dele.
func (d *Dominio) Plantao(habs []string, passou, semDica, noTempo bool, agora time.Time) int {
	for _, id := range habs {
		h := d.hab(id)
		if passou {
			if h.Caixa < CaixaDominada {
				h.Caixa++
			}
			if h.Estagio < Praticada {
				h.Estagio = Praticada
			}
			if h.Caixa >= CaixaDominada {
				h.Estagio = Dominada
			}
			h.Proxima = agora.AddDate(0, 0, intervalos[h.Caixa])
		} else {
			if h.Caixa > 0 {
				h.Caixa--
			}
			h.Erros++
			h.Proxima = agora.AddDate(0, 0, 1)
		}
	}
	if !passou {
		return 0
	}
	hoje := agora.Format("2006-01-02")
	if d.Dia != hoje {
		d.Dia, d.PagosDia = hoje, 0
	}
	if d.PagosDia >= PlantoesPorDia {
		return 0
	}
	d.PagosDia++
	ganho := XPPlantao
	if semDica {
		ganho += XPSemDica
	}
	if noTempo {
		ganho += XPNoTempo
	}
	d.XP += ganho
	return ganho
}

// Certificacao: paga uma vez por certificação.
func (d *Dominio) Certificacao(id string) int {
	if d.Certs[id] {
		return 0
	}
	d.Certs[id] = true
	d.XP += XPCertificacao
	return XPCertificacao
}

// MigrarDasEstrelas: o save antigo vira XP (sem os 20 de primeira vez) e as
// habilidades das fases feitas viram "vista". certs = certificações obtidas.
func MigrarDasEstrelas(levels []*Level, progress map[string]int, certs int) *Dominio {
	d := NovoDominio()
	for _, l := range levels {
		s := progress[l.ID]
		if s == 0 || l.Certificacao != "" {
			continue
		}
		d.XP += XPFase + XPEstrela*s
		d.Pago[l.ID] = s
		for _, h := range l.Ensina {
			d.hab(h).Estagio = Vista
		}
		if l.Chefao && l.Capitulo != "" {
			d.Chefoes[l.Capitulo] = true
		}
	}
	d.XP += XPCertificacao * certs
	return d
}

// CapituloDoXP: em que capítulo o XP está e quanto da barra dele andou.
func CapituloDoXP(xp int) (Capitulo, float64) {
	for _, c := range Capitulos {
		if xp < c.XPAte {
			return c, float64(xp-c.XPDe) / float64(c.XPAte-c.XPDe)
		}
	}
	return Capitulos[len(Capitulos)-1], 1
}

// Vencidas: habilidades com revisão vencida (praticada ou mais, e Proxima <= agora).
func (d *Dominio) Vencidas(agora time.Time) []string {
	var out []string
	for id, h := range d.Hab {
		if h.Estagio >= Vista && !h.Proxima.IsZero() && !h.Proxima.After(agora) {
			out = append(out, id)
		}
	}
	return out
}
