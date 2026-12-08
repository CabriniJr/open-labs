package main

import "testing"

// O catálogo carrega, os capítulos estão em ordem de XP e toda habilidade
// aponta para um capítulo e uma área conhecidos.
func TestCatalogoDeHabilidades(t *testing.T) {
	if len(Capitulos) != 6 || Capitulos[0].ID != "garagem" {
		t.Fatalf("capítulos: %+v", Capitulos)
	}
	for i := 1; i < len(Capitulos); i++ {
		if Capitulos[i].XPDe != Capitulos[i-1].XPAte {
			t.Errorf("%s começa em %d, o anterior acaba em %d", Capitulos[i].ID, Capitulos[i].XPDe, Capitulos[i-1].XPAte)
		}
	}
	areas := map[string]bool{"linux": true, "go": true, "rede": true, "container": true, "kubernetes": true, "observabilidade": true, "gitops": true, "incidente": true}
	vistos := map[string]bool{}
	for _, h := range Habilidades {
		if vistos[h.ID] {
			t.Errorf("habilidade repetida: %s", h.ID)
		}
		vistos[h.ID] = true
		if capituloIdx(h.Capitulo) < 0 {
			t.Errorf("%s: capítulo %q não existe", h.ID, h.Capitulo)
		}
		if !areas[h.Area] {
			t.Errorf("%s: área %q não existe", h.ID, h.Area)
		}
	}
	if _, ok := habilidade("rede-portas"); !ok {
		t.Error("rede-portas devia existir")
	}
}
