package main

// O player da máquina: o que o Spotify (ou outro player) está tocando no
// computador do jogador, lido pelo MPRIS, o padrão dos players no Linux, pelo
// D-Bus da sessão. Nada sai da máquina: é o mesmo que o applet de mídia do
// GNOME mostra. Sem busctl ou sem player aberto, a resposta é "nenhum".

import (
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"sort"
	"strings"
	"time"
)

type Tocando struct {
	Player  string `json:"player"` // "spotify", "firefox"…
	Status  string `json:"status"` // Playing | Paused | Stopped
	Titulo  string `json:"titulo"`
	Artista string `json:"artista"`
	Album   string `json:"album"`
	Capa    string `json:"capa,omitempty"` // só https (a do Spotify); file:// não sai do disco
	Dur     int64  `json:"dur,omitempty"`  // segundos
	Pos     int64  `json:"pos"`            // segundos tocados
	nome    string // o nome no D-Bus, para os controles
}

type busVal struct {
	Type string          `json:"type"`
	Data json.RawMessage `json:"data"`
}

func busctl(ctx context.Context, args ...string) ([]byte, error) {
	c, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	return exec.CommandContext(c, "busctl", append([]string{"--user", "--json=short"}, args...)...).Output()
}

// players: os nomes MPRIS da sessão, com o Spotify primeiro.
func players(ctx context.Context) []string {
	out, err := busctl(ctx, "call", "org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "ListNames")
	if err != nil {
		return nil
	}
	var r struct{ Data [][]string }
	if json.Unmarshal(out, &r) != nil || len(r.Data) == 0 {
		return nil
	}
	var ps []string
	for _, n := range r.Data[0] {
		if strings.HasPrefix(n, "org.mpris.MediaPlayer2.") {
			ps = append(ps, n)
		}
	}
	sort.SliceStable(ps, func(i, j int) bool { return strings.Contains(ps[i], "spotify") && !strings.Contains(ps[j], "spotify") })
	return ps
}

func lerPlayer(ctx context.Context, nome string) (Tocando, bool) {
	t := Tocando{Player: strings.SplitN(strings.TrimPrefix(nome, "org.mpris.MediaPlayer2."), ".", 2)[0], nome: nome}
	out, err := busctl(ctx, "get-property", nome, "/org/mpris/MediaPlayer2", "org.mpris.MediaPlayer2.Player", "PlaybackStatus", "Metadata")
	if err != nil {
		return t, false
	}
	// duas linhas de JSON: o status, depois o dicionário de metadados
	linhas := strings.SplitN(strings.TrimSpace(string(out)), "\n", 2)
	if len(linhas) < 2 {
		return t, false
	}
	var st busVal
	_ = json.Unmarshal([]byte(linhas[0]), &st)
	_ = json.Unmarshal(st.Data, &t.Status)
	var md struct {
		Data map[string]busVal `json:"data"`
	}
	if json.Unmarshal([]byte(linhas[1]), &md) != nil {
		return t, false
	}
	str := func(k string) string {
		var s string
		if v, ok := md.Data[k]; ok {
			if json.Unmarshal(v.Data, &s) != nil {
				var ss []string
				_ = json.Unmarshal(v.Data, &ss)
				s = strings.Join(ss, ", ")
			}
		}
		return s
	}
	t.Titulo, t.Artista, t.Album = str("xesam:title"), str("xesam:artist"), str("xesam:album")
	if a := str("mpris:artUrl"); strings.HasPrefix(a, "https://") {
		t.Capa = a
	}
	if v, ok := md.Data["mpris:length"]; ok {
		var us int64
		_ = json.Unmarshal(v.Data, &us)
		t.Dur = us / 1_000_000
	}
	if out, err := busctl(ctx, "get-property", nome, "/org/mpris/MediaPlayer2", "org.mpris.MediaPlayer2.Player", "Position"); err == nil {
		var v busVal
		var us int64
		if json.Unmarshal(out, &v) == nil && json.Unmarshal(v.Data, &us) == nil {
			t.Pos = us / 1_000_000
		}
	}
	return t, t.Titulo != ""
}

// Tocando: o Spotify se estiver aberto; senão, o primeiro player tocando.
func TocandoAgora(ctx context.Context) *Tocando {
	var pausado *Tocando
	for _, n := range players(ctx) {
		t, ok := lerPlayer(ctx, n)
		if !ok {
			continue
		}
		if t.Player == "spotify" || t.Status == "Playing" {
			return &t
		}
		if pausado == nil {
			pausado = &t
		}
	}
	return pausado
}

// ControlarPlayer: play-pause, next ou previous no mesmo player que aparece.
func ControlarPlayer(ctx context.Context, acao string) error {
	metodo := map[string]string{"play-pause": "PlayPause", "next": "Next", "previous": "Previous"}[acao]
	if metodo == "" {
		return fmt.Errorf("ação %q: use play-pause, next ou previous", acao)
	}
	t := TocandoAgora(ctx)
	if t == nil {
		return fmt.Errorf("nenhum player aberto")
	}
	_, err := busctl(ctx, "call", t.nome, "/org/mpris/MediaPlayer2", "org.mpris.MediaPlayer2.Player", metodo)
	return err
}

// PularPara leva a música ao segundo pedido (a barra ondulada do player).
func PularPara(ctx context.Context, seg int64) error {
	t := TocandoAgora(ctx)
	if t == nil {
		return fmt.Errorf("nenhum player aberto")
	}
	if seg < 0 || (t.Dur > 0 && seg > t.Dur) {
		return fmt.Errorf("fora da música")
	}
	// Seek é relativo, em microssegundos
	_, err := busctl(ctx, "call", t.nome, "/org/mpris/MediaPlayer2", "org.mpris.MediaPlayer2.Player", "Seek", "x", fmt.Sprint((seg-t.Pos)*1_000_000))
	return err
}
