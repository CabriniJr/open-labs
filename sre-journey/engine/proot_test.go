package main

import (
	"context"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// No celular entram o Ato 0 (Linux e Go, o tutorial inteiro que não é
// Kubernetes) e a LEP-1 inteira, fora o que só ensina no PC. Cada máquina
// ganha um endereço de loopback, e os desafios abrem sem o tycoon.
func TestSoNoCelular(t *testing.T) {
	sub, _ := fs.Sub(levelsFS, "niveis")
	ls, err := LoadLevels(sub)
	if err != nil {
		t.Fatal(err)
	}
	antes, antesTycoon := certificacoes, semTycoon
	defer func() { certificacoes, semTycoon = antes, antesTycoon }()
	cel := soNoCelular(ls)
	ids := map[string]bool{}
	for _, l := range cel {
		ids[l.ID] = true
		for _, n := range l.Nos {
			if n.Tipo != "" || !strings.HasPrefix(n.IP, "127.77.0.") {
				t.Errorf("%s: %s (%s, %q) não cabe num proot", l.ID, n.Nome, n.IP, n.Tipo)
			}
		}
	}
	if len(certificacoes) != 1 || certificacoes[0].Sigla != "LEP-1" {
		t.Errorf("certificações no celular: %+v", certificacoes)
	}
	for _, id := range []string{"linux-01-ola-maquina", "linux-nano", "tour-go-1-programa", "tour-go-3-rotas",
		"linux-02-primeiro-servico", "linux-texto", "linux-cliente", "linux-quando-cai", "lep1-01-aula-maquina"} {
		if !ids[id] {
			t.Errorf("%s devia rodar no celular", id)
		}
	}
	for id := range soNoPC {
		if ids[id] {
			t.Errorf("%s só ensina no PC", id)
		}
	}
	tut := 0
	for _, l := range cel {
		if l.Tutorial > 0 {
			tut++
		}
	}
	if tut != 8 {
		t.Errorf("tutorial no celular: %d fases, queria as 8 de Linux e Go", tut)
	}
	// tutorial feito: o primeiro desafio abre sem entrevista nem empresa
	prog := map[string]int{}
	for _, l := range cel {
		if l.Tutorial > 0 {
			prog[l.ID] = 1
		}
	}
	trava := destravas(cel, prog, 0, false)
	for i, l := range cel {
		if l.ID == "linux-texto" && trava[i] != "" {
			t.Errorf("linux-texto trancada no celular: %s", trava[i])
		}
		if l.ID == "linux-ambiente" && trava[i] != TravaAnterior {
			t.Errorf("linux-ambiente devia esperar a anterior: %q", trava[i])
		}
	}
}

// O agente acaba o exec quando o processo principal sai, como o Docker: um
// subshell no fundo segurando a saída não pode prender o preparo da fase
// (a LEP-1 06 travava assim no celular).
func TestAgenteNaoEsperaQuemFicouNoFundo(t *testing.T) {
	go rodarAgente("127.0.0.1:7899")
	p := &Proot{nos: map[string]*noProot{"m": {nome: "m", porta: 7899, fim: make(chan struct{})}}}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	for i := 0; i < 50; i++ {
		if r, err := http.Get("http://127.0.0.1:7899/ping"); err == nil {
			r.Body.Close()
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	t0 := time.Now()
	out, code, err := p.Run(ctx, "m", "bash", "-c", `echo antes; true && setsid sleep 30 > /dev/null 2>&1 < /dev/null & echo depois; exit 3`)
	if err != nil || code != 3 || !strings.Contains(out, "antes") || !strings.Contains(out, "depois") {
		t.Fatalf("saída %q código %d erro %v", out, code, err)
	}
	if d := time.Since(t0); d > 3*time.Second {
		t.Fatalf("o exec esperou quem ficou no fundo: %s", d)
	}
	out, _, _ = p.RunStdin(ctx, "m", strings.NewReader("linha do jogador\n"), "cat")
	if out != "linha do jogador\n" {
		t.Fatalf("stdin: %q", out)
	}
	if err := p.PutFile(ctx, "m", t.TempDir(), "x.txt", []byte("oi")); err != nil {
		t.Fatal(err)
	}
}

// O Go do Ubuntu limpo não é copiado em cada máquina: fica a pasta vazia,
// onde o proot monta o original.
func TestCopiarArvorePulaOEmprestado(t *testing.T) {
	de, para := t.TempDir(), t.TempDir()+"/m"
	for _, f := range []string{"usr/lib/go-1.22/bin/go", "usr/bin/ls"} {
		if err := os.MkdirAll(filepath.Dir(filepath.Join(de, f)), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(de, f), []byte("x"), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := copiarArvore(de, para, map[string]bool{"usr/lib/go-1.22": true}); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(para, "usr/bin/ls")); err != nil {
		t.Error("ls não foi copiado")
	}
	if st, err := os.Stat(filepath.Join(para, "usr/lib/go-1.22")); err != nil || !st.IsDir() {
		t.Error("a pasta do Go devia existir, vazia")
	}
	if _, err := os.Stat(filepath.Join(para, "usr/lib/go-1.22/bin/go")); err == nil {
		t.Error("o Go foi copiado")
	}
}

// O ss no proot vê o celular inteiro: ficam as portas da máquina.
func TestPortasDaMaquina(t *testing.T) {
	out := `LISTEN 0 0 127.0.0.1:7792 0.0.0.0:* users:(("agente",pid=1,fd=3))
LISTEN 0 0 127.0.0.1:7778 0.0.0.0:* users:(("libsjengine.so",pid=2,fd=3))
LISTEN 0 0 127.0.0.1:3000 0.0.0.0:*
LISTEN 0 0 *:8080 *:* users:(("site",pid=3,fd=3))
LISTEN 0 0 127.77.0.12:9000 0.0.0.0:* users:(("nc",pid=4,fd=3))
LISTEN 0 0 127.77.0.11:9090 0.0.0.0:* users:(("python3",pid=5,fd=3))`
	if got := parseSs(portasDaMaquina(out, "127.77.0.11")); fmt.Sprint(got) != "[3000 8080 9090]" {
		t.Errorf("portas do node-1: %v", got)
	}
}

// No celular o editor do Workspace vira o nano nos textos das fases.
func TestParaOCelular(t *testing.T) {
	got := string(paraOCelular([]byte("fala: 'Abre o ola.go no editor e roda'\ndica: 'No editor: x'")))
	if got != "fala: 'Abre o ola.go no nano e roda'\ndica: 'No nano: x'" {
		t.Errorf("%q", got)
	}
}

// O ss do celular acha a porta conectando nela (o Android esconde /proc/net).
func TestSsDoCelular(t *testing.T) {
	py, err := exec.LookPath("python3")
	if err != nil {
		t.Skip("sem python3")
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	porta := ln.Addr().(*net.TCPAddr).Port
	f := filepath.Join(t.TempDir(), "ss")
	if err := os.WriteFile(f, []byte(ssDoCelular), 0o755); err != nil {
		t.Fatal(err)
	}
	c := exec.Command(py, f, "-Hltn")
	c.Env = append(os.Environ(), fmt.Sprintf("SS_PORTAS=%d,%d", porta, porta+1))
	out, err := c.Output()
	if err != nil {
		t.Fatal(err)
	}
	if got := parseSs(string(out)); fmt.Sprint(got) != fmt.Sprintf("[%d]", porta) {
		t.Errorf("ss achou %v em %q", got, out)
	}
	if !strings.Contains(portasDasFases(nil), "8080") {
		t.Error("8080 devia estar sempre na lista")
	}
}

func TestFasesDeClusterNoCelular(t *testing.T) {
	levels, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	celularComK3s = true
	defer func() { celularComK3s = false }()
	tem := map[string]bool{}
	for _, l := range soNoCelular(levels) {
		tem[l.ID] = true
	}
	for _, id := range []string{"k8s-01-entrando-no-cluster", "k8s-03-deployment", "k8s-05-quando-cai"} {
		if !tem[id] {
			t.Errorf("%s deveria rodar no celular", id)
		}
	}
	if tem["k8s-04-service"] {
		t.Error("k8s-04-service ainda não roda no celular (Service é da etapa 2)")
	}
	levels, _ = LoadLevels(os.DirFS("niveis"))
	celularComK3s = false
	for _, l := range soNoCelular(levels) {
		if l.temCluster() {
			t.Errorf("sem k3s no APK, %s não pode entrar", l.ID)
		}
	}
}
