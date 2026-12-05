package main

// O navegador do jogo abre a documentação oficial que os Livros citam, para o
// jogador fixar a página ao lado do terminal sem sair do jogo. Quase todo site
// de documentação proíbe ser aberto dentro de outra página (X-Frame-Options,
// frame-ancestors), então a engine busca a página e entrega sem esses
// cabeçalhos. Só da lista: os sites https que os Livros citam, nada além.
//
// A página vem num subdomínio próprio (docs.localhost), com outra origem que
// a do jogo, e com CSP sandbox sem scripts: um site de terceiro não roda código
// nem conversa com a API do jogo. As imagens e o CSS vêm direto do site, pelo
// <base>; os links para a lista voltam pelo proxy, o resto abre fora.

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

type docsProxy struct {
	hosts  map[string]bool
	client *http.Client
	// só nos testes: o servidor de teste roda numa porta qualquer
	portaLivre bool
}

// hostsDosLivros: os sites citados nos apêndices dos Livros.
func hostsDosLivros(levels []*Level) map[string]bool {
	h := map[string]bool{}
	for _, l := range levels {
		for _, p := range l.Manual {
			for _, k := range p.Links {
				if u, err := url.Parse(k.URL); err == nil && u.Scheme == "https" {
					h[strings.ToLower(u.Hostname())] = true
				}
			}
		}
	}
	return h
}

func newDocsProxy(levels []*Level) *docsProxy {
	d := &docsProxy{hosts: hostsDosLivros(levels)}
	d.client = &http.Client{Timeout: 20 * time.Second, CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) > 5 {
			return errors.New("redirecionamentos demais")
		}
		if _, ok := d.permitida(r.URL.String()); !ok {
			return fmt.Errorf("redirecionou para fora da lista: %s", r.URL.Host)
		}
		return nil
	}}
	return d
}

// permitida: só https, sem usuário na URL, porta padrão e host da lista.
func (d *docsProxy) permitida(raw string) (*url.URL, bool) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Host == "" {
		return nil, false
	}
	if p := u.Port(); p != "" && p != "443" && !d.portaLivre {
		return nil, false
	}
	host := strings.ToLower(u.Hostname())
	if d.portaLivre && u.Port() != "" {
		host = strings.ToLower(u.Host)
	}
	if !d.hosts[host] {
		return nil, false
	}
	u.Fragment = ""
	return u, true
}

const docsMax = 8 << 20

func (d *docsProxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/docs" {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodGet {
		http.Error(w, "só GET", http.StatusMethodNotAllowed)
		return
	}
	alvo, ok := d.permitida(r.URL.Query().Get("url"))
	if !ok {
		http.Error(w, "Esse site não está na lista da documentação dos Livros. Abra no seu navegador.", http.StatusForbidden)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 25*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, alvo.String(), nil)
	req.Header.Set("User-Agent", "Mozilla/5.0 (SRE Journey; leitor de documentacao)")
	req.Header.Set("Accept", "text/html,*/*;q=0.8")
	req.Header.Set("Accept-Language", "pt-BR,pt;q=0.9,en;q=0.8")
	resp, err := d.client.Do(req)
	if err != nil {
		http.Error(w, "Não deu para buscar a página: "+err.Error(), http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()
	corpo, err := io.ReadAll(io.LimitReader(resp.Body, docsMax))
	if err != nil {
		http.Error(w, "A página veio pela metade: "+err.Error(), http.StatusBadGateway)
		return
	}
	ct := resp.Header.Get("Content-Type")
	h := w.Header()
	h.Set("Content-Security-Policy", "sandbox allow-popups allow-popups-to-escape-sandbox; script-src 'none'; object-src 'none'; base-uri https:")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Cache-Control", "private, max-age=600")
	if strings.HasPrefix(ct, "text/html") {
		final := resp.Request.URL.String() // depois dos redirecionamentos
		// o link do proxy é absoluto: com o <base> do site, um relativo iria para o site
		corpo = d.reescrever(corpo, final, "http://"+r.Host)
		h.Set("Content-Type", "text/html; charset=utf-8")
	} else {
		h.Set("Content-Type", ct)
	}
	w.WriteHeader(resp.StatusCode)
	w.Write(corpo)
}

var (
	reHead   = regexp.MustCompile(`(?i)<head[^>]*>`)
	reScript = regexp.MustCompile(`(?is)<script\b.*?</script\s*>`)
	reBase   = regexp.MustCompile(`(?i)<base\b[^>]*>`)
	reAncora = regexp.MustCompile(`(?i)(<a\b[^>]*?\bhref\s*=\s*)("([^"]*)"|'([^']*)')`)
)

// reescrever: tira os scripts, põe o <base> do site e passa pelo proxy os
// links que continuam na lista (os outros abrem fora, em aba nova).
func (d *docsProxy) reescrever(html []byte, pagina, proxy string) []byte {
	base, _ := url.Parse(pagina)
	html = reScript.ReplaceAll(html, nil)
	html = reBase.ReplaceAll(html, nil)
	html = reAncora.ReplaceAllFunc(html, func(m []byte) []byte {
		g := reAncora.FindSubmatch(m)
		href := string(g[3])
		if g[3] == nil {
			href = string(g[4])
		}
		if strings.HasPrefix(href, "#") || href == "" {
			return []byte(string(g[1]) + `"` + href + `"`)
		}
		ref, err := url.Parse(strings.TrimSpace(href))
		if err != nil || base == nil {
			return m
		}
		abs := base.ResolveReference(ref)
		if _, ok := d.permitida(abs.String()); ok {
			return []byte(string(g[1]) + `"` + proxy + `/docs?url=` + url.QueryEscape(abs.String()) + `"`)
		}
		return []byte(string(g[1]) + `"` + abs.String() + `" target="_blank"`)
	})
	tag := []byte(`<base href="` + strings.ReplaceAll(pagina, `"`, "%22") + `">`)
	if loc := reHead.FindIndex(html); loc != nil {
		return bytes.Join([][]byte{html[:loc[1]], tag, html[loc[1]:]}, nil)
	}
	return append(tag, html...)
}
