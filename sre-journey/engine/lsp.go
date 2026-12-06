package main

// A ponte do editor com o servidor de linguagem (LSP). O gopls roda DENTRO
// da máquina da fase, onde o código está, e fala LSP pela entrada e saída
// padrão, com cabeçalho Content-Length. O editor fala JSON por WebSocket, uma
// mensagem por quadro. Esta ponte só troca o envelope: nada do conteúdo muda.

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/textproto"
	"strconv"
	"strings"
	"sync"

	"github.com/gorilla/websocket"
)

// servidores de linguagem que a imagem das máquinas traz, por linguagem
var servidoresLSP = map[string][]string{"go": {"gopls", "serve"}}

// enquadrarLSP põe o cabeçalho que o LSP pede antes do JSON.
func enquadrarLSP(corpo []byte) []byte {
	return append([]byte(fmt.Sprintf("Content-Length: %d\r\n\r\n", len(corpo))), corpo...)
}

// lerMensagemLSP lê uma mensagem enquadrada e devolve só o JSON.
func lerMensagemLSP(r *bufio.Reader) ([]byte, error) {
	h, err := textproto.NewReader(r).ReadMIMEHeader()
	if err != nil {
		return nil, err
	}
	n, err := strconv.Atoi(strings.TrimSpace(h.Get("Content-Length")))
	if err != nil || n < 0 || n > 64<<20 {
		return nil, fmt.Errorf("lsp: Content-Length inválido %q", h.Get("Content-Length"))
	}
	corpo := make([]byte, n)
	_, err = io.ReadFull(r, corpo)
	return corpo, err
}

func (s *Server) lsp(w http.ResponseWriter, r *http.Request) {
	n := s.g.node(r.URL.Query().Get("node"))
	cmd := servidoresLSP[r.URL.Query().Get("lang")]
	if n == nil || cmd == nil {
		http.Error(w, "máquina ou linguagem sem servidor de linguagem", http.StatusNotFound)
		return
	}
	c, err := s.upg.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer c.Close()
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	fecha := func(motivo string) {
		_ = c.WriteMessage(websocket.CloseMessage, websocket.FormatCloseMessage(websocket.CloseInternalServerErr, motivo))
	}
	ex, err := s.g.docker.ExecCreate(ctx, n.id, ExecOpts{Cmd: cmd, Stdin: true, Dir: "/root"})
	if err != nil {
		fecha("não deu para abrir o " + cmd[0] + ": " + err.Error())
		return
	}
	conn, br, err := s.g.docker.ExecAttach(ctx, ex, false)
	if err != nil {
		fecha("não deu para abrir o " + cmd[0] + ": " + err.Error())
		return
	}
	defer conn.Close() // fecha a entrada do gopls: ele termina sozinho

	// sem TTY, a saída vem multiplexada (stdout/stderr): separa e lê o stdout
	pr, pw := io.Pipe()
	go func() { pw.CloseWithError(demux(br, pw, io.Discard)) }()
	var wmu sync.Mutex
	go func() {
		defer cancel()
		saida := bufio.NewReader(pr)
		for {
			msg, err := lerMensagemLSP(saida)
			if err != nil {
				wmu.Lock()
				fecha(cmd[0] + " terminou")
				wmu.Unlock()
				c.Close()
				return
			}
			wmu.Lock()
			werr := c.WriteMessage(websocket.TextMessage, msg)
			wmu.Unlock()
			if werr != nil {
				return
			}
		}
	}()
	for {
		_, data, err := c.ReadMessage()
		if err != nil {
			return
		}
		if _, err := conn.Write(enquadrarLSP(data)); err != nil {
			return
		}
	}
}
