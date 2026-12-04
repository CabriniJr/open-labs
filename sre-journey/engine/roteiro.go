// O roteiro de uma empresa: os eventos que contam a história e criam a dor
// que a próxima coisa a aprender resolve. E o estado da empresa no save
// (dentro da economia): peças em prod, eventos, mensagens do Tims.
package main

import (
	"fmt"
	"math"

	"gopkg.in/yaml.v3"
)

type EfeitoSpec struct {
	Time     string  `yaml:"time"`
	SLA      float64 `yaml:"sla"`
	Toil     float64 `yaml:"toil"`
	DuraDias float64 `yaml:"dura_dias"`
	Peca     string  `yaml:"peca"`
	Saude    *int    `yaml:"saude"`
}

type MsgSpec struct {
	Canal string `yaml:"canal"`
	DM    string `yaml:"dm"`
	De    string `yaml:"de"`
	Texto string `yaml:"texto"`
}

type EscolhaSpec struct {
	ID        string  `yaml:"id" json:"id"`
	Titulo    string  `yaml:"titulo" json:"titulo"`
	Explica   string  `yaml:"explica" json:"explica"`
	Extra     float64 `yaml:"extra" json:"-"`
	Horas     float64 `yaml:"horas" json:"-"`
	Resultado string  `yaml:"resultado" json:"-"`
}

type EventoSpec struct {
	ID           string `yaml:"id"`
	Dia          float64
	DepoisDaPeca *struct {
		Peca string  `yaml:"peca"`
		Dias float64 `yaml:"dias"`
	} `yaml:"depois_da_peca"`
	Efeito   EfeitoSpec    `yaml:"efeito"`
	Tims     []MsgSpec     `yaml:"tims"`
	Escolhas []EscolhaSpec `yaml:"escolhas"`
}

func roteiroDe(id string) ([]EventoSpec, error) {
	b, err := roteirosFS.ReadFile("roteiros/" + id + ".yaml")
	if err != nil {
		return nil, err
	}
	var r []EventoSpec
	if err := yaml.Unmarshal(b, &r); err != nil {
		return nil, fmt.Errorf("roteiro %s: %w", id, err)
	}
	for _, ev := range r {
		if ev.ID == "" || (ev.Dia == 0 && ev.DepoisDaPeca == nil) {
			return nil, fmt.Errorf("roteiro %s: evento %q precisa de id e de dia ou depois_da_peca", id, ev.ID)
		}
	}
	return r, nil
}

// ---------- o estado da empresa (no save) ----------

// AcaoTims: um botão numa mensagem (aceitar a proposta, escolher no evento).
type AcaoTims struct {
	ID      string `json:"id"` // "aceitar:<empresa>" | "evento:<id>:<opção>"
	Titulo  string `json:"titulo"`
	Explica string `json:"explica,omitempty"`
}

type MsgTims struct {
	ID    int        `json:"id"`
	Canal string     `json:"canal,omitempty"`
	DM    string     `json:"dm,omitempty"`
	De    string     `json:"de"`
	Texto string     `json:"texto"`
	Dia   float64    `json:"dia"`
	Acoes []AcaoTims `json:"acoes,omitempty"`
	Feita string     `json:"feita,omitempty"` // a ação escolhida (botões somem)
}

type EstadoEmpresa struct {
	Empresa    string  `json:"empresa,omitempty"` // "" = só a oferta chegou
	DiaEntrada float64 `json:"diaEntrada"`
	EstadoPlataforma
	Feitos  []string  `json:"feitos"`
	Tims    []MsgTims `json:"tims"`
	Lidas   int       `json:"lidas"` // o id da última lida
	Ofertas []string  `json:"ofertas,omitempty"`
}

func (s *EstadoEmpresa) msg(m MsgTims) {
	m.ID = len(s.Tims) + 1
	s.Tims = append(s.Tims, m)
	if len(s.Tims) > 300 {
		s.Tims = s.Tims[len(s.Tims)-300:]
	}
}

func (s *EstadoEmpresa) feito(id string) bool {
	for _, f := range s.Feitos {
		if f == id {
			return true
		}
	}
	return false
}

// ofertar: a próxima empresa manda proposta quando você chega no cargo dela.
// tudo: -tudo-liberado (oferta mesmo sem cargo).
func (e *Eco) ofertar(tudo bool) bool {
	if e.Plataforma == nil {
		e.Plataforma = &EstadoEmpresa{}
	}
	s := e.Plataforma
	for _, emp := range Empresas {
		if s.Empresa == emp.ID || contem(s.Ofertas, emp.ID) {
			continue
		}
		if !tudo && (!e.empregado() || e.Cargo < cargoDoNome(emp.CargoMinimo)) {
			continue
		}
		s.Ofertas = append(s.Ofertas, emp.ID)
		s.msg(MsgTims{DM: emp.Recrutador, De: emp.Recrutador, Texto: emp.Oferta, Dia: e.Dia,
			Acoes: []AcaoTims{{ID: "aceitar:" + emp.ID, Titulo: "Aceitar a proposta da " + emp.Nome}}})
		return true
	}
	return false
}

func contem(xs []string, x string) bool {
	for _, y := range xs {
		if y == x {
			return true
		}
	}
	return false
}

// AceitarEmpresa: troca de emprego. O kit vai junto; o Marcão também.
func (e *Eco) AceitarEmpresa(id string) (string, error) {
	emp := empresaPorID(id)
	if emp == nil {
		return "", fmt.Errorf("empresa %q não existe", id)
	}
	if e.Plataforma == nil || !contem(e.Plataforma.Ofertas, id) {
		return "", fmt.Errorf("a %s ainda não te mandou proposta", emp.Nome)
	}
	if e.Plataforma.Empresa == id {
		return "", fmt.Errorf("você já trabalha na %s", emp.Nome)
	}
	cargo := e.Cargo
	if cargo < cargoDoNome(emp.CargoMinimo) {
		cargo = cargoDoNome(emp.CargoMinimo)
	}
	e.contratar(cargo, emp.Nome, math.Max(emp.Salario, e.salarioAtual()))
	s := e.Plataforma
	s.Empresa, s.DiaEntrada = id, e.Dia
	s.Pecas, s.Ativos, s.Feitos = nil, nil, nil
	for i := range s.Tims {
		for _, a := range s.Tims[i].Acoes {
			if a.ID == "aceitar:"+id {
				s.Tims[i].Feita = a.ID
			}
		}
	}
	s.msg(MsgTims{Canal: "geral", De: emp.Recrutador, Texto: fmt.Sprintf("Pessoal, chegou gente nova em plataforma! Sejam legais. Times: %s.", nomesDosTimes(emp)), Dia: e.Dia})
	s.msg(MsgTims{DM: "Marcão", De: "Marcão", Texto: emp.MarcaoChegada, Dia: e.Dia})
	e.lanca("Contratado(a) pela "+emp.Nome, 0)
	return emp.MarcaoChegada, nil
}

func nomesDosTimes(emp *Empresa) string {
	out := ""
	for i, t := range emp.Times {
		if i > 0 {
			out += ", "
		}
		out += t.Nome
	}
	return out
}

func (e *Eco) empresaAtual() *Empresa {
	if e.Plataforma == nil {
		return nil
	}
	return empresaPorID(e.Plataforma.Empresa)
}

// ColocarPeca: a capacidade entra em prod (quem chama confere a fase feita).
// O primeiro time (o da POC) adota; os outros esperam a adoção melhorar.
func (e *Eco) ColocarPeca(id string) error {
	emp := e.empresaAtual()
	if emp == nil {
		return fmt.Errorf("você não trabalha numa empresa com sala de servidores")
	}
	v := emp.vaga(id)
	if v == nil {
		return fmt.Errorf("a %s não tem vaga para %q", emp.Nome, id)
	}
	s := e.Plataforma
	if s.peca(id) != nil {
		return fmt.Errorf("%s já está em prod", v.Titulo)
	}
	s.Pecas = append(s.Pecas, Peca{ID: id, Dia: e.Dia, Saude: 100, Times: []string{emp.Times[0].ID}})
	s.msg(MsgTims{Canal: "geral", De: "Marcão", Dia: e.Dia, Texto: fmt.Sprintf("%s em prod, montado por quem aprendeu de verdade. O time %s já usa: os alertas dele vão para o canal dele. Custa R$ %.0f por mês do orçamento de plataforma.", v.Titulo, emp.Times[0].Nome, v.Custo)})
	return nil
}

// passoDaEmpresa: roda o roteiro (dispara o que chegou a hora, encerra o que
// passou). Chamado a cada avanço de tempo.
func (e *Eco) passoDaEmpresa() []string {
	emp := e.empresaAtual()
	if emp == nil {
		return nil
	}
	s := e.Plataforma
	var avisos []string
	desde := e.Dia - s.DiaEntrada
	// encerra o que acabou
	ativos := s.Ativos[:0]
	for _, a := range s.Ativos {
		if a.FimDia > 0 && e.Dia >= a.FimDia {
			continue
		}
		ativos = append(ativos, a)
	}
	s.Ativos = ativos
	r, err := roteiroDe(emp.Roteiro)
	if err != nil {
		return nil
	}
	for _, ev := range r {
		if s.feito(ev.ID) {
			continue
		}
		hora := ev.Dia > 0 && desde >= ev.Dia
		if d := ev.DepoisDaPeca; d != nil {
			p := s.peca(d.Peca)
			hora = p != nil && e.Dia-p.Dia >= d.Dias
		}
		if !hora {
			continue
		}
		s.Feitos = append(s.Feitos, ev.ID)
		ef := ev.Efeito
		a := EventoAtivo{ID: ev.ID, Time: ef.Time, SLA: ef.SLA, Toil: ef.Toil, Escolha: len(ev.Escolhas) > 0}
		if ef.DuraDias > 0 {
			dura := ef.DuraDias
			if s.adotou("observabilidade", ef.Time) {
				dura /= 2 // você vê e age
			}
			a.FimDia = e.Dia + dura
		}
		if ef.Peca != "" && ef.Saude != nil {
			if p := s.peca(ef.Peca); p != nil {
				p.Saude = *ef.Saude
			}
		}
		if a.FimDia > 0 || a.Escolha {
			s.Ativos = append(s.Ativos, a)
		}
		for i, m := range ev.Tims {
			msg := MsgTims{Canal: m.Canal, DM: m.DM, De: m.De, Texto: m.Texto, Dia: e.Dia}
			if msg.De == "" {
				msg.De = m.DM
			}
			if i == len(ev.Tims)-1 {
				for _, c := range ev.Escolhas {
					msg.Acoes = append(msg.Acoes, AcaoTims{ID: "evento:" + ev.ID + ":" + c.ID, Titulo: c.Titulo, Explica: c.Explica})
				}
			}
			s.msg(msg)
		}
		avisos = append(avisos, "Tims: "+ev.Tims[0].Texto)
	}
	return avisos
}

// EscolherNoEvento: a decisão do jogador num evento com escolhas.
// Devolve as horas de trabalho que a escolha custa.
func (e *Eco) EscolherNoEvento(evento, opcao string) (float64, error) {
	emp := e.empresaAtual()
	if emp == nil {
		return 0, fmt.Errorf("sem empresa")
	}
	s := e.Plataforma
	idx := -1
	for i, a := range s.Ativos {
		if a.ID == evento && a.Escolha {
			idx = i
		}
	}
	if idx < 0 {
		return 0, fmt.Errorf("o evento %q não espera escolha", evento)
	}
	r, _ := roteiroDe(emp.Roteiro)
	for _, ev := range r {
		if ev.ID != evento {
			continue
		}
		for _, c := range ev.Escolhas {
			if c.ID != opcao {
				continue
			}
			if p := s.peca(ev.Efeito.Peca); p != nil {
				p.Saude = 100
				p.Extra += c.Extra
			}
			s.Ativos = append(s.Ativos[:idx], s.Ativos[idx+1:]...)
			for i := range s.Tims {
				for _, a := range s.Tims[i].Acoes {
					if a.ID == "evento:"+evento+":"+opcao {
						s.Tims[i].Feita = a.ID
					}
				}
			}
			s.msg(MsgTims{DM: "Marcão", De: "Marcão", Texto: c.Resultado, Dia: e.Dia})
			return c.Horas, nil
		}
	}
	return 0, fmt.Errorf("opção %q não existe", opcao)
}

// empresaAtual do jogo (para as travas dos projetos). Chame com g.mu travado.
func (g *Game) empresaAtual() string {
	if g.eco == nil || g.eco.Plataforma == nil {
		return ""
	}
	return g.eco.Plataforma.Empresa
}

// mesDaPlataforma: a cada 30 dias na empresa, as peças em prod cobram. O
// orçamento de plataforma paga até o teto; o que estoura sai do seu bolso
// (a startup não tem dinheiro, e a decisão de pôr mais uma peça é sua).
func (e *Eco) mesDaPlataforma(d int) []string {
	emp := e.empresaAtual()
	if emp == nil {
		return nil
	}
	s := e.Plataforma
	dias := d - int(s.DiaEntrada)
	if dias <= 0 || dias%DiasPorMes != 0 {
		return nil
	}
	pe := placarDaEmpresa(*emp, s.EstadoPlataforma, float64(d)-s.DiaEntrada)
	if pe.Custo <= pe.Orcamento {
		return nil
	}
	estouro := pe.Custo - pe.Orcamento
	e.Caixa -= estouro
	e.lanca(fmt.Sprintf("Plataforma da %s estourou o orçamento (sai do seu bônus)", emp.Nome), -estouro)
	return []string{fmt.Sprintf("A plataforma custou %s e o orçamento é %s: %s saíram do seu bônus.", brl(pe.Custo), brl(pe.Orcamento), brl(estouro))}
}
