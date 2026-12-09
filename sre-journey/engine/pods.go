package main

// Runtime de processos do kubelet em proot: cada Pod é um processo (o
// primeiro container), com log em arquivo e o restartPolicy do Kubernetes
// (Always/OnFailure reiniciam com backoff dobrando até 5 min; Never não).
// Não sabe nada de Kubernetes: kubelet_proot.go traduz.

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"
)

type SpecPod struct {
	Raiz     string   // pasta da imagem (a raiz do proot)
	Argv     []string // entrypoint + args já resolvidos
	Env      []string
	Dir      string            // WorkingDir dentro da imagem
	Binds    map[string]string // pasta do host → caminho no Pod (volumes)
	Reinicio string            // Always, OnFailure, Never
}

type EstadoPod struct {
	Existe, Rodando, EmBackoff, Terminou bool
	Reinicios, UltimoCodigo              int
	Inicio, Fim                          time.Time
	PID                                  int
}

// Lancador monta o comando de um Pod (no celular: o proot; nos testes: sh).
type Lancador func(s SpecPod, saida *os.File) *exec.Cmd

type procPod struct {
	spec  SpecPod
	est   EstadoPod
	parar chan struct{}
}

type Runtime struct {
	mu          sync.Mutex
	dir         string
	lancar      Lancador
	pods        map[string]*procPod
	backoffBase time.Duration
}

func NovoRuntime(dir string, l Lancador) *Runtime {
	os.MkdirAll(filepath.Join(dir, "logs"), 0o755)
	return &Runtime{dir: dir, lancar: l, pods: map[string]*procPod{}, backoffBase: 10 * time.Second}
}

func (r *Runtime) Log(id string) string {
	return filepath.Join(r.dir, "logs", strings.ReplaceAll(id, "/", "_")+".log")
}

// Iniciar sobe o Pod (se já existe, não faz nada) e cuida dele até Parar.
func (r *Runtime) Iniciar(id string, s SpecPod) {
	r.mu.Lock()
	if _, ok := r.pods[id]; ok {
		r.mu.Unlock()
		return
	}
	p := &procPod{spec: s, parar: make(chan struct{}), est: EstadoPod{Existe: true}}
	r.pods[id] = p
	backoff := r.backoffBase
	r.mu.Unlock()
	os.Remove(r.Log(id)) // Pod novo com o mesmo nome: log novo
	go r.cuidar(id, p, backoff)
}

// rodar sobe o processo uma vez e devolve o código de saída (ou -1 se
// mandaram parar no meio).
func (r *Runtime) rodar(id string, p *procPod) int {
	f, err := os.OpenFile(r.Log(id), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return 128
	}
	defer f.Close()
	c := r.lancar(p.spec, f)
	c.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	err = c.Start()
	r.mu.Lock()
	p.est.Rodando, p.est.EmBackoff, p.est.Terminou = err == nil, false, false
	p.est.Inicio = time.Now()
	if err == nil {
		p.est.PID = c.Process.Pid
	}
	r.mu.Unlock()
	if err != nil {
		f.WriteString(err.Error() + "\n")
		return 128
	}
	fim := make(chan struct{})
	go func() { c.Wait(); close(fim) }()
	select {
	case <-fim:
	case <-p.parar:
		syscall.Kill(-c.Process.Pid, syscall.SIGKILL)
		<-fim
		return -1
	}
	if ws, ok := c.ProcessState.Sys().(syscall.WaitStatus); ok && ws.Signaled() {
		return 128 + int(ws.Signal())
	}
	return c.ProcessState.ExitCode()
}

func (r *Runtime) cuidar(id string, p *procPod, espera time.Duration) {
	base := espera
	for {
		codigo := r.rodar(id, p)
		if codigo < 0 {
			return
		}
		r.mu.Lock()
		p.est.Rodando, p.est.Terminou, p.est.UltimoCodigo, p.est.Fim = false, true, codigo, time.Now()
		reinicia := p.spec.Reinicio == "Always" || p.spec.Reinicio == "" || (p.spec.Reinicio == "OnFailure" && codigo != 0)
		p.est.EmBackoff = reinicia
		// rodou 10 min sem cair: o backoff zera, como no kubelet
		if p.est.Fim.Sub(p.est.Inicio) > 10*time.Minute {
			espera = base
		}
		r.mu.Unlock()
		if !reinicia {
			<-p.parar
			return
		}
		select {
		case <-p.parar:
			return
		case <-time.After(espera):
		}
		espera *= 2
		if espera > 5*time.Minute {
			espera = 5 * time.Minute
		}
		r.mu.Lock()
		p.est.Reinicios++
		r.mu.Unlock()
	}
}

func (r *Runtime) Estado(id string) EstadoPod {
	r.mu.Lock()
	defer r.mu.Unlock()
	if p, ok := r.pods[id]; ok {
		return p.est
	}
	return EstadoPod{}
}

// Parar mata o processo (o grupo inteiro) e esquece o Pod.
func (r *Runtime) Parar(id string) {
	r.mu.Lock()
	p, ok := r.pods[id]
	delete(r.pods, id)
	r.mu.Unlock()
	if ok {
		close(p.parar)
	}
}

func (r *Runtime) PararTodos() {
	r.mu.Lock()
	ids := make([]string, 0, len(r.pods))
	for id := range r.pods {
		ids = append(ids, id)
	}
	r.mu.Unlock()
	for _, id := range ids {
		r.Parar(id)
	}
}
