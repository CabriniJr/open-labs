package main

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"os"
	"path/filepath"
	"testing"
)

func TestRefDaImagem(t *testing.T) {
	casos := map[string]refImagem{
		"busybox":                        {"registry-1.docker.io", "library/busybox", "latest"},
		"busybox:1.36":                   {"registry-1.docker.io", "library/busybox", "1.36"},
		"docker.io/library/nginx:alpine": {"registry-1.docker.io", "library/nginx", "alpine"},
		"prom/prometheus:v2.53.0":        {"registry-1.docker.io", "prom/prometheus", "v2.53.0"},
		"docker.io/sre-journey/node:0.1": {"registry-1.docker.io", "sre-journey/node", "0.1"},
		"ghcr.io/x/y:2":                  {"ghcr.io", "x/y", "2"},
		"localhost:5000/app":             {"localhost:5000", "app", "latest"},
	}
	for ref, quer := range casos {
		if r := parseRef(ref); r != quer {
			t.Errorf("parseRef(%q) = %+v, quer %+v", ref, r, quer)
		}
	}
	if a, b := parseRef("busybox").pasta(), parseRef("docker.io/library/busybox:latest").pasta(); a != b {
		t.Errorf("mesma imagem, pastas diferentes: %s %s", a, b)
	}
}

// camada monta um tar.gz em memória com as entradas dadas.
func camada(t *testing.T, entradas []tar.Header, conteudo map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gz)
	for _, h := range entradas {
		c := conteudo[h.Name]
		h.Size = 0
		if h.Typeflag == tar.TypeReg {
			h.Size = int64(len(c))
		}
		if err := tw.WriteHeader(&h); err != nil {
			t.Fatal(err)
		}
		if h.Typeflag == tar.TypeReg {
			tw.Write([]byte(c))
		}
	}
	tw.Close()
	gz.Close()
	return buf.Bytes()
}

func TestExtrairCamadas(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "img")
	os.MkdirAll(dir, 0o755)
	c1 := camada(t, []tar.Header{
		{Name: "bin/", Typeflag: tar.TypeDir, Mode: 0o755},
		{Name: "bin/busybox", Typeflag: tar.TypeReg, Mode: 0o755},
		{Name: "bin/sh", Typeflag: tar.TypeLink, Linkname: "bin/busybox"},
		{Name: "bin/ls", Typeflag: tar.TypeSymlink, Linkname: "busybox"},
		{Name: "etc/velho", Typeflag: tar.TypeReg, Mode: 0o644},
		{Name: "opt/d/", Typeflag: tar.TypeDir, Mode: 0o755},
		{Name: "opt/d/a", Typeflag: tar.TypeReg, Mode: 0o644},
	}, map[string]string{"bin/busybox": "BB", "etc/velho": "x", "opt/d/a": "a"})
	c2 := camada(t, []tar.Header{
		{Name: "etc/.wh.velho", Typeflag: tar.TypeReg, Mode: 0o644},
		{Name: "opt/d/.wh..wh..opq", Typeflag: tar.TypeReg, Mode: 0o644},
		{Name: "opt/d/b", Typeflag: tar.TypeReg, Mode: 0o644},
		{Name: "../fora", Typeflag: tar.TypeReg, Mode: 0o644},
	}, map[string]string{"opt/d/b": "b", "../fora": "mal"})
	for _, c := range [][]byte{c1, c2} {
		if err := extrairCamada(bytes.NewReader(c), dir); err != nil {
			t.Fatal(err)
		}
	}
	if b, _ := os.ReadFile(filepath.Join(dir, "bin/sh")); string(b) != "BB" {
		t.Errorf("hard link virou %q, quer cópia com BB", b)
	}
	if fi, err := os.Lstat(filepath.Join(dir, "bin/sh")); err != nil || fi.Mode()&os.ModeSymlink != 0 || fi.Mode()&0o100 == 0 {
		t.Errorf("bin/sh deve ser arquivo comum executável: %v %v", fi, err)
	}
	if l, _ := os.Readlink(filepath.Join(dir, "bin/ls")); l != "busybox" {
		t.Errorf("symlink = %q", l)
	}
	if _, err := os.Stat(filepath.Join(dir, "etc/velho")); !os.IsNotExist(err) {
		t.Error("whiteout não apagou etc/velho")
	}
	if _, err := os.Stat(filepath.Join(dir, "opt/d/a")); !os.IsNotExist(err) {
		t.Error("opaque não esvaziou opt/d")
	}
	if b, _ := os.ReadFile(filepath.Join(dir, "opt/d/b")); string(b) != "b" {
		t.Error("opt/d/b faltando")
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(dir), "fora")); !os.IsNotExist(err) {
		t.Error("entrada com ../ escapou da pasta")
	}
}

func TestConfigDaImagem(t *testing.T) {
	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, arquivoConfig), []byte(`{"config":{"Entrypoint":["/docker-entrypoint.sh"],"Cmd":["nginx","-g","daemon off;"],"Env":["PATH=/usr/bin"],"WorkingDir":"/srv"}}`), 0o644)
	c, err := lerConfigImagem(dir)
	if err != nil {
		t.Fatal(err)
	}
	if c.Entrypoint[0] != "/docker-entrypoint.sh" || c.Cmd[2] != "daemon off;" || c.Env[0] != "PATH=/usr/bin" || c.WorkingDir != "/srv" {
		t.Errorf("config = %+v", c)
	}
	if _, err := lerConfigImagem(t.TempDir()); err != nil {
		t.Errorf("sem config deve dar config vazia, deu %v", err)
	}
}
