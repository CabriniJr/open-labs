package main

import (
	"archive/tar"
	"context"
	"io"
	"os"
	"testing"
)

func TestContextoDaMaquinaTemODockerfile(t *testing.T) {
	buf, err := contextoDaMaquina()
	if err != nil {
		t.Fatal(err)
	}
	tr := tar.NewReader(buf)
	achou := map[string]bool{}
	for {
		h, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		achou[h.Name] = true
	}
	for _, f := range []string{"Dockerfile", "bashrc", "motd"} {
		if !achou[f] {
			t.Errorf("o contexto embutido não tem %s: %v", f, achou)
		}
	}
}

// Build real contra o Docker local (SJ_DOCKER=1): constrói com uma tag de teste.
func TestImageBuildDeVerdade(t *testing.T) {
	if os.Getenv("SJ_DOCKER") == "" {
		t.Skip("SJ_DOCKER=1 para construir de verdade")
	}
	d := NewDocker(os.Getenv("SJ_SOCK"))
	ref := "sre-journey/node:teste-build"
	if err := d.ImageBuild(context.Background(), ref, func(s string) { t.Log(s) }); err != nil {
		t.Fatal(err)
	}
	if ok, _ := d.ImageExists(context.Background(), ref); !ok {
		t.Fatal("a imagem não apareceu")
	}
}
