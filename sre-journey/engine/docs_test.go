package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDocsSoDaLista(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	hosts := hostsDosLivros(ls)
	for _, h := range []string{"go.dev", "www.nano-editor.org"} {
		if !hosts[h] {
			t.Errorf("%s é citado nos Livros e não entrou na lista", h)
		}
	}
	d := &docsProxy{hosts: hosts}
	casos := map[string]bool{
		"https://go.dev/doc/":          true,
		"http://go.dev/doc/":           false, // só https
		"https://evil.example/":        false,
		"https://go.dev.evil.example/": false,
		"https://127.0.0.1/":           false,
		"https://user:senha@go.dev/":   false,
		"file:///etc/passwd":           false,
		"https://go.dev:8443/doc/":     false, // porta fora do padrão
	}
	for u, quer := range casos {
		if _, ok := d.permitida(u); ok != quer {
			t.Errorf("permitida(%q) = %v, quer %v", u, ok, quer)
		}
	}
}

func TestDocsReescreveSemScript(t *testing.T) {
	d := &docsProxy{hosts: map[string]bool{"go.dev": true}}
	html := `<html><head><title>x</title><script>alert(1)</script></head><body>` +
		`<a href="/pkg/net/http/">http</a> <a href='https://go.dev/doc/'>doc</a> <a href="https://fora.example/x">fora</a> <a href="#topo">topo</a>` +
		`<img src="/img/gopher.png"></body></html>`
	out := d.reescrever([]byte(html), "https://go.dev/doc/tutorial/", "http://docs.localhost:7777")
	s := string(out)
	for _, quer := range []string{
		`<base href="https://go.dev/doc/tutorial/">`,
		`href="http://docs.localhost:7777/docs?url=https%3A%2F%2Fgo.dev%2Fpkg%2Fnet%2Fhttp%2F"`,
		`href="http://docs.localhost:7777/docs?url=https%3A%2F%2Fgo.dev%2Fdoc%2F"`,
		`href="https://fora.example/x" target="_blank"`,
		`href="#topo"`,
		`src="/img/gopher.png"`, // a imagem vem do site, pelo <base>
	} {
		if !strings.Contains(s, quer) {
			t.Errorf("faltou %s em\n%s", quer, s)
		}
	}
	if strings.Contains(s, "alert(1)") {
		t.Error("script passou pelo proxy")
	}
}

func TestDocsCabecalhos(t *testing.T) {
	site := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Content-Security-Policy", "frame-ancestors 'none'")
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write([]byte(`<html><head></head><body><a href="/b">b</a></body></html>`))
	}))
	defer site.Close()
	host := strings.TrimPrefix(site.URL, "https://")
	d := &docsProxy{hosts: map[string]bool{host: true}, client: site.Client(), portaLivre: true}
	rec := httptest.NewRecorder()
	d.ServeHTTP(rec, httptest.NewRequest("GET", "/docs?url="+site.URL+"/a", nil))
	if rec.Code != 200 {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	if rec.Header().Get("X-Frame-Options") != "" {
		t.Error("X-Frame-Options do site passou")
	}
	csp := rec.Header().Get("Content-Security-Policy")
	if !strings.Contains(csp, "sandbox") || !strings.Contains(csp, "script-src 'none'") {
		t.Errorf("CSP do proxy: %q", csp)
	}
	rec = httptest.NewRecorder()
	d.ServeHTTP(rec, httptest.NewRequest("GET", "/docs?url=https://fora.example/", nil))
	if rec.Code != http.StatusForbidden {
		t.Errorf("site fora da lista: status %d", rec.Code)
	}
}
