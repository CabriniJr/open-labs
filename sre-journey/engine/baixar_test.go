package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestDownloadValidado(t *testing.T) {
	ok := Download{URL: "https://github.com/x/y.tar.gz", SHA256: strings.Repeat("a", 64)}
	if ok.validar() != nil {
		t.Fatal("download válido recusado")
	}
	for _, d := range []Download{{URL: "http://x/y", SHA256: ok.SHA256}, {URL: ok.URL, SHA256: "abc"}} {
		if d.validar() == nil {
			t.Errorf("aceitou %+v", d)
		}
	}
}

// O script de verdade, num diretório falso: arquivo no cache com o hash
// certo não baixa de novo (o curl apontado para lugar nenhum nem roda).
func TestScriptNaoRebaixaOQueJaEsta(t *testing.T) {
	dir := t.TempDir()
	f := filepath.Join(dir, "y.tar.gz")
	os.WriteFile(f, []byte("oi\n"), 0o644)
	h := "e1d2fa5a9f1f8b9e1e8a7d0b5b5b1b1d2c2c3c3d4d4e5e5f6f6a7a7b8b8c9c9d" // errado de propósito
	sum, _ := exec.Command("sha256sum", f).Output()
	h = strings.Fields(string(sum))[0]
	sc := strings.ReplaceAll(scriptDoDownload(Download{URL: "https://127.0.0.1:1/y.tar.gz", SHA256: h}), cacheDir, dir)
	if out, err := exec.Command("bash", "-c", sc).CombinedOutput(); err != nil {
		t.Fatalf("baixou de novo o que já estava no cache: %v %s", err, out)
	}
	// hash errado: tenta baixar (e falha, sem internet aqui), sem estragar o arquivo
	sc = strings.ReplaceAll(scriptDoDownload(Download{URL: "https://127.0.0.1:1/y.tar.gz", SHA256: strings.Repeat("0", 64)}), cacheDir, dir)
	if exec.Command("bash", "-c", sc).Run() == nil {
		t.Fatal("hash errado passou")
	}
	if b, _ := os.ReadFile(f); string(b) != "oi\n" {
		t.Fatal("o arquivo do cache foi estragado")
	}
}

func TestConteudoConfere(t *testing.T) {
	if !conteudoConfere(`{"svc":"checkout"}`, "checkout", `cliente\.cpf`) {
		t.Error("tem o que precisa e não tem o proibido")
	}
	if conteudoConfere(`{"svc":"checkout","cliente.cpf":"1"}`, "checkout", `cliente\.cpf`) {
		t.Error("deixou passar o proibido")
	}
	if conteudoConfere("", "", "x") {
		t.Error("arquivo vazio não confere nada")
	}
}
