package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestArgsDoK3s(t *testing.T) {
	a := argsDoK3s("127.77.0.20", "cluster-1")
	for _, quer := range []string{"server", "--cluster-init", "--disable-agent", "--node-ip=127.77.0.20", "--advertise-address=127.77.0.20", "--tls-san=127.77.0.20", "--tls-san=cluster-1", "--egress-selector-mode=disabled", "--write-kubeconfig-mode=644"} {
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

func caDeTeste(t *testing.T) (certPEM, chavePEM []byte) {
	t.Helper()
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tpl := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "k3s-server-ca"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour), IsCA: true,
		KeyUsage: x509.KeyUsageCertSign, BasicConstraintsValid: true}
	der, _ := x509.CreateCertificate(rand.Reader, tpl, tpl, &k.PublicKey, k)
	kd, _ := x509.MarshalECPrivateKey(k)
	return pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: kd})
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
	c, err := x509.ParseCertificate(b.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.ContainsFunc(c.IPAddresses, func(ip net.IP) bool { return ip.String() == "127.0.0.1" }) {
		t.Errorf("cert sem 127.0.0.1: %v", c.IPAddresses)
	}
	bca, _ := pem.Decode(ca)
	caCert, _ := x509.ParseCertificate(bca.Bytes)
	pool := x509.NewCertPool()
	pool.AddCert(caCert)
	if _, err := c.Verify(x509.VerifyOptions{Roots: pool, DNSName: "127.0.0.1"}); err != nil {
		t.Errorf("cert não confere com a CA do k3s: %v", err)
	}
	if _, err := tlsDoKubelet(cert, key); err != nil {
		t.Error(err)
	}
}
