package main

import (
	"archive/tar"
	"bufio"
	"bytes"
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"net/url"
	"strings"
)

// O contexto da imagem das máquinas vai dentro do binário: quem baixa o jogo
// pronto não precisa clonar o repositório nem rodar `make image`.
//
//go:embed maquina
var maquinaFS embed.FS

// contextoDaMaquina empacota engine/maquina num tar (o formato que o /build pede).
func contextoDaMaquina() (*bytes.Buffer, error) {
	sub, err := fs.Sub(maquinaFS, "maquina")
	if err != nil {
		return nil, err
	}
	buf := &bytes.Buffer{}
	tw := tar.NewWriter(buf)
	err = fs.WalkDir(sub, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		b, err := fs.ReadFile(sub, p)
		if err != nil {
			return err
		}
		if err := tw.WriteHeader(&tar.Header{Name: p, Mode: 0o644, Size: int64(len(b))}); err != nil {
			return err
		}
		_, err = tw.Write(b)
		return err
	})
	if err != nil {
		return nil, err
	}
	return buf, tw.Close()
}

// ImageBuild constrói `ref` a partir do contexto embutido. O progresso vai
// para `linha`; um erro do Dockerfile volta como erro.
func (d *Docker) ImageBuild(ctx context.Context, ref string, linha func(string)) error {
	tarball, err := contextoDaMaquina()
	if err != nil {
		return err
	}
	q := url.Values{"t": {ref}, "rm": {"1"}, "labels": {`{"sre-journey":"imagem"}`}}
	req, err := http.NewRequestWithContext(ctx, "POST", "http://docker/build?"+q.Encode(), tarball)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-tar")
	resp, err := d.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return &DockerError{Status: resp.StatusCode, Msg: resp.Status}
	}
	sc := bufio.NewScanner(resp.Body)
	sc.Buffer(make([]byte, 64*1024), 1<<20)
	for sc.Scan() {
		var m struct {
			Stream string `json:"stream"`
			Error  string `json:"error"`
		}
		if json.Unmarshal(sc.Bytes(), &m) != nil {
			continue
		}
		if m.Error != "" {
			return fmt.Errorf("construindo %s: %s", ref, m.Error)
		}
		if s := strings.TrimSpace(m.Stream); s != "" && linha != nil {
			linha(s)
		}
	}
	return sc.Err()
}
