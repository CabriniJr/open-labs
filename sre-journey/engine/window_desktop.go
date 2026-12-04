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
	// O renderizador DMA-BUF do WebKitGTK cintila com WebGL em várias GPUs
	// (Intel Iris Xe no Wayland, por exemplo): o viewport 3D pisca. Desligado por
	// padrão; quem quiser testar com ele: WEBKIT_DISABLE_DMABUF_RENDERER=0.
	if _, ok := os.LookupEnv("WEBKIT_DISABLE_DMABUF_RENDERER"); !ok {
		os.Setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "1")
	}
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
	w.Navigate(url)
	w.Run()
}
