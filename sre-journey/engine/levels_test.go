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

func TestColetavelSemeiaArquivo(t *testing.T) {
	l := &Level{ID: "x", Nos: []LevelNode{{Nome: "n1"}},
		Objetivos:  []Objective{{ID: "o", Check: Check{Tipo: "porta", No: "n1"}}},
		Coletaveis: []Coletavel{{ID: "caneca-tux", No: "n1", Caminho: ".cofre/.caneca", Conteudo: "oi"}}}
	if err := l.validate(); err != nil {
		t.Fatal(err)
	}
	if l.Arquivos["n1"][".cofre/.caneca"] != "oi" {
		t.Fatalf("arquivo não semeado: %v", l.Arquivos)
	}
	l.Coletaveis[0].No = "fantasma"
	if err := l.validate(); err == nil {
		t.Fatal("coletável em nó inexistente passou")
	}
}
