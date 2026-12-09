package main

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// Dois Pods com `python3 -m http.server 80` no mesmo loopback: com a
// port_map cada um ganha a sua porta real e os dois respondem.
// Roda com o proot montado por android/proot/build.sh:
//
//	SJ_PROOT=<saída>/proot SJ_PROOT_LOADER=<saída>/loader \
//	SJ_PROOT_LIB=<pasta da libtalloc> go test -run TestPodsNaMesmaPorta
func TestPodsNaMesmaPorta(t *testing.T) {
	bin := os.Getenv("SJ_PROOT")
	if bin == "" {
		t.Skip("SJ_PROOT não definido (o proot com a port_map)")
	}
	dados := t.TempDir()
	os.MkdirAll(filepath.Join(dados, "tmp"), 0o755)
	p := &Proot{Bin: bin, Loader: os.Getenv("SJ_PROOT_LOADER"), Lib: os.Getenv("SJ_PROOT_LIB"), Dados: dados}
	dirPods := filepath.Join(dados, "pods")
	rt := NovoRuntime(filepath.Join(dados, "rt"), p.lancadorProot(dirPods))

	spec := SpecPod{Raiz: "/", Argv: []string{"python3", "-u", "-m", "http.server", "80"}, Reinicio: "Never"}
	ids := []string{"loja_web-a", "loja_web-b"}
	for _, id := range ids {
		rt.Iniciar(id, spec)
		defer rt.Parar(id)
	}

	reais := map[int]bool{}
	for _, id := range ids {
		var real int
		esperar(t, 10*time.Second, func() bool { real = PortasDoPod(dirPods, id)[80]; return real != 0 })
		reais[real] = true
		var resp *http.Response
		esperar(t, 5*time.Second, func() bool {
			var err error
			resp, err = http.Get(fmt.Sprintf("http://127.0.0.1:%d/", real))
			return err == nil
		})
		resp.Body.Close()
		if resp.StatusCode != 200 {
			t.Fatalf("%s: status %d", id, resp.StatusCode)
		}
		esperar(t, 5*time.Second, func() bool {
			b, _ := os.ReadFile(rt.Log(id))
			return len(b) > 0
		})
		if b, _ := os.ReadFile(rt.Log(id)); !strings.Contains(string(b), "port 80") {
			t.Fatalf("%s: o Pod devia achar que está na 80, log: %q", id, b)
		}
	}
	if len(reais) != 2 {
		t.Fatalf("os dois Pods ficaram na mesma porta real: %v", reais)
	}
}
