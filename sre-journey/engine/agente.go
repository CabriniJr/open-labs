package main

// O agente: o mesmo binário do engine, rodando DENTRO da máquina proot do
// celular (engine -agente 127.0.0.1:PORTA). Ele faz o papel do "docker exec":
// cria processos (com ou sem terminal), entrega a saída, conta o código de
// saída e grava arquivos. Como todo processo da máquina descende dele (e ele
// do proot), o que fica no fundo (setsid ... &) sobrevive entre um comando e
// outro, igual num container; matar o proot desliga a máquina inteira.
//
// Protocolo (HTTP só no 127.0.0.1):
//   POST /exec     {cmd, tty, stdin, dir, env} → {"id": "..."}
//   GET  /attach   ?id=  conexão sequestrada: com tty, bytes crus nos dois
//                  sentidos; sem tty, a saída no formato multiplexado do
//                  Docker (8 bytes de cabeçalho por bloco), e o fim da escrita
//                  do cliente fecha a entrada do processo
//   POST /resize   ?id=&w=&h=
//   GET  /exit     ?id=  espera e devolve o código
//   POST /put      ?caminho=&modo=  grava o corpo no arquivo
//   GET  /ping

import (
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"sync"
	"syscall"
	"time"
)

type execAgente struct {
	o    ExecOpts
	cmd  *exec.Cmd
	pty  *os.File
	fim  chan struct{}
	code int
}

type agente struct {
	mu    sync.Mutex
	n     int
	execs map[string]*execAgente
}

func rodarAgente(addr string) error {
	a := &agente{execs: map[string]*execAgente{}}
	mux := http.NewServeMux()
	mux.HandleFunc("/ping", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "ok") })
	mux.HandleFunc("/exec", a.criar)
	mux.HandleFunc("/attach", a.anexar)
	mux.HandleFunc("/resize", a.redimensionar)
	mux.HandleFunc("/exit", a.saida)
	mux.HandleFunc("/put", a.gravar)
	return http.ListenAndServe(addr, mux)
}

func (a *agente) pega(id string) *execAgente {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.execs[id]
}

func (a *agente) criar(w http.ResponseWriter, r *http.Request) {
	var o ExecOpts
	if err := json.NewDecoder(r.Body).Decode(&o); err != nil || len(o.Cmd) == 0 {
		http.Error(w, "exec sem comando", http.StatusBadRequest)
		return
	}
	a.mu.Lock()
	a.n++
	id := strconv.Itoa(a.n)
	a.execs[id] = &execAgente{o: o, fim: make(chan struct{})}
	a.mu.Unlock()
	json.NewEncoder(w).Encode(map[string]string{"id": id})
}

func (a *agente) comando(e *execAgente) *exec.Cmd {
	c := exec.Command(e.o.Cmd[0], e.o.Cmd[1:]...)
	if p, err := exec.LookPath(e.o.Cmd[0]); err == nil {
		c.Path = p
	}
	c.Dir = e.o.Dir
	if c.Dir == "" { // a casa de quem roda o agente (na máquina proot, /root)
		c.Dir, _ = os.UserHomeDir()
	}
	c.Env = append(os.Environ(), e.o.Env...)
	return c
}

func (a *agente) anexar(w http.ResponseWriter, r *http.Request) {
	e := a.pega(r.URL.Query().Get("id"))
	if e == nil {
		http.Error(w, "exec não existe", http.StatusNotFound)
		return
	}
	hj, ok := w.(http.Hijacker)
	if !ok {
		http.Error(w, "sem hijack", http.StatusInternalServerError)
		return
	}
	conn, buf, err := hj.Hijack()
	if err != nil {
		return
	}
	defer conn.Close()
	fmt.Fprint(buf, "HTTP/1.1 101 UPGRADED\r\nContent-Type: application/vnd.docker.raw-stream\r\nConnection: Upgrade\r\nUpgrade: tcp\r\n\r\n")
	buf.Flush()

	c := a.comando(e)
	terminou := func(err error) {
		e.code = 0
		if err != nil {
			e.code = 126
			if x, ok := err.(*exec.ExitError); ok {
				e.code = x.ExitCode()
				if st, ok := x.Sys().(syscall.WaitStatus); ok && st.Signaled() {
					e.code = 128 + int(st.Signal())
				}
			}
		}
		close(e.fim)
	}

	if e.o.Tty {
		mestre, escravo, err := abrirPty()
		if err != nil {
			fmt.Fprintf(conn, "sem terminal: %v\r\n", err)
			terminou(err)
			return
		}
		c.Stdin, c.Stdout, c.Stderr = escravo, escravo, escravo
		c.SysProcAttr = &syscall.SysProcAttr{Setsid: true, Setctty: true, Ctty: 0}
		c.Env = append(c.Env, "TERM=xterm-256color")
		if err := c.Start(); err != nil {
			escravo.Close()
			mestre.Close()
			fmt.Fprintf(conn, "%v\r\n", err)
			terminou(err)
			return
		}
		escravo.Close()
		e.cmd, e.pty = c, mestre
		go func() { io.Copy(mestre, buf) }() // o que o jogador digita
		copiou := make(chan struct{})
		go func() { io.Copy(conn, mestre); close(copiou) }()
		// como no Docker: a sessão acaba quando o shell sai, mesmo que um
		// processo no fundo ainda segure o terminal
		terminou(c.Wait())
		esvaziar(copiou, mestre)
		return
	}

	// sem terminal: saída multiplexada (1 = stdout, 2 = stderr)
	var mu sync.Mutex
	quadro := func(canal byte) io.Writer {
		return escritorFunc(func(p []byte) (int, error) {
			mu.Lock()
			defer mu.Unlock()
			h := make([]byte, 8)
			h[0] = canal
			binary.BigEndian.PutUint32(h[4:], uint32(len(p)))
			if _, err := conn.Write(append(h, p...)); err != nil {
				return 0, err
			}
			return len(p), nil
		})
	}
	// Pipes nossos (e não os do exec.Cmd): o Wait do Go esperaria o pipe
	// fechar, e um subshell no fundo (setsid ... &) segura ele para sempre.
	// O Docker acaba quando o processo principal sai; aqui também.
	outR, outW, err1 := os.Pipe()
	errR, errW, err2 := os.Pipe()
	if err1 != nil || err2 != nil {
		quadro(2).Write([]byte("sem pipe\n"))
		terminou(fmt.Errorf("pipe: %v %v", err1, err2))
		return
	}
	c.Stdout, c.Stderr = outW, errW
	if e.o.Stdin {
		in, err := c.StdinPipe()
		if err == nil {
			go func() { io.Copy(in, buf); in.Close() }()
		}
	}
	if err := c.Start(); err != nil {
		outW.Close()
		errW.Close()
		outR.Close()
		errR.Close()
		quadro(2).Write([]byte(err.Error() + "\n"))
		terminou(err)
		return
	}
	outW.Close()
	errW.Close()
	e.cmd = c
	saiu1, saiu2 := make(chan struct{}), make(chan struct{})
	go func() { io.Copy(quadro(1), outR); close(saiu1) }()
	go func() { io.Copy(quadro(2), errR); close(saiu2) }()
	err = c.Wait()
	esvaziar(saiu1, outR)
	esvaziar(saiu2, errR)
	terminou(err)
}

// esvaziar dá um instante para o resto da saída chegar e depois fecha: quem
// ficou no fundo segurando o pipe não prende mais ninguém.
func esvaziar(copiou chan struct{}, f *os.File) {
	select {
	case <-copiou:
	case <-time.After(300 * time.Millisecond):
		_ = f.SetReadDeadline(time.Now())
		select {
		case <-copiou:
		case <-time.After(time.Second):
		}
	}
	f.Close()
}

type escritorFunc func([]byte) (int, error)

func (f escritorFunc) Write(p []byte) (int, error) { return f(p) }

func (a *agente) redimensionar(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	e := a.pega(q.Get("id"))
	if e == nil || e.pty == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	cols, _ := strconv.Atoi(q.Get("w"))
	rows, _ := strconv.Atoi(q.Get("h"))
	_ = tamanhoPty(e.pty, cols, rows)
	w.WriteHeader(http.StatusNoContent)
}

func (a *agente) saida(w http.ResponseWriter, r *http.Request) {
	e := a.pega(r.URL.Query().Get("id"))
	if e == nil {
		http.Error(w, "exec não existe", http.StatusNotFound)
		return
	}
	select {
	case <-e.fim:
	case <-r.Context().Done():
		return
	}
	a.mu.Lock()
	delete(a.execs, r.URL.Query().Get("id"))
	a.mu.Unlock()
	fmt.Fprint(w, e.code)
}

func (a *agente) gravar(w http.ResponseWriter, r *http.Request) {
	caminho := r.URL.Query().Get("caminho")
	modo, err := strconv.ParseUint(r.URL.Query().Get("modo"), 8, 32)
	if err != nil {
		modo = 0o644
	}
	if err := os.MkdirAll(filepath.Dir(caminho), 0o755); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	f, err := os.OpenFile(caminho, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, os.FileMode(modo))
	if err == nil {
		_, err = io.Copy(f, r.Body)
		f.Close()
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	os.Chmod(caminho, os.FileMode(modo))
	w.WriteHeader(http.StatusNoContent)
}

// o cliente do agente, do lado do engine, fala com ele por TCP
var _ net.Conn = (*net.TCPConn)(nil)
