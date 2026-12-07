package main

import (
	"reflect"
	"testing"
)

func TestParsePsEscondeInitESondas(t *testing.T) {
	out := `    1     0 docker-init     /sbin/docker-init -- sleep infinity
    7     1 sleep           sleep infinity
   20     0 bash            bash
  183    20 python3         python3 -m http.server 8080
  200     0 ps              ps -eo pid=,ppid=,comm=,args=
  201     0 tcpdump         tcpdump -l -n -p -i eth0
  202    20 sleep           sleep 30
`
	got := parsePs(out)
	want := []Proc{{20, 0, "bash", "bash"}, {183, 20, "python3", "python3 -m http.server 8080"}, {202, 20, "sleep", "sleep 30"}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("parsePs = %+v, quero %+v", got, want)
	}
}

func TestParseMemV1eV2(t *testing.T) {
	if got := parseMem("cat: /sys/fs/cgroup/memory.current: No such file or directory\n41943040\n"); got != 40 {
		t.Fatalf("parseMem = %d, quero 40", got)
	}
}

func TestParseSsIgnoraDNSDoDocker(t *testing.T) {
	out := `LISTEN 0      5            0.0.0.0:8080      0.0.0.0:*
LISTEN 0      4096      127.0.0.11:43249     0.0.0.0:*
LISTEN 0      128             [::]:22           [::]:*
LISTEN 0      128          0.0.0.0:22        0.0.0.0:*
`
	if got := parseSs(out); !reflect.DeepEqual(got, []int{22, 8080}) {
		t.Fatalf("parseSs = %v", got)
	}
}

func TestOnPacketReconheceAceitaERecusada(t *testing.T) {
	g := &Game{nodes: map[string]*node{}}
	g.hub = &Hub{g: g, clients: map[chan []byte]bool{}, dirty: make(chan struct{}, 1)}
	ch := g.hub.add()
	n := &node{spec: NodeSpec{Name: "node-1", IP: "10.77.0.11"}}
	g.nodes["node-1"] = n
	g.nodes["node-2"] = &node{spec: NodeSpec{Name: "node-2", IP: "10.77.0.12"}}
	pending := map[string]bool{}
	lines := []string{
		"IP 10.77.0.12.51000 > 10.77.0.11.8080: Flags [S], seq 1, win 64240",
		"IP 10.77.0.11.8080 > 10.77.0.12.51000: Flags [S.], seq 2, ack 2",
		"IP 10.77.0.12.51002 > 10.77.0.11.9999: Flags [S], seq 1",
		"IP 10.77.0.11.9999 > 10.77.0.12.51002: Flags [R.], seq 0, ack 2",
		"IP 10.77.0.12.39991 > 10.77.0.11.8080: Flags [S], seq 1", // o juiz: ignorado
		"IP 10.77.0.11.8080 > 10.77.0.12.39991: Flags [S.], seq 2",
	}
	for _, l := range lines {
		g.onPacket(n, pending, l)
	}
	var got []string
	for len(ch) > 0 {
		got = append(got, string(<-ch))
	}
	if len(got) != 2 {
		t.Fatalf("quero 2 eventos (aceita e recusada), veio %d: %v", len(got), got)
	}
}

func TestNewCommands(t *testing.T) {
	seen := -1
	if got := newCommands("ls\n", &seen); got != nil {
		t.Fatalf("primeira leitura só marca: %v", got)
	}
	got := newCommands("ls\nsudo ls\n#123\n  pwd \n", &seen)
	if len(got) != 2 || got[0] != "sudo ls" || got[1] != "pwd" {
		t.Fatalf("esperava [sudo ls pwd], veio %v", got)
	}
	if got := newCommands("ls\nsudo ls\npwd\n", &seen); len(got) != 0 {
		t.Fatalf("nada novo: %v", got)
	}
}

func TestReadsFile(t *testing.T) {
	re := readsFile(".caneca-do-tux")
	for cmd, want := range map[string]bool{
		"cat .caneca-do-tux":                true,
		"cat /root/.cofre/.caneca-do-tux":   true,
		"less ~/.cofre/.caneca-do-tux":      true,
		"sudo head -n3 .caneca-do-tux | wc": true,
		"ls -a":                             false,
		"cat .caneca-do-tux2":               false,
		"rm .caneca-do-tux":                 false,
		"echo cat .caneca-do-tux":           false,
	} {
		if got := re.MatchString(cmd); got != want {
			t.Errorf("%q: %v, queria %v", cmd, got, want)
		}
	}
}

func TestParseSockets(t *testing.T) {
	out := `LISTEN 0 5 0.0.0.0:8080 0.0.0.0:* users:(("python3",pid=231,fd=3))
LISTEN 0 4096 127.0.0.11:41231 0.0.0.0:*
LISTEN 0 128 [::]:8080 [::]:* users:(("python3",pid=231,fd=4))
LISTEN 0 128 0.0.0.0:22 0.0.0.0:*`
	want := []Socket{{Port: 22}, {Port: 8080, PID: 231, Proc: "python3"}}
	if got := parseSockets(out); !reflect.DeepEqual(got, want) {
		t.Fatalf("parseSockets = %+v", got)
	}
}

func TestEstadoInicialDizQueEContainer(t *testing.T) {
	ln := LevelNode{Nome: "node-1", IP: "10.77.0.11"}
	st := estadoInicial(ln, NodeSpec{Name: "node-1", Image: "sre-journey/node:0.3", Network: netName, CPUs: 1})
	if st.Container != "sj-node-1" || st.Imagem != "sre-journey/node:0.3" || st.Rede != "sj-net" || st.CPUs != 1 || st.IP != "10.77.0.11" {
		t.Fatalf("estado inicial: %+v", st)
	}
}
