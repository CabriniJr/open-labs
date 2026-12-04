package main

import (
	"os"
	"testing"
)

func fasesDeTeste(t *testing.T) []*Level {
	t.Helper()
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	return ls
}

func travaDe(ls []*Level, travas []string, id string) string {
	for i, l := range ls {
		if l.ID == id {
			return travas[i]
		}
	}
	return "?"
}

func TestCertificacaoForaDoTycoon(t *testing.T) {
	ls := fasesDeTeste(t)
	prog := map[string]int{}
	// sem tutorial: tranca pelo tutorial
	tv := destravasNa(ls, prog, 0, false, "")
	if got := travaDe(ls, tv, "lpp1-01-aula"); got != TravaTutorial {
		t.Fatalf("aula sem tutorial: trava %q, queria tutorial", got)
	}
	for _, l := range ls {
		if l.Tutorial > 0 {
			prog[l.ID] = 3
		}
	}
	// tutorial feito, sem emprego e sem entrevista: a aula abre (não depende de cargo)
	tv = destravasNa(ls, prog, 0, false, "")
	if got := travaDe(ls, tv, "lpp1-01-aula"); got != "" {
		t.Fatalf("aula com tutorial feito: trava %q, queria aberta", got)
	}
	if got := travaDe(ls, tv, "lpp1-02-disco-fantasma"); got != TravaAnterior {
		t.Fatalf("desafio antes da aula: trava %q", got)
	}
	prog["lpp1-01-aula"] = 1
	prog["lpp1-02-disco-fantasma"] = 2
	tv = destravasNa(ls, prog, 0, false, "")
	if got := travaDe(ls, tv, "lpp1-03-prova"); got != TravaAnterior {
		t.Fatalf("prova antes do último desafio: trava %q", got)
	}
	prog["lpp1-03-porta-fantasma"] = 2
	tv = destravasNa(ls, prog, 0, false, "")
	if got := travaDe(ls, tv, "lpp1-03-prova"); got != "" {
		t.Fatalf("prova depois da trilha: trava %q", got)
	}
}

func TestCertificarDaAuraEConhecimentoUmaVez(t *testing.T) {
	e := NovaEco()
	c := e.Certificar("lpp-1")
	if c == nil || e.AuraDoJogador() != c.Aura || !e.Capacidades["proc-a-fundo"] {
		t.Fatalf("certificar: %+v aura=%d caps=%v", c, e.AuraDoJogador(), e.Capacidades)
	}
	if e.Certificar("lpp-1") != nil {
		t.Fatal("certificou duas vezes")
	}
	n := e.Recomecar()
	if n.AuraDoJogador() != c.Aura {
		t.Fatal("a certificação tem que sobreviver ao Recomeçar")
	}
	if e.Certificar("nao-existe") != nil {
		t.Fatal("certificação inexistente")
	}
}

func TestProvaNaoTemDica(t *testing.T) {
	ls := fasesDeTeste(t)
	var prova *Level
	for _, l := range ls {
		if l.Prova {
			prova = l
		}
	}
	g := &Game{level: prova}
	if _, err := g.Hint(); err == nil {
		t.Fatal("a prova deu dica")
	}
}
