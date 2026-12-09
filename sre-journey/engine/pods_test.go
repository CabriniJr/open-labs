package main

import (
	"os"
	"os/exec"
	"strconv"
	"strings"
	"testing"
	"time"
)

// lancadorDeTeste roda o argv direto no PC, com o env, na pasta da "imagem".
func lancadorDeTeste(s SpecPod, saida *os.File) *exec.Cmd {
	c := exec.Command(s.Argv[0], s.Argv[1:]...)
	c.Env, c.Dir, c.Stdout, c.Stderr = s.Env, s.Raiz, saida, saida
	return c
}

func aguardar(t *testing.T, cond func() bool) {
	t.Helper()
	for i := 0; i < 100; i++ {
		if cond() {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("não aconteceu em 5 s")
}

func TestPodRodaELog(t *testing.T) {
	r := NovoRuntime(t.TempDir(), lancadorDeTeste)
	defer r.PararTodos()
	r.Iniciar("loja/web", SpecPod{Raiz: t.TempDir(), Argv: []string{"sh", "-c", "echo oi $NOME; sleep 30"}, Env: []string{"NOME=web"}, Reinicio: "Always"})
	aguardar(t, func() bool { return r.Estado("loja/web").Rodando })
	aguardar(t, func() bool { b, _ := os.ReadFile(r.Log("loja/web")); return strings.Contains(string(b), "oi web") })
	pid := r.Estado("loja/web").PID
	r.Parar("loja/web")
	if r.Estado("loja/web").Existe {
		t.Error("Parar deveria esquecer o Pod")
	}
	aguardar(t, func() bool { return exec.Command("kill", "-0", strconv.Itoa(pid)).Run() != nil })
}

func TestPodQueCaiReiniciaComBackoff(t *testing.T) {
	r := NovoRuntime(t.TempDir(), lancadorDeTeste)
	r.backoffBase = 100 * time.Millisecond
	defer r.PararTodos()
	r.Iniciar("loja/api", SpecPod{Raiz: t.TempDir(), Argv: []string{"sh", "-c", "exit 3"}, Reinicio: "Always"})
	aguardar(t, func() bool { return r.Estado("loja/api").Reinicios >= 2 })
	e := r.Estado("loja/api")
	if e.UltimoCodigo != 3 {
		t.Errorf("estado = %+v", e)
	}
}

func TestPodQueTerminaComNeverFica(t *testing.T) {
	r := NovoRuntime(t.TempDir(), lancadorDeTeste)
	r.backoffBase = 50 * time.Millisecond
	defer r.PararTodos()
	r.Iniciar("loja/job", SpecPod{Raiz: t.TempDir(), Argv: []string{"sh", "-c", "exit 0"}, Reinicio: "Never"})
	aguardar(t, func() bool { e := r.Estado("loja/job"); return e.Terminou && !e.Rodando })
	time.Sleep(300 * time.Millisecond)
	if e := r.Estado("loja/job"); e.Reinicios != 0 || e.UltimoCodigo != 0 || e.EmBackoff {
		t.Errorf("Never não reinicia: %+v", e)
	}
}

func TestPodMortoPorSinalDa137(t *testing.T) {
	r := NovoRuntime(t.TempDir(), lancadorDeTeste)
	r.backoffBase = time.Hour
	defer r.PararTodos()
	r.Iniciar("loja/oom", SpecPod{Raiz: t.TempDir(), Argv: []string{"sh", "-c", "kill -9 $$"}, Reinicio: "Always"})
	aguardar(t, func() bool { return r.Estado("loja/oom").EmBackoff })
	if e := r.Estado("loja/oom"); e.UltimoCodigo != 137 {
		t.Errorf("SIGKILL deveria dar 137: %+v", e)
	}
}
