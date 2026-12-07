package main

// Um cliente mínimo da Engine API do Docker, falando direto com o socket
// unix. Só o que o SRE Journey usa: rede, containers, exec e arquivos.

import (
	"archive/tar"
	"bufio"
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"runtime"
	"strings"
	"time"
)

type Docker struct {
	sock string
	http *http.Client
}

func NewDocker(sock string) *Docker {
	tr := &http.Transport{
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			var d net.Dialer
			return d.DialContext(ctx, "unix", sock)
		},
	}
	return &Docker{sock: sock, http: &http.Client{Transport: tr}}
}

func (d *Docker) do(ctx context.Context, method, path string, body any, out any) error {
	var r io.Reader
	ctype := "application/json"
	switch b := body.(type) {
	case nil:
	case io.Reader:
		r, ctype = b, "application/x-tar"
	default:
		buf, err := json.Marshal(b)
		if err != nil {
			return err
		}
		r = bytes.NewReader(buf)
	}
	req, err := http.NewRequestWithContext(ctx, method, "http://docker"+path, r)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", ctype)
	resp, err := d.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return &DockerError{Status: resp.StatusCode, Msg: strings.TrimSpace(string(msg))}
	}
	if out != nil {
		return json.NewDecoder(resp.Body).Decode(out)
	}
	_, _ = io.Copy(io.Discard, resp.Body)
	return nil
}

type DockerError struct {
	Status int
	Msg    string
}

func (e *DockerError) Error() string { return fmt.Sprintf("docker: %d %s", e.Status, e.Msg) }

func isStatus(err error, code int) bool {
	de, ok := err.(*DockerError)
	return ok && de.Status == code
}

func (d *Docker) Ping(ctx context.Context) error { return d.do(ctx, "GET", "/_ping", nil, nil) }

func (d *Docker) ImageExists(ctx context.Context, ref string) (bool, error) {
	err := d.do(ctx, "GET", "/images/"+ref+"/json", nil, nil)
	if isStatus(err, 404) {
		return false, nil
	}
	return err == nil, err
}

// ---------- rede ----------

func (d *Docker) EnsureNetwork(ctx context.Context, name, subnet, gateway string) error {
	err := d.do(ctx, "GET", "/networks/"+name, nil, nil)
	if err == nil {
		return nil
	}
	if !isStatus(err, 404) {
		return err
	}
	return d.do(ctx, "POST", "/networks/create", map[string]any{
		"Name":   name,
		"Driver": "bridge",
		"Labels": map[string]string{"sre-journey": "1"},
		"IPAM": map[string]any{
			"Config": []map[string]string{{"Subnet": subnet, "Gateway": gateway}},
		},
	}, nil)
}

// ---------- containers ----------

type NodeSpec struct {
	Name, Image, Network, IP string
	MemMB                    int     // limite de RAM (sem swap: estourou, é OOM de verdade)
	CPUs                     float64 // limite de CPU
	// só o nó do cluster (k3s) usa: ele roda containers dentro dele
	Privileged bool
	Cmd        []string
	Binds      []string // volumes nomeados, "nome:/caminho"
	// arquivos gravados entre criar e iniciar (caminho absoluto → conteúdo)
	Antes map[string]string
	// systemd como processo 1 (ver systemd.go)
	Systemd bool
	// rótulos no lugar dos de sempre (a sandbox não pode ter o "sre-journey":
	// o começo de cada fase remove tudo o que tem esse rótulo)
	Labels map[string]string
	// as máquinas da fase, nome → IP: no Docker quem responde é o DNS da
	// rede; o proot, sem rede própria, grava no /etc/hosts
	Hosts map[string]string
}

func (d *Docker) CreateNode(ctx context.Context, s NodeSpec) (string, error) {
	var out struct{ Id string }
	q := url.Values{"name": {"sj-" + s.Name}}
	pids := 1024
	if s.Privileged {
		pids = 8192
	}
	host := map[string]any{
		"Init":        !s.Privileged, // o k3s já é o init dele
		"NetworkMode": s.Network,
		"Memory":      int64(s.MemMB) << 20,
		"MemorySwap":  int64(s.MemMB) << 20,
		"NanoCpus":    int64(s.CPUs * 1e9),
		"PidsLimit":   pids,
		"Privileged":  s.Privileged,
		"Binds":       s.Binds,
	}
	if s.Privileged {
		host["Tmpfs"] = map[string]string{"/run": "", "/var/run": ""}
	}
	env := []string{"TERM=xterm-256color", "LANG=C.UTF-8"}
	if s.Systemd {
		systemdNoHost(host)
		env = append(env, "container=docker")
		s.Cmd = systemdCmd
	}
	labels := s.Labels
	if labels == nil {
		labels = map[string]string{"sre-journey": "1", "sre-journey.node": s.Name}
	}
	body := map[string]any{
		"Image":      s.Image,
		"Hostname":   s.Name,
		"Labels":     labels,
		"Env":        env,
		"HostConfig": host,
	}
	// sem IP: a rede padrão do Docker (bridge), que não aceita IP nem apelido
	if s.IP != "" {
		body["NetworkingConfig"] = map[string]any{
			"EndpointsConfig": map[string]any{
				s.Network: map[string]any{
					"IPAMConfig": map[string]string{"IPv4Address": s.IP},
					"Aliases":    []string{s.Name},
				},
			},
		}
	}
	if len(s.Cmd) > 0 {
		body["Cmd"] = s.Cmd
	}
	err := d.do(ctx, "POST", "/containers/create?"+q.Encode(), body, &out)
	if err != nil {
		return "", err
	}
	if len(s.Antes) > 0 {
		if err := d.putTree(ctx, out.Id, s.Antes); err != nil {
			return "", fmt.Errorf("gravando arquivos antes de iniciar: %w", err)
		}
	}
	if err := d.do(ctx, "POST", "/containers/"+out.Id+"/start", nil, nil); err != nil {
		return "", err
	}
	return out.Id, nil
}

// RunOnce roda um container até ele sair e o remove, devolvendo o log e o código de saída.
func (d *Docker) RunOnce(ctx context.Context, s NodeSpec) (string, int, error) {
	var out struct{ Id string }
	body := map[string]any{
		"Image": s.Image, "Cmd": s.Cmd,
		"Labels":     map[string]string{"sre-journey": "1"},
		"HostConfig": map[string]any{"Privileged": s.Privileged, "Binds": s.Binds, "NetworkMode": "none"},
	}
	if err := d.do(ctx, "POST", "/containers/create?"+url.Values{"name": {"sj-" + s.Name}}.Encode(), body, &out); err != nil {
		return "", -1, err
	}
	defer d.do(context.Background(), "DELETE", "/containers/"+out.Id+"?force=1&v=1", nil, nil)
	if err := d.do(ctx, "POST", "/containers/"+out.Id+"/start", nil, nil); err != nil {
		return "", -1, err
	}
	var w struct{ StatusCode int }
	if err := d.do(ctx, "POST", "/containers/"+out.Id+"/wait", nil, &w); err != nil {
		return "", -1, err
	}
	var logs bytes.Buffer
	if req, err := http.NewRequestWithContext(ctx, "GET", "http://docker/containers/"+out.Id+"/logs?stdout=1&stderr=1", nil); err == nil {
		if resp, err := d.http.Do(req); err == nil {
			demux(resp.Body, &logs, &logs)
			resp.Body.Close()
		}
	}
	return strings.TrimSpace(logs.String()), w.StatusCode, nil
}

// Remover com v=1 leva junto os volumes anônimos do container (o k3s declara
// quatro, com as imagens importadas dentro). Sem isso, cada fase de cluster
// deixava ~200 MB órfãos no disco. Volumes com nome (o cache) ficam.
func (d *Docker) RemoveLabeled(ctx context.Context) error {
	f, _ := json.Marshal(map[string][]string{"label": {"sre-journey"}})
	var list []struct{ Id string }
	if err := d.do(ctx, "GET", "/containers/json?all=1&filters="+url.QueryEscape(string(f)), nil, &list); err != nil {
		return err
	}
	for _, c := range list {
		if err := d.do(ctx, "DELETE", "/containers/"+c.Id+"?force=1&v=1", nil, nil); err != nil && !isStatus(err, 404) {
			return err
		}
	}
	return nil
}

// IPDe: o IP do container na primeira rede dele ("" se não tiver).
func (d *Docker) IPDe(ctx context.Context, id string) string {
	var out struct {
		NetworkSettings struct {
			IPAddress string
			Networks  map[string]struct{ IPAddress string }
		}
	}
	if d.do(ctx, "GET", "/containers/"+id+"/json", nil, &out) != nil {
		return ""
	}
	if ip := out.NetworkSettings.IPAddress; ip != "" {
		return ip
	}
	for _, n := range out.NetworkSettings.Networks {
		if n.IPAddress != "" {
			return n.IPAddress
		}
	}
	return ""
}

// RemoveNamed remove o container sj-<nome>, se existir.
func (d *Docker) RemoveNamed(ctx context.Context, name string) error {
	err := d.do(ctx, "DELETE", "/containers/sj-"+name+"?force=1&v=1", nil, nil)
	if isStatus(err, 404) {
		return nil
	}
	return err
}

// RemoveVolume apaga um volume nomeado (e o que tem nele).
func (d *Docker) RemoveVolume(ctx context.Context, name string) error {
	err := d.do(ctx, "DELETE", "/volumes/"+url.PathEscape(name)+"?force=1", nil, nil)
	if isStatus(err, 404) {
		return nil
	}
	return err
}

func (d *Docker) RemoveNetwork(ctx context.Context, name string) error {
	err := d.do(ctx, "DELETE", "/networks/"+name, nil, nil)
	if isStatus(err, 404) {
		return nil
	}
	return err
}

func (d *Docker) Running(ctx context.Context, id string) bool {
	var out struct{ State struct{ Running bool } }
	if err := d.do(ctx, "GET", "/containers/"+id+"/json", nil, &out); err != nil {
		return false
	}
	return out.State.Running
}

// ---------- arquivos (API de arquivo: tar) ----------

// PutFile grava um arquivo dentro do container, como root, sem montar nada do
// host: o editor escreve na máquina do jogo, não no seu disco.
func (d *Docker) PutFile(ctx context.Context, id, dir, name string, data []byte) error {
	var buf bytes.Buffer
	tw := tar.NewWriter(&buf)
	if err := tw.WriteHeader(&tar.Header{Name: name, Mode: 0o644, Size: int64(len(data)), ModTime: time.Now()}); err != nil {
		return err
	}
	if _, err := tw.Write(data); err != nil {
		return err
	}
	if err := tw.Close(); err != nil {
		return err
	}
	q := url.Values{"path": {dir}}
	return d.do(ctx, "PUT", "/containers/"+id+"/archive?"+q.Encode(), &buf, nil)
}

// putTree grava arquivos com os diretórios que faltarem (serve em container
// criado e ainda parado: é como a config chega antes do programa ler).
func (d *Docker) putTree(ctx context.Context, id string, files map[string]string) error {
	var buf bytes.Buffer
	tw := tar.NewWriter(&buf)
	dirs := map[string]bool{}
	for p, content := range files {
		p = strings.TrimPrefix(p, "/")
		parts := strings.Split(p, "/")
		for i := 1; i < len(parts); i++ {
			dir := strings.Join(parts[:i], "/") + "/"
			if !dirs[dir] {
				dirs[dir] = true
				if err := tw.WriteHeader(&tar.Header{Name: dir, Typeflag: tar.TypeDir, Mode: 0o755, ModTime: time.Now()}); err != nil {
					return err
				}
			}
		}
		if err := tw.WriteHeader(&tar.Header{Name: p, Mode: 0o644, Size: int64(len(content)), ModTime: time.Now()}); err != nil {
			return err
		}
		if _, err := tw.Write([]byte(content)); err != nil {
			return err
		}
	}
	if err := tw.Close(); err != nil {
		return err
	}
	return d.do(ctx, "PUT", "/containers/"+id+"/archive?path=%2F", &buf, nil)
}

// ---------- exec ----------

type ExecOpts struct {
	Cmd   []string
	Tty   bool
	Stdin bool
	Dir   string
	Env   []string
}

func (d *Docker) ExecCreate(ctx context.Context, id string, o ExecOpts) (string, error) {
	var out struct{ Id string }
	err := d.do(ctx, "POST", "/containers/"+id+"/exec", map[string]any{
		"AttachStdin":  o.Stdin,
		"AttachStdout": true,
		"AttachStderr": true,
		"Tty":          o.Tty,
		"Cmd":          o.Cmd,
		"WorkingDir":   o.Dir,
		"Env":          o.Env,
	}, &out)
	return out.Id, err
}

// ExecAttach inicia o exec e devolve a conexão "sequestrada" (hijack): a
// partir dela, bytes vão e voltam direto do processo dentro do container.
func (d *Docker) ExecAttach(ctx context.Context, execID string, tty bool) (net.Conn, *bufio.Reader, error) {
	var dl net.Dialer
	c, err := dl.DialContext(ctx, "unix", d.sock)
	if err != nil {
		return nil, nil, err
	}
	body := fmt.Sprintf(`{"Detach":false,"Tty":%v}`, tty)
	fmt.Fprintf(c, "POST /exec/%s/start HTTP/1.1\r\nHost: docker\r\nContent-Type: application/json\r\n"+
		"Connection: Upgrade\r\nUpgrade: tcp\r\nContent-Length: %d\r\n\r\n%s", execID, len(body), body)
	br := bufio.NewReader(c)
	resp, err := http.ReadResponse(br, nil)
	if err != nil {
		c.Close()
		return nil, nil, err
	}
	if resp.StatusCode != http.StatusSwitchingProtocols && resp.StatusCode != http.StatusOK {
		c.Close()
		return nil, nil, fmt.Errorf("exec start: %s", resp.Status)
	}
	return c, br, nil
}

func (d *Docker) ExecResize(ctx context.Context, execID string, cols, rows int) error {
	return d.do(ctx, "POST", fmt.Sprintf("/exec/%s/resize?h=%d&w=%d", execID, rows, cols), nil, nil)
}

func (d *Docker) execExit(ctx context.Context, execID string) int {
	var out struct{ ExitCode int }
	if err := d.do(ctx, "GET", "/exec/"+execID+"/json", nil, &out); err != nil {
		return -1
	}
	return out.ExitCode
}

// demux separa stdout/stderr do fluxo multiplexado de um exec sem TTY.
func demux(r io.Reader, stdout, stderr io.Writer) error {
	hdr := make([]byte, 8)
	for {
		if _, err := io.ReadFull(r, hdr); err != nil {
			if err == io.EOF || err == io.ErrUnexpectedEOF {
				return nil
			}
			return err
		}
		n := int64(binary.BigEndian.Uint32(hdr[4:]))
		w := stdout
		if hdr[0] == 2 {
			w = stderr
		}
		if _, err := io.CopyN(w, r, n); err != nil {
			return err
		}
	}
}

// Run executa um comando e espera o fim. É o que as sondas e o juiz usam.
func (d *Docker) Run(ctx context.Context, id string, cmd ...string) (string, int, error) {
	ex, err := d.ExecCreate(ctx, id, ExecOpts{Cmd: cmd})
	if err != nil {
		return "", -1, err
	}
	c, br, err := d.ExecAttach(ctx, ex, false)
	if err != nil {
		return "", -1, err
	}
	defer c.Close()
	if dl, ok := ctx.Deadline(); ok {
		_ = c.SetDeadline(dl)
	}
	var out, errb bytes.Buffer
	if err := demux(br, &out, &errb); err != nil {
		return out.String(), -1, err
	}
	return out.String() + errb.String(), d.execExit(ctx, ex), nil
}

// Stream executa um comando longo e entrega cada linha de saída.
func (d *Docker) Stream(ctx context.Context, id string, line func(string), cmd ...string) error {
	ex, err := d.ExecCreate(ctx, id, ExecOpts{Cmd: cmd})
	if err != nil {
		return err
	}
	c, br, err := d.ExecAttach(ctx, ex, false)
	if err != nil {
		return err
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

// ---------- imagens ----------

// ImagePull baixa uma imagem pelo Docker do host (com o proxy e as
// credenciais dele) e espera o fim.
func (d *Docker) ImagePull(ctx context.Context, ref string) error {
	name, tag := ref, "latest"
	if i := strings.LastIndex(ref, ":"); i > strings.LastIndex(ref, "/") {
		name, tag = ref[:i], ref[i+1:]
	}
	q := url.Values{"fromImage": {name}, "tag": {tag}}
	return d.do(ctx, "POST", "/images/create?"+q.Encode(), nil, nil)
}

// ImageSave devolve o tar (formato docker save) das imagens pedidas.
func (d *Docker) ImageSave(ctx context.Context, refs ...string) (io.ReadCloser, error) {
	q := url.Values{"names": refs}
	// só a plataforma desta máquina: sem isso o Docker 28+ exporta o índice
	// multi-arquitetura inteiro, e o "ctr images import" do k3s falha com
	// "content digest not found" (versões antigas ignoram o parâmetro)
	q.Set("platform", `{"os":"linux","architecture":"`+runtime.GOARCH+`"}`)
	req, err := http.NewRequestWithContext(ctx, "GET", "http://docker/images/get?"+q.Encode(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := d.http.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		resp.Body.Close()
		return nil, &DockerError{Status: resp.StatusCode, Msg: strings.TrimSpace(string(msg))}
	}
	return resp.Body, nil
}

// RunStdin executa um comando mandando stdin inteiro e espera o fim.
func (d *Docker) RunStdin(ctx context.Context, id string, stdin io.Reader, cmd ...string) (string, int, error) {
	ex, err := d.ExecCreate(ctx, id, ExecOpts{Cmd: cmd, Stdin: true})
	if err != nil {
		return "", -1, err
	}
	c, br, err := d.ExecAttach(ctx, ex, false)
	if err != nil {
		return "", -1, err
	}
	defer c.Close()
	var out, errb bytes.Buffer
	done := make(chan error, 1)
	go func() { done <- demux(br, &out, &errb) }()
	if _, err := io.Copy(c, stdin); err != nil {
		return "", -1, err
	}
	if cw, ok := c.(interface{ CloseWrite() error }); ok {
		_ = cw.CloseWrite()
	}
	select {
	case <-done:
	case <-ctx.Done():
		return out.String(), -1, ctx.Err()
	}
	return out.String() + errb.String(), d.execExit(ctx, ex), nil
}

// ---------- containers que sobrevivem à fase (o prod) ----------

// EstadoDe procura um container pelo nome: o id, se existe e se está rodando.
func (d *Docker) EstadoDe(ctx context.Context, nome string) (id string, existe, rodando bool, err error) {
	var out struct {
		Id    string
		State struct{ Running bool }
	}
	err = d.do(ctx, "GET", "/containers/"+url.PathEscape(nome)+"/json", nil, &out)
	if isStatus(err, 404) {
		return "", false, false, nil
	}
	if err != nil {
		return "", false, false, err
	}
	return out.Id, true, out.State.Running, nil
}

// Ligar dá start num container parado (se já está rodando, nada acontece).
func (d *Docker) Ligar(ctx context.Context, id string) error {
	err := d.do(ctx, "POST", "/containers/"+id+"/start", nil, nil)
	if isStatus(err, 304) {
		return nil
	}
	return err
}

// Desligar para o container sem apagar (o que está no volume continua).
func (d *Docker) Desligar(ctx context.Context, id string) error {
	err := d.do(ctx, "POST", "/containers/"+id+"/stop?t=20", nil, nil)
	if isStatus(err, 304) || isStatus(err, 404) {
		return nil
	}
	return err
}
