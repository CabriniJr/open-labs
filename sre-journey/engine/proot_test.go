package main

import (
	"context"
	"io/fs"
	"net/http"
	"strings"
	"testing"
	"time"
)

// No celular só entram as fases de uma máquina comum: o tutorial do
// terminal e a LEP-1 inteira (a certificação some se faltar uma fase dela).
func TestSoNoCelular(t *testing.T) {
	sub, _ := fs.Sub(levelsFS, "niveis")
	ls, err := LoadLevels(sub)
	if err != nil {
		t.Fatal(err)
	}
	antes := certificacoes
	defer func() { certificacoes = antes }()
	cel := soNoCelular(ls)
	for _, l := range cel {
		if len(l.Nos) != 1 || l.Nos[0].Tipo != "" {
			t.Errorf("%s não cabe num proot", l.ID)
		}
	}
	if len(certificacoes) != 1 || certificacoes[0].Sigla != "LEP-1" {
		t.Errorf("certificações no celular: %+v", certificacoes)
	}
	terminal := 0
	for _, l := range cel {
		if l.Interface == "terminal" {
			terminal++
		}
	}
	if terminal != 4 || len(cel) != 4+len(certificacoes[0].Fases) {
		t.Errorf("fases no celular: %d (%d do terminal)", len(cel), terminal)
	}
}

// O agente acaba o exec quando o processo principal sai, como o Docker: um
// subshell no fundo segurando a saída não pode prender o preparo da fase
// (a LEP-1 06 travava assim no celular).
func TestAgenteNaoEsperaQuemFicouNoFundo(t *testing.T) {
	go rodarAgente("127.0.0.1:7899")
	p := &Proot{nos: map[string]*noProot{"m": {nome: "m", porta: 7899, fim: make(chan struct{})}}}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	for i := 0; i < 50; i++ {
		if r, err := http.Get("http://127.0.0.1:7899/ping"); err == nil {
			r.Body.Close()
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	t0 := time.Now()
	out, code, err := p.Run(ctx, "m", "bash", "-c", `echo antes; true && setsid sleep 30 > /dev/null 2>&1 < /dev/null & echo depois; exit 3`)
	if err != nil || code != 3 || !strings.Contains(out, "antes") || !strings.Contains(out, "depois") {
		t.Fatalf("saída %q código %d erro %v", out, code, err)
	}
	if d := time.Since(t0); d > 3*time.Second {
		t.Fatalf("o exec esperou quem ficou no fundo: %s", d)
	}
	out, _, _ = p.RunStdin(ctx, "m", strings.NewReader("linha do jogador\n"), "cat")
	if out != "linha do jogador\n" {
		t.Fatalf("stdin: %q", out)
	}
	if err := p.PutFile(ctx, "m", t.TempDir(), "x.txt", []byte("oi")); err != nil {
		t.Fatal(err)
	}
}
