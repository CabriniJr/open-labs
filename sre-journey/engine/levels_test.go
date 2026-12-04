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

// Toda fase embutida tem o seu capítulo no Livro: nada de fase que pede o que
// ninguém ensinou.
func TestTodaFaseTemCapitulo(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if len(l.Manual) < 2 {
			t.Errorf("%s: o capítulo do Livro precisa de pelo menos 2 páginas, tem %d", l.ID, len(l.Manual))
		}
		for i, p := range l.Manual {
			if p.Titulo == "" || p.Texto == "" {
				t.Errorf("%s: página %d sem título ou texto", l.ID, i+1)
			}
			for _, s := range p.Snippets {
				if s.Cmd == "" {
					t.Errorf("%s: página %q tem snippet sem comando", l.ID, p.Titulo)
				}
				if s.No != "" && !temNo(l, s.No) {
					t.Errorf("%s: snippet %q aponta para a máquina %q, que a fase não tem", l.ID, s.Cmd, s.No)
				}
			}
		}
	}
}

func temNo(l *Level, nome string) bool {
	for _, n := range l.Nos {
		if n.Nome == nome {
			return true
		}
	}
	return false
}
