package main

// O "estado do mundo": o que a engine observa nas máquinas reais. A cena 3D,
// os balões e o juiz são todos derivados daqui; nada é roteirizado.

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

type Proc struct {
	PID  int    `json:"pid"`
	PPID int    `json:"ppid"`
	Name string `json:"name"`
	Args string `json:"args"`
}

// Socket é uma porta em LISTEN e o processo dono dela.
type Socket struct {
	Port int    `json:"port"`
	PID  int    `json:"pid,omitempty"`
	Proc string `json:"proc,omitempty"`
}

type NodeState struct {
	Name   string `json:"name"`
	IP     string `json:"ip"`
	Up     bool   `json:"up"`
	Procs  []Proc `json:"procs"`
	Listen []int  `json:"listen"`
	// quem está ouvindo em cada porta (do ss -p): o viewport liga a porta ao processo
	Sockets []Socket `json:"sockets"`
	MemMB   int      `json:"memMB"`    // uso real, lido do cgroup do container
	MemMax  int      `json:"memMaxMB"` // limite da fase
	// ainda sem aba no terminal: a primeira vez é por `ssh` (ver ssh.go)
	Trancada bool `json:"trancada,omitempty"`
	// a máquina vista como o que ela é: um container no Docker da sua máquina
	// (a lente Docker do viewport mostra isto)
	Container string  `json:"container,omitempty"`
	Imagem    string  `json:"imagem,omitempty"`
	Rede      string  `json:"rede,omitempty"`
	CPUs      float64 `json:"cpus,omitempty"`
	Tipo      string  `json:"tipo,omitempty"`
}

// estadoInicial: o que se sabe da máquina antes da primeira sonda.
func estadoInicial(ln LevelNode, spec NodeSpec) NodeState {
	return NodeState{Name: ln.Nome, IP: ln.IP, MemMax: ln.mem(), Container: "sj-" + spec.Name, Imagem: spec.Image, Rede: spec.Network, CPUs: spec.CPUs, Tipo: ln.Tipo}
}

// Event é algo que aconteceu de fato: uma conexão TCP vista pelo tcpdump,
// uma porta que abriu, um processo que nasceu.
type Event struct {
	Kind string `json:"kind"` // conn | listen | unlisten | proc | exit | objective | level | info | cmd | coletavel | kube | grana | tempo | loja | xp
	Node string `json:"node,omitempty"`
	From string `json:"from,omitempty"` // nome do nó ou "navegador"
	Port int    `json:"port,omitempty"`
	OK   bool   `json:"ok"`
	Text string `json:"text"`
	T    int64  `json:"t"`
	// cmd: o código de saída do comando (-1: não se sabe). OK é código 0.
	Code int `json:"code,omitempty"`
}

// Portas de origem reservadas ao juiz: o tráfego dele não vira partícula.
const judgePortLo, judgePortHi = 39990, 39999

// Processos que as próprias sondas criam (exec com PPID 0) e que não são do
// jogador. O gopls também: é o editor do jogo, não um processo da fase.
var probeComms = map[string]bool{"gopls": true, "ps": true, "ss": true, "tcpdump": true, "curl": true, "cat": true, "ls": true, "find": true, "stat": true}

type node struct {
	spec NodeSpec
	id   string
	ssh  bool // começa sem aba: você chega nela por SSH (ver ssh.go)
	mu   sync.Mutex
	st   NodeState
}

func (g *Game) probeLoop(ctx context.Context, n *node) {
	t := time.NewTicker(time.Second)
	defer t.Stop()
	for {
		g.probeOnce(ctx, n)
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}

func (g *Game) probeOnce(ctx context.Context, n *node) {
	c, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	up := g.docker.Running(c, n.id)
	var procs []Proc
	var listen []int
	var sockets []Socket
	mem := 0
	if up {
		// cgroup v2 ou v1: o que existir. O uso inclui o cache de páginas.
		out, _, _ := g.docker.Run(c, n.id, "cat", "/sys/fs/cgroup/memory.current", "/sys/fs/cgroup/memory/memory.usage_in_bytes")
		mem = parseMem(out)
		out, _, err := g.docker.Run(c, n.id, "ps", "-eo", "pid=,ppid=,comm=,args=")
		if n.spec.Privileged { // o nó k3s: só memória e se está de pé
			err = fmt.Errorf("k3s")
		}
		if err == nil {
			procs = parsePs(out)
		}
		if !n.spec.Privileged {
			if _, ok := g.docker.(*Proot); ok { // o ss do celular, só nas portas das fases
				out, _, err = g.docker.Run(c, n.id, "env", "SS_PORTAS="+portasDoCelular, "ss", "-Hltnp")
				out = portasDaMaquina(out, n.spec.IP)
			} else {
				out, _, err = g.docker.Run(c, n.id, "ss", "-Hltnp")
			}
		}
		if err == nil {
			listen = parseSs(out)
			sockets = parseSockets(out)
		}
	}
	n.mu.Lock()
	old := n.st
	n.st.Up, n.st.Procs, n.st.Listen, n.st.Sockets, n.st.MemMB = up, procs, listen, sockets, mem
	n.mu.Unlock()
	if n.ssh && temSessaoSSH(procs) {
		g.sshEntrou(n.spec.Name)
	}

	changed := old.MemMB/4 != mem/4 || old.Up != up || len(old.Procs) != len(procs) || fmt.Sprint(old.Listen) != fmt.Sprint(listen) || fmt.Sprint(old.Sockets) != fmt.Sprint(sockets)
	// diferenças viram eventos
	was := map[int]bool{}
	for _, p := range old.Listen {
		was[p] = true
	}
	now := map[int]bool{}
	for _, p := range listen {
		now[p] = true
		if !was[p] {
			g.emit(Event{Kind: "listen", Node: n.spec.Name, Port: p, OK: true, Text: fmt.Sprintf("%s: :%d em LISTEN", n.spec.Name, p)})
		}
	}
	for _, p := range old.Listen {
		if !now[p] {
			g.emit(Event{Kind: "unlisten", Node: n.spec.Name, Port: p, Text: fmt.Sprintf("%s: :%d fechou", n.spec.Name, p)})
		}
	}
	if old.Procs != nil {
		oldP := map[int]bool{}
		for _, p := range old.Procs {
			oldP[p.PID] = true
		}
		newP := map[int]bool{}
		for _, p := range procs {
			newP[p.PID] = true
			if !oldP[p.PID] {
				g.emit(Event{Kind: "proc", Node: n.spec.Name, OK: true, Text: fmt.Sprintf("%s: processo %s (pid %d) iniciou", n.spec.Name, p.Name, p.PID)})
			}
		}
		for _, p := range old.Procs {
			if !newP[p.PID] {
				g.emit(Event{Kind: "exit", Node: n.spec.Name, Text: fmt.Sprintf("%s: processo %s (pid %d) terminou", n.spec.Name, p.Name, p.PID)})
			}
		}
	}
	if changed {
		g.changed()
	}
}

func parsePs(out string) []Proc {
	var ps []Proc
	for _, l := range strings.Split(out, "\n") {
		f := strings.Fields(l)
		if len(f) < 3 {
			continue
		}
		pid, _ := strconv.Atoi(f[0])
		ppid, _ := strconv.Atoi(f[1])
		comm := f[2]
		args := strings.Join(f[3:], " ")
		if pid == 1 || (ppid == 1 && args == "sleep infinity") {
			continue // o init e o processo que só mantém a máquina ligada
		}
		if ppid == 0 && probeComms[comm] {
			continue // as sondas da engine
		}
		ps = append(ps, Proc{PID: pid, PPID: ppid, Name: comm, Args: args})
	}
	sort.Slice(ps, func(i, j int) bool { return ps[i].PID < ps[j].PID })
	return ps
}

func parseMem(out string) int {
	for _, l := range strings.Split(out, "\n") {
		if b, err := strconv.ParseInt(strings.TrimSpace(l), 10, 64); err == nil {
			return int(b >> 20)
		}
	}
	return 0
}

var ssUser = regexp.MustCompile(`users:\(\("([^"]+)",pid=(\d+)`)

// parseSockets lê `ss -Hltnp`: porta e o primeiro processo dono.
func parseSockets(out string) []Socket {
	var socks []Socket
	seen := map[int]bool{}
	for _, l := range strings.Split(out, "\n") {
		f := strings.Fields(l)
		if len(f) < 4 || strings.HasPrefix(f[3], "127.0.0.11:") {
			continue
		}
		i := strings.LastIndex(f[3], ":")
		p, err := strconv.Atoi(f[3][i+1:])
		if err != nil || seen[p] {
			continue
		}
		seen[p] = true
		s := Socket{Port: p}
		if m := ssUser.FindStringSubmatch(l); m != nil {
			s.Proc = m[1]
			s.PID, _ = strconv.Atoi(m[2])
		}
		socks = append(socks, s)
	}
	sort.Slice(socks, func(a, b int) bool { return socks[a].Port < socks[b].Port })
	return socks
}

func parseSs(out string) []int {
	seen := map[int]bool{}
	var ports []int
	for _, l := range strings.Split(out, "\n") {
		f := strings.Fields(l)
		if len(f) < 4 {
			continue
		}
		local := f[3]
		if strings.HasPrefix(local, "127.0.0.11:") {
			continue // o DNS embutido do Docker, não é do jogador
		}
		i := strings.LastIndex(local, ":")
		if i < 0 {
			continue
		}
		p, err := strconv.Atoi(local[i+1:])
		if err != nil || seen[p] {
			continue
		}
		seen[p] = true
		ports = append(ports, p)
	}
	sort.Ints(ports)
	return ports
}

// ---------- pacotes: tcpdump de verdade dentro de cada nó ----------

var tcpdumpLine = regexp.MustCompile(`IP (\d+\.\d+\.\d+\.\d+)\.(\d+) > (\d+\.\d+\.\d+\.\d+)\.(\d+): Flags \[([^\]]+)\]`)

func (g *Game) packetLoop(ctx context.Context, n *node) {
	for ctx.Err() == nil {
		pending := map[string]bool{}
		_ = g.docker.Stream(ctx, n.id, func(l string) { g.onPacket(n, pending, l) },
			"tcpdump", "-l", "-n", "-p", "-i", "eth0", "tcp[tcpflags] & (tcp-syn|tcp-rst) != 0")
		select {
		case <-ctx.Done():
		case <-time.After(2 * time.Second):
		}
	}
}

// onPacket reconhece o aperto de mão: SYN que chega a este nó, seguido de
// SYN-ACK (aceita) ou RST (recusada: ninguém ouvindo).
func (g *Game) onPacket(n *node, pending map[string]bool, l string) {
	m := tcpdumpLine.FindStringSubmatch(l)
	if m == nil {
		return
	}
	src, sport, dst, dport, flags := m[1], m[2], m[3], m[4], m[5]
	sp, _ := strconv.Atoi(sport)
	dp, _ := strconv.Atoi(dport)
	me := n.spec.IP
	if dst == me && flags == "S" {
		if sp >= judgePortLo && sp <= judgePortHi {
			return
		}
		pending[src+":"+sport+">"+dport] = true
		return
	}
	if src != me {
		return
	}
	key := dst + ":" + dport + ">" + sport
	if !pending[key] {
		return
	}
	delete(pending, key)
	from := g.nameOf(dst)
	switch {
	case strings.HasPrefix(flags, "S."):
		g.emit(Event{Kind: "conn", Node: n.spec.Name, From: from, Port: sp, OK: true,
			Text: fmt.Sprintf("%s → %s:%d  conexão aceita", from, n.spec.Name, sp)})
	case strings.Contains(flags, "R"):
		g.emit(Event{Kind: "conn", Node: n.spec.Name, From: from, Port: sp, OK: false,
			Text: fmt.Sprintf("%s → %s:%d  recusada: ninguém em LISTEN", from, n.spec.Name, sp)})
	}
	_ = dp
}

// historyLoop transforma cada comando novo do bash em um evento "cmd". É assim
// que o mentor sabe que você digitou `sudo` sendo root.
func (g *Game) historyLoop(ctx context.Context, n *node) {
	t := time.NewTicker(1200 * time.Millisecond)
	defer t.Stop()
	seen := -1
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
		out, err := g.lerHistorico(ctx, n)
		if err != nil {
			continue
		}
		lines := newCommands(out, &seen)
		var codigos []int
		if len(lines) > 0 {
			sa, _, _ := g.docker.Run(ctx, n.id, "cat", saidasArquivo)
			codigos = codigosDe(sa, len(lines))
		}
		for i, l := range lines {
			c := codigos[i]
			g.emit(Event{Kind: "cmd", Node: n.spec.Name, OK: c <= 0, Code: c, Text: l})
			g.gastarTempo(n.spec.Name, l)
			g.collect(n.spec.Name, l)
			if reKubeConfig.MatchString(l) {
				g.lerContexto(ctx, n)
			}
			g.quaseLa(ctx, n, l)
		}
	}
}

// newCommands devolve as linhas novas desde a última leitura (no máximo 5 por
// vez, para não inundar). Na primeira leitura só marca onde está.
func newCommands(history string, seen *int) []string {
	var lines []string
	for _, l := range strings.Split(history, "\n") {
		if l = strings.TrimSpace(l); l != "" && !strings.HasPrefix(l, "#") {
			lines = append(lines, l)
		}
	}
	if *seen < 0 || len(lines) < *seen {
		*seen = len(lines)
		return nil
	}
	fresh := lines[*seen:]
	*seen = len(lines)
	if len(fresh) > 5 {
		fresh = fresh[len(fresh)-5:]
	}
	return fresh
}
