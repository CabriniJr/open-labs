# Cluster em proot no Android (etapa 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No APK (modo proot), as fases 1.1, 1.2 e 1.8 do Ato 1 rodam com um k3s de verdade e Pods que são processos em proot, levados por um kubelet nosso.

**Architecture:** O nó `tipo: k3s` da fase vira, no `Proot`, uma máquina comum que roda `k3s server --disable-agent`. A engine (fora do proot) roda um provider do virtual-kubelet que registra o nó `sj-proot`, recebe os Pods e sobe cada um como um processo `proot -r <imagem>`. As imagens vêm de um cache em disco: a `sre-journey/node:*` é o Ubuntu que o APK já traz; as outras são baixadas do Docker Hub uma vez. O juiz e a UI não mudam: leem a API do cluster.

**Tech Stack:** Go (engine), github.com/virtual-kubelet/virtual-kubelet v1.14.1 (puxa client-go v0.37 e exige Go 1.26), k3s v1.31.4+k3s1 arm64, proot do Termux (já no APK), Playwright (e2e).

Spec: `docs/superpowers/specs/2026-12-08-android-k8s-proot-design.md`. Este plano cobre a **etapa 1** e a prova da reescrita de portas (go/no-go da etapa 2). As etapas 2 e 3 ganham planos próprios depois do resultado da Task 1.

**Comandos de sempre** (rodar de `sre-journey/engine`):
- Go: `export PATH=$HOME/.local/go/bin:$PATH` (o `go` não está no PATH padrão).
- Testes: `go test ./... 2>&1 | tail -20`.
- Tablet: `adb devices` mostra o Tab S10 FE. A pasta de experimentos é `/data/local/tmp/sj` (proot, rootfs, k3s e `run.sh` da prova de 2026-12-08).
- Commits terminam com:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw
  ```
- Branch: `sre-journey-tablet` (já tem a spec e os ajustes do tablet).

## Mapa de arquivos

| arquivo | responsabilidade |
|---|---|
| `engine/imagem.go` (novo) | nome da imagem → pasta no cache; extrair camada OCI (whiteout, hard link vira cópia); ler a config (Entrypoint, Cmd, Env, WorkingDir) |
| `engine/registry.go` (novo) | baixar imagem do registry (token anônimo, índice multi-arch → arm64, camadas) para o cache |
| `engine/pods.go` (novo) | runtime de processos: iniciar, estado, parar, reiniciar com backoff, log em arquivo. Não sabe nada de Kubernetes |
| `engine/podstatus.go` (novo) | traduz o estado do runtime em `corev1.PodStatus` (Running, Completed, Error, CrashLoopBackOff, ErrImagePull, CreateContainerConfigError) |
| `engine/kubelet_proot.go` (novo) | provider do virtual-kubelet: Pod → spec do runtime (imagem, argv, env, volumes); logs; liga o nó |
| `engine/proot.go` | `--link2symlink`; binário do k3s nas máquinas; nó `k3s` sobe o `k3s server`; fases de cluster no celular |
| `engine/kube.go` | `clusterLoop` no proot: sem `cp` do kubectl nem `importarImagens`; liga o kubelet |
| `engine/main.go` | flag `-proot-k3s` |
| `android/build.sh`, `android/src/dev/srejourney/Motor.java` | k3s arm64 no APK como `libk3s.so` e a flag |
| `e2e/celular.cjs` | as três fases de cluster pelo celular |

---

### Task 1: Prova da reescrita de portas (go/no-go da etapa 2)

Sem código de produto. Responde duas perguntas no tablet e grava a resposta na spec.

**Files:**
- Modify: `docs/superpowers/specs/2026-12-08-android-k8s-proot-design.md` (seção "3. A rede virtual")

- [ ] **Step 1: O app pode ouvir em porta < 1024?**

A fase 1.8 sobe `python3 -m http.server 80` num Pod. Testar dentro do proot da prova:

```bash
adb shell 'cd /data/local/tmp/sj && ./run.sh sh -c "timeout 3 python3 -m http.server 80 2>&1 | head -3; echo fim"'
```

Esperado: ou `Serving HTTP on 0.0.0.0 port 80` (pode), ou `PermissionError: [Errno 13]` (não pode). Anotar. O usuário do `adb shell` (shell, uid 2000) não é o do app; repetir pelo app depois da Task 10 com `kubectl logs`.

- [ ] **Step 2: O proot do Termux tem extensão de porta?**

```bash
adb shell 'LD_LIBRARY_PATH=/data/local/tmp/sj/lib /data/local/tmp/sj/lib/libproot.so --help 2>&1 | grep -i -E "port|-p " ; echo rc=$?'
```

Esperado: uma linha com `-p` / `port` (existe) ou nada (não existe).

- [ ] **Step 3: Se existe, provar a reescrita de bind**

Usar a sintaxe que o `--help` mostrou (no proot do Termux é `-p porta_original:porta_nova`):

```bash
adb shell 'cd /data/local/tmp/sj && sed "s#--kill-on-exit#--kill-on-exit -p 80:18080#" run.sh > run-p.sh && chmod 755 run-p.sh && (./run-p.sh python3 -m http.server 80 > /dev/null 2>&1 &) ; sleep 3; ./run.sh curl -s -o /dev/null -w "%{http_code}\n" 127.0.0.1:18080/; kill $(pgrep -f "http.server 80") 2>/dev/null'
```

Esperado para GO: `200`. Repetir com o Prometheus (binário Go estático) se der: `prometheus --web.listen-address=:9090` com `-p 9090:19090`.

- [ ] **Step 4: Gravar a decisão na spec**

Acrescentar ao fim da seção "3. A rede virtual" da spec um parágrafo `**Resultado da prova (data):**` com: porta < 1024 sim/não; extensão de porta sim/não; reescrita de bind 200 sim/não; e a decisão — GO (etapa 2 usa `-p`), PATCH (escrever a extensão no proot) ou NO-GO (fases de Service ficam fora). Se as portas < 1024 não abrem, anotar também: "a fase 1.8 precisa do remapeamento já na etapa 1" e mover a 1.8 da Task 9 para a etapa 2.

- [ ] **Step 5: Commit**

```bash
cd ~/open-labs && git add docs/superpowers/specs/2026-12-08-android-k8s-proot-design.md && git commit -m "docs: resultado da prova de portas no proot

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 2: Dependência do virtual-kubelet

**Files:**
- Modify: `engine/go.mod`, `engine/go.sum`

- [ ] **Step 1: Adicionar a dependência**

```bash
cd ~/open-labs/sre-journey/engine && export PATH=$HOME/.local/go/bin:$PATH
go get github.com/virtual-kubelet/virtual-kubelet@v1.14.1 k8s.io/api@v0.37.1 k8s.io/client-go@v0.37.1
go mod tidy
grep -n "^go \|^toolchain\|virtual-kubelet\|client-go" go.mod
```

Esperado: `go 1.26.0` (o virtual-kubelet exige), `virtual-kubelet v1.14.1`, `client-go v0.37.1`. A toolchain 1.26 é baixada sozinha pelo `go`.

- [ ] **Step 2: O CI usa a mesma versão**

Em `.github/workflows/sre-journey.yml`, o passo `actions/setup-go` passa a ler a versão do módulo:

```yaml
      - uses: actions/setup-go@v5
        with:
          go-version-file: sre-journey/engine/go.mod
```

(trocar o `go-version:` fixo que estiver lá; conferir com `grep -n "setup-go" -A3 .github/workflows/sre-journey.yml` na raiz de `open-labs`).

- [ ] **Step 3: Tudo ainda compila e passa**

```bash
go build ./... && CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o /tmp/claude-1000/s/753743317630/scratchpad/sj-arm64 . && go test ./... 2>&1 | tail -5
```

Esperado: sem erro; `ok` no pacote.

- [ ] **Step 4: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine/go.mod sre-journey/engine/go.sum .github/workflows/sre-journey.yml && git commit -m "sre-journey: dependência do virtual-kubelet (Go 1.26)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 3: Cache de imagens (`imagem.go`)

Nome → pasta, extração de camada e config. Tudo em Go puro, testado no PC.

**Files:**
- Create: `engine/imagem.go`
- Test: `engine/imagem_test.go`

- [ ] **Step 1: Os testes que falham**

```go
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
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gz)
	for _, h := range entradas {
		h := h
		c := conteudo[h.Name]
		h.Size = int64(len(c))
		if h.Typeflag != tar.TypeReg {
			h.Size = 0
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
	dir := t.TempDir()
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
```

- [ ] **Step 2: Ver falhar**

Run: `go test -run 'TestRefDaImagem|TestExtrairCamadas|TestConfigDaImagem' . 2>&1 | tail -5`
Esperado: FAIL, `undefined: refImagem` / `parseRef` / `extrairCamada`.

- [ ] **Step 3: Implementar**

```go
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
	return c.Config, json.Unmarshal(b, &c)
}

// dentro: o caminho da entrada dentro de dir, ou "" se ela tenta escapar.
func dentro(dir, nome string) string {
	alvo := filepath.Join(dir, filepath.Clean("/"+nome))
	if alvo != dir && !strings.HasPrefix(alvo, dir+string(os.PathSeparator)) {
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
		modo := os.FileMode(h.Mode) & 0o7777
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
			f.Close()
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
			if err := copiarArquivo(orig, alvo); err != nil {
				return fmt.Errorf("hard link %s: %w", h.Name, err)
			}
		}
	}
}

func copiarArquivo(de, para string) error {
	fi, err := os.Stat(de)
	if err != nil {
		return err
	}
	in, err := os.Open(de)
	if err != nil {
		return err
	}
	defer in.Close()
	os.RemoveAll(para)
	out, err := os.OpenFile(para, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, fi.Mode().Perm())
	if err != nil {
		return err
	}
	_, err = io.Copy(out, in)
	if e := out.Close(); err == nil {
		err = e
	}
	return err
}
```

- [ ] **Step 4: Ver passar**

Run: `go test -run 'TestRefDaImagem|TestExtrairCamadas|TestConfigDaImagem' . 2>&1 | tail -5`
Esperado: `ok`.

- [ ] **Step 5: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine/imagem.go sre-journey/engine/imagem_test.go && git commit -m "sre-journey: cache de imagens OCI para o modo celular

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 4: Baixar do registry (`registry.go`)

**Files:**
- Create: `engine/registry.go`
- Test: `engine/registry_test.go`

- [ ] **Step 1: O teste que falha** (um registry falso com `httptest`)

```go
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
}
```

- [ ] **Step 2: Ver falhar**

Run: `go test -run TestBaixarImagem . 2>&1 | tail -5`
Esperado: FAIL, `undefined: baixarImagem`.

- [ ] **Step 3: Implementar**

```go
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
	"os"
	"path/filepath"
	"regexp"
)

const aceitaManifesto = "application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json"

type clienteRegistry struct {
	http   *http.Client
	base   string // "https://registry-1.docker.io"
	repo   string
	token  string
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
			p := map[string]string{}
			for _, m := range reDesafio.FindAllStringSubmatch(desafio, -1) {
				p[m[1]] = m[2]
			}
			if p["realm"] == "" {
				return nil, fmt.Errorf("registry pediu login sem dizer onde")
			}
			treq, _ := http.NewRequestWithContext(ctx, "GET", p["realm"]+"?service="+p["service"]+"&scope=repository:"+c.repo+":pull", nil)
			tr, err := c.http.Do(treq)
			if err != nil {
				return nil, err
			}
			var tk struct{ Token, AccessToken string `json:"access_token"` }
			err = json.NewDecoder(tr.Body).Decode(&tk)
			tr.Body.Close()
			if err != nil {
				return nil, err
			}
			c.token = tk.Token
			if c.token == "" {
				c.token = tk.AccessToken
			}
			continue
		}
		if r.StatusCode != 200 {
			r.Body.Close()
			return nil, fmt.Errorf("%s: HTTP %d", caminho, r.StatusCode)
		}
		return r, nil
	}
	return nil, fmt.Errorf("%s: sem permissão", caminho)
}

type manifesto struct {
	MediaType string `json:"mediaType"`
	Manifests []struct {
		Digest   string `json:"digest"`
		Platform struct{ Architecture, OS string } `json:"platform"`
	} `json:"manifests"`
	Config struct{ Digest string } `json:"config"`
	Layers []struct{ Digest string } `json:"layers"`
}

func (c *clienteRegistry) manifesto(ctx context.Context, ref string) (manifesto, error) {
	var m manifesto
	r, err := c.get(ctx, "/v2/"+c.repo+"/manifests/"+ref, aceitaManifesto)
	if err != nil {
		return m, err
	}
	defer r.Body.Close()
	return m, json.NewDecoder(r.Body).Decode(&m)
}

// baixarImagem devolve a pasta da imagem no cache (esquema "https" no uso
// real; os testes passam "http").
func baixarImagem(ctx context.Context, cli *http.Client, esquema, cache string, ref refImagem, arch string) (string, error) {
	final := filepath.Join(cache, ref.pasta())
	if _, err := os.Stat(filepath.Join(final, ".sj-pronta")); err == nil {
		return final, nil
	}
	c := &clienteRegistry{http: cli, base: esquema + "://" + ref.Registry, repo: ref.Repo}
	m, err := c.manifesto(ctx, ref.Tag)
	if err != nil {
		return "", fmt.Errorf("imagem %s/%s:%s: %w", ref.Registry, ref.Repo, ref.Tag, err)
	}
	if len(m.Manifests) > 0 {
		dig := ""
		for _, x := range m.Manifests {
			if x.Platform.OS == "linux" && x.Platform.Architecture == arch {
				dig = x.Digest
			}
		}
		if dig == "" {
			return "", fmt.Errorf("imagem %s:%s não tem versão %s", ref.Repo, ref.Tag, arch)
		}
		if m, err = c.manifesto(ctx, dig); err != nil {
			return "", err
		}
	}
	tmp, err := os.MkdirTemp(cache, ".baixando-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(tmp)
	blob := func(dig string) (io.ReadCloser, error) {
		r, err := c.get(ctx, "/v2/"+c.repo+"/blobs/"+dig, "")
		if err != nil {
			return nil, err
		}
		return r.Body, nil
	}
	for _, l := range m.Layers {
		b, err := blob(l.Digest)
		if err != nil {
			return "", err
		}
		err = extrairCamada(b, tmp)
		b.Close()
		if err != nil {
			return "", err
		}
	}
	b, err := blob(m.Config.Digest)
	if err != nil {
		return "", err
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
```

- [ ] **Step 4: Ver passar**

Run: `go test -run TestBaixarImagem . 2>&1 | tail -5 && go vet . 2>&1 | tail -3`
Esperado: `ok`, vet limpo.

- [ ] **Step 5: Prova contra o Docker Hub de verdade** (precisa de internet; não entra no `go test`)

```bash
SJ_HUB=1 go test -run TestHubDeVerdade . 2>&1 | tail -3
```

com este teste em `engine/registry_test.go`:

```go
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
```

Esperado: `ok`.

- [ ] **Step 6: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine/registry.go sre-journey/engine/registry_test.go && git commit -m "sre-journey: baixar imagem do registry para o cache do celular

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 5: Runtime de processos (`pods.go`)

Não sabe de Kubernetes: recebe uma spec, sobe o processo pelo `Lancador`, reinicia com backoff, guarda o log. No celular o lançador chama o proot; nos testes chama `sh` direto.

**Files:**
- Create: `engine/pods.go`
- Test: `engine/pods_test.go`

- [ ] **Step 1: Os testes que falham**

```go
package main

import (
	"os"
	"strings"
	"testing"
	"time"
)

// lancadorDeTeste roda o argv direto no PC, com o env e a pasta dados.
func lancadorDeTeste(s SpecPod, saida *os.File) *exec.Cmd {
	c := exec.Command(s.Argv[0], s.Argv[1:]...)
	c.Env, c.Dir, c.Stdout, c.Stderr = s.Env, s.Raiz, saida, saida
	return c
}

func esperar(t *testing.T, cond func() bool) {
	t.Helper()
	for i := 0; i < 100; i++ {
		if cond() {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("não aconteceu em 5 s")
}

func TestPodRodaELog(t *testing.T) {
	r := NovoRuntime(t.TempDir(), lancadorDeTeste)
	defer r.PararTodos()
	r.Iniciar("loja/web", SpecPod{Raiz: t.TempDir(), Argv: []string{"sh", "-c", "echo oi $NOME; sleep 30"}, Env: []string{"NOME=web"}, Reinicio: "Always"})
	esperar(t, func() bool { return r.Estado("loja/web").Rodando })
	esperar(t, func() bool { b, _ := os.ReadFile(r.Log("loja/web")); return strings.Contains(string(b), "oi web") })
	r.Parar("loja/web")
	esperar(t, func() bool { return !r.Estado("loja/web").Existe })
}

func TestPodQueCaiReiniciaComBackoff(t *testing.T) {
	r := NovoRuntime(t.TempDir(), lancadorDeTeste)
	r.backoffBase = 100 * time.Millisecond
	defer r.PararTodos()
	r.Iniciar("loja/api", SpecPod{Raiz: t.TempDir(), Argv: []string{"sh", "-c", "exit 3"}, Reinicio: "Always"})
	esperar(t, func() bool { return r.Estado("loja/api").Reinicios >= 2 })
	e := r.Estado("loja/api")
	if e.UltimoCodigo != 3 || !e.EmBackoff && !e.Rodando {
		t.Errorf("estado = %+v", e)
	}
}

func TestPodQueTerminaComNeverFica(t *testing.T) {
	r := NovoRuntime(t.TempDir(), lancadorDeTeste)
	defer r.PararTodos()
	r.Iniciar("loja/job", SpecPod{Raiz: t.TempDir(), Argv: []string{"sh", "-c", "exit 0"}, Reinicio: "Never"})
	esperar(t, func() bool { e := r.Estado("loja/job"); return e.Terminou && !e.Rodando })
	time.Sleep(300 * time.Millisecond)
	if e := r.Estado("loja/job"); e.Reinicios != 0 || e.UltimoCodigo != 0 {
		t.Errorf("Never não reinicia: %+v", e)
	}
}
```

(acrescentar `"os/exec"` aos imports do teste).

- [ ] **Step 2: Ver falhar**

Run: `go test -run 'TestPod' . 2>&1 | tail -5`
Esperado: FAIL, `undefined: SpecPod` / `NovoRuntime`.

- [ ] **Step 3: Implementar**

```go
package main

// Runtime de processos do kubelet em proot: cada Pod é um processo (o
// primeiro container), com log em arquivo e o restartPolicy do Kubernetes
// (Always/OnFailure reiniciam com backoff dobrando até 5 min; Never não).

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"
)

type SpecPod struct {
	Raiz     string   // pasta da imagem (a raiz do proot)
	Argv     []string // entrypoint + args já resolvidos
	Env      []string
	Dir      string            // WorkingDir dentro da imagem
	Binds    map[string]string // pasta do host → caminho no Pod (volumes)
	Reinicio string            // Always, OnFailure, Never
}

type EstadoPod struct {
	Existe, Rodando, EmBackoff, Terminou bool
	Reinicios, UltimoCodigo             int
	Inicio, Fim                         time.Time
	PID                                 int
}

// Lancador monta o comando de um Pod (no celular: o proot; nos testes: sh).
type Lancador func(s SpecPod, saida *os.File) *exec.Cmd

type procPod struct {
	spec   SpecPod
	est    EstadoPod
	cmd    *exec.Cmd
	parar  chan struct{}
}

type Runtime struct {
	mu          sync.Mutex
	dir         string
	lancar      Lancador
	pods        map[string]*procPod
	backoffBase time.Duration
}

func NovoRuntime(dir string, l Lancador) *Runtime {
	os.MkdirAll(filepath.Join(dir, "logs"), 0o755)
	return &Runtime{dir: dir, lancar: l, pods: map[string]*procPod{}, backoffBase: 10 * time.Second}
}

func (r *Runtime) Log(id string) string {
	return filepath.Join(r.dir, "logs", strings.ReplaceAll(id, "/", "_")+".log")
}

// Iniciar sobe o Pod (se já existe, não faz nada) e cuida dele até Parar.
func (r *Runtime) Iniciar(id string, s SpecPod) {
	r.mu.Lock()
	if _, ok := r.pods[id]; ok {
		r.mu.Unlock()
		return
	}
	p := &procPod{spec: s, parar: make(chan struct{}), est: EstadoPod{Existe: true}}
	r.pods[id] = p
	r.mu.Unlock()
	go r.cuidar(id, p)
}

func (r *Runtime) cuidar(id string, p *procPod) {
	espera := r.backoffBase
	for {
		f, _ := os.OpenFile(r.Log(id), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
		c := r.lancar(p.spec, f)
		c.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
		err := c.Start()
		r.mu.Lock()
		p.cmd = c
		p.est.Rodando, p.est.EmBackoff, p.est.Terminou = err == nil, false, false
		p.est.Inicio = time.Now()
		if err == nil {
			p.est.PID = c.Process.Pid
		}
		r.mu.Unlock()
		codigo := 128
		if err == nil {
			fim := make(chan struct{})
			go func() { c.Wait(); close(fim) }()
			select {
			case <-fim:
			case <-p.parar:
				syscall.Kill(-c.Process.Pid, syscall.SIGKILL)
				<-fim
				f.Close()
				return
			}
			codigo = c.ProcessState.ExitCode()
			if ws, ok := c.ProcessState.Sys().(syscall.WaitStatus); ok && ws.Signaled() {
				codigo = 128 + int(ws.Signal())
			}
		}
		f.Close()
		r.mu.Lock()
		p.est.Rodando, p.est.Terminou, p.est.UltimoCodigo, p.est.Fim = false, true, codigo, time.Now()
		reinicia := p.spec.Reinicio == "Always" || p.spec.Reinicio == "" || (p.spec.Reinicio == "OnFailure" && codigo != 0)
		if reinicia {
			p.est.EmBackoff = true
		}
		r.mu.Unlock()
		if !reinicia {
			<-p.parar
			return
		}
		// rodou 10 min sem cair: o backoff zera, como no kubelet
		if p.est.Fim.Sub(p.est.Inicio) > 10*time.Minute {
			espera = r.backoffBase
		}
		select {
		case <-p.parar:
			return
		case <-time.After(espera):
		}
		espera *= 2
		if espera > 5*time.Minute {
			espera = 5 * time.Minute
		}
		r.mu.Lock()
		p.est.Reinicios++
		r.mu.Unlock()
	}
}

func (r *Runtime) Estado(id string) EstadoPod {
	r.mu.Lock()
	defer r.mu.Unlock()
	if p, ok := r.pods[id]; ok {
		return p.est
	}
	return EstadoPod{}
}

// Parar mata o processo (o grupo inteiro) e esquece o Pod.
func (r *Runtime) Parar(id string) {
	r.mu.Lock()
	p, ok := r.pods[id]
	delete(r.pods, id)
	r.mu.Unlock()
	if ok {
		close(p.parar)
	}
}

func (r *Runtime) PararTodos() {
	r.mu.Lock()
	ids := make([]string, 0, len(r.pods))
	for id := range r.pods {
		ids = append(ids, id)
	}
	r.mu.Unlock()
	for _, id := range ids {
		r.Parar(id)
	}
}
```

Ajuste de nome nos testes: o lançador de teste usa `s.Raiz` como pasta de trabalho (`c.Dir = s.Raiz`), como já está escrito no Step 1.

- [ ] **Step 4: Ver passar**

Run: `go test -race -run 'TestPod' . 2>&1 | tail -5`
Esperado: `ok`, sem data race.

- [ ] **Step 5: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine/pods.go sre-journey/engine/pods_test.go && git commit -m "sre-journey: runtime de processos dos Pods (restartPolicy e backoff)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 6: Status do Pod (`podstatus.go`)

Função pura: estado do runtime (ou o erro antes de subir) → `corev1.PodStatus`. É aqui que mora o que as fases ensinam.

**Files:**
- Create: `engine/podstatus.go`
- Test: `engine/podstatus_test.go`

- [ ] **Step 1: Os testes que falham**

```go
package main

import (
	"testing"
	"time"

	corev1 "k8s.io/api/core/v1"
)

func TestStatusDoPodProot(t *testing.T) {
	agora := time.Now()
	casos := []struct {
		nome          string
		pre           erroPre
		est           EstadoPod
		reinicio      corev1.RestartPolicy
		fase          corev1.PodPhase
		razao         string // waiting.reason ou terminated.reason
		pronto        bool
	}{
		{"rodando", erroPre{}, EstadoPod{Existe: true, Rodando: true, Inicio: agora}, "Always", corev1.PodRunning, "", true},
		{"imagem", erroPre{Razao: "ErrImagePull", Msg: "x"}, EstadoPod{}, "Always", corev1.PodPending, "ErrImagePull", false},
		{"config", erroPre{Razao: "CreateContainerConfigError", Msg: `configmap "x" not found`}, EstadoPod{}, "Always", corev1.PodPending, "CreateContainerConfigError", false},
		{"crashloop", erroPre{}, EstadoPod{Existe: true, EmBackoff: true, Terminou: true, Reinicios: 2, UltimoCodigo: 1}, "Always", corev1.PodRunning, "CrashLoopBackOff", false},
		{"oom", erroPre{}, EstadoPod{Existe: true, EmBackoff: true, Terminou: true, Reinicios: 1, UltimoCodigo: 137}, "Always", corev1.PodRunning, "CrashLoopBackOff", false},
		{"completou", erroPre{}, EstadoPod{Existe: true, Terminou: true, UltimoCodigo: 0}, "Never", corev1.PodSucceeded, "Completed", false},
		{"falhou", erroPre{}, EstadoPod{Existe: true, Terminou: true, UltimoCodigo: 2}, "Never", corev1.PodFailed, "Error", false},
	}
	for _, c := range casos {
		pod := &corev1.Pod{Spec: corev1.PodSpec{RestartPolicy: c.reinicio, Containers: []corev1.Container{{Name: "site", Image: "busybox"}}}}
		st := statusDoPodProot(pod, c.pre, c.est, false)
		if st.Phase != c.fase {
			t.Errorf("%s: fase %s, quer %s", c.nome, st.Phase, c.fase)
		}
		cs := st.ContainerStatuses[0]
		razao := ""
		if cs.State.Waiting != nil {
			razao = cs.State.Waiting.Reason
		}
		if cs.State.Terminated != nil {
			razao = cs.State.Terminated.Reason
		}
		if razao != c.razao || cs.Ready != c.pronto {
			t.Errorf("%s: razão %q pronto %v, quer %q %v", c.nome, razao, cs.Ready, c.razao, c.pronto)
		}
		if c.nome == "oom" && (cs.LastTerminationState.Terminated == nil || cs.LastTerminationState.Terminated.Reason != "OOMKilled") {
			t.Errorf("oom: lastState = %+v", cs.LastTerminationState)
		}
		if c.nome == "crashloop" && cs.RestartCount != 2 {
			t.Errorf("crashloop: restarts %d", cs.RestartCount)
		}
	}
}
```

- [ ] **Step 2: Ver falhar**

Run: `go test -run TestStatusDoPodProot . 2>&1 | tail -5`
Esperado: FAIL, `undefined: erroPre`.

- [ ] **Step 3: Implementar**

```go
package main

// statusDoPodProot: o que o kubectl mostra para um Pod do kubelet em proot.

import (
	"strconv"
	"time"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// erroPre: o Pod nem subiu (imagem que não baixa, ConfigMap que falta).
type erroPre struct{ Razao, Msg string }

// motivoDoCodigo: 137 é SIGKILL; no nosso kubelet só o limite de memória mata
// com SIGKILL, então vira OOMKilled, como no kubelet de verdade.
func motivoDoCodigo(c int) string {
	switch {
	case c == 0:
		return "Completed"
	case c == 137:
		return "OOMKilled"
	default:
		return "Error"
	}
}

func statusDoPodProot(pod *corev1.Pod, pre erroPre, e EstadoPod, apagando bool) corev1.PodStatus {
	c := pod.Spec.Containers[0]
	cs := corev1.ContainerStatus{Name: c.Name, Image: c.Image, ImageID: "sj://" + c.Image, RestartCount: int32(e.Reinicios)}
	st := corev1.PodStatus{HostIP: "127.0.0.1", PodIP: "127.0.0.1", PodIPs: []corev1.PodIP{{IP: "127.0.0.1"}}}
	if pod.Status.StartTime != nil {
		st.StartTime = pod.Status.StartTime
	} else {
		agora := metav1.NewTime(time.Now())
		st.StartTime = &agora
	}
	terminou := func(t time.Time) *corev1.ContainerStateTerminated {
		return &corev1.ContainerStateTerminated{ExitCode: int32(e.UltimoCodigo), Reason: motivoDoCodigo(e.UltimoCodigo),
			StartedAt: metav1.NewTime(e.Inicio), FinishedAt: metav1.NewTime(t)}
	}
	switch {
	case pre.Razao != "":
		st.Phase = corev1.PodPending
		cs.State.Waiting = &corev1.ContainerStateWaiting{Reason: pre.Razao, Message: pre.Msg}
	case e.Rodando:
		st.Phase = corev1.PodRunning
		cs.Ready, cs.Started = true, ptr(true)
		cs.State.Running = &corev1.ContainerStateRunning{StartedAt: metav1.NewTime(e.Inicio)}
		if e.Reinicios > 0 {
			cs.LastTerminationState.Terminated = terminou(e.Fim)
		}
	case e.EmBackoff:
		st.Phase = corev1.PodRunning
		cs.State.Waiting = &corev1.ContainerStateWaiting{Reason: "CrashLoopBackOff",
			Message: "back-off restarting failed container " + c.Name + " in pod " + pod.Name}
		cs.LastTerminationState.Terminated = terminou(e.Fim)
	case e.Terminou:
		st.Phase = corev1.PodFailed
		if e.UltimoCodigo == 0 {
			st.Phase = corev1.PodSucceeded
		}
		cs.State.Terminated = terminou(e.Fim)
	default:
		st.Phase = corev1.PodPending
		cs.State.Waiting = &corev1.ContainerStateWaiting{Reason: "ContainerCreating"}
	}
	if e.PID != 0 {
		cs.ContainerID = "proot://" + strconv.Itoa(e.PID)
	}
	st.ContainerStatuses = []corev1.ContainerStatus{cs}
	cond := func(t corev1.PodConditionType, ok bool) corev1.PodCondition {
		s := corev1.ConditionFalse
		if ok {
			s = corev1.ConditionTrue
		}
		return corev1.PodCondition{Type: t, Status: s, LastTransitionTime: metav1.NewTime(time.Now())}
	}
	st.Conditions = []corev1.PodCondition{
		cond(corev1.PodScheduled, true), cond(corev1.PodInitialized, true),
		cond(corev1.ContainersReady, cs.Ready), cond(corev1.PodReady, cs.Ready && !apagando),
	}
	return st
}

func ptr[T any](v T) *T { return &v }
```

- [ ] **Step 4: Ver passar**

Run: `go test -run TestStatusDoPodProot . 2>&1 | tail -5`
Esperado: `ok`.

- [ ] **Step 5: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine/podstatus.go sre-journey/engine/podstatus_test.go && git commit -m "sre-journey: status dos Pods do kubelet em proot

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 7: O provider (`kubelet_proot.go`)

Pod → `SpecPod` (função pura, testada) e o provider do virtual-kubelet em volta.

**Files:**
- Create: `engine/kubelet_proot.go`
- Test: `engine/kubelet_proot_test.go`

- [ ] **Step 1: Os testes que falham** (a tradução Pod → spec)

```go
package main

import (
	"reflect"
	"testing"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

type mapas struct {
	cm  map[string]map[string]string
	sec map[string]map[string][]byte
}

func (m mapas) configMap(ns, nome string) (map[string]string, bool) { d, ok := m.cm[ns+"/"+nome]; return d, ok }
func (m mapas) secret(ns, nome string) (map[string][]byte, bool)   { d, ok := m.sec[ns+"/"+nome]; return d, ok }

func TestSpecDoPod(t *testing.T) {
	img := configImagem{Entrypoint: []string{"/entry.sh"}, Cmd: []string{"nginx"}, Env: []string{"PATH=/usr/bin", "A=imagem"}, WorkingDir: "/srv"}
	m := mapas{cm: map[string]map[string]string{"loja/site": {"COR": "azul"}}, sec: map[string]map[string][]byte{"loja/db": {"senha": []byte("123")}}}
	pod := &corev1.Pod{ObjectMeta: metav1.ObjectMeta{Namespace: "loja", Name: "web-1"}, Spec: corev1.PodSpec{Containers: []corev1.Container{{
		Name: "site", Image: "busybox",
		Env: []corev1.EnvVar{
			{Name: "A", Value: "pod"},
			{Name: "COR", ValueFrom: &corev1.EnvVarSource{ConfigMapKeyRef: &corev1.ConfigMapKeySelector{LocalObjectReference: corev1.LocalObjectReference{Name: "site"}, Key: "COR"}}},
			{Name: "SENHA", ValueFrom: &corev1.EnvVarSource{SecretKeyRef: &corev1.SecretKeySelector{LocalObjectReference: corev1.LocalObjectReference{Name: "db"}, Key: "senha"}}},
		},
	}}}}

	s, pre := specDoPod(pod, "/img", img, m)
	if pre.Razao != "" {
		t.Fatalf("erro inesperado: %+v", pre)
	}
	if !reflect.DeepEqual(s.Argv, []string{"/entry.sh", "nginx"}) || s.Dir != "/srv" || s.Raiz != "/img" {
		t.Errorf("spec = %+v", s)
	}
	quer := []string{"PATH=/usr/bin", "A=pod", "COR=azul", "SENHA=123", "HOSTNAME=web-1"}
	if !reflect.DeepEqual(s.Env, quer) {
		t.Errorf("env = %v, quer %v", s.Env, quer)
	}

	// command troca o entrypoint e zera o Cmd da imagem; args troca só o Cmd
	pod.Spec.Containers[0].Command = []string{"python3"}
	pod.Spec.Containers[0].Args = []string{"-m", "http.server"}
	s, _ = specDoPod(pod, "/img", img, m)
	if !reflect.DeepEqual(s.Argv, []string{"python3", "-m", "http.server"}) {
		t.Errorf("argv = %v", s.Argv)
	}

	// ConfigMap que não existe: o Pod não sobe, como no kubelet
	pod.Spec.Containers[0].Env[1].ValueFrom.ConfigMapKeyRef.Name = "nao-tem"
	if _, pre := specDoPod(pod, "/img", img, m); pre.Razao != "CreateContainerConfigError" {
		t.Errorf("pre = %+v", pre)
	}
}
```

- [ ] **Step 2: Ver falhar**

Run: `go test -run TestSpecDoPod . 2>&1 | tail -5`
Esperado: FAIL, `undefined: specDoPod`.

- [ ] **Step 3: Implementar a tradução**

```go
package main

// O kubelet do modo celular: um provider do virtual-kubelet que sobe cada Pod
// como um processo em proot, com a imagem do cache como raiz.

import (
	"fmt"
	"strings"

	corev1 "k8s.io/api/core/v1"
)

// fonteDeConfig: de onde vêm ConfigMaps e Secrets (no provider, os listers).
type fonteDeConfig interface {
	configMap(ns, nome string) (map[string]string, bool)
	secret(ns, nome string) (map[string][]byte, bool)
}

// specDoPod: o primeiro container do Pod vira o processo. Regras do Docker
// para command/args: command troca o Entrypoint (e descarta o Cmd da
// imagem); args troca só o Cmd.
func specDoPod(pod *corev1.Pod, raiz string, img configImagem, f fonteDeConfig) (SpecPod, erroPre) {
	c := pod.Spec.Containers[0]
	argv := append(append([]string{}, img.Entrypoint...), img.Cmd...)
	if len(c.Command) > 0 {
		argv = append(append([]string{}, c.Command...), c.Args...)
	} else if len(c.Args) > 0 {
		argv = append(append([]string{}, img.Entrypoint...), c.Args...)
	}
	if len(argv) == 0 {
		return SpecPod{}, erroPre{"CreateContainerError", "a imagem não diz o que rodar e o Pod não tem command"}
	}
	env := append([]string{}, img.Env...)
	poe := func(k, v string) {
		for i, kv := range env {
			if strings.HasPrefix(kv, k+"=") {
				env[i] = k + "=" + v
				return
			}
		}
		env = append(env, k+"="+v)
	}
	for _, e := range c.Env {
		switch {
		case e.ValueFrom == nil:
			poe(e.Name, e.Value)
		case e.ValueFrom.ConfigMapKeyRef != nil:
			r := e.ValueFrom.ConfigMapKeyRef
			d, ok := f.configMap(pod.Namespace, r.Name)
			v, tem := d[r.Key]
			if !ok || !tem {
				if r.Optional != nil && *r.Optional {
					continue
				}
				return SpecPod{}, erroPre{"CreateContainerConfigError", fmt.Sprintf("configmap %q not found", r.Name)}
			}
			poe(e.Name, v)
		case e.ValueFrom.SecretKeyRef != nil:
			r := e.ValueFrom.SecretKeyRef
			d, ok := f.secret(pod.Namespace, r.Name)
			v, tem := d[r.Key]
			if !ok || !tem {
				if r.Optional != nil && *r.Optional {
					continue
				}
				return SpecPod{}, erroPre{"CreateContainerConfigError", fmt.Sprintf("secret %q not found", r.Name)}
			}
			poe(e.Name, string(v))
		}
	}
	poe("HOSTNAME", pod.Name)
	dir := img.WorkingDir
	if c.WorkingDir != "" {
		dir = c.WorkingDir
	}
	return SpecPod{Raiz: raiz, Argv: argv, Env: env, Dir: dir, Reinicio: string(pod.Spec.RestartPolicy)}, erroPre{}
}
```

- [ ] **Step 4: Ver passar**

Run: `go test -run TestSpecDoPod . 2>&1 | tail -5`
Esperado: `ok`.

- [ ] **Step 5: O provider em volta**

O bloco de imports do arquivo passa a ser:

```go
import (
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	dto "github.com/prometheus/client_model/go"
	"github.com/virtual-kubelet/virtual-kubelet/errdefs"
	"github.com/virtual-kubelet/virtual-kubelet/node"
	"github.com/virtual-kubelet/virtual-kubelet/node/api"
	"github.com/virtual-kubelet/virtual-kubelet/node/api/statsv1alpha1"
	"github.com/virtual-kubelet/virtual-kubelet/node/nodeutil"
	corev1 "k8s.io/api/core/v1"
	"k8s.io/apimachinery/pkg/api/resource"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes"
	corev1listers "k8s.io/client-go/listers/core/v1"
)
```

E acrescentar ao arquivo:

```go
// Imagens resolve uma imagem para a pasta no cache (baixando se preciso).
type Imagens interface {
	Pasta(ctx context.Context, ref string) (string, error)
}

type providerProot struct {
	rt      *Runtime
	img     Imagens
	cms     corev1listers.ConfigMapLister
	secs    corev1listers.SecretLister
	mu      sync.Mutex
	pods    map[string]*corev1.Pod // ns/nome → o Pod como o provider o vê
	pre     map[string]erroPre
	avisar  func(*corev1.Pod)
}

func chaveDoPod(ns, nome string) string { return ns + "/" + nome }

func (p *providerProot) configMap(ns, nome string) (map[string]string, bool) {
	cm, err := p.cms.ConfigMaps(ns).Get(nome)
	if err != nil {
		return nil, false
	}
	return cm.Data, true
}

func (p *providerProot) secret(ns, nome string) (map[string][]byte, bool) {
	s, err := p.secs.Secrets(ns).Get(nome)
	if err != nil {
		return nil, false
	}
	return s.Data, true
}

func (p *providerProot) CreatePod(ctx context.Context, pod *corev1.Pod) error {
	k := chaveDoPod(pod.Namespace, pod.Name)
	pod = pod.DeepCopy()
	p.mu.Lock()
	p.pods[k] = pod
	p.mu.Unlock()
	go p.subir(context.Background(), k, pod)
	return nil
}

func (p *providerProot) subir(ctx context.Context, k string, pod *corev1.Pod) {
	falha := func(e erroPre) {
		p.mu.Lock()
		p.pre[k] = e
		p.mu.Unlock()
		p.notificar(k)
	}
	raiz, err := p.img.Pasta(ctx, pod.Spec.Containers[0].Image)
	if err != nil {
		falha(erroPre{"ErrImagePull", err.Error()})
		return
	}
	cfg, _ := lerConfigImagem(raiz)
	s, pre := specDoPod(pod, raiz, cfg, p)
	if pre.Razao != "" {
		falha(pre)
		return
	}
	p.rt.Iniciar(k, s)
	p.notificar(k)
}

// notificar manda ao virtual-kubelet o status atual do Pod.
func (p *providerProot) notificar(k string) {
	p.mu.Lock()
	pod, ok := p.pods[k]
	pre := p.pre[k]
	p.mu.Unlock()
	if !ok || p.avisar == nil {
		return
	}
	pod = pod.DeepCopy()
	pod.Status = statusDoPodProot(pod, pre, p.rt.Estado(k), pod.DeletionTimestamp != nil)
	p.avisar(pod)
}

func (p *providerProot) UpdatePod(ctx context.Context, pod *corev1.Pod) error {
	p.mu.Lock()
	p.pods[chaveDoPod(pod.Namespace, pod.Name)] = pod.DeepCopy()
	p.mu.Unlock()
	return nil
}

func (p *providerProot) DeletePod(ctx context.Context, pod *corev1.Pod) error {
	k := chaveDoPod(pod.Namespace, pod.Name)
	p.rt.Parar(k)
	p.mu.Lock()
	delete(p.pods, k)
	delete(p.pre, k)
	p.mu.Unlock()
	return nil
}

func (p *providerProot) GetPod(ctx context.Context, ns, nome string) (*corev1.Pod, error) {
	k := chaveDoPod(ns, nome)
	p.mu.Lock()
	pod, ok := p.pods[k]
	pre := p.pre[k]
	p.mu.Unlock()
	if !ok {
		return nil, errNaoAchou(k)
	}
	pod = pod.DeepCopy()
	pod.Status = statusDoPodProot(pod, pre, p.rt.Estado(k), pod.DeletionTimestamp != nil)
	return pod, nil
}

func (p *providerProot) GetPodStatus(ctx context.Context, ns, nome string) (*corev1.PodStatus, error) {
	pod, err := p.GetPod(ctx, ns, nome)
	if err != nil {
		return nil, err
	}
	return &pod.Status, nil
}

func (p *providerProot) GetPods(ctx context.Context) ([]*corev1.Pod, error) {
	p.mu.Lock()
	ks := make([]string, 0, len(p.pods))
	for k := range p.pods {
		ks = append(ks, k)
	}
	p.mu.Unlock()
	var out []*corev1.Pod
	for _, k := range ks {
		ns, nome, _ := strings.Cut(k, "/")
		if pod, err := p.GetPod(ctx, ns, nome); err == nil {
			out = append(out, pod)
		}
	}
	return out, nil
}

// NotifyPods: o virtual-kubelet registra aqui; um laço avisa a cada 2 s
// (pega CrashLoop, reinícios e Pods que terminaram).
func (p *providerProot) NotifyPods(ctx context.Context, f func(*corev1.Pod)) {
	p.avisar = f
	go func() {
		t := time.NewTicker(2 * time.Second)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
			p.mu.Lock()
			ks := make([]string, 0, len(p.pods))
			for k := range p.pods {
				ks = append(ks, k)
			}
			p.mu.Unlock()
			for _, k := range ks {
				p.notificar(k)
			}
		}
	}()
}

func (p *providerProot) GetContainerLogs(ctx context.Context, ns, nome, cont string, o api.ContainerLogOpts) (io.ReadCloser, error) {
	b, err := os.ReadFile(p.rt.Log(chaveDoPod(ns, nome)))
	if err != nil {
		return nil, errNaoAchou(ns + "/" + nome)
	}
	linhas := strings.SplitAfter(string(b), "\n")
	if o.Tail > 0 && o.Tail < len(linhas) {
		linhas = linhas[len(linhas)-o.Tail-1:]
	}
	return io.NopCloser(strings.NewReader(strings.Join(linhas, ""))), nil
}

func (p *providerProot) RunInContainer(ctx context.Context, ns, nome, cont string, cmd []string, a api.AttachIO) error {
	return fmt.Errorf("kubectl exec chega na etapa 2 do modo celular")
}
func (p *providerProot) AttachToContainer(ctx context.Context, ns, nome, cont string, a api.AttachIO) error {
	return fmt.Errorf("kubectl attach não existe no modo celular")
}
func (p *providerProot) GetStatsSummary(context.Context) (*statsv1alpha1.Summary, error) {
	return &statsv1alpha1.Summary{}, nil
}
func (p *providerProot) GetMetricsResource(context.Context) ([]*dto.MetricFamily, error) { return nil, nil }
func (p *providerProot) PortForward(ctx context.Context, ns, pod string, porta int32, s io.ReadWriteCloser) error {
	return fmt.Errorf("kubectl port-forward chega na etapa 2 do modo celular")
}
```

E o erro "não achou" que o virtual-kubelet entende (pacote `errdefs`):

```go
func errNaoAchou(k string) error { return errdefs.NotFoundf("pod %s não está no nó", k) }
```

Conferir os nomes com `go doc`, antes de compilar:

```bash
go doc github.com/virtual-kubelet/virtual-kubelet/errdefs NotFoundf
go doc github.com/virtual-kubelet/virtual-kubelet/node/api ContainerLogOpts | grep Tail
go doc github.com/virtual-kubelet/virtual-kubelet/node NaiveNodeProvider
```

Esperado: as três existem (`Tail int`). Se `NaiveNodeProvider` não existir, implementar `node.NodeProvider` à mão: `Ping(ctx) error { return nil }` e `NotifyNodeStatus(ctx, func(*corev1.Node)) {}`.

- [ ] **Step 6: Ligar o nó**

```go
const nomeDoNoProot = "sj-proot"

// ligarKubelet registra o nó e serve a API do kubelet (logs) em
// 127.0.0.1:10250 com o certificado assinado pela CA do k3s.
func ligarKubelet(ctx context.Context, cli kubernetes.Interface, rt *Runtime, img Imagens, certPEM, chavePEM []byte) error {
	var prov *providerProot
	nfn := func(cfg nodeutil.ProviderConfig) (nodeutil.Provider, node.NodeProvider, error) {
		prov = &providerProot{rt: rt, img: img, cms: cfg.ConfigMaps, secs: cfg.Secrets,
			pods: map[string]*corev1.Pod{}, pre: map[string]erroPre{}}
		n := cfg.Node
		n.Labels = map[string]string{"kubernetes.io/hostname": nomeDoNoProot, "kubernetes.io/os": "linux",
			"kubernetes.io/arch": "arm64", "type": "virtual-kubelet", "sre-journey/runtime": "proot"}
		recursos := corev1.ResourceList{corev1.ResourceCPU: resource.MustParse("4"),
			corev1.ResourceMemory: resource.MustParse("2Gi"), corev1.ResourcePods: resource.MustParse("30")}
		n.Status.Capacity, n.Status.Allocatable = recursos, recursos
		n.Status.Addresses = []corev1.NodeAddress{{Type: corev1.NodeInternalIP, Address: "127.0.0.1"}, {Type: corev1.NodeHostName, Address: nomeDoNoProot}}
		n.Status.DaemonEndpoints.KubeletEndpoint.Port = 10250
		n.Status.NodeInfo = corev1.NodeSystemInfo{KubeletVersion: "v1.31.4-sj", ContainerRuntimeVersion: "proot://5.1",
			OSImage: "SRE Journey (celular)", OperatingSystem: "linux", Architecture: "arm64"}
		n.Status.Conditions = []corev1.NodeCondition{{Type: corev1.NodeReady, Status: corev1.ConditionTrue, Reason: "KubeletReady",
			Message: "kubelet do SRE Journey: Pods são processos em proot", LastHeartbeatTime: metav1.Now(), LastTransitionTime: metav1.Now()}}
		return prov, node.NaiveNodeProvider{}, nil
	}
	tlsPar, err := tlsDoKubelet(certPEM, chavePEM)
	if err != nil {
		return err
	}
	n, err := nodeutil.NewNode(nomeDoNoProot, nfn, nodeutil.WithClient(cli),
		func(c *nodeutil.NodeConfig) error {
			c.HTTPListenAddr = "127.0.0.1:10250"
			c.TLSConfig = tlsPar
			c.NumWorkers = 2
			return nil
		})
	if err != nil {
		return fmt.Errorf("kubelet: %w", err)
	}
	go func() {
		if err := n.Run(ctx); err != nil && ctx.Err() == nil {
			log.Printf("kubelet: %v", err)
		}
		rt.PararTodos()
	}()
	return n.WaitReady(ctx, time.Minute)
}
```

Antes de compilar, conferir os campos: `go doc github.com/virtual-kubelet/virtual-kubelet/node/nodeutil NodeConfig | grep -n "NumWorkers\|TLSConfig\|HTTPListenAddr"`. Se `NumWorkers` não existir, tirar a linha.

E o TLS (`tlsDoKubelet`): o par vem da Task 8.

```go
func tlsDoKubelet(certPEM, chavePEM []byte) (*tls.Config, error) {
	par, err := tls.X509KeyPair(certPEM, chavePEM)
	if err != nil {
		return nil, fmt.Errorf("certificado do kubelet: %w", err)
	}
	return &tls.Config{Certificates: []tls.Certificate{par}, MinVersion: tls.VersionTLS12}, nil
}
```

- [ ] **Step 7: Compila e os testes passam**

Run: `go build ./... && go vet . && go test -run 'TestSpecDoPod|TestStatusDoPodProot|TestPod' . 2>&1 | tail -5`
Esperado: `ok`.

- [ ] **Step 8: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine/kubelet_proot.go sre-journey/engine/kubelet_proot_test.go && git commit -m "sre-journey: kubelet do modo celular (provider proot do virtual-kubelet)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 8: O k3s e as imagens no `Proot`

**Files:**
- Modify: `engine/proot.go` (struct `Proot`, `CreateNode` linhas 80-183)
- Create: `engine/cluster_proot.go`
- Test: `engine/cluster_proot_test.go`

- [ ] **Step 1: Os testes que falham**

```go
package main

import (
	"crypto/x509"
	"encoding/pem"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func TestArgsDoK3s(t *testing.T) {
	a := argsDoK3s("127.77.0.20", "cluster-1")
	for _, quer := range []string{"server", "--cluster-init", "--disable-agent", "--node-ip=127.77.0.20", "--advertise-address=127.77.0.20", "--tls-san=127.77.0.20", "--tls-san=cluster-1", "--write-kubeconfig-mode=644"} {
		if !slices.Contains(a, quer) {
			t.Errorf("falta %s em %v", quer, a)
		}
	}
}

func TestImagensDoProot(t *testing.T) {
	raiz := t.TempDir()
	im := &imagensProot{raiz: raiz, cache: t.TempDir()}
	for _, ref := range []string{"docker.io/sre-journey/node:0.1", "sre-journey/node:0.1"} {
		if d, err := im.Pasta(t.Context(), ref); err != nil || d != raiz {
			t.Errorf("%s → %s %v, quer o Ubuntu do jogo", ref, d, err)
		}
	}
	// versão que não existe da imagem do jogo: ErrImagePull, sem internet
	if _, err := im.Pasta(t.Context(), "docker.io/sre-journey/node:0.9"); err == nil || !strings.Contains(err.Error(), "0.9") {
		t.Errorf("node:0.9 deveria falhar dizendo a versão: %v", err)
	}
}

func TestCertDoKubelet(t *testing.T) {
	ca, chave := caDeTeste(t)
	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, "server-ca.crt"), ca, 0o644)
	os.WriteFile(filepath.Join(dir, "server-ca.key"), chave, 0o600)
	cert, key, err := certDoKubelet(dir)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := pem.Decode(cert)
	c, _ := x509.ParseCertificate(b.Bytes)
	if !slices.ContainsFunc(c.IPAddresses, func(ip net.IP) bool { return ip.String() == "127.0.0.1" }) {
		t.Errorf("cert sem 127.0.0.1: %v", c.IPAddresses)
	}
	if _, err := tlsDoKubelet(cert, key); err != nil {
		t.Error(err)
	}
}
```

com o ajudante (mesmo arquivo; importar `crypto/ecdsa`, `crypto/elliptic`, `crypto/rand`, `math/big`, `net`, `time`):

```go
func caDeTeste(t *testing.T) (certPEM, chavePEM []byte) {
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tpl := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "k3s-server-ca"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour), IsCA: true,
		KeyUsage: x509.KeyUsageCertSign, BasicConstraintsValid: true}
	der, _ := x509.CreateCertificate(rand.Reader, tpl, tpl, &k.PublicKey, k)
	kd, _ := x509.MarshalECPrivateKey(k)
	return pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: kd})
}
```

(+ `crypto/x509/pkix`).

- [ ] **Step 2: Ver falhar**

Run: `go test -run 'TestArgsDoK3s|TestImagensDoProot|TestCertDoKubelet' . 2>&1 | tail -5`
Esperado: FAIL, `undefined: argsDoK3s`.

- [ ] **Step 3: Implementar `cluster_proot.go`**

```go
package main

// O cluster do modo celular: o k3s server (só o control plane) roda numa
// máquina proot; os Pods vão para o kubelet da engine (kubelet_proot.go).

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"fmt"
	"math/big"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const dadosDoK3s = "/root/k3s"

// argsDoK3s: as flags que a prova de 2026-12-08 mostrou funcionar no proot.
// --cluster-init: etcd embutido (o kine quebra no chmod do unix socket);
// --node-ip explícito: o Android esconde /proc/net e o k3s não acha rota.
// O kubeconfig do jogador aponta para o nome da máquina (o /etc/hosts leva
// ao IP de loopback): o certificado precisa dos dois.
func argsDoK3s(ip, nome string) []string {
	return []string{"server", "--cluster-init", "--disable-agent",
		"--disable=traefik,servicelb,metrics-server,local-storage",
		"--data-dir=" + dadosDoK3s,
		"--node-ip=" + ip, "--advertise-address=" + ip, "--tls-san=" + ip, "--tls-san=" + nome,
		"--write-kubeconfig-mode=644"}
}

// imagensProot: a imagem das máquinas do jogo é o Ubuntu que o APK traz; as
// outras vêm do registry, uma vez.
type imagensProot struct {
	raiz, cache string
	versao      string // a versão de sre-journey/node que existe (as fases usam 0.1)
}

func (im *imagensProot) Pasta(ctx context.Context, ref string) (string, error) {
	r := parseRef(ref)
	if r.Registry == "registry-1.docker.io" && r.Repo == "sre-journey/node" {
		v := im.versao
		if v == "" {
			v = "0.1"
		}
		if r.Tag != v {
			return "", fmt.Errorf("failed to pull image %q: docker.io/sre-journey/node:%s: not found", ref, r.Tag)
		}
		return im.raiz, nil
	}
	c, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()
	return baixarImagem(c, http.DefaultClient, "https", im.cache, r, "arm64")
}

// certDoKubelet: o apiserver do k3s fala com o kubelet (kubectl logs)
// conferindo a CA dele; o nosso certificado sai assinado por ela.
func certDoKubelet(dirTLS string) (certPEM, chavePEM []byte, err error) {
	caPEM, err := os.ReadFile(filepath.Join(dirTLS, "server-ca.crt"))
	if err != nil {
		return nil, nil, err
	}
	caKeyPEM, err := os.ReadFile(filepath.Join(dirTLS, "server-ca.key"))
	if err != nil {
		return nil, nil, err
	}
	ca, err := tls.X509KeyPair(caPEM, caKeyPEM)
	if err != nil {
		return nil, nil, err
	}
	caCert, err := x509.ParseCertificate(ca.Certificate[0])
	if err != nil {
		return nil, nil, err
	}
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tpl := &x509.Certificate{SerialNumber: big.NewInt(time.Now().UnixNano()), Subject: pkix.Name{CommonName: nomeDoNoProot},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().AddDate(1, 0, 0),
		KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}, DNSNames: []string{nomeDoNoProot}}
	der, err := x509.CreateCertificate(rand.Reader, tpl, caCert, &k.PublicKey, ca.PrivateKey)
	if err != nil {
		return nil, nil, err
	}
	kd, _ := x509.MarshalECPrivateKey(k)
	return pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}),
		pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: kd}), nil
}

// lancadorProot: cada Pod no seu proot, com a imagem como raiz. As pastas
// graváveis (/tmp, /run) são do Pod: a imagem do jogo é compartilhada.
func (p *Proot) lancadorProot(dirPods string) Lancador {
	return func(s SpecPod, saida *os.File) *exec.Cmd {
		id := strings.ReplaceAll(filepath.Base(saida.Name()), ".log", "")
		priv := filepath.Join(dirPods, id)
		os.MkdirAll(filepath.Join(priv, "tmp"), 0o1777)
		os.MkdirAll(filepath.Join(priv, "run"), 0o755)
		args := []string{"--kill-on-exit", "--link2symlink", "-0", "-r", s.Raiz,
			"-b", "/dev", "-b", "/proc", "-b", "/sys", "-b", "/dev/urandom:/dev/random",
			"-b", filepath.Join(priv, "tmp") + ":/tmp", "-b", filepath.Join(priv, "run") + ":/run"}
		for host, alvo := range s.Binds {
			args = append(args, "-b", host+":"+alvo)
		}
		dir := s.Dir
		if dir == "" {
			dir = "/"
		}
		args = append(args, "-w", dir, "/usr/bin/env", "-i")
		args = append(args, s.Env...)
		args = append(args, s.Argv...)
		c := exec.Command(p.Bin, args...)
		c.Env = append(os.Environ(), "LD_LIBRARY_PATH="+p.Lib, "PROOT_LOADER="+p.Loader, "PROOT_TMP_DIR="+filepath.Join(p.Dados, "tmp"))
		c.Stdout, c.Stderr = saida, saida
		return c
	}
}
```

(acrescentar `"os/exec"` aos imports.) O `/usr/bin/env` precisa existir na imagem: existe no Ubuntu e no busybox (`/usr/bin/env` é link do busybox). Imagem sem `env` (distroless) fica fora da etapa 1.

- [ ] **Step 4: `Proot` ganha o k3s**

Em `engine/proot.go`, no struct `Proot` acrescentar o campo:

```go
	K3s string // o binário do k3s (no APK: libk3s.so); vazio = sem fases de cluster
```

Em `CreateNode`, trocar a primeira checagem:

```go
	if s.Systemd || (s.Privileged && s.Image != k3sImage) {
		return "", errSoNoPC
	}
```

Nos `args` do proot (linha ~135), passar a usar `--link2symlink` e o binário do k3s em toda máquina (o k3s é multicall: chamado como `kubectl`, é o kubectl):

```go
	args := append([]string{}, "--kill-on-exit", "--link2symlink", "-0", "-r", dir,
		"-b", "/dev", "-b", "/proc", "-b", "/sys", "-b", "/dev/urandom:/dev/random",
		"-b", p.Agente+":/sj/agente", "-w", "/root")
	if p.K3s != "" {
		args = append(args, "-b", p.K3s+":/usr/local/bin/k3s", "-b", p.K3s+":"+kubeBinDir+"/kubectl")
	}
```

E no fim de `CreateNode`, no lugar do `return s.Name, nil` dentro do laço do `/ping`:

```go
		if r, err := http.Get(p.url(n, "/ping")); err == nil {
			r.Body.Close()
			if s.Image == k3sImage {
				return s.Name, p.subirK3s(ctx, s)
			}
			return s.Name, nil
		}
```

com, em `cluster_proot.go`:

```go
// subirK3s liga o control plane em segundo plano dentro da máquina; o
// clusterLoop espera o kubeconfig aparecer, igual ao Docker.
func (p *Proot) subirK3s(ctx context.Context, s NodeSpec) error {
	linha := "mkdir -p /etc/rancher/k3s && setsid nohup k3s " + strings.Join(argsDoK3s(s.IP, s.Name), " ") +
		" --write-kubeconfig=/etc/rancher/k3s/k3s.yaml > /var/log/k3s.log 2>&1 < /dev/null &"
	out, code, err := p.Run(ctx, s.Name, "sh", "-c", linha)
	if err != nil || code != 0 {
		return fmt.Errorf("ligando o k3s: %v %s", err, out)
	}
	return nil
}
```

E as máquinas comuns do jogo ganham o `kubectl` no PATH: no `CreateNode`, junto dos outros `os.WriteFile` de `/usr/local/bin`:

```go
	if p.K3s != "" {
		_ = os.Symlink(kubeBinDir+"/kubectl", filepath.Join(dir, "usr", "local", "bin", "kubectl"))
		_ = os.MkdirAll(filepath.Join(dir, strings.TrimPrefix(kubeBinDir, "/")), 0o755)
	}
```

(a pasta precisa existir para o `-b` do proot montar o arquivo nela).

- [ ] **Step 5: Ver passar**

Run: `go test -run 'TestArgsDoK3s|TestImagensDoProot|TestCertDoKubelet' . 2>&1 | tail -5 && go test ./... 2>&1 | tail -3`
Esperado: `ok` nos dois.

- [ ] **Step 6: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine/cluster_proot.go sre-journey/engine/cluster_proot_test.go sre-journey/engine/proot.go && git commit -m "sre-journey: k3s, imagens e lançador de Pods no modo celular

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 9: Ligar no jogo (`clusterLoop`, fases, flag)

**Files:**
- Modify: `engine/kube.go:270-347` (`clusterLoop`)
- Modify: `engine/proot.go:536-554` (`soNoPC`, `cabeNoCelular`)
- Modify: `engine/main.go:43-77`
- Test: `engine/proot_test.go` (criar se não existir; conferir com `ls engine/proot_test.go`)

- [ ] **Step 1: O teste que falha** (quais fases entram no celular)

```go
func TestFasesDeClusterNoCelular(t *testing.T) {
	levels, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	celularComK3s = true
	defer func() { celularComK3s = false }()
	tem := map[string]bool{}
	for _, l := range soNoCelular(levels) {
		tem[l.ID] = true
	}
	for _, id := range []string{"k8s-01-entrando-no-cluster", "k8s-03-deployment", "k8s-05-quando-cai"} {
		if !tem[id] {
			t.Errorf("%s deveria rodar no celular", id)
		}
	}
	for _, id := range []string{"k8s-02-service"} {
		if tem[id] {
			t.Errorf("%s ainda não roda no celular (Service é da etapa 2)", id)
		}
	}
	celularComK3s = false
	for _, l := range soNoCelular(levels) {
		if l.temCluster() {
			t.Errorf("sem k3s no APK, %s não pode entrar", l.ID)
		}
	}
}
```

Antes de rodar, conferir o id da fase 1.3: `grep -h "^id:" niveis/01-03*.yaml` e trocar `k8s-02-service` pelo id real.

- [ ] **Step 2: Ver falhar**

Run: `go test -run TestFasesDeClusterNoCelular . 2>&1 | tail -5`
Esperado: FAIL, `undefined: celularComK3s`.

- [ ] **Step 3: Implementar a regra das fases**

Em `engine/proot.go`:

```go
// fasesDeClusterNoCelular: as fases de cluster que o kubelet em proot já
// aguenta (etapa 1: sem Service, sem exec, sem limites). Cada etapa nova
// acrescenta as dela quando o e2e no tablet passa.
var fasesDeClusterNoCelular = map[string]bool{
	"k8s-01-entrando-no-cluster": true,
	"k8s-03-deployment":          true,
	"k8s-05-quando-cai":          true,
}

// celularComK3s: o APK trouxe o binário do k3s (flag -proot-k3s).
var celularComK3s bool
```

e `cabeNoCelular` vira:

```go
func (l *Level) cabeNoCelular() bool {
	if len(l.Nos) == 0 || len(l.Baixar) > 0 || soNoPC[l.ID] != "" {
		return false
	}
	if fasesDeClusterNoCelular[l.ID] {
		return celularComK3s
	}
	for _, n := range l.Nos {
		if n.Tipo != "" {
			return false
		}
	}
	return l.Certificacao == "lep-1" || l.Certificacao == "" && l.Ato == 0
}
```

- [ ] **Step 4: Flag e campo**

Em `engine/main.go`, junto das outras flags do proot:

```go
	prootK3s := flag.String("proot-k3s", "", "modo celular: o binário do k3s (liga as fases de cluster)")
```

e na criação do `Proot`:

```go
		pr := &Proot{Bin: *prootBin, Loader: *prootLoader, Lib: *prootLib, Dados: *prootDados,
			Raiz: filepath.Join(*prootDados, "ubuntu"), Agente: eu, K3s: *prootK3s}
		celularComK3s = *prootK3s != ""
```

(a linha `celularComK3s = ...` vem **antes** de `levels = soNoCelular(levels)`).

- [ ] **Step 5: O `clusterLoop` no proot**

Em `engine/kube.go`, no `clusterLoop`, trocar o bloco do `cp` do kubectl:

```go
	pr, ehProot := g.docker.(*Proot)
	c, cancel := context.WithTimeout(ctx, 60*time.Second)
	if !ehProot {
		if _, code, err := g.docker.Run(c, n.id, "cp", "/bin/k3s", kubeBinDir+"/kubectl"); err != nil || code != 0 {
			log.Printf("cluster: copiando o kubectl: %v (código %d)", err, code)
		}
	}
```

e o bloco do `importarImagens`:

```go
	switch {
	case ehProot:
		if err := g.ligarKubeletProot(ctx, pr, n, cfg); err != nil {
			falhou(err)
			return
		}
	case !ehProd:
		go g.importarImagens(ctx, n)
	}
```

Com, em `cluster_proot.go`:

```go
// ligarKubeletProot: o kubelet da engine entra no cluster que acabou de subir.
func (g *Game) ligarKubeletProot(ctx context.Context, p *Proot, n *node, cfg kubeconfig) error {
	dirMaq := filepath.Join(p.Dados, "maquinas", n.spec.Name)
	cert, chave, err := certDoKubelet(filepath.Join(dirMaq, dadosDoK3s, "server", "tls"))
	if err != nil {
		return fmt.Errorf("kubelet: %w", err)
	}
	cli, err := clientsetDe(cfg, "https://"+n.spec.IP+":6443")
	if err != nil {
		return err
	}
	rt := NovoRuntime(filepath.Join(p.Dados, "pods"), p.lancadorProot(filepath.Join(p.Dados, "pods", "raiz")))
	im := &imagensProot{raiz: p.Raiz, cache: filepath.Join(p.Dados, "imagens")}
	os.MkdirAll(im.cache, 0o755)
	if err := ligarKubelet(ctx, cli, rt, im, cert, chave); err != nil {
		return err
	}
	g.emit(Event{Kind: "kube", Node: n.spec.Name, OK: true, Text: "kubelet do celular no ar: os Pods rodam como processos em proot"})
	return nil
}

// clientsetDe: o client-go com o certificado do admin do kubeconfig do k3s.
func clientsetDe(cfg kubeconfig, url string) (kubernetes.Interface, error) {
	dec := func(s string) []byte { b, _ := base64.StdEncoding.DecodeString(s); return b }
	rc := &rest.Config{Host: url, TLSClientConfig: rest.TLSClientConfig{
		CAData: dec(cfg.Clusters[0].Cluster.CA), CertData: dec(cfg.Users[0].User.Cert), KeyData: dec(cfg.Users[0].User.Key)}}
	return kubernetes.NewForConfig(rc)
}
```

(imports: `"encoding/base64"`, `"k8s.io/client-go/kubernetes"`, `"k8s.io/client-go/rest"`.) A pasta de dados do k3s fica dentro da máquina (`maquinas/cluster-1/root/k3s`), então a engine lê a CA direto do disco.

- [ ] **Step 6: Ver passar e compilar para o celular**

Run: `go test ./... 2>&1 | tail -3 && CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o /tmp/claude-1000/s/753743317630/scratchpad/sj-arm64 . && ls -la /tmp/claude-1000/s/753743317630/scratchpad/sj-arm64 | awk '{print $5}'`
Esperado: `ok`; o binário arm64 (anotar o tamanho: o client-go deve somar ~30 MB).

- [ ] **Step 7: Commit**

```bash
cd ~/open-labs && git add sre-journey/engine && git commit -m "sre-journey: fases 1.1, 1.2 e 1.8 no celular com o kubelet em proot

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 10: O k3s no APK

O Android só deixa executar binário que veio na pasta de bibliotecas do app; o k3s entra como `libk3s.so`, igual ao proot.

**Files:**
- Modify: `android/build.sh` (perto da linha 61, onde o engine vira `libsjengine.so`)
- Modify: `android/src/dev/srejourney/Motor.java:72-79`

- [ ] **Step 1: Baixar o k3s no build, com hash**

Em `android/build.sh`, depois da linha que gera `libsjengine.so`:

```bash
# o control plane das fases de cluster: o k3s arm64 roda dentro do proot
baixa https://github.com/k3s-io/k3s/releases/download/v1.31.4%2Bk3s1/k3s-arm64 \
  eff4cc82c8c057bd2dc432025b933616637dcf3df91e9e06720d9208743640d3 "$L/libk3s.so"
chmod 755 "$L/libk3s.so"
```

(o hash é o do binário usado na prova; conferir com `sha256sum /tmp/claude-1000/s/753743317630/scratchpad/k3s/k3s-arm64`.)

- [ ] **Step 2: Passar a flag**

Em `Motor.java`, na lista de argumentos, depois de `"-proot-lib", lib,`:

```java
                "-proot-k3s", lib + "/libk3s.so",
```

- [ ] **Step 3: Build e instalar**

```bash
cd ~/open-labs/sre-journey && make apk 2>&1 | tail -3 && ls -la bin/*.apk | awk '{print $5, $9}' && adb install -r bin/sre-journey.apk
```

(conferir o nome exato do APK com `ls bin/*.apk`.) Esperado: `Success`. Anotar o tamanho do APK.

- [ ] **Step 4: Commit**

```bash
cd ~/open-labs && git add sre-journey/android && git commit -m "sre-journey: k3s arm64 no APK

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
```

---

### Task 11: Prova no tablet e e2e

**Files:**
- Modify: `e2e/celular.cjs`
- Modify: `sre-journey/README.md` (seção do celular/tablet)

- [ ] **Step 1: Prova manual pela UI**

Abrir o app no tablet, entrar na fase 1.1 (Entrando no cluster) e, no terminal da `estacao`:

```bash
kubectl config use-context sj && kubectl get nodes -o wide
```

Esperado: o nó `sj-proot`, `Ready`, runtime `proot://5.1`. Logs da engine se não subir: `adb logcat -d | grep -i "sjengine\|cluster\|kubelet" | tail -30`.

Depois, fase 1.8: `kubectl get pods -n loja` mostra `api-...` em `ErrImagePull`; `kubectl logs -n loja deploy/site` mostra a saída do servidor; trocar a imagem para `node:0.1` (`kubectl set image -n loja deploy/api '*=docker.io/sre-journey/node:0.1'`) deixa o `api` `Running` — **só se a Task 1 disse que porta 80 abre**; se não, a 1.8 já saiu da lista na Task 1.

- [ ] **Step 2: Medir a memória**

```bash
adb shell 'ps -A -o RSS,NAME | grep -E "libk3s|libproot|libsjengine" | sort -rn | head -8'
```

Anotar na spec (seção "5. Memória"): k3s, engine (com o kubelet) e a soma dos Pods da fase 1.2 com 3 réplicas.

- [ ] **Step 3: O e2e joga as fases**

Em `e2e/celular.cjs`, seguir o padrão das fases que já estão lá (cada fase: abrir pelo menu de níveis, digitar comandos no terminal, esperar a tela de fase concluída). Comandos por fase, na ordem dos objetivos:

```js
const FASES_DE_CLUSTER = {
  'k8s-01-entrando-no-cluster': [
    'kubectl config use-context sj',
    'kubectl get nodes',
    'kubectl get namespaces',
    'kubectl create namespace loja',
    'kubectl config set-context --current --namespace loja',
  ],
  'k8s-03-deployment': [
    'kubectl config use-context sj && kubectl config set-context --current --namespace loja',
    'kubectl create deployment web --image=docker.io/sre-journey/node:0.1 -- sleep infinity',
    'kubectl get deploy,pods',
    'kubectl scale deployment web --replicas=3',
    'sleep 8; kubectl delete pod $(kubectl get pods -o name | grep web- | head -1 | cut -d/ -f2)',
  ],
  'k8s-05-quando-cai': [
    'kubectl config use-context sj && kubectl config set-context --current --namespace loja',
    'kubectl get pods',
    'kubectl describe pod -l app=api',
    'kubectl logs deploy/site',
    "kubectl set image deploy/api '*=docker.io/sre-journey/node:0.1'",
  ],
};
```

Confirmar cada lista contra os objetivos do YAML (`grep -n "check:" niveis/01-0{1,2,8}*.yaml`) e as dicas de cada fase antes de rodar: o nome do Deployment, o namespace e a imagem precisam bater com o que o juiz confere. Rodar contra o tablet com a porta do app redirecionada:

```bash
adb forward tcp:7780 tcp:7777 && cd ~/open-labs/sre-journey/e2e && NODE_PATH=/tmp/claude-1000/s/753743317630/scratchpad/pw/node_modules SJ_URL=http://127.0.0.1:7780/ node celular.cjs 2>&1 | tail -15
```

(conferir a porta do app com `grep -n '"-addr"' ../android/src/dev/srejourney/Motor.java`.) Esperado: as três fases concluídas.

- [ ] **Step 4: README**

Na seção do celular do `sre-journey/README.md`, acrescentar:

```markdown
**Cluster no celular (etapa 1).** O APK traz o k3s: as fases 1.1, 1.2 e 1.8
rodam com um Kubernetes de verdade (API, etcd, scheduler, `kubectl`
inteiro). O que muda é o nó: o kubelet é do jogo, e cada Pod é um processo
em proot com a imagem como raiz. Imagens além da do jogo são baixadas do
Docker Hub na primeira vez (precisa de internet uma vez). Ainda não:
Service, `kubectl exec`, `port-forward`, limites de memória e probes.
```

- [ ] **Step 5: Commit e PR**

```bash
cd ~/open-labs && git add sre-journey/e2e/celular.cjs sre-journey/README.md docs/superpowers/specs/2026-12-08-android-k8s-proot-design.md && git commit -m "sre-journey: e2e das fases de cluster no celular

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw"
git push -u origin sre-journey-tablet
gh pr create --title "SRE Journey no tablet: cluster em proot (etapa 1)" --body "$(cat <<'EOF'
- k3s server em proot e kubelet próprio (virtual-kubelet): Pods são processos em proot
- cache de imagens OCI + download do Docker Hub (arm64)
- fases 1.1, 1.2 e 1.8 no APK, com e2e no Tab S10 FE
- build arm64, fix do prazo do boot, PWA e README do tablet

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01HYqFHsanJpJ8AAhgrXtaZw
EOF
)"
```

Mesclar depois do CI verde (`gh pr checks --watch` e `gh pr merge --squash`).
