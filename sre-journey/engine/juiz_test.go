package main

import (
	"context"
	"os"
	"regexp"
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
		{"timeout 5 kubectl logs -f -l app=nginx | grep x", `^\s*kubectl\s+logs\s.*-f\b`, true},
		{"timeout -s INT 10s tail -f /x", `^\s*tail\s+-f`, true},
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

func TestValorDaChave(t *testing.T) {
	ficha := "# ficha\ndistro = Ubuntu\nkernel=  6.8.0-45-generic  \nlts: \"sim\"\nkernel=7.2.9\n"
	for chave, quer := range map[string]string{"distro": "Ubuntu", "KERNEL": "7.2.9", "lts": "sim"} {
		if v, ok := valorDaChave(ficha, chave); !ok || v != quer {
			t.Errorf("%s: %q, %v (queria %q)", chave, v, ok, quer)
		}
	}
	if _, ok := valorDaChave(ficha, "versao"); ok {
		t.Error("versao não existe")
	}
}

// Nas aulas em par das certificações, o comando da dica fecha o passo: quem
// travou e seguiu a dica não pode continuar travado.
func TestDicaDaAulaFechaOPasso(t *testing.T) {
	ls, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	crase := regexp.MustCompile("`([^`]+)`")
	for _, l := range ls {
		if !l.emPar() || l.Certificacao == "" {
			continue
		}
		for _, o := range l.Objetivos {
			if o.Check.Tipo != "historico" {
				continue
			}
			var cmds []string
			for _, m := range crase.FindAllStringSubmatch(o.Dica, -1) {
				cmds = append(cmds, m[1])
			}
			if len(cmds) == 0 {
				t.Errorf("%s/%s: a dica não tem comando entre crases", l.ID, o.ID)
				continue
			}
			if !historicoConfere(strings.Join(cmds, "\n"), o.Check.Regex) {
				t.Errorf("%s/%s: a dica %q não fecha a regex %q", l.ID, o.ID, cmds, o.Check.Regex)
			}
		}
	}
}

func TestCodigosDeAlinhaPeloFim(t *testing.T) {
	got := codigosDe("0\n127\n0\n1\n", 2)
	if got[0] != 0 || got[1] != 1 {
		t.Fatalf("%v", got)
	}
	if g := codigosDe("", 2); g[0] != -1 || g[1] != -1 {
		t.Fatalf("sem saídas: %v", g)
	}
	if g := codigosDe("0\n", 3); g[0] != -1 || g[2] != 0 {
		t.Fatalf("saídas a menos: %v", g)
	}
}

func TestPortaAusente(t *testing.T) {
	g := &Game{nodes: map[string]*node{"n": {st: NodeState{Up: true, Listen: []int{8080}}}}}
	if g.check(context.Background(), Check{Tipo: "porta", No: "n", Porta: 8080, Ausente: true}, nil) {
		t.Error("8080 está ouvindo: ausente não devia passar")
	}
	if !g.check(context.Background(), Check{Tipo: "porta", No: "n", Porta: 9090, Ausente: true}, nil) {
		t.Error("9090 não está ouvindo: ausente devia passar")
	}
	if !g.check(context.Background(), Check{Tipo: "porta", No: "n", Porta: 8080}, nil) {
		t.Error("8080 ouvindo devia passar")
	}
}
