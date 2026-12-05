package main

import (
	"bufio"
	"bytes"
	"testing"
)

func TestEnvelopeLSPIdaEVolta(t *testing.T) {
	a := []byte(`{"jsonrpc":"2.0","id":1,"method":"initialize"}`)
	b := []byte(`{"jsonrpc":"2.0","method":"initialized","params":{"texto":"olá, máquina"}}`)
	r := bufio.NewReader(bytes.NewReader(append(enquadrarLSP(a), enquadrarLSP(b)...)))
	for _, quer := range [][]byte{a, b} {
		got, err := lerMensagemLSP(r)
		if err != nil || !bytes.Equal(got, quer) {
			t.Fatalf("leu %q (%v), queria %q", got, err, quer)
		}
	}
	if _, err := lerMensagemLSP(r); err == nil {
		t.Fatal("fim do fluxo tem que dar erro")
	}
}

func TestEnvelopeLSPRecusaTamanhoRuim(t *testing.T) {
	r := bufio.NewReader(bytes.NewReader([]byte("Content-Length: x\r\n\r\n{}")))
	if _, err := lerMensagemLSP(r); err == nil {
		t.Fatal("aceitou Content-Length inválido")
	}
}
