package main

// Onde as máquinas do jogo rodam. No PC, containers do Docker (docker.go); no
// celular, um Ubuntu em proot por máquina, com o agente dentro (proot.go e
// agente.go). O resto do engine (juiz, terminal, fases) só conhece esta
// interface: o que o juiz confere não muda com o lugar onde a máquina roda.

import (
	"bufio"
	"context"
	"io"
	"net"
)

type Maquinas interface {
	CreateNode(ctx context.Context, s NodeSpec) (string, error)
	Running(ctx context.Context, id string) bool
	RemoveLabeled(ctx context.Context) error
	RemoveNamed(ctx context.Context, name string) error
	IPDe(ctx context.Context, id string) string

	Run(ctx context.Context, id string, cmd ...string) (string, int, error)
	RunStdin(ctx context.Context, id string, stdin io.Reader, cmd ...string) (string, int, error)
	Stream(ctx context.Context, id string, line func(string), cmd ...string) error
	PutFile(ctx context.Context, id, dir, name string, data []byte) error
	ExecCreate(ctx context.Context, id string, o ExecOpts) (string, error)
	ExecAttach(ctx context.Context, execID string, tty bool) (net.Conn, *bufio.Reader, error)
	ExecResize(ctx context.Context, execID string, cols, rows int) error

	// só o Docker tem: imagens, rede, volumes, o k3s e o prod
	RunOnce(ctx context.Context, s NodeSpec) (string, int, error)
	ImageExists(ctx context.Context, ref string) (bool, error)
	ImagePull(ctx context.Context, ref string) error
	ImageSave(ctx context.Context, refs ...string) (io.ReadCloser, error)
	ImageBuild(ctx context.Context, ref string, linha func(string)) error
	EnsureNetwork(ctx context.Context, name, subnet, gateway string) error
	RemoveVolume(ctx context.Context, name string) error
	EstadoDe(ctx context.Context, nome string) (id string, existe, rodando bool, err error)
	Ligar(ctx context.Context, id string) error
	Desligar(ctx context.Context, id string) error
}

var _ Maquinas = (*Docker)(nil)
