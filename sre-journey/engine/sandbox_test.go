package main

import "testing"

func TestVolumeDaSandboxPorUsuario(t *testing.T) {
	casos := map[string]string{"": "sj-sandbox-padrao", "ana": "sj-sandbox-ana", "Zé/../x": "sj-sandbox--..-x"}
	for u, quer := range casos {
		if v := volumeDaSandbox(u); v != quer {
			t.Errorf("volumeDaSandbox(%q) = %q, quer %q", u, v, quer)
		}
	}
}

// A sandbox não pode levar o rótulo que o começo de cada fase remove.
func TestSandboxSobreviveAoComecoDaFase(t *testing.T) {
	g := &Game{image: "x"}
	s := g.sandboxSpec()
	if s.Labels["sre-journey"] != "" {
		t.Fatal("sandbox com o rótulo sre-journey: o RemoveLabeled do começo da fase derruba ela")
	}
	if s.IP != "" || s.Network != "bridge" {
		t.Errorf("sandbox fora da rede padrão: %q %q", s.Network, s.IP)
	}
}
