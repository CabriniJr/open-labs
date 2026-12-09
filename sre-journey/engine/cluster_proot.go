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
	"encoding/base64"
	"encoding/pem"
	"fmt"
	"math/big"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/rest"
)

const dadosDoK3s = "/root/k3s"

// argsDoK3s: as flags que a prova de 2026-12-08 mostrou funcionar no proot.
// --cluster-init: etcd embutido (o kine quebra no chmod do unix socket);
// --node-ip explícito: o Android esconde /proc/net e o k3s não acha rota.
// O kubeconfig do jogador aponta para o nome da máquina (o /etc/hosts leva
// ao IP de loopback): o certificado precisa dos dois.
func argsDoK3s(ip, nome string) []string {
	return []string{"server", "--cluster-init", "--disable-agent",
		// coredns: o DNS do cluster só serve aos Services (etapa 2)
		"--disable=traefik,servicelb,metrics-server,local-storage,coredns",
		"--data-dir=" + dadosDoK3s,
		"--node-ip=" + ip, "--advertise-address=" + ip, "--tls-san=" + ip, "--tls-san=" + nome,
		// o apiserver fala direto com o kubelet (logs); o padrão passa
		// pelo túnel do agente do k3s, que o nosso nó não tem
		"--egress-selector-mode=disabled",
		"--write-kubeconfig-mode=644"}
}

// imagensProot: a imagem das máquinas do jogo é o Ubuntu que o APK traz; as
// outras vêm do registry, uma vez.
type imagensProot struct {
	raiz, cache string
}

func (im *imagensProot) Pasta(ctx context.Context, ref string) (string, error) {
	r := parseRef(ref)
	if r.Registry == "registry-1.docker.io" && r.Repo == "sre-journey/node" {
		if r.Tag != "0.1" {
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
		id := strings.TrimSuffix(filepath.Base(saida.Name()), ".log")
		priv := filepath.Join(dirPods, id)
		os.MkdirAll(filepath.Join(priv, "tmp"), 0o1777)
		os.MkdirAll(filepath.Join(priv, "run"), 0o755)
		// -p com PROOT_PORTAS: a extensão port_map (android/proot) dá a cada
		// Pod as próprias portas. bind(80) vira uma porta livre, o par
		// "80 X" vai para o arquivo e o Pod continua achando que está na 80.
		os.Remove(arquivoPortas(dirPods, id))
		args := []string{"--kill-on-exit", "--link2symlink", "-0", "-p", "-r", s.Raiz,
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
		if !temPath(s.Env) {
			args = append(args, "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin")
		}
		args = append(args, s.Env...)
		args = append(args, s.Argv...)
		c := exec.Command(p.Bin, args...)
		c.Env = append(os.Environ(), "LD_LIBRARY_PATH="+p.Lib, "PROOT_LOADER="+p.Loader, "PROOT_TMP_DIR="+filepath.Join(p.Dados, "tmp"),
			"PROOT_PORTAS="+arquivoPortas(dirPods, id))
		c.Stdout, c.Stderr = saida, saida
		return c
	}
}

func arquivoPortas(dirPods, id string) string {
	return filepath.Join(dirPods, id, "portas")
}

// PortasDoPod lê o mapa da port_map: porta que o Pod pediu → porta real
// no loopback do aparelho. Vazio se o Pod ainda não ouviu em nada.
func PortasDoPod(dirPods, id string) map[int]int {
	m := map[int]int{}
	b, err := os.ReadFile(arquivoPortas(dirPods, id))
	if err != nil {
		return m
	}
	for _, linha := range strings.Split(string(b), "\n") {
		var pediu, real int
		if n, _ := fmt.Sscanf(linha, "%d %d", &pediu, &real); n == 2 {
			m[pediu] = real
		}
	}
	return m
}

func temPath(env []string) bool {
	for _, kv := range env {
		if strings.HasPrefix(kv, "PATH=") {
			return true
		}
	}
	return false
}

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

// ligarKubeletProot: o kubelet da engine entra no cluster que acabou de subir.
// A pasta de dados do k3s fica dentro da máquina, então a CA é lida do disco.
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
	dirPods := filepath.Join(p.Dados, "pods")
	os.RemoveAll(dirPods) // Pods de uma fase anterior não existem mais
	rt := NovoRuntime(dirPods, p.lancadorProot(filepath.Join(dirPods, "raiz")))
	im := &imagensProot{raiz: p.Raiz, cache: filepath.Join(p.Dados, "imagens")}
	if err := ligarKubelet(ctx, cli, rt, im, cert, chave); err != nil {
		return err
	}
	g.emit(Event{Kind: "kube", Node: n.spec.Name, OK: true, Text: "kubelet do celular no ar: os Pods rodam como processos em proot"})
	return nil
}

// clientsetDe: o client-go com o certificado do admin do kubeconfig do k3s.
func clientsetDe(cfg kubeconfig, url string) (kubernetes.Interface, error) {
	if len(cfg.Clusters) == 0 || len(cfg.Users) == 0 {
		return nil, fmt.Errorf("kubeconfig do k3s sem cluster ou usuário")
	}
	dec := func(s string) []byte { b, _ := base64.StdEncoding.DecodeString(s); return b }
	rc := &rest.Config{Host: url, TLSClientConfig: rest.TLSClientConfig{
		CAData: dec(cfg.Clusters[0].Cluster.CA), CertData: dec(cfg.Users[0].User.Cert), KeyData: dec(cfg.Users[0].User.Key)}}
	return kubernetes.NewForConfig(rc)
}

// dnsDoAndroid: o Android não tem /etc/resolv.conf e o resolvedor do Go cai
// em [::1]:53, que não responde. Sem ele, o download de imagens não acha o
// Docker Hub.
func dnsDoAndroid() {
	if _, err := os.Stat("/etc/resolv.conf"); err == nil {
		return
	}
	servidores := []string{"1.1.1.1:53", "8.8.8.8:53"}
	net.DefaultResolver = &net.Resolver{PreferGo: true, Dial: func(ctx context.Context, rede, _ string) (net.Conn, error) {
		var d net.Dialer
		var err error
		for _, s := range servidores {
			var c net.Conn
			if c, err = d.DialContext(ctx, rede, s); err == nil {
				return c, nil
			}
		}
		return nil, err
	}}
}
