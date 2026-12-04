package main

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

// programas: os nomes de comando que aparecem num texto (o que vem entre
// crases no anotar, e cada comando de um pipeline/sequência num snippet).
var reCrase = regexp.MustCompile("`([^`]+)`")

func programasDoCmd(cmd string) []string {
	var out []string
	for _, parte := range regexp.MustCompile(`\|\||&&|[|;&]`).Split(cmd, -1) {
		f := strings.Fields(strings.TrimSpace(parte))
		for len(f) > 0 && (strings.Contains(f[0], "=") || f[0] == "sudo") {
			f = f[1:]
		}
		if len(f) > 0 {
			out = append(out, f[0])
		}
	}
	return out
}

// demoCoerente: a demonstração usa pelo menos um comando que a página manda
// anotar. É o jeito de máquina de cobrar "a demo mostra o conceito da página".
func demoCoerente(p Pagina) bool {
	anot := strings.Join(p.Anotar, "\n")
	ditos := map[string]bool{}
	for _, m := range reCrase.FindAllStringSubmatch(anot, -1) {
		for _, prog := range programasDoCmd(m[1]) {
			ditos[prog] = true
		}
		for _, w := range strings.Fields(m[1]) {
			ditos[strings.Trim(w, "()'\"")] = true
		}
	}
	for _, s := range append(append([]Snippet{}, p.Snippets...), p.Demo...) {
		for _, prog := range programasDoCmd(s.Cmd) {
			if ditos[prog] {
				return true
			}
		}
	}
	return false
}

func TestDemoCoerenteComOConceito(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	ruins := 0
	for _, l := range ls {
		for _, p := range l.Manual {
			if !demoCoerente(p) {
				ruins++
				if l.Certificacao != "" || os.Getenv("SJ_COERENCIA") != "" {
					t.Errorf("%s / %s: a demonstração não usa nenhum comando que a página manda anotar", l.ID, p.Titulo)
				}
			}
		}
	}
	t.Logf("páginas da campanha sem demo coerente: %d", ruins)
}
