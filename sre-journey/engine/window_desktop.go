//go:build desktop

package main

import (
	"os"
	"runtime"

	webview "github.com/webview/webview_go"
)

// A janela nativa (WebKitGTK no Linux) precisa da thread principal do processo.
func init() {
	runtime.LockOSThread()
	// O renderizador DMA-BUF do WebKitGTK fica ligado: sem ele, cada quadro é
	// copiado pela CPU e a janela cai para 6–30 qps (medido com -diag numa Intel
	// Iris Xe no Wayland; com ele, 80–100). Se o 3D piscar numa GPU:
	// WEBKIT_DISABLE_DMABUF_RENDERER=1 (estável, mas lento) ou GDK_BACKEND=x11.
	// O teto de 60 qps do WebKit sai em soltarQuadros (window_webkit.go).
	_ = os.Getenv
}

const hasWindow = true

// openWindow abre o jogo numa janela própria do sistema e só volta quando o
// jogador fecha a janela. Não é navegador: sem barra de endereço nem abas.
func openWindow(url string, debug bool) {
	w := webview.New(debug)
	defer w.Destroy()
	w.SetTitle("SRE Journey")
	w.SetSize(1366, 820, webview.HintNone)
	w.SetSize(960, 600, webview.HintMin)
	maximizar(w.Window())
	soltarQuadros(w.Window())
	w.Navigate(url)
	w.Run()
}
