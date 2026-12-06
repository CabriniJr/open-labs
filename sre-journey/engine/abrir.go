package main

import (
	"encoding/json"
	"net/http"
	"net/url"
	"os/exec"
	"runtime"
)

// linkSeguro: só https com host, nada de file://, javascript: ou caminho local.
func linkSeguro(s string) bool {
	u, err := url.Parse(s)
	return err == nil && u.Scheme == "https" && u.Host != "" && u.User == nil
}

// abrirNoNavegador abre um link da doc oficial no navegador do sistema: a
// janela do jogo é uma webview e não abre aba nova.
func abrirNoNavegador(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST", http.StatusMethodNotAllowed)
		return
	}
	var in struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil || !linkSeguro(in.URL) {
		http.Error(w, "só link https", http.StatusBadRequest)
		return
	}
	cmd := "xdg-open"
	switch runtime.GOOS {
	case "darwin":
		cmd = "open"
	case "windows":
		cmd = "explorer"
	}
	if err := exec.Command(cmd, in.URL).Start(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
