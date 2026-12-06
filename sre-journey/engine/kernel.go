package main

import (
	"context"
	"fmt"
	"os"
)

// Pod falando com um Service cujo Pod está na mesma bridge (cliente → CoreDNS,
// por exemplo) só funciona se o kernel passar o tráfego da bridge pelo
// iptables: é o módulo br_netfilter. Sem ele, a resposta volta com o IP do Pod
// e não o do Service, o glibc descarta, e todo nome dá "Temporary failure in
// name resolution". Ubuntu e Docker Desktop já trazem o módulo carregado;
// Fedora, Arch e companhia não.
//
// O k3s até tenta carregar sozinho, mas a imagem dele não tem modprobe nem o
// /lib/modules do host. Então uma máquina do jogo, privilegiada e de vida curta,
// faz isso antes do cluster subir. É o mesmo que `sudo modprobe br_netfilter`
// e vale até reiniciar o computador.
const bridgeNF = "/proc/sys/net/bridge/bridge-nf-call-iptables"

func (g *Game) prepararKernel(ctx context.Context) {
	if _, err := os.Stat(bridgeNF); err == nil {
		return
	}
	if _, err := os.Stat("/lib/modules"); err != nil {
		return // docker remoto ou VM: o host de verdade não é este
	}
	saida, code, err := g.docker.RunOnce(ctx, NodeSpec{
		Name: "kernel", Image: g.image, Privileged: true,
		Binds: []string{"/lib/modules:/lib/modules:ro"},
		Cmd:   []string{"modprobe", "br_netfilter"},
	})
	if err == nil && code == 0 {
		g.emit(Event{Kind: "info", Text: "kernel: carreguei o br_netfilter (o DNS do cluster precisa dele)"})
		return
	}
	if err == nil {
		err = fmt.Errorf("modprobe saiu com %d: %s", code, saida)
	}
	g.emit(Event{Kind: "info", Text: "kernel: não consegui carregar o br_netfilter (" + err.Error() + "). Rode `sudo modprobe br_netfilter` ou o DNS do cluster vai falhar."})
}
