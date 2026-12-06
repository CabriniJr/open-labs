package main

import (
	"strings"
	"testing"
)

// O juiz aceita o mesmo comando escrito do jeito que uma pessoa escreve.
func TestHistoricoAceitaOJeitoDeCadaUm(t *testing.T) {
	casos := []struct {
		hist, regex string
		quer        bool
	}{
		// numa linha só, com &&
		{"cd projetos && cat notas.txt", `^\s*cd\s+(~/|/root/|\./)?projetos/?\s*$`, true},
		{"cd projetos && cat notas.txt", `^\s*(cat|less)\s+(\./)?notas\.txt`, true},
		// com ; e com ||
		{"mkdir -p x; ls -la", `^\s*ls\s+(-\S*a\S*|--all)`, true},
		{"false || pwd", `^\s*pwd\b`, true},
		// com sudo, time, nohup e env na frente
		{"sudo ss -ltnp", `^\s*(ss|netstat)\s+-\S*l`, true},
		{"sudo -u deploy cat /x", `^\s*cat\s+/x`, true},
		{"time go run ola.go", `^\s*go\s+run\s+\S*ola\.go`, true},
		{"env A=1 B=2 ./web", `^\s*\./web\s*$`, true},
		// entre parênteses
		{"(cd /tmp; pwd)", `^\s*pwd\s*$`, true},
		// e não inventa: o comando errado continua errado
		{"echo ls -la", `^\s*ls\s+-\S*a`, false},
		{"cat notas.txt.bak", `^\s*cat\s+notas\.txt\s*$`, false},
	}
	for _, c := range casos {
		if got := historicoConfere(c.hist+"\n", c.regex); got != c.quer {
			t.Errorf("%q × %q: deu %v, queria %v\nexpandido:\n%s", c.hist, c.regex, got, c.quer, historicoExpandido(c.hist))
		}
	}
}

func TestQuaseDizOQueFalta(t *testing.T) {
	o := &Objective{Texto: "Escreva o seu nome em projetos/notas.txt", Check: Check{Tipo: "arquivo", Caminho: "projetos/notas.txt", Regex: `\S`}}
	if got := quaseTexto(o); got != "Quase: o `projetos/notas.txt` existe, ainda não tem o que o passo pede (“Escreva o seu nome em projetos/notas.txt”). Confere com `cat projetos/notas.txt`." {
		t.Errorf("texto: %s", got)
	}
	o.Check.Executavel = true
	if got := quaseTexto(o); !strings.Contains(got, "ls -l") {
		t.Errorf("executável: %s", got)
	}
}
