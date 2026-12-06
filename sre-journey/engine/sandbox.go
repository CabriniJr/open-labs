package main

// A sandbox: uma máquina livre, sem objetivo, relógio ou estrela, para mexer à
// vontade. A mesma imagem das fases (Go, gopls, nano), na rede padrão do
// Docker (tem internet) e fora da rede das fases. O /root mora num volume por
// usuário, então o que a pessoa escreveu continua lá na próxima vez; "zerar"
// apaga o volume.
//
// Ela não leva o rótulo sre-journey: o começo de cada fase remove tudo o que
// tem esse rótulo, e a sandbox fica ligada enquanto você joga.

import (
	"context"
	"fmt"
	"regexp"
	"time"
)

const sandboxNome = "sandbox"

var naoNome = regexp.MustCompile(`[^a-z0-9_.-]+`)

// volumeDaSandbox: um por usuário (o save solto usa "padrao").
func volumeDaSandbox(usuario string) string {
	u := naoNome.ReplaceAllString(usuario, "-")
	if u == "" || u == "-" {
		u = "padrao"
	}
	return "sj-sandbox-" + u
}

func (g *Game) sandboxSpec() NodeSpec {
	g.mu.Lock()
	vol := volumeDaSandbox(g.usuario)
	g.mu.Unlock()
	return NodeSpec{Name: sandboxNome, Image: g.image, Network: "bridge", MemMB: 1024, CPUs: 2,
		Binds:  []string{vol + ":/root", cacheVolume + ":" + cacheDir},
		Labels: map[string]string{"sre-journey-sandbox": "1"}}
}

// LigarSandbox sobe a sandbox (ou devolve a que já está de pé).
func (g *Game) LigarSandbox(ctx context.Context) error {
	if n := g.node(sandboxNome); n != nil && g.docker.Running(ctx, n.id) {
		return nil
	}
	c, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()
	if ok, _ := g.docker.ImageExists(c, g.image); !ok {
		return fmt.Errorf("a imagem %s ainda não existe: abra uma fase primeiro (ela monta a imagem)", g.image)
	}
	// sobra de uma engine anterior: recria (o /root está no volume, nada se perde)
	if err := g.docker.RemoveNamed(c, sandboxNome); err != nil {
		return err
	}
	spec := g.sandboxSpec()
	id, err := g.docker.CreateNode(c, spec)
	if err != nil {
		return fmt.Errorf("subindo a sandbox: %w", err)
	}
	// o IP que o Docker deu (o navegador do jogo usa: sandbox-8080.localhost)
	spec.IP = g.docker.IPDe(c, id)
	g.mu.Lock()
	g.sandbox = &node{spec: spec, id: id, st: NodeState{Name: sandboxNome, IP: spec.IP, MemMax: spec.MemMB}}
	g.mu.Unlock()
	return nil
}

// DesligarSandbox remove o container (o volume fica).
func (g *Game) DesligarSandbox(ctx context.Context) error {
	g.mu.Lock()
	g.sandbox = nil
	g.mu.Unlock()
	return g.docker.RemoveNamed(ctx, sandboxNome)
}

// ZerarSandbox apaga o /root da pessoa e sobe uma sandbox nova.
func (g *Game) ZerarSandbox(ctx context.Context) error {
	if err := g.DesligarSandbox(ctx); err != nil {
		return err
	}
	g.mu.Lock()
	vol := volumeDaSandbox(g.usuario)
	g.mu.Unlock()
	if err := g.docker.RemoveVolume(ctx, vol); err != nil {
		return fmt.Errorf("apagando o volume da sandbox: %w", err)
	}
	return g.LigarSandbox(ctx)
}
