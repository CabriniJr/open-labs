package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"path"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// ---------- hub: estado e eventos para todas as janelas abertas ----------

type Hub struct {
	g       *Game
	mu      sync.Mutex
	clients map[chan []byte]bool
	dirty   chan struct{}
}

func NewHub(g *Game) *Hub {
	h := &Hub{g: g, clients: map[chan []byte]bool{}, dirty: make(chan struct{}, 1)}
	go h.loop()
	return h
}

func (h *Hub) Dirty() {
	select {
	case h.dirty <- struct{}{}:
	default:
	}
}

// loop agrega mudanças: no máximo um retrato do mundo a cada 150 ms.
func (h *Hub) loop() {
	for range h.dirty {
		b, _ := json.Marshal(h.g.Snapshot())
		h.send(b)
		time.Sleep(150 * time.Millisecond)
	}
}

func (h *Hub) Event(e Event) {
	b, _ := json.Marshal(map[string]any{"type": "event", "event": e})
	h.send(b)
}

func (h *Hub) send(b []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.clients {
		select {
		case c <- b:
		default: // cliente lento: perde esta mensagem, recebe o próximo retrato
		}
	}
}

func (h *Hub) add() chan []byte {
	c := make(chan []byte, 64)
	h.mu.Lock()
	h.clients[c] = true
	h.mu.Unlock()
	return c
}

// n: quantas janelas estão olhando (sem ninguém, o relógio do jogo para)
func (h *Hub) n() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.clients)
}

func (h *Hub) remove(c chan []byte) {
	h.mu.Lock()
	delete(h.clients, c)
	h.mu.Unlock()
}

// ---------- servidor ----------

type Server struct {
	g       *Game
	ui      http.Handler
	port    string
	docs    *docsProxy
	upg     websocket.Upgrader
	proxyRe *regexp.Regexp
	// wallpaper escolhido pela pessoa (-papel-de-parede); fica na máquina
	// dela, nunca no repositório
	Wallpaper string
}

func NewServer(g *Game, ui http.Handler, addr string) *Server {
	_, port, _ := strings.Cut(addr, ":")
	s := &Server{g: g, ui: ui, port: port, docs: newDocsProxy(g.levels),
		proxyRe: regexp.MustCompile(`^([a-z0-9]+(?:-[a-z0-9]+)*?)-(\d{1,5})\.localhost(?::\d+)?$`)}
	// Só a própria UI pode abrir WebSockets: uma página qualquer da internet
	// não pode conversar com os terminais das suas máquinas.
	s.upg = websocket.Upgrader{CheckOrigin: func(r *http.Request) bool {
		o, err := url.Parse(r.Header.Get("Origin"))
		return err == nil && o.Host == r.Host
	}}
	return s
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// a documentação dos Livros, noutra origem (ver docs.go)
	if h, _, _ := strings.Cut(strings.ToLower(r.Host), ":"); h == "docs.localhost" {
		s.docs.ServeHTTP(w, r)
		return
	}
	if m := s.proxyRe.FindStringSubmatch(strings.ToLower(r.Host)); m != nil {
		s.proxy(w, r, m[1], m[2])
		return
	}
	switch {
	case r.URL.Path == "/papel-de-parede":
		if s.Wallpaper == "" {
			w.WriteHeader(http.StatusNoContent) // sem papel de parede próprio: usa o padrão
			return
		}
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFile(w, r, s.Wallpaper)
	case r.URL.Path == "/ws/world":
		s.world(w, r)
	case r.URL.Path == "/ws/term":
		s.term(w, r)
	case r.URL.Path == "/ws/lsp":
		s.lsp(w, r)
	case r.URL.Path == "/api/plantao" || r.URL.Path == "/api/plantao/comecar":
		s.plantao(w, r)
	case r.URL.Path == "/api/progresso":
		s.progresso(w, r)
	case r.URL.Path == "/api/levels" && r.Method == "GET":
		writeJSON(w, s.g.Levels())
	case r.URL.Path == "/api/kit" && r.Method == "GET":
		writeJSON(w, s.g.Kit())
	case r.URL.Path == "/api/projetos" && r.Method == "GET":
		writeJSON(w, s.g.ProjetosInfo())
	case strings.HasPrefix(r.URL.Path, "/api/levels/") && strings.HasSuffix(r.URL.Path, "/start") && r.Method == "POST":
		id := strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/api/levels/"), "/start")
		if err := s.g.StartLevel(id); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusAccepted)
	case r.URL.Path == "/api/sandbox" && r.Method == "POST":
		if err := s.g.LigarSandbox(r.Context()); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, map[string]string{"node": sandboxNome})
	case r.URL.Path == "/api/sandbox" && r.Method == "DELETE":
		if err := s.g.DesligarSandbox(r.Context()); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case r.URL.Path == "/api/sandbox/zerar" && r.Method == "POST":
		if err := s.g.ZerarSandbox(r.Context()); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, map[string]string{"node": sandboxNome})
	case r.URL.Path == "/api/prod/recriar" && r.Method == "POST":
		if err := s.g.RecriarProd(r.Context()); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case r.URL.Path == "/api/conquistas" && r.Method == "GET":
		writeJSON(w, s.g.Medals())
	case strings.HasPrefix(r.URL.Path, "/api/conquistas/") && r.Method == "POST":
		isNew, err := s.g.Award(strings.TrimPrefix(r.URL.Path, "/api/conquistas/"))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, map[string]bool{"nova": isNew})
	case r.URL.Path == "/api/usuarios" && r.Method == "GET":
		writeJSON(w, map[string]any{"usuarios": s.g.Usuarios(), "avatares": AVATARES})
	case r.URL.Path == "/api/usuarios" && r.Method == "POST":
		var q struct{ Nome, Avatar string }
		if json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&q) != nil {
			http.Error(w, "json inválido", http.StatusBadRequest)
			return
		}
		p, err := s.g.CriarUsuario(q.Nome, q.Avatar)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, p)
	case strings.HasPrefix(r.URL.Path, "/api/usuarios/") && strings.HasSuffix(r.URL.Path, "/entrar") && r.Method == "POST":
		if err := s.g.Entrar(strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/api/usuarios/"), "/entrar")); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case r.URL.Path == "/api/faculdade" && r.Method == "POST":
		// {"fase": "..."} abre a aula (o relógio para); {"fase": ""} fecha
		var q struct{ Fase string }
		_ = json.NewDecoder(io.LimitReader(r.Body, 512)).Decode(&q)
		if q.Fase != "" && s.g.findLevel(q.Fase) == nil {
			http.Error(w, "fase não existe", http.StatusBadRequest)
			return
		}
		s.g.mu.Lock()
		s.g.estudando = q.Fase
		s.g.mu.Unlock()
		s.g.hub.Dirty()
		w.WriteHeader(http.StatusNoContent)
	case r.URL.Path == "/api/diag" && r.Method == "POST":
		b, _ := io.ReadAll(io.LimitReader(r.Body, 2048))
		log.Printf("diag %s", b)
		w.WriteHeader(http.StatusNoContent)
	case r.URL.Path == "/api/player" && r.Method == "GET":
		writeJSON(w, TocandoAgora(r.Context()))
	case r.URL.Path == "/api/player/seek" && r.Method == "POST":
		seg, err := strconv.ParseInt(r.URL.Query().Get("s"), 10, 64)
		if err == nil {
			err = PularPara(r.Context(), seg)
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case strings.HasPrefix(r.URL.Path, "/api/player/") && r.Method == "POST":
		if err := ControlarPlayer(r.Context(), strings.TrimPrefix(r.URL.Path, "/api/player/")); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case r.URL.Path == "/api/colas" && r.Method == "GET":
		writeJSON(w, s.g.ColasDoJogador())
	case strings.HasPrefix(r.URL.Path, "/api/colas/") && r.Method == "POST":
		if err := s.g.ComprarCola(strings.TrimPrefix(r.URL.Path, "/api/colas/")); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, s.g.ColasDoJogador())
	case r.URL.Path == "/api/hint" && r.Method == "POST":
		h, err := s.g.Hint()
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, map[string]string{"dica": h})
	case r.URL.Path == "/api/certificacoes":
		s.certificacoesAPI(w, r)
	case r.URL.Path == "/api/abrir":
		abrirNoNavegador(w, r)
	case r.URL.Path == "/api/empresa" || strings.HasPrefix(r.URL.Path, "/api/empresa/") || r.URL.Path == "/api/tims" || strings.HasPrefix(r.URL.Path, "/api/tims/"):
		s.empresaAPI(w, r)
	case strings.HasPrefix(r.URL.Path, "/api/eco/"):
		s.economia(w, r)
	case r.URL.Path == "/api/loja" || strings.HasPrefix(r.URL.Path, "/api/loja/"):
		s.loja(w, r)
	case r.URL.Path == "/api/fs/list":
		s.fsList(w, r)
	case r.URL.Path == "/api/fs/file" && r.Method == "GET":
		s.fsRead(w, r)
	case r.URL.Path == "/api/fs/file" && r.Method == "PUT":
		s.fsWrite(w, r)
	default:
		s.ui.ServeHTTP(w, r)
	}
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) world(w http.ResponseWriter, r *http.Request) {
	c, err := s.upg.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer c.Close()
	ch := s.g.hub.add()
	defer s.g.hub.remove(ch)
	b, _ := json.Marshal(s.g.Snapshot())
	if err := c.WriteMessage(websocket.TextMessage, b); err != nil {
		return
	}
	go func() { // detecta o fechamento
		for {
			if _, _, err := c.ReadMessage(); err != nil {
				s.g.hub.remove(ch)
				close(ch)
				return
			}
		}
	}()
	for msg := range ch {
		if err := c.WriteMessage(websocket.TextMessage, msg); err != nil {
			return
		}
	}
}

// term liga uma aba de terminal da UI a um bash de verdade dentro do nó.
// Mensagens binárias são teclas; mensagens de texto são controle (resize).
func (s *Server) term(w http.ResponseWriter, r *http.Request) {
	n := s.g.node(r.URL.Query().Get("node"))
	if n == nil {
		http.Error(w, "nó não existe nesta fase", http.StatusNotFound)
		return
	}
	c, err := s.upg.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer c.Close()
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	ex, err := s.g.docker.ExecCreate(ctx, n.id, ExecOpts{Cmd: []string{"bash"}, Tty: true, Stdin: true, Dir: "/root",
		Env: []string{"TERM=xterm-256color"}})
	if err != nil {
		_ = c.WriteMessage(websocket.TextMessage, []byte("\r\nerro ao abrir o terminal: "+err.Error()+"\r\n"))
		return
	}
	conn, br, err := s.g.docker.ExecAttach(ctx, ex, true)
	if err != nil {
		_ = c.WriteMessage(websocket.TextMessage, []byte("\r\nerro ao abrir o terminal: "+err.Error()+"\r\n"))
		return
	}
	defer conn.Close()
	if cols, _ := strconv.Atoi(r.URL.Query().Get("cols")); cols > 0 {
		rows, _ := strconv.Atoi(r.URL.Query().Get("rows"))
		_ = s.g.docker.ExecResize(ctx, ex, cols, rows)
	}
	var wmu sync.Mutex
	go func() {
		buf := make([]byte, 32*1024)
		for {
			k, err := br.Read(buf)
			if k > 0 {
				wmu.Lock()
				werr := c.WriteMessage(websocket.BinaryMessage, buf[:k])
				wmu.Unlock()
				if werr != nil {
					break
				}
			}
			if err != nil {
				break
			}
		}
		wmu.Lock()
		_ = c.WriteMessage(websocket.CloseMessage, websocket.FormatCloseMessage(websocket.CloseNormalClosure, "o shell terminou"))
		wmu.Unlock()
		cancel()
		c.Close()
	}()
	for {
		mt, data, err := c.ReadMessage()
		if err != nil {
			return
		}
		if mt == websocket.TextMessage {
			var ctl struct{ Cols, Rows int }
			if json.Unmarshal(data, &ctl) == nil && ctl.Cols > 0 {
				_ = s.g.docker.ExecResize(ctx, ex, ctl.Cols, ctl.Rows)
			}
			continue
		}
		if _, err := conn.Write(data); err != nil {
			return
		}
	}
}

// ---------- arquivos das máquinas (o editor) ----------

func cleanPath(p string) (string, bool) {
	if p == "" || !path.IsAbs(p) || strings.ContainsRune(p, 0) {
		return "", false
	}
	return path.Clean(p), true
}

func (s *Server) fsNode(w http.ResponseWriter, r *http.Request) (*node, string, bool) {
	n := s.g.node(r.URL.Query().Get("node"))
	if n == nil {
		http.Error(w, "nó não existe nesta fase", http.StatusNotFound)
		return nil, "", false
	}
	p, ok := cleanPath(r.URL.Query().Get("path"))
	if !ok {
		http.Error(w, "caminho precisa ser absoluto", http.StatusBadRequest)
		return nil, "", false
	}
	return n, p, true
}

type Entry struct {
	Name string `json:"name"`
	Dir  bool   `json:"dir"`
}

func (s *Server) fsList(w http.ResponseWriter, r *http.Request) {
	n, p, ok := s.fsNode(w, r)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	out, code, err := s.g.docker.Run(ctx, n.id, "ls", "-1Ap", "--group-directories-first", "--", p)
	if err != nil || code != 0 {
		http.Error(w, strings.TrimSpace(out), http.StatusNotFound)
		return
	}
	entries := []Entry{}
	for _, l := range strings.Split(strings.TrimSpace(out), "\n") {
		if l == "" {
			continue
		}
		entries = append(entries, Entry{Name: strings.TrimSuffix(l, "/"), Dir: strings.HasSuffix(l, "/")})
	}
	writeJSON(w, entries)
}

const maxFile = 1 << 20

func (s *Server) fsRead(w http.ResponseWriter, r *http.Request) {
	n, p, ok := s.fsNode(w, r)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	out, code, err := s.g.docker.Run(ctx, n.id, "cat", "--", p)
	if err != nil || code != 0 {
		http.Error(w, strings.TrimSpace(out), http.StatusNotFound)
		return
	}
	if len(out) > maxFile {
		http.Error(w, "arquivo grande demais para o editor (> 1 MB)", http.StatusRequestEntityTooLarge)
		return
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	_, _ = io.WriteString(w, out)
}

func (s *Server) fsWrite(w http.ResponseWriter, r *http.Request) {
	n, p, ok := s.fsNode(w, r)
	if !ok {
		return
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, maxFile+1))
	if err != nil || len(body) > maxFile {
		http.Error(w, "arquivo grande demais (> 1 MB)", http.StatusRequestEntityTooLarge)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	if err := s.g.docker.PutFile(ctx, n.id, path.Dir(p), path.Base(p), body); err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	s.g.emit(Event{Kind: "info", Node: n.spec.Name, OK: true, Text: fmt.Sprintf("editor: %s gravado no %s", p, n.spec.Name)})
	w.WriteHeader(http.StatusNoContent)
}

// ---------- navegador: http://node-1-8080.localhost:7777 → 10.77.0.11:8080 ----------

func (s *Server) proxy(w http.ResponseWriter, r *http.Request, name, portS string) {
	n := s.g.node(name)
	port, _ := strconv.Atoi(portS)
	// sem IP o destino viraria ":porta", a máquina da pessoa: nunca
	if n == nil || n.spec.IP == "" || port <= 0 || port > 65535 {
		http.Error(w, fmt.Sprintf("o navegador não achou %s:%s nesta fase", name, portS), http.StatusBadGateway)
		return
	}
	target := &url.URL{Scheme: "http", Host: fmt.Sprintf("%s:%d", n.spec.IP, port)}
	rp := httputil.NewSingleHostReverseProxy(target)
	rp.ErrorHandler = func(w http.ResponseWriter, r *http.Request, err error) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusBadGateway)
		fmt.Fprintf(w, `<body style="font:14px Tahoma,sans-serif;padding:24px;background:#fff">
<h2 style="color:#0b3a9e">Não foi possível exibir a página</h2>
<p>Ninguém respondeu em <b>%s:%d</b>.</p><p style="color:#555">%s</p>
<p>Confira no terminal: <code>ss -ltn</code> mostra quem está ouvindo nessa máquina.</p></body>`, name, port, err)
	}
	s.g.Visit(name, port)
	rp.ServeHTTP(w, r)
}
