package main

import (
	"context"
	"fmt"
	"path"
	"regexp"
	"strings"
	"time"
)

// O cache das máquinas: um volume que sobrevive entre fases e partidas. O
// que é grande (o Collector do OpenTelemetry, 115 MB) baixa uma vez só.
const (
	cacheVolume = "sj-cache"
	cacheDir    = "/var/cache/sj"
)

// Download é um arquivo oficial (só https) e o sha256 publicado com ele.
type Download struct {
	URL    string `yaml:"url"`
	SHA256 string `yaml:"sha256"`
}

var reSHA = regexp.MustCompile(`^[0-9a-f]{64}$`)

func (d Download) validar() error {
	if !linkSeguro(d.URL) {
		return fmt.Errorf("baixar: %q não é https", d.URL)
	}
	if !reSHA.MatchString(d.SHA256) {
		return fmt.Errorf("baixar: %s precisa do sha256 (64 hex)", path.Base(d.URL))
	}
	return nil
}

// scriptDoDownload: se o arquivo já está no cache com o hash certo, não faz
// nada; senão baixa para .parte, confere e só então troca. Um download pela
// metade nunca vira o arquivo do cache.
func scriptDoDownload(d Download) string {
	f := cacheDir + "/" + path.Base(d.URL)
	q := func(s string) string { return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'" }
	return fmt.Sprintf(`set -e; f=%s; h=%s
if [ -f "$f" ] && echo "$h  $f" | sha256sum -c --quiet - 2>/dev/null; then exit 0; fi
curl -fsSL --retry 3 -o "$f.parte" %s
echo "$h  $f.parte" | sha256sum -c --quiet -
mv "$f.parte" "$f"`, q(f), q(d.SHA256), q(d.URL))
}

func (g *Game) baixar(ctx context.Context, id, no string, ds []Download) error {
	for _, d := range ds {
		f := path.Base(d.URL)
		c, cancel := context.WithTimeout(ctx, 15*time.Minute)
		// já está no cache? (rápido, sem avisar ninguém)
		if _, code, err := g.docker.Run(c, id, "bash", "-c", fmt.Sprintf(`echo %s  %s/%s | sha256sum -c --quiet - 2>/dev/null`, d.SHA256, cacheDir, f)); err == nil && code == 0 {
			cancel()
			continue
		}
		g.emit(Event{Kind: "info", Node: no, Text: "baixando " + f + " (só da primeira vez; fica no cache das máquinas)"})
		out, code, err := g.docker.Run(c, id, "bash", "-c", scriptDoDownload(d))
		cancel()
		if err != nil {
			return fmt.Errorf("baixando %s: %w", f, err)
		}
		if code != 0 {
			return fmt.Errorf("baixando %s (sem internet, ou o arquivo não bate com o sha256): %s", f, strings.TrimSpace(out))
		}
		g.emit(Event{Kind: "info", Node: no, Text: f + " pronto no cache"})
	}
	return nil
}
