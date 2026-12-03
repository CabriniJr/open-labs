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
	Name string `json:"name"`
	Args string `json:"args"`
}

type NodeState struct {
	Name   string `json:"name"`
	IP     string `json:"ip"`
	Up     bool   `json:"up"`
	Procs  []Proc `json:"procs"`
	Listen []int  `json:"listen"`
	MemMB  int    `json:"memMB"`    // uso real, lido do cgroup do container
	MemMax int    `json:"memMaxMB"` // limite da fase
}

// Event é algo que aconteceu de fato: uma conexão TCP vista pelo tcpdump,
// uma porta que abriu, um processo que nasceu.
type Event struct {
	Kind string `json:"kind"` // conn | listen | unlisten | proc | exit | objective | level | info | cmd | coletavel
	Node string `json:"node,omitempty"`
	From string `json:"from,omitempty"` // nome do nó ou "navegador"
	Port int    `json:"port,omitempty"`
	OK   bool   `json:"ok"`
	Text string `json:"text"`
	T    int64  `json:"t"`
}

// Portas de origem reservadas ao juiz: o tráfego dele não vira partícula.
const judgePortLo, judgePortHi = 39990, 39999

// Processos que as próprias sondas criam (exec com PPID 0) e que não são do jogador.
var probeComms = map[string]bool{"ps": true, "ss": true, "tcpdump": true, "curl": true, "cat": true, "ls": true, "find": true, "stat": true}

type node struct {
	spec NodeSpec
	id   string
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
	mem := 0
	if up {
		// cgroup v2 ou v1: o que existir. O uso inclui o cache de páginas.
		out, _, _ := g.docker.Run(c, n.id, "cat", "/sys/fs/cgroup/memory.current", "/sys/fs/cgroup/memory/memory.usage_in_bytes")
		mem = parseMem(out)
		out, _, err := g.docker.Run(c, n.id, "ps", "-eo", "pid=,ppid=,comm=,args=")
		if err == nil {
			procs = parsePs(out)
		}
		out, _, err = g.docker.Run(c, n.id, "ss", "-Hltn")
		if err == nil {
			listen = parseSs(out)
		}
	}
	n.mu.Lock()
	old := n.st
	n.st.Up, n.st.Procs, n.st.Listen, n.st.MemMB = up, procs, listen, mem
	n.mu.Unlock()

	changed := old.MemMB/4 != mem/4 || old.Up != up || len(old.Procs) != len(procs) || fmt.Sprint(old.Listen) != fmt.Sprint(listen)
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
		ps = append(ps, Proc{PID: pid, Name: comm, Args: args})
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
		out, code, err := g.docker.Run(ctx, n.id, "cat", "/root/.bash_history")
		if err != nil {
			continue
		}
		if code != 0 { // ainda não existe: histórico vazio, não a mensagem de erro
			out = ""
		}
		lines := newCommands(out, &seen)
		for _, l := range lines {
			g.emit(Event{Kind: "cmd", Node: n.spec.Name, OK: true, Text: l})
			g.collect(n.spec.Name, l)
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
