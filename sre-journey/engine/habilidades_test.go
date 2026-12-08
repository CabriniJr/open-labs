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

// Toda fase da campanha tem capítulo e ensina pelo menos uma habilidade;
// toda habilidade citada existe e é do capítulo da fase ou de um anterior;
// toda habilidade do catálogo é ensinada por alguma fase.
func TestFasesEtiquetadas(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	ensinada := map[string]bool{}
	for _, l := range ls {
		for _, h := range l.Ensina {
			ensinada[h] = true
		}
		if l.Certificacao != "" {
			continue
		}
		if capituloIdx(l.Capitulo) < 0 {
			t.Errorf("%s: capítulo %q", l.ID, l.Capitulo)
			continue
		}
		if l.Tutorial == 0 && len(l.Ensina) == 0 && !l.Chefao {
			t.Errorf("%s: não ensina nenhuma habilidade", l.ID)
		}
		for _, h := range append(append([]string{}, l.Ensina...), l.Pratica...) {
			hb, ok := habilidade(h)
			if !ok {
				t.Errorf("%s: habilidade %q não existe", l.ID, h)
				continue
			}
			if capituloIdx(hb.Capitulo) > capituloIdx(l.Capitulo) {
				t.Errorf("%s (%s): %s é do capítulo %s, que vem depois", l.ID, l.Capitulo, h, hb.Capitulo)
			}
		}
	}
	for _, h := range Habilidades {
		if !ensinada[h.ID] {
			t.Errorf("ninguém ensina %s", h.ID)
		}
	}
}
