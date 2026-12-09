package main

// Baixa uma imagem de um registry OCI (Docker Hub por padrão) para o cache
// do modo celular: token anônimo, índice multi-arch → a arquitetura pedida,
// camadas aplicadas em ordem. Baixa numa pasta temporária e só renomeia no
// fim: imagem pela metade nunca aparece no cache.

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
)

const aceitaManifesto = "application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json"

type clienteRegistry struct {
	http  *http.Client
	base  string // "https://registry-1.docker.io"
	repo  string
	token string
}

var reDesafio = regexp.MustCompile(`(\w+)="([^"]*)"`)

// get faz o pedido; num 401 pega o token anônimo que o desafio indica e repete.
func (c *clienteRegistry) get(ctx context.Context, caminho, aceita string) (*http.Response, error) {
	for tentativa := 0; tentativa < 2; tentativa++ {
		req, _ := http.NewRequestWithContext(ctx, "GET", c.base+caminho, nil)
		if aceita != "" {
			req.Header.Set("Accept", aceita)
		}
		if c.token != "" {
			req.Header.Set("Authorization", "Bearer "+c.token)
		}
		r, err := c.http.Do(req)
		if err != nil {
			return nil, err
		}
		if r.StatusCode == 401 && tentativa == 0 {
			desafio := r.Header.Get("WWW-Authenticate")
			r.Body.Close()
			if err := c.pegarToken(ctx, desafio); err != nil {
				return nil, err
			}
			continue
		}
		if r.StatusCode != 200 {
			r.Body.Close()
			return nil, fmt.Errorf("HTTP %d", r.StatusCode)
		}
		return r, nil
	}
	return nil, fmt.Errorf("sem permissão")
}

func (c *clienteRegistry) pegarToken(ctx context.Context, desafio string) error {
	p := map[string]string{}
	for _, m := range reDesafio.FindAllStringSubmatch(desafio, -1) {
		p[m[1]] = m[2]
	}
	if p["realm"] == "" {
		return fmt.Errorf("o registry pediu login sem dizer onde")
	}
	q := url.Values{"service": {p["service"]}, "scope": {"repository:" + c.repo + ":pull"}}
	req, _ := http.NewRequestWithContext(ctx, "GET", p["realm"]+"?"+q.Encode(), nil)
	r, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	var tk struct {
		Token       string `json:"token"`
		AccessToken string `json:"access_token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&tk); err != nil {
		return err
	}
	c.token = tk.Token
	if c.token == "" {
		c.token = tk.AccessToken
	}
	return nil
}

type manifesto struct {
	Manifests []struct {
		Digest   string `json:"digest"`
		Platform struct {
			Architecture string `json:"architecture"`
			OS           string `json:"os"`
		} `json:"platform"`
	} `json:"manifests"`
	Config struct {
		Digest string `json:"digest"`
	} `json:"config"`
	Layers []struct {
		Digest string `json:"digest"`
	} `json:"layers"`
}

func (c *clienteRegistry) manifesto(ctx context.Context, ref string) (manifesto, error) {
	var m manifesto
	r, err := c.get(ctx, "/v2/"+c.repo+"/manifests/"+ref, aceitaManifesto)
	if err != nil {
		return m, err
	}
	defer r.Body.Close()
	err = json.NewDecoder(r.Body).Decode(&m)
	return m, err
}

func (c *clienteRegistry) blob(ctx context.Context, dig string) (io.ReadCloser, error) {
	r, err := c.get(ctx, "/v2/"+c.repo+"/blobs/"+dig, "")
	if err != nil {
		return nil, err
	}
	return r.Body, nil
}

// baixarImagem devolve a pasta da imagem no cache (esquema "https" no uso
// real; os testes passam "http").
func baixarImagem(ctx context.Context, cli *http.Client, esquema, cache string, ref refImagem, arch string) (string, error) {
	final := filepath.Join(cache, ref.pasta())
	if _, err := os.Stat(filepath.Join(final, ".sj-pronta")); err == nil {
		return final, nil
	}
	nome := ref.Repo + ":" + ref.Tag
	c := &clienteRegistry{http: cli, base: esquema + "://" + ref.Registry, repo: ref.Repo}
	m, err := c.manifesto(ctx, ref.Tag)
	if err != nil {
		return "", fmt.Errorf("imagem %s: %w", nome, err)
	}
	if len(m.Manifests) > 0 {
		dig := ""
		for _, x := range m.Manifests {
			if x.Platform.OS == "linux" && x.Platform.Architecture == arch {
				dig = x.Digest
			}
		}
		if dig == "" {
			return "", fmt.Errorf("imagem %s não tem versão %s", nome, arch)
		}
		if m, err = c.manifesto(ctx, dig); err != nil {
			return "", fmt.Errorf("imagem %s: %w", nome, err)
		}
	}
	os.MkdirAll(cache, 0o755)
	tmp, err := os.MkdirTemp(cache, ".baixando-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(tmp)
	for _, l := range m.Layers {
		b, err := c.blob(ctx, l.Digest)
		if err != nil {
			return "", fmt.Errorf("imagem %s, camada %s: %w", nome, l.Digest, err)
		}
		err = extrairCamada(b, tmp)
		b.Close()
		if err != nil {
			return "", fmt.Errorf("imagem %s: %w", nome, err)
		}
	}
	b, err := c.blob(ctx, m.Config.Digest)
	if err != nil {
		return "", fmt.Errorf("imagem %s, config: %w", nome, err)
	}
	cfg, err := io.ReadAll(b)
	b.Close()
	if err != nil {
		return "", err
	}
	os.WriteFile(filepath.Join(tmp, arquivoConfig), cfg, 0o644)
	os.WriteFile(filepath.Join(tmp, ".sj-pronta"), nil, 0o644)
	os.RemoveAll(final)
	if err := os.Rename(tmp, final); err != nil {
		return "", err
	}
	return final, nil
}
