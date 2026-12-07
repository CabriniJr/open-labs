package main

// As máquinas do celular: cada uma é uma cópia de um Ubuntu limpo rodando em
// proot (root de mentira, sem container), com o agente dentro (agente.go).
// Serve às fases de uma máquina só, sem k3s, sem systemd e sem rede entre
// máquinas (o proot não isola rede nem processo): o tutorial do terminal e a
// LEP-1. O que precisa de Docker responde "só no PC".

import (
	"archive/tar"
	"bufio"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

var errSoNoPC = errors.New("isso precisa do Docker: só no PC")

// Proot: os caminhos que o app do Android passa para o engine.
type Proot struct {
	Bin    string // o proot (no Android, libproot.so da pasta de bibliotecas do app)
	Loader string // o loader do proot
	Lib    string // onde estão as bibliotecas do proot (LD_LIBRARY_PATH)
	Raiz   string // o Ubuntu limpo (nunca é alterado)
	Dados  string // onde moram as máquinas e o tmp do proot
	Agente string // este binário (vai para dentro da máquina como /sj/agente)

	mu    sync.Mutex
	nos   map[string]*noProot
	porta int
}

type noProot struct {
	nome   string
	dir    string
	porta  int
	cmd    *exec.Cmd
	fim    chan struct{}
	labels map[string]string
}

var _ Maquinas = (*Proot)(nil)

func (p *Proot) no(id string) (*noProot, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	n := p.nos[id]
	if n == nil {
		return nil, fmt.Errorf("máquina %s não existe", id)
	}
	return n, nil
}

func (p *Proot) url(n *noProot, caminho string) string {
	return "http://127.0.0.1:" + strconv.Itoa(n.porta) + caminho
}

// CreateNode copia o Ubuntu limpo, grava os arquivos de antes e liga o proot.
func (p *Proot) CreateNode(ctx context.Context, s NodeSpec) (string, error) {
	if s.Privileged || s.Systemd {
		return "", errSoNoPC
	}
	_ = p.RemoveNamed(ctx, s.Name)
	dir := filepath.Join(p.Dados, "maquinas", s.Name)
	if err := copiarArvore(p.Raiz, dir); err != nil {
		return "", fmt.Errorf("copiando o Ubuntu da máquina: %w", err)
	}
	for caminho, conteudo := range s.Antes {
		alvo := filepath.Join(dir, filepath.FromSlash(caminho))
		_ = os.MkdirAll(filepath.Dir(alvo), 0o755)
		if err := os.WriteFile(alvo, []byte(conteudo), 0o644); err != nil {
			return "", err
		}
	}
	// o proot não muda o nome da máquina (uname): o prompt e o hostname
	// mostram o nome da fase pelo /etc/hostname
	_ = os.WriteFile(filepath.Join(dir, "etc", "hostname"), []byte(s.Name+"\n"), 0o644)
	_ = os.WriteFile(filepath.Join(dir, "usr", "local", "bin", "hostname"),
		[]byte("#!/bin/sh\n# proot: o nome da máquina do jogo mora em /etc/hostname\n[ $# -eq 0 ] && exec cat /etc/hostname\nexec /usr/bin/hostname \"$@\"\n"), 0o755)
	if rc, err := os.ReadFile(filepath.Join(dir, "root", ".bashrc")); err == nil {
		_ = os.WriteFile(filepath.Join(dir, "root", ".bashrc"), []byte(strings.ReplaceAll(string(rc), `aluno@\h`, "aluno@"+s.Name)), 0o644)
	}
	_ = os.MkdirAll(filepath.Join(dir, "sj"), 0o755)
	tmp := filepath.Join(p.Dados, "tmp")
	_ = os.MkdirAll(tmp, 0o755)

	p.mu.Lock()
	if p.nos == nil {
		p.nos = map[string]*noProot{}
	}
	p.porta++
	porta := 7790 + p.porta%200
	p.mu.Unlock()

	c := exec.Command(p.Bin, "--kill-on-exit", "-0", "-r", dir,
		"-b", "/dev", "-b", "/proc", "-b", "/sys", "-b", "/dev/urandom:/dev/random",
		"-b", p.Agente+":/sj/agente", "-w", "/root",
		"/usr/bin/env", "-i", "HOME=/root", "USER=root", "LOGNAME=root", "SHELL=/bin/bash",
		"PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
		"LANG=C.UTF-8", "HOSTNAME="+s.Name, "TERM=xterm-256color",
		"/sj/agente", "-agente", "127.0.0.1:"+strconv.Itoa(porta))
	c.Env = append(os.Environ(), "LD_LIBRARY_PATH="+p.Lib, "PROOT_LOADER="+p.Loader, "PROOT_TMP_DIR="+tmp)
	c.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	var errb bytes.Buffer
	c.Stdout, c.Stderr = &errb, &errb
	if err := c.Start(); err != nil {
		return "", fmt.Errorf("ligando o proot: %w", err)
	}
	labels := s.Labels
	if labels == nil {
		labels = map[string]string{"sre-journey": "1"}
	}
	n := &noProot{nome: s.Name, dir: dir, porta: porta, cmd: c, fim: make(chan struct{}), labels: labels}
	go func() { _ = c.Wait(); close(n.fim) }()
	p.mu.Lock()
	p.nos[s.Name] = n
	p.mu.Unlock()

	// espera o agente responder
	for i := 0; ; i++ {
		if r, err := http.Get(p.url(n, "/ping")); err == nil {
			r.Body.Close()
			return s.Name, nil
		}
		select {
		case <-n.fim:
			return "", fmt.Errorf("a máquina %s não ligou: %s", s.Name, strings.TrimSpace(errb.String()))
		case <-ctx.Done():
			return "", ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
		if i > 300 {
			return "", fmt.Errorf("o agente da máquina %s não respondeu em 30 s", s.Name)
		}
	}
}

func (p *Proot) Running(ctx context.Context, id string) bool {
	n, err := p.no(id)
	if err != nil {
		return false
	}
	select {
	case <-n.fim:
		return false
	default:
		return true
	}
}

func (p *Proot) desligar(n *noProot) {
	if n.cmd.Process != nil {
		_ = syscall.Kill(-n.cmd.Process.Pid, syscall.SIGKILL)
	}
	select {
	case <-n.fim:
	case <-time.After(5 * time.Second):
	}
	_ = os.RemoveAll(n.dir)
}

func (p *Proot) RemoveNamed(ctx context.Context, name string) error {
	name = strings.TrimPrefix(name, "sj-")
	p.mu.Lock()
	n := p.nos[name]
	delete(p.nos, name)
	p.mu.Unlock()
	if n != nil {
		p.desligar(n)
	} else {
		_ = os.RemoveAll(filepath.Join(p.Dados, "maquinas", name))
	}
	return nil
}

func (p *Proot) RemoveLabeled(ctx context.Context) error {
	p.mu.Lock()
	var fora []*noProot
	for k, n := range p.nos {
		if n.labels["sre-journey"] != "" {
			fora = append(fora, n)
			delete(p.nos, k)
		}
	}
	p.mu.Unlock()
	for _, n := range fora {
		p.desligar(n)
	}
	return nil
}

func (p *Proot) IPDe(ctx context.Context, id string) string { return "127.0.0.1" }

// ---------- exec, pelo agente ----------

func (p *Proot) ExecCreate(ctx context.Context, id string, o ExecOpts) (string, error) {
	n, err := p.no(id)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(o)
	req, _ := http.NewRequestWithContext(ctx, "POST", p.url(n, "/exec"), bytes.NewReader(b))
	r, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", err
	}
	defer r.Body.Close()
	var out struct{ ID string }
	if err := json.NewDecoder(r.Body).Decode(&out); err != nil {
		return "", err
	}
	return id + ":" + out.ID, nil
}

func (p *Proot) partes(execID string) (*noProot, string, error) {
	i := strings.LastIndex(execID, ":")
	if i < 0 {
		return nil, "", fmt.Errorf("exec %q inválido", execID)
	}
	n, err := p.no(execID[:i])
	return n, execID[i+1:], err
}

func (p *Proot) ExecAttach(ctx context.Context, execID string, tty bool) (net.Conn, *bufio.Reader, error) {
	n, id, err := p.partes(execID)
	if err != nil {
		return nil, nil, err
	}
	var dl net.Dialer
	c, err := dl.DialContext(ctx, "tcp", "127.0.0.1:"+strconv.Itoa(n.porta))
	if err != nil {
		return nil, nil, err
	}
	fmt.Fprintf(c, "GET /attach?id=%s HTTP/1.1\r\nHost: agente\r\nConnection: Upgrade\r\nUpgrade: tcp\r\n\r\n", id)
	br := bufio.NewReader(c)
	resp, err := http.ReadResponse(br, nil)
	if err != nil {
		c.Close()
		return nil, nil, err
	}
	if resp.StatusCode != http.StatusSwitchingProtocols {
		c.Close()
		return nil, nil, fmt.Errorf("attach: %s", resp.Status)
	}
	return c, br, nil
}

func (p *Proot) ExecResize(ctx context.Context, execID string, cols, rows int) error {
	n, id, err := p.partes(execID)
	if err != nil {
		return err
	}
	q := url.Values{"id": {id}, "w": {strconv.Itoa(cols)}, "h": {strconv.Itoa(rows)}}
	req, _ := http.NewRequestWithContext(ctx, "POST", p.url(n, "/resize?"+q.Encode()), nil)
	r, err := http.DefaultClient.Do(req)
	if err == nil {
		r.Body.Close()
	}
	return err
}

func (p *Proot) execExit(ctx context.Context, execID string) int {
	n, id, err := p.partes(execID)
	if err != nil {
		return -1
	}
	req, _ := http.NewRequestWithContext(ctx, "GET", p.url(n, "/exit?id="+id), nil)
	r, err := http.DefaultClient.Do(req)
	if err != nil {
		return -1
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(r.Body)
	code, err := strconv.Atoi(strings.TrimSpace(string(b)))
	if err != nil {
		return -1
	}
	return code
}

func (p *Proot) Run(ctx context.Context, id string, cmd ...string) (string, int, error) {
	return p.RunStdin(ctx, id, nil, cmd...)
}

func (p *Proot) RunStdin(ctx context.Context, id string, stdin io.Reader, cmd ...string) (string, int, error) {
	ex, err := p.ExecCreate(ctx, id, ExecOpts{Cmd: cmd, Stdin: stdin != nil})
	if err != nil {
		return "", -1, err
	}
	c, br, err := p.ExecAttach(ctx, ex, false)
	if err != nil {
		return "", -1, err
	}
	defer c.Close()
	if dl, ok := ctx.Deadline(); ok {
		_ = c.SetDeadline(dl)
	}
	var out, errb bytes.Buffer
	done := make(chan error, 1)
	go func() { done <- demux(br, &out, &errb) }()
	if stdin != nil {
		if _, err := io.Copy(c, stdin); err != nil {
			return "", -1, err
		}
	}
	if cw, ok := c.(interface{ CloseWrite() error }); ok {
		_ = cw.CloseWrite()
	}
	select {
	case err := <-done:
		if err != nil {
			return out.String() + errb.String(), -1, err
		}
	case <-ctx.Done():
		return out.String(), -1, ctx.Err()
	}
	return out.String() + errb.String(), p.execExit(ctx, ex), nil
}

func (p *Proot) Stream(ctx context.Context, id string, line func(string), cmd ...string) error {
	ex, err := p.ExecCreate(ctx, id, ExecOpts{Cmd: cmd})
	if err != nil {
		return err
	}
	c, br, err := p.ExecAttach(ctx, ex, false)
	if err != nil {
		return err
	}
	if cw, ok := c.(interface{ CloseWrite() error }); ok {
		_ = cw.CloseWrite()
	}
	go func() { <-ctx.Done(); c.Close() }()
	pr, pw := io.Pipe()
	go func() { pw.CloseWithError(demux(br, pw, io.Discard)) }()
	sc := bufio.NewScanner(pr)
	for sc.Scan() {
		line(sc.Text())
	}
	return sc.Err()
}

func (p *Proot) PutFile(ctx context.Context, id, dir, name string, data []byte) error {
	n, err := p.no(id)
	if err != nil {
		return err
	}
	q := url.Values{"caminho": {path.Join(dir, name)}, "modo": {"644"}}
	req, _ := http.NewRequestWithContext(ctx, "POST", p.url(n, "/put?"+q.Encode()), bytes.NewReader(data))
	r, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	if r.StatusCode >= 300 {
		b, _ := io.ReadAll(r.Body)
		return fmt.Errorf("gravando %s: %s", name, strings.TrimSpace(string(b)))
	}
	return nil
}

// ---------- o que só o Docker tem ----------

func (p *Proot) RunOnce(ctx context.Context, s NodeSpec) (string, int, error) {
	return "", -1, errSoNoPC
}
func (p *Proot) ImageExists(ctx context.Context, ref string) (bool, error) { return true, nil }
func (p *Proot) ImagePull(ctx context.Context, ref string) error          { return nil }
func (p *Proot) ImageSave(ctx context.Context, refs ...string) (io.ReadCloser, error) {
	return nil, errSoNoPC
}
func (p *Proot) ImageBuild(ctx context.Context, ref string, linha func(string)) error { return nil }
func (p *Proot) EnsureNetwork(ctx context.Context, name, subnet, gateway string) error {
	return nil
}
func (p *Proot) RemoveVolume(ctx context.Context, name string) error { return nil }
func (p *Proot) EstadoDe(ctx context.Context, nome string) (string, bool, bool, error) {
	return "", false, false, nil
}
func (p *Proot) Ligar(ctx context.Context, id string) error    { return errSoNoPC }
func (p *Proot) Desligar(ctx context.Context, id string) error { return nil }

// copiarArvore copia o Ubuntu limpo para a pasta da máquina, com os links
// simbólicos e as permissões (o Android não deixa fazer hardlink).
func copiarArvore(de, para string) error {
	_ = os.RemoveAll(para)
	t0 := time.Now()
	err := filepath.WalkDir(de, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(de, p)
		alvo := filepath.Join(para, rel)
		info, err := d.Info()
		if err != nil {
			return err
		}
		switch {
		case d.Type()&fs.ModeSymlink != 0:
			l, err := os.Readlink(p)
			if err != nil {
				return err
			}
			return os.Symlink(l, alvo)
		case d.IsDir():
			return os.MkdirAll(alvo, info.Mode().Perm()|0o700)
		case d.Type().IsRegular():
			src, err := os.Open(p)
			if err != nil {
				return err
			}
			defer src.Close()
			dst, err := os.OpenFile(alvo, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, info.Mode().Perm()|0o600)
			if err != nil {
				return err
			}
			if _, err := io.Copy(dst, src); err != nil {
				dst.Close()
				return err
			}
			return dst.Close()
		}
		return nil // dispositivos e fifos: o proot usa os do Android
	})
	log.Printf("proot: máquina copiada em %s", time.Since(t0).Round(time.Millisecond))
	return err
}

// ---------- o modo celular ----------

// cabeNoCelular: uma máquina só, comum (sem k3s, systemd ou download) e do
// tutorial no terminal ou da LEP-1, o que roda num proot sem rede própria.
func (l *Level) cabeNoCelular() bool {
	return len(l.Nos) == 1 && l.Nos[0].Tipo == "" && len(l.Baixar) == 0 &&
		(l.Interface == "terminal" || l.Certificacao == "lep-1")
}

// soNoCelular: as fases que rodam no celular, e só as certificações inteiras
// dentro delas (o "tutorial feito" passa a ser o tutorial do terminal).
func soNoCelular(levels []*Level) []*Level {
	var out []*Level
	tem := map[string]bool{}
	for _, l := range levels {
		if l.cabeNoCelular() {
			out = append(out, l)
			tem[l.ID] = true
		}
	}
	var certs []Certificacao
	for _, c := range certificacoes {
		inteira := true
		for _, id := range c.Fases {
			inteira = inteira && tem[id]
		}
		if inteira {
			certs = append(certs, c)
		}
	}
	certificacoes = certs
	return out
}

// extrairUbuntu abre o pacote do Ubuntu na raiz, uma vez (a marca guarda o
// tamanho do pacote: pacote novo, raiz nova).
func extrairUbuntu(pacote, raiz string) error {
	st, err := os.Stat(pacote)
	if err != nil {
		return err
	}
	marca := filepath.Join(raiz, ".sj-pacote")
	if b, err := os.ReadFile(marca); err == nil && strings.TrimSpace(string(b)) == strconv.FormatInt(st.Size(), 10) {
		return nil
	}
	t0 := time.Now()
	_ = os.RemoveAll(raiz)
	if err := os.MkdirAll(raiz, 0o755); err != nil {
		return err
	}
	f, err := os.Open(pacote)
	if err != nil {
		return err
	}
	defer f.Close()
	gz, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	tr := tar.NewReader(gz)
	for {
		h, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		nome := filepath.Clean("/" + h.Name)
		alvo := filepath.Join(raiz, nome)
		switch h.Typeflag {
		case tar.TypeDir:
			err = os.MkdirAll(alvo, os.FileMode(h.Mode).Perm()|0o700)
		case tar.TypeReg:
			_ = os.MkdirAll(filepath.Dir(alvo), 0o755)
			var w *os.File
			if w, err = os.OpenFile(alvo, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, os.FileMode(h.Mode).Perm()|0o600); err == nil {
				_, err = io.Copy(w, tr)
				w.Close()
			}
		case tar.TypeSymlink:
			_ = os.MkdirAll(filepath.Dir(alvo), 0o755)
			_ = os.Remove(alvo)
			err = os.Symlink(h.Linkname, alvo)
		case tar.TypeLink: // o Android não deixa hardlink: vira cópia
			err = copiarArquivo(filepath.Join(raiz, filepath.Clean("/"+h.Linkname)), alvo)
		}
		if err != nil {
			return fmt.Errorf("%s: %w", h.Name, err)
		}
	}
	log.Printf("proot: Ubuntu aberto em %s", time.Since(t0).Round(time.Millisecond))
	return os.WriteFile(marca, []byte(strconv.FormatInt(st.Size(), 10)), 0o644)
}

func copiarArquivo(de, para string) error {
	src, err := os.Open(de)
	if err != nil {
		return err
	}
	defer src.Close()
	st, _ := src.Stat()
	dst, err := os.OpenFile(para, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, st.Mode().Perm()|0o600)
	if err != nil {
		return err
	}
	if _, err := io.Copy(dst, src); err != nil {
		dst.Close()
		return err
	}
	return dst.Close()
}
