package main

import (
	"io/fs"
	"strings"
	"testing"
	"testing/fstest"
)

// As fases embutidas precisam carregar, e o roteiro do mentor precisa apontar
// para objetivos que existem.
func TestEmbeddedLevelsLoad(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if len(l.Mentor.Intro) == 0 {
			t.Errorf("%s: mentor sem intro", l.ID)
		}
	}
}

func TestMentorUnknownObjective(t *testing.T) {
	y := `id: x
nos: [{ nome: n1 }]
objetivos: [{ id: a, texto: t, check: { tipo: porta, no: n1, porta: 1 } }]
mentor: { objetivos: { b: oi } }
`
	_, err := LoadLevels(fstest.MapFS{"x.yaml": {Data: []byte(y)}})
	if err == nil || !strings.Contains(err.Error(), `"b"`) {
		t.Fatalf("esperava erro do objetivo b, veio %v", err)
	}
}

func mustSub(t *testing.T) fs.FS {
	sub, err := fs.Sub(levelsFS, "niveis")
	if err != nil {
		t.Fatal(err)
	}
	return sub
}
