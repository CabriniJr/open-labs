package main

// O cache de imagens do modo celular: cada imagem OCI vira uma pasta com o
// sistema de arquivos dela já montado (as camadas aplicadas em ordem), mais
// a config (o que o container roda por padrão). Os Pods do kubelet em proot
// usam essa pasta como raiz.

import (
	"archive/tar"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

const arquivoConfig = ".sj-config.json"

type refImagem struct{ Registry, Repo, Tag string }

// parseRef: "busybox:1.36" → registry-1.docker.io, library/busybox, 1.36.
func parseRef(ref string) refImagem {
	r := refImagem{Registry: "registry-1.docker.io", Tag: "latest"}
	nome := ref
	if i := strings.LastIndex(nome, ":"); i > strings.LastIndex(nome, "/") {
		nome, r.Tag = nome[:i], nome[i+1:]
	}
	if partes := strings.SplitN(nome, "/", 2); len(partes) == 2 && strings.ContainsAny(partes[0], ".:") {
		if partes[0] != "docker.io" {
			r.Registry = partes[0]
		}
		nome = partes[1]
	}
	if !strings.Contains(nome, "/") && r.Registry == "registry-1.docker.io" {
		nome = "library/" + nome
	}
	r.Repo = nome
	return r
}

// pasta: nome estável no disco ("registry-1.docker.io_library_busybox_1.36").
func (r refImagem) pasta() string {
	return strings.NewReplacer("/", "_", ":", "_").Replace(r.Registry + "/" + r.Repo + "/" + r.Tag)
}

type configImagem struct {
	Entrypoint []string `json:"Entrypoint"`
	Cmd        []string `json:"Cmd"`
	Env        []string `json:"Env"`
	WorkingDir string   `json:"WorkingDir"`
}

func lerConfigImagem(dir string) (configImagem, error) {
	var c struct {
		Config configImagem `json:"config"`
	}
	b, err := os.ReadFile(filepath.Join(dir, arquivoConfig))
	if os.IsNotExist(err) {
		return configImagem{}, nil
	}
	if err != nil {
		return configImagem{}, err
	}
	err = json.Unmarshal(b, &c)
	return c.Config, err
}

// dentro: o caminho da entrada dentro de dir, ou "" se ela tenta escapar.
func dentro(dir, nome string) string {
	alvo := filepath.Join(dir, filepath.Clean("/"+nome))
	if alvo == dir || !strings.HasPrefix(alvo, dir+string(os.PathSeparator)) {
		return ""
	}
	return alvo
}

// extrairCamada aplica uma camada (tar.gz) sobre dir. O Android proíbe hard
// link: eles viram cópias. Whiteouts (.wh.x apaga x, .wh..wh..opq esvazia a
// pasta) seguem a especificação de camadas OCI.
func extrairCamada(r io.Reader, dir string) error {
	gz, err := gzip.NewReader(r)
	if err != nil {
		return fmt.Errorf("camada: %w", err)
	}
	defer gz.Close()
	tr := tar.NewReader(gz)
	for {
		h, err := tr.Next()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return fmt.Errorf("camada: %w", err)
		}
		alvo := dentro(dir, h.Name)
		if alvo == "" {
			continue
		}
		base := filepath.Base(alvo)
		if base == ".wh..wh..opq" {
			pai := filepath.Dir(alvo)
			ents, _ := os.ReadDir(pai)
			for _, e := range ents {
				os.RemoveAll(filepath.Join(pai, e.Name()))
			}
			continue
		}
		if strings.HasPrefix(base, ".wh.") {
			os.RemoveAll(filepath.Join(filepath.Dir(alvo), strings.TrimPrefix(base, ".wh.")))
			continue
		}
		os.MkdirAll(filepath.Dir(alvo), 0o755)
		modo := os.FileMode(h.Mode) & 0o777
		switch h.Typeflag {
		case tar.TypeDir:
			if err := os.MkdirAll(alvo, modo|0o700); err != nil {
				return err
			}
		case tar.TypeReg:
			os.RemoveAll(alvo)
			f, err := os.OpenFile(alvo, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, modo|0o600)
			if err != nil {
				return err
			}
			_, err = io.Copy(f, tr)
			if e := f.Close(); err == nil {
				err = e
			}
			if err != nil {
				return err
			}
		case tar.TypeSymlink:
			os.RemoveAll(alvo)
			if err := os.Symlink(h.Linkname, alvo); err != nil {
				return err
			}
		case tar.TypeLink:
			orig := dentro(dir, h.Linkname)
			if orig == "" {
				continue
			}
			os.RemoveAll(alvo)
			if err := copiarArquivo(orig, alvo); err != nil {
				return fmt.Errorf("hard link %s: %w", h.Name, err)
			}
		}
	}
}
