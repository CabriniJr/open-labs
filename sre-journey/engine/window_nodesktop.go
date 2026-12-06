//go:build !desktop

package main

// Sem a tag desktop a engine é um binário estático sem CGO: abre a UI no
// navegador. Para a janela nativa: make desktop.
const hasWindow = false

func openWindow(string, bool) {}
