package main

import "testing"

func TestProximoPassoEmOrdem(t *testing.T) {
	l := &Level{Modo: "par", Objetivos: []Objective{{ID: "a"}, {ID: "b"}, {ID: "c"}}}
	if got := proximoPasso(l, map[string]bool{}); got != "a" {
		t.Fatalf("got %q", got)
	}
	if got := proximoPasso(l, map[string]bool{"a": true}); got != "b" {
		t.Fatalf("got %q", got)
	}
	if got := proximoPasso(l, map[string]bool{"a": true, "b": true, "c": true}); got != "" {
		t.Fatalf("got %q", got)
	}
}

func TestParPedeFalaEmTodoPasso(t *testing.T) {
	l := &Level{Modo: "par", Objetivos: []Objective{{ID: "a", Fala: "faz x"}, {ID: "b"}}}
	if err := validarPar(l); err == nil {
		t.Fatal("passo b sem fala deveria falhar")
	}
	l.Objetivos[1].Fala = "faz y"
	if err := validarPar(l); err != nil {
		t.Fatal(err)
	}
	l.Modo = "solo"
	if err := validarPar(l); err == nil {
		t.Fatal("modo desconhecido deveria falhar")
	}
}
