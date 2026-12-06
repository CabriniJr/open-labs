// A API do tycoon de plataforma: a empresa (o app 🏢 Empresa) e o Tims (o
// chat onde chegam os eventos e o Marcão).
package main

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strings"
)

// VagaInfo: uma vaga da sala de servidores, com o que falta para usar.
type VagaInfo struct {
	VagaSpec
	Liberada bool  `json:"liberada"` // a fase do desafio foi feita
	Peca     *Peca `json:"peca,omitempty"`
}

type EmpresaInfo struct {
	Empresa  *Empresa      `json:"empresa"`
	Dia      float64       `json:"dia"` // dias desde a entrada
	Ano      int           `json:"ano"`
	Mes      int           `json:"mes"`
	DiaDoMes int           `json:"diaDoMes"`
	Placar   PlacarEmpresa `json:"placar"`
	Vagas    []VagaInfo    `json:"vagas"`
	Ativos   []EventoAtivo `json:"ativos"`
}

type TimsInfo struct {
	Msgs     []MsgTims `json:"msgs"`
	NaoLidas int       `json:"naoLidas"`
}

// calendario: dias desde a entrada → ano, mês e dia (meses de 30 dias).
func calendario(dias float64) (ano, mes, dia int) {
	d := int(math.Floor(dias))
	return d/360 + 1, (d%360)/30 + 1, d%30 + 1
}

// chame com g.mu travado
func (g *Game) empresaInfo() *EmpresaInfo {
	if g.eco == nil {
		return nil
	}
	emp := g.eco.empresaAtual()
	if emp == nil {
		return nil
	}
	s := g.eco.Plataforma
	desde := g.eco.Dia - s.DiaEntrada
	info := &EmpresaInfo{Empresa: emp, Dia: desde, Placar: placarDaEmpresa(*emp, s.EstadoPlataforma, desde), Ativos: s.Ativos}
	info.Ano, info.Mes, info.DiaDoMes = calendario(desde)
	for _, v := range emp.Vagas {
		vi := VagaInfo{VagaSpec: v, Liberada: g.progress[v.Fase] > 0 || g.unlockAll, Peca: s.peca(v.ID)}
		info.Vagas = append(info.Vagas, vi)
	}
	return info
}

func (g *Game) timsInfo() TimsInfo {
	if g.eco == nil {
		return TimsInfo{Msgs: []MsgTims{}}
	}
	s := g.eco.Plataforma
	if s == nil {
		return TimsInfo{Msgs: []MsgTims{}}
	}
	t := TimsInfo{Msgs: append([]MsgTims{}, s.Tims...)}
	for _, m := range s.Tims {
		if m.ID > s.Lidas {
			t.NaoLidas++
		}
	}
	return t
}

func (s *Server) empresaAPI(w http.ResponseWriter, r *http.Request) {
	g := s.g
	caminho := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/"), "/")
	partes := strings.Split(caminho, "/")
	g.mu.Lock()
	var res any
	var err error
	// a proposta chega quando você olha (e com -tudo-liberado, mesmo sem cargo)
	mudou := g.eco != nil && g.eco.ofertar(g.unlockAll)
	switch {
	case r.Method == "GET" && caminho == "empresa":
		res = g.empresaInfo()
	case r.Method == "GET" && caminho == "tims":
		res = g.timsInfo()
	case r.Method == "POST" && caminho == "tims/lidas":
		var body struct {
			Ate int `json:"ate"`
		}
		_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<10)).Decode(&body)
		if g.eco.Plataforma != nil && body.Ate > g.eco.Plataforma.Lidas {
			g.eco.Plataforma.Lidas = body.Ate
			mudou = true
		}
	case r.Method == "POST" && len(partes) == 3 && partes[0] == "empresa" && partes[1] == "aceitar":
		var fala string
		if fala, err = g.eco.AceitarEmpresa(partes[2]); err == nil {
			mudou = true
			defer g.emit(Event{Kind: "tims", OK: true, Text: "Marcão: " + fala})
		}
	case r.Method == "POST" && len(partes) == 3 && partes[0] == "empresa" && partes[1] == "pecas":
		emp := g.eco.empresaAtual()
		if emp == nil {
			err = fmt.Errorf("você não trabalha numa empresa com sala de servidores")
			break
		}
		v := emp.vaga(partes[2])
		switch {
		case v == nil:
			err = fmt.Errorf("a %s não tem vaga para %q", emp.Nome, partes[2])
		case g.progress[v.Fase] == 0 && !g.unlockAll:
			err = fmt.Errorf("primeiro aprenda de verdade: conclua o desafio %q", v.Fase)
		default:
			if err = g.eco.ColocarPeca(v.ID); err == nil {
				mudou = true
				defer g.emit(Event{Kind: "tims", OK: true, Text: v.Titulo + " em prod"})
			}
		}
	case r.Method == "POST" && len(partes) == 4 && partes[0] == "empresa" && partes[1] == "eventos":
		var horas float64
		if horas, err = g.eco.EscolherNoEvento(partes[2], partes[3]); err == nil {
			mudou = true
			if horas > 0 {
				for _, a := range g.eco.Trabalhar(horas, rng()) {
					defer g.emit(Event{Kind: "grana", OK: !avisoRuim(a), Text: a})
				}
			}
			defer g.emit(Event{Kind: "tims", OK: true, Text: "decisão tomada"})
		}
	default:
		g.mu.Unlock()
		http.NotFound(w, r)
		return
	}
	if mudou {
		g.salvarEco()
	}
	g.mu.Unlock()
	if mudou {
		g.changed()
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if res == nil {
		res = map[string]bool{"ok": true}
	}
	writeJSON(w, res)
}
