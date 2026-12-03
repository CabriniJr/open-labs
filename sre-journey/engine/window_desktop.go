//go:build desktop

package main

import (
	"runtime"

	webview "github.com/webview/webview_go"
)

// A janela nativa (WebKitGTK no Linux) precisa da thread principal do processo.
func init() { runtime.LockOSThread() }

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
