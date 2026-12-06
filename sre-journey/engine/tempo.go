package main

// O tempo anda com as ações. Um dia de jogo são 8 horas de trabalho; cada
// comando que você digita nas máquinas custa um pedaço delas, conforme o que
// ele faz de verdade: olhar é quase de graça, build e apply custam uma hora,
// testar custa um quarto. Gastou as 8, vira o dia: custo de vida, fatura,
// prod simula, o prazo chega mais perto. Testar é caro; não testar é mais.
//
// Parado com a fase aberta o relógio ainda anda, devagar: pensar de graça
// para sempre não vale.

import (
	"fmt"
	"math"
	"math/rand"
	"regexp"
	"strings"
)

const (
	HorasPorDia       = 8.0
	SegundosPorHora   = 45.0 // parado: 1 hora de trabalho a cada 45 s reais (6 min o dia)
	passoSim          = 0.05 // prod simula em passos de até 0,05 dia (24 min de trabalho)
	CustoMinimoAcao   = 5.0 / 60
	segundosParadoDia = SegundosPorHora * HorasPorDia
)

type Acao struct {
	Nome  string  `json:"nome"`
	Horas float64 `json:"horas"`
}

// a primeira que casa vale. O comando chega como está no histórico do bash.
var acoes = []struct {
	re   *regexp.Regexp
	nome string
	h    float64
}{
	{regexp.MustCompile(`\b(kubectl|sj)\s+(rollout\s+undo|rollback)\b`), "rollback", 0.5},
	{regexp.MustCompile(`\b(docker|podman|buildah|nerdctl)\s+(image\s+)?build\b|\bkaniko\b`), "build de imagem", 1},
	{regexp.MustCompile(`\bsj\s+deploy\b`), "deploy em prod", 2},
	{regexp.MustCompile(`\bhelm\s+(install|upgrade)\b|\bkubectl\s+(apply|create|replace|patch|edit|scale|set|rollout|delete|expose|run|label|annotate)\b`), "mudança no cluster", 1},
	{regexp.MustCompile(`\bdocker\s+(run|compose|push|pull)\b`), "subir container", 0.5},
	{regexp.MustCompile(`\b(apt|apt-get|apk|yum|dnf|pip3?|npm)\s+(install|add)\b`), "instalar pacote", 0.5},
	{regexp.MustCompile(`\bsystemctl\s+(start|restart|stop|enable|reload|daemon-reload)\b`), "mexer em serviço", 0.25},
	{regexp.MustCompile(`\b(curl|wget|ab|hey|nc|ncat|telnet)\b|\bkubectl\s+port-forward\b`), "testar", 0.25},
	{regexp.MustCompile(`^\s*(vi|vim|nano|ed)\b|>\s*\S|\btee\b|\bsed\s+-i\b`), "editar arquivo", 1.0 / 6},
}

// custoDe: quanto um comando custa, em horas de trabalho.
func custoDe(cmd string) Acao {
	c := strings.TrimSpace(cmd)
	c = strings.TrimPrefix(c, "sudo ")
	for _, a := range acoes {
		if a.re.MatchString(c) {
			return Acao{a.nome, a.h}
		}
	}
	return Acao{"olhar", CustoMinimoAcao}
}

// Trabalhar: gasta horas de trabalho. Prod simula em passos pequenos, para um
// deploy de 2 h não pular o pico nem o incidente que aconteceu no meio.
func (e *Eco) Trabalhar(horas float64, rng *rand.Rand) []string {
	var avisos []string
	falta := horas / HorasPorDia
	for falta > 1e-9 && e.Fim == nil {
		dt := math.Min(passoSim, falta)
		avisos = append(avisos, e.Avancar(dt, rng)...)
		falta -= dt
	}
	return avisos
}

// HorasRestantes no dia de trabalho de agora.
func (e *Eco) HorasRestantes() float64 {
	return HorasPorDia * (1 - (e.Dia - math.Floor(e.Dia)))
}

// fmtHoras: 5 min, 15 min, 1h, 1h30
func fmtHoras(h float64) string {
	m := int(math.Round(h * 60))
	switch {
	case m < 60:
		return fmt.Sprintf("%d min", m)
	case m%60 == 0:
		return fmt.Sprintf("%dh", m/60)
	}
	return fmt.Sprintf("%dh%02d", m/60, m%60)
}
