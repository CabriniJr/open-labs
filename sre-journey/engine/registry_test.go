package main

import (
	"archive/tar"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBaixarImagem(t *testing.T) {
	cam := camada(t, []tar.Header{{Name: "ola", Typeflag: tar.TypeReg, Mode: 0o644}}, map[string]string{"ola": "mundo"})
	sum := func(b []byte) string { s := sha256.Sum256(b); return "sha256:" + hex.EncodeToString(s[:]) }
	cfg := []byte(`{"config":{"Cmd":["sh"]}}`)
	man := []byte(fmt.Sprintf(`{"schemaVersion":2,"mediaType":"application/vnd.oci.image.manifest.v1+json","config":{"digest":%q},"layers":[{"digest":%q}]}`, sum(cfg), sum(cam)))
	idx := []byte(fmt.Sprintf(`{"schemaVersion":2,"mediaType":"application/vnd.oci.image.index.v1+json","manifests":[{"digest":"sha256:amd","platform":{"architecture":"amd64","os":"linux"}},{"digest":%q,"platform":{"architecture":"arm64","os":"linux"}}]}`, sum(man)))
	blobs := map[string][]byte{sum(cfg): cfg, sum(cam): cam}

	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/token":
			json.NewEncoder(w).Encode(map[string]string{"token": "t"})
		case r.Header.Get("Authorization") != "Bearer t":
			w.Header().Set("WWW-Authenticate", `Bearer realm="`+srv.URL+`/token",service="x",scope="repository:library/busybox:pull"`)
			w.WriteHeader(401)
		case r.URL.Path == "/v2/library/busybox/manifests/1.36":
			w.Header().Set("Content-Type", "application/vnd.oci.image.index.v1+json")
			w.Write(idx)
		case r.URL.Path == "/v2/library/busybox/manifests/"+sum(man):
			w.Header().Set("Content-Type", "application/vnd.oci.image.manifest.v1+json")
			w.Write(man)
		case strings.HasPrefix(r.URL.Path, "/v2/library/busybox/blobs/"):
			b, ok := blobs[strings.TrimPrefix(r.URL.Path, "/v2/library/busybox/blobs/")]
			if !ok {
				w.WriteHeader(404)
				return
			}
			w.Write(b)
		default:
			w.WriteHeader(404)
		}
	}))
	defer srv.Close()

	cache := t.TempDir()
	ref := parseRef("busybox:1.36")
	ref.Registry = strings.TrimPrefix(srv.URL, "http://")
	dir, err := baixarImagem(t.Context(), srv.Client(), "http", cache, ref, "arm64")
	if err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(filepath.Join(dir, "ola")); string(b) != "mundo" {
		t.Errorf("camada não aplicada: %q", b)
	}
	if c, _ := lerConfigImagem(dir); len(c.Cmd) != 1 || c.Cmd[0] != "sh" {
		t.Errorf("config = %+v", c)
	}
	// imagem que não existe: erro, e nenhuma pasta pela metade no cache
	ruim := ref
	ruim.Tag = "0.9"
	if _, err := baixarImagem(t.Context(), srv.Client(), "http", cache, ruim, "arm64"); err == nil {
		t.Error("tag inexistente deveria falhar")
	}
	if _, err := os.Stat(filepath.Join(cache, ruim.pasta())); !os.IsNotExist(err) {
		t.Error("ficou pasta de imagem que falhou")
	}
	ents, _ := os.ReadDir(cache)
	if len(ents) != 1 {
		t.Errorf("cache deveria ter só a imagem boa: %v", ents)
	}
}

func TestHubDeVerdade(t *testing.T) {
	if os.Getenv("SJ_HUB") == "" {
		t.Skip("SJ_HUB=1 para baixar do Docker Hub")
	}
	dir, err := baixarImagem(t.Context(), http.DefaultClient, "https", t.TempDir(), parseRef("busybox:1.36"), "arm64")
	if err != nil {
		t.Fatal(err)
	}
	if fi, err := os.Stat(filepath.Join(dir, "bin", "busybox")); err != nil || fi.Size() < 100_000 {
		t.Fatalf("busybox arm64 não veio: %v", err)
	}
}
