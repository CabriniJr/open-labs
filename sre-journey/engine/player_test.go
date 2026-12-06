package main

import (
	"context"
	"testing"
)

// Roda na máquina de quem desenvolve: só confere que não quebra sem player.
func TestTocandoAgoraNaoQuebra(t *testing.T) {
	if p := TocandoAgora(context.Background()); p != nil {
		t.Logf("tocando: %s · %s (%s) %s", p.Titulo, p.Artista, p.Player, p.Status)
	}
	if ControlarPlayer(context.Background(), "explodir") == nil {
		t.Fatal("ação inválida tinha que falhar")
	}
}
