package main

// O prod da Nuvenzinha: um nó k3s que sobrevive entre as fases (tipo: prod).
// O estado do k3s (o banco, as imagens, os volumes dos Pods) mora no volume
// sj-prod-k3s, então o que você commitou no Gitea continua lá na próxima fase,
// mesmo com o engine reiniciado. Na primeira vez o engine sobe a plataforma
// base (prod/): o Argo CD, o Gitea com o repositório plataforma e a Application
// que liga os dois; a loja e a observabilidade vêm do repositório, pelo Argo.
//
// O container não leva o rótulo sre-journey (o começo de cada fase remove tudo
// o que tem esse rótulo). Quando o jogo para, o prod é desligado, não apagado.
// "Recriar o prod" apaga o container e o volume, e a próxima fase sobe do zero.

import (
	"archive/tar"
	"bytes"
	"context"
	"embed"
	"fmt"
	"io/fs"
	"log"
	"strings"
	"time"
)

//go:embed prod
var prodFS embed.FS

const (
	prodNome = "prod"
	prodIP   = "10.77.0.50"
	// o kubectl config use-context nuvenzinha da estação
	prodCluster  = "nuvenzinha-prod"
	prodContexto = "nuvenzinha"
	prodVolume   = "sj-prod-k3s"
	// a versão da plataforma base: subir este número faz o prod antigo ser
	// tratado como "sem plataforma" (o jogador precisa recriar)
	prodVersao = "1"
	// onde o engine marca que a plataforma já subiu
	prodMarca = "sj-prod"
	// o usuário do Gitea (o dono do repositório plataforma)
	prodGitUsuario = "plantao"
	prodGitSenha   = "plantao123"
	prodRepo       = "http://gitea.gitea.svc:3000/" + prodGitUsuario + "/plataforma.git"
)

// As imagens da plataforma, levadas do Docker do host para o containerd do nó
// uma vez só (ficam no volume): sobe sem internet depois da primeira vez.
var prodImagens = []string{
	"docker.io/rancher/local-path-provisioner:v0.0.30",
	"docker.io/rancher/mirrored-library-busybox:1.36.1",
	"quay.io/argoproj/argocd:v3.2.1",
	"public.ecr.aws/docker/library/redis:8.2.2-alpine",
	"docker.gitea.com/gitea:1.25.2-rootless",
	"quay.io/prometheus/prometheus:v3.13.1",
	"quay.io/prometheus/alertmanager:v0.29.0",
	"docker.io/grafana/grafana:13.1.0",
	"docker.io/library/nginx:1.29-alpine",
}

func (n LevelNode) prod() bool { return n.Tipo == "prod" }

// ProdFalha: o commit ruim que abre o incidente (prod_falha: na fase).
type ProdFalha struct {
	Autor    string `yaml:"autor"`
	Email    string `yaml:"email"`
	Mensagem string `yaml:"mensagem"`
	Script   string `yaml:"script"` // bash, na raiz do repositório plataforma
}

// temProd: a fase roda no prod da Nuvenzinha.
func (l *Level) temProd() bool {
	for _, n := range l.Nos {
		if n.prod() {
			return true
		}
	}
	return false
}

// prodSpec: o nó k3s de sempre, com o estado num volume com nome, sem o rótulo
// das fases e com o armazenamento local ligado (o Gitea guarda o git num PVC).
func prodSpec(ln LevelNode) NodeSpec {
	s := k3sSpec(ln)
	s.Labels = map[string]string{"sre-journey-prod": "1", "sre-journey.node": ln.Nome}
	s.Binds = append(s.Binds, prodVolume+":/var/lib/rancher/k3s")
	for i, a := range s.Cmd {
		if strings.HasPrefix(a, "--disable=") {
			s.Cmd[i] = "--disable=traefik,metrics-server"
		}
	}
	return s
}

// subirProd devolve o id do container do prod: reaproveita o que já existe
// (ligando se estava desligado) ou cria um novo em cima do volume.
func (g *Game) subirProd(ctx context.Context, ln LevelNode) (string, NodeSpec, error) {
	spec := prodSpec(ln)
	id, existe, rodando, err := g.docker.EstadoDe(ctx, "sj-"+ln.Nome)
	if err != nil {
		return "", spec, err
	}
	if existe {
		if !rodando {
			g.emit(Event{Kind: "info", Text: "ligando o prod da Nuvenzinha (o que você fez continua lá)"})
			if err := g.docker.Ligar(ctx, id); err != nil {
				return "", spec, fmt.Errorf("ligando o prod: %w", err)
			}
		}
		return id, spec, nil
	}
	g.emit(Event{Kind: "info", Text: "criando o prod da Nuvenzinha (só da primeira vez, leva uns minutos)"})
	id, err = g.docker.CreateNode(ctx, spec)
	if err != nil {
		return "", spec, fmt.Errorf("criando o prod: %w", err)
	}
	return id, spec, nil
}

// prodPronto: a plataforma desta versão já subiu neste prod?
func (g *Game) prodPronto(ctx context.Context, id string) bool {
	out, code, err := g.docker.Run(ctx, id, "kubectl", "-n", "kube-system", "get", "configmap", prodMarca, "-o", "jsonpath={.data.versao}")
	return err == nil && code == 0 && strings.TrimSpace(out) == prodVersao
}

// kubectl roda o kubectl do próprio nó, com uma entrada opcional.
func (g *Game) kubectlNo(ctx context.Context, id string, stdin []byte, args ...string) (string, error) {
	cmd := append([]string{"kubectl"}, args...)
	var out string
	var code int
	var err error
	if stdin != nil {
		out, code, err = g.docker.RunStdin(ctx, id, bytes.NewReader(stdin), cmd...)
	} else {
		out, code, err = g.docker.Run(ctx, id, cmd...)
	}
	if err == nil && code != 0 {
		err = fmt.Errorf("kubectl %s: %s", strings.Join(args, " "), strings.TrimSpace(out))
	}
	return out, err
}

// importarImagensProd leva ao nó as imagens da plataforma que ainda não estão lá.
func (g *Game) importarImagensProd(ctx context.Context, id string) error {
	out, _, _ := g.docker.Run(ctx, id, "ctr", "-n", "k8s.io", "images", "ls", "-q")
	tem := map[string]bool{}
	for _, l := range strings.Fields(out) {
		tem[l] = true
	}
	var faltam []string
	// as do próprio k3s (pause, coredns) também: sem elas nenhum Pod nasce
	// sem internet ou atrás de um proxy que o containerd do nó não atravessa
	refs := append([]string{}, prodImagens...)
	for _, r := range k3sAirgap {
		refs = append(refs, "docker.io/"+r)
	}
	for _, r := range append(refs, "docker.io/"+g.image) {
		if tem[r] {
			continue
		}
		// no Docker do host o nome vai sem o docker.io/ (e sem o library/)
		local := strings.TrimPrefix(strings.TrimPrefix(r, "docker.io/"), "library/")
		if ok, _ := g.docker.ImageExists(ctx, local); !ok {
			g.emit(Event{Kind: "info", Text: "prod: baixando " + local + " (só da primeira vez)"})
			if err := g.docker.ImagePull(ctx, local); err != nil {
				return fmt.Errorf("baixando %s: %w", local, err)
			}
		}
		faltam = append(faltam, local)
	}
	if len(faltam) == 0 {
		return nil
	}
	g.emit(Event{Kind: "info", Text: fmt.Sprintf("prod: levando %d imagens para o cluster", len(faltam))})
	tar, err := g.docker.ImageSave(ctx, faltam...)
	if err != nil {
		return err
	}
	defer tar.Close()
	out, code, err := g.docker.RunStdin(ctx, id, tar, "ctr", "-n", "k8s.io", "images", "import", "-")
	if err != nil || code != 0 {
		return fmt.Errorf("importando as imagens no prod: %v %s", err, out)
	}
	return nil
}

// esperarAPI espera o k3s do prod responder.
func (g *Game) esperarAPI(ctx context.Context, id string) error {
	for i := 0; i < 120; i++ {
		if out, code, _ := g.docker.Run(ctx, id, "kubectl", "get", "nodes"); code == 0 && strings.Contains(out, " Ready") {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Second):
		}
	}
	return fmt.Errorf("o k3s do prod não ficou pronto em 2 minutos")
}

// plataformaProd sobe a plataforma base, uma vez por prod (e por versão).
func (g *Game) plataformaProd(ctx context.Context, id string) error {
	if err := g.esperarAPI(ctx, id); err != nil {
		return err
	}
	if g.prodPronto(ctx, id) {
		return nil
	}
	passo := func(n int, t string) { g.emit(Event{Kind: "info", Text: fmt.Sprintf("prod %d/5: %s", n, t)}) }

	passo(1, "imagens da plataforma")
	if err := g.importarImagensProd(ctx, id); err != nil {
		return err
	}

	passo(2, "Argo CD")
	argo, _ := prodFS.ReadFile("prod/vendor/argocd-v3.2.1.yaml")
	// as imagens já foram levadas ao nó (passo 1): com Always o kubelet
	// voltaria ao quay.io a cada Pod, e o prod não subiria sem internet
	argo = bytes.ReplaceAll(argo, []byte("imagePullPolicy: Always"), []byte("imagePullPolicy: IfNotPresent"))
	steps := [][]string{
		{"create", "namespace", "argocd"},
	}
	for _, s := range steps {
		_, _ = g.kubectlNo(ctx, id, nil, s...) // já existe: tudo bem
	}
	if _, err := g.kubectlNo(ctx, id, argo, "apply", "-n", "argocd", "--server-side", "--force-conflicts", "-f", "-"); err != nil {
		return err
	}
	// sem login por SSO no jogo; e o Argo olha o git a cada 15 s, não 3 min
	if _, err := g.kubectlNo(ctx, id, nil, "-n", "argocd", "scale", "deploy", "argocd-dex-server", "--replicas=0"); err != nil {
		return err
	}
	if _, err := g.kubectlNo(ctx, id, nil, "-n", "argocd", "patch", "configmap", "argocd-cm", "--type", "merge",
		"-p", `{"data":{"timeout.reconciliation":"15s"}}`); err != nil {
		return err
	}

	passo(3, "Gitea")
	gitea, _ := prodFS.ReadFile("prod/base/gitea.yaml")
	if _, err := g.kubectlNo(ctx, id, gitea, "apply", "-f", "-"); err != nil {
		return err
	}
	if _, err := g.kubectlNo(ctx, id, nil, "-n", "gitea", "rollout", "status", "deploy/gitea", "--timeout=300s"); err != nil {
		return err
	}
	if out, err := g.kubectlNo(ctx, id, nil, "-n", "gitea", "exec", "deploy/gitea", "--", "gitea", "admin", "user", "create",
		"--username", prodGitUsuario, "--password", prodGitSenha, "--email", prodGitUsuario+"@nuvenzinha.local",
		"--admin", "--must-change-password=false"); err != nil && !strings.Contains(out+err.Error(), "already exists") {
		return err
	}

	passo(4, "o repositório plataforma")
	if err := g.semearRepo(ctx, id); err != nil {
		return err
	}

	passo(5, "a Application do Argo CD")
	app, _ := prodFS.ReadFile("prod/base/argocd-app.yaml")
	if _, err := g.kubectlNo(ctx, id, app, "apply", "-f", "-"); err != nil {
		return err
	}
	for i := 0; ; i++ {
		out, _ := g.kubectlNo(ctx, id, nil, "-n", "argocd", "get", "application", "plataforma", "-o", "jsonpath={.status.sync.status} {.status.health.status}")
		if strings.TrimSpace(out) == "Synced Healthy" {
			break
		}
		if i > 180 || ctx.Err() != nil {
			return fmt.Errorf("o Argo CD não sincronizou a plataforma em 3 minutos (estado: %q)", strings.TrimSpace(out))
		}
		time.Sleep(time.Second)
	}
	if _, err := g.kubectlNo(ctx, id, nil, "-n", "kube-system", "create", "configmap", prodMarca, "--from-literal=versao="+prodVersao); err != nil {
		return err
	}
	g.emit(Event{Kind: "info", OK: true, Text: "prod da Nuvenzinha no ar: Argo CD, Gitea, Prometheus, Alertmanager, Grafana e a loja"})
	return nil
}

// esperarPlataforma espera o Gitea e o Argo CD responderem (depois de ligar o prod).
func (g *Game) esperarPlataforma(ctx context.Context, id string) error {
	for _, r := range [][]string{
		{"-n", "gitea", "rollout", "status", "deploy/gitea", "--timeout=300s"},
		{"-n", "argocd", "rollout", "status", "deploy/argocd-repo-server", "--timeout=300s"},
		{"-n", "argocd", "rollout", "status", "statefulset/argocd-application-controller", "--timeout=300s"},
		// logo depois de ligar, o rollout ainda conta os Pods de antes de desligar:
		// espera os Pods de agora estarem prontos
		{"-n", "gitea", "wait", "--for=condition=Ready", "pod", "-l", "app=gitea", "--timeout=300s"},
		{"-n", "argocd", "wait", "--for=condition=Ready", "pod", "-l", "app.kubernetes.io/name=argocd-repo-server", "--timeout=300s"},
	} {
		if _, err := g.kubectlNo(ctx, id, nil, r...); err != nil {
			return fmt.Errorf("esperando a plataforma do prod: %w", err)
		}
	}
	return nil
}

// semearRepo cria o repositório plataforma no Gitea e faz o primeiro push, a
// partir de um Pod descartável com git (a imagem das máquinas do jogo). O push
// é forçado: se a montagem anterior parou depois deste passo, o repositório já
// existe, e a plataforma ainda não ficou pronta, então não há trabalho de
// ninguém lá para perder.
func (g *Game) semearRepo(ctx context.Context, id string) error {
	conteudo, err := g.tarDoRepo()
	if err != nil {
		return err
	}
	script := fmt.Sprintf(`set -e
mkdir -p /plataforma && tar -C /plataforma -xf -
curl -s -o /dev/null -u %[1]s:%[2]s -H 'Content-Type: application/json' -d '{"name":"plataforma","private":false,"default_branch":"main"}' http://gitea.gitea.svc:3000/api/v1/user/repos
git config --global user.name 'Plataforma'; git config --global user.email plataforma@nuvenzinha.local; git config --global init.defaultBranch main
cd /plataforma && git init -q && git add -A && git commit -qm 'plataforma: a loja e a observabilidade de prod'
git push -q -f http://%[1]s:%[2]s@gitea.gitea.svc:3000/%[1]s/plataforma.git main`, prodGitUsuario, prodGitSenha)
	if _, err := g.podGit(ctx, id, conteudo, script); err != nil {
		return fmt.Errorf("semeando o repositório plataforma: %w", err)
	}
	return nil
}

// podGit roda um script num Pod descartável com git (a imagem do jogo),
// dentro do prod: é por ele que o engine escreve no Gitea.
func (g *Game) podGit(ctx context.Context, id string, stdin []byte, script string) (string, error) {
	_, _ = g.kubectlNo(ctx, id, nil, "-n", "gitea", "delete", "pod", "sj-git", "--now", "--ignore-not-found")
	if _, err := g.kubectlNo(ctx, id, nil, "-n", "gitea", "run", "sj-git", "--image=docker.io/"+g.image, "--image-pull-policy=Never",
		"--restart=Never", "--command", "--", "sleep", "600"); err != nil {
		return "", err
	}
	defer g.kubectlNo(context.Background(), id, nil, "-n", "gitea", "delete", "pod", "sj-git", "--now", "--ignore-not-found")
	if _, err := g.kubectlNo(ctx, id, nil, "-n", "gitea", "wait", "--for=condition=Ready", "pod/sj-git", "--timeout=120s"); err != nil {
		return "", err
	}
	args := []string{"-n", "gitea", "exec", "sj-git", "--", "bash", "-c", script}
	if stdin != nil {
		args = []string{"-n", "gitea", "exec", "-i", "sj-git", "--", "bash", "-c", script}
	}
	return g.kubectlNo(ctx, id, stdin, args...)
}

// falhaProd: o incidente da fase chega como um commit no repositório plataforma
// (com selfHeal, é o único jeito de uma falha ficar de pé). O script roda com
// o repositório clonado na pasta atual e o git configurado; o engine faz o push.
func (g *Game) falhaProd(ctx context.Context, id string, f *ProdFalha) error {
	// o prod pode ter acabado de ligar: o Gitea e o Argo precisam estar de pé
	// para o commit chegar e ser aplicado
	if err := g.esperarPlataforma(ctx, id); err != nil {
		return err
	}
	script := fmt.Sprintf(`set -e
git config --global user.name %[3]q; git config --global user.email %[4]q
git clone -q http://%[1]s:%[2]s@gitea.gitea.svc:3000/%[1]s/plataforma.git /plataforma
cd /plataforma
%[5]s
git add -A && git commit -qm %[6]q && git push -q origin main`, prodGitUsuario, prodGitSenha, f.Autor, f.Email, f.Script, f.Mensagem)
	var err error
	for tentativa := 0; tentativa < 4; tentativa++ {
		var out string
		if out, err = g.podGit(ctx, id, nil, script); err == nil {
			return nil
		}
		err = fmt.Errorf("aplicando a falha da fase: %w (%s)", err, strings.TrimSpace(out))
		log.Printf("prod: %v; tentando de novo", err)
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(10 * time.Second):
		}
	}
	return err
}

// tarDoRepo empacota prod/repo, trocando a imagem das máquinas pela do jogo.
func (g *Game) tarDoRepo() ([]byte, error) {
	var buf bytes.Buffer
	tw := tar.NewWriter(&buf)
	err := fs.WalkDir(prodFS, "prod/repo", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		b, err := prodFS.ReadFile(p)
		if err != nil {
			return err
		}
		b = bytes.ReplaceAll(b, []byte("docker.io/sre-journey/node:0.3"), []byte("docker.io/"+g.image))
		h := &tar.Header{Name: strings.TrimPrefix(p, "prod/repo/"), Mode: 0o644, Size: int64(len(b)), ModTime: time.Now()}
		if err := tw.WriteHeader(h); err != nil {
			return err
		}
		_, err = tw.Write(b)
		return err
	})
	if err != nil {
		return nil, err
	}
	if err := tw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// DesligarProd para o prod sem apagar (o jogo fechou: devolve a RAM).
func (g *Game) DesligarProd(ctx context.Context) {
	if id, existe, rodando, err := g.docker.EstadoDe(ctx, "sj-"+prodNome); err == nil && existe && rodando {
		if err := g.docker.Desligar(ctx, id); err != nil {
			log.Printf("prod: desligando: %v", err)
		}
	}
}

// RecriarProd apaga o prod e o volume: a próxima fase sobe tudo do zero.
func (g *Game) RecriarProd(ctx context.Context) error {
	g.mu.Lock()
	// no meio de uma fase do prod, não: o jogador perderia o que está fazendo
	emJogo := g.level != nil && g.level.temProd() && !g.completed
	g.mu.Unlock()
	if emJogo {
		return fmt.Errorf("termine (ou troque) a fase do prod antes de recriá-lo")
	}
	if err := g.docker.RemoveNamed(ctx, prodNome); err != nil {
		return err
	}
	if err := g.docker.RemoveVolume(ctx, prodVolume); err != nil {
		return fmt.Errorf("apagando o volume do prod: %w", err)
	}
	return nil
}
