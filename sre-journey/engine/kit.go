package main

// O kit: o que você construiu numa fase vira peça sua e volta depois.
// Como montar uma peça na mão uma vez e reusar dentro de algo maior: o
// main.go que você terminou, o repo de release que você configurou, o
// Jenkinsfile que você escreveu. A fase que `produz` captura a pasta da
// máquina quando acaba; a fase que `usa` instala a SUA versão no lugar da que
// viria pronta (sem ela, fica a da fase). O kit é do jogador, não do emprego:
// muda de empresa e ele vai junto.

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// Componente: o que uma fase deixa no kit.
type Componente struct {
	ID        string `yaml:"id" json:"id"`
	Titulo    string `yaml:"titulo" json:"titulo"`
	Descricao string `yaml:"descricao" json:"descricao"`
	No        string `yaml:"no" json:"no"`           // a máquina de onde sai e para onde volta
	Caminho   string `yaml:"caminho" json:"caminho"` // pasta ou arquivo, relativo a /root
}

// ItemDoKit: um componente capturado, com os arquivos como você deixou.
type ItemDoKit struct {
	Componente
	De       string            `json:"de"` // a fase em que você construiu
	Quando   time.Time         `json:"quando"`
	Arquivos map[string]string `json:"arquivos"` // caminho relativo a /root → conteúdo
}

const (
	kitMaxArquivos = 120
	kitMaxBytes    = 256 << 10
)

func (g *Game) kitDir() string { return filepath.Join(filepath.Dir(g.progPath), "kit") }

func idValido(id string) bool {
	if id == "" || len(id) > 64 {
		return false
	}
	for _, r := range id {
		if !(r >= 'a' && r <= 'z' || r >= '0' && r <= '9' || r == '-') {
			return false
		}
	}
	return true
}

// Kit: os componentes que você tem, do mais antigo ao mais novo.
func (g *Game) Kit() []ItemDoKit {
	ents, _ := os.ReadDir(g.kitDir())
	var out []ItemDoKit
	for _, e := range ents {
		if !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		if it, ok := g.itemDoKit(strings.TrimSuffix(e.Name(), ".json")); ok {
			out = append(out, it)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Quando.Before(out[j].Quando) })
	return out
}

func (g *Game) itemDoKit(id string) (ItemDoKit, bool) {
	var it ItemDoKit
	if !idValido(id) {
		return it, false
	}
	b, err := os.ReadFile(filepath.Join(g.kitDir(), id+".json"))
	if err != nil || json.Unmarshal(b, &it) != nil {
		return it, false
	}
	return it, true
}

// arquivosDo: os arquivos que a máquina recebe ao subir: os da fase, com os
// componentes do kit que ela usa por cima (a sua versão ganha).
func (g *Game) arquivosDo(l *Level, no string) map[string]string {
	out := map[string]string{}
	for p, nome := range l.Anexos[no] {
		if c, err := anexo(nome); err == nil {
			out[p] = c
		}
	}
	for p, c := range l.Arquivos[no] {
		out[p] = c
	}
	for _, id := range l.Usa {
		it, ok := g.itemDoKit(id)
		if !ok {
			continue
		}
		destino := it.No
		if !l.temNo(destino) && len(l.Nos) > 0 {
			destino = l.Nos[0].Nome
		}
		if destino != no {
			continue
		}
		for p, c := range it.Arquivos {
			out[p] = c
		}
	}
	return out
}

func (l *Level) temNo(nome string) bool {
	for _, n := range l.Nos {
		if n.Nome == nome {
			return true
		}
	}
	return false
}

// capturarComponente: lê da máquina a pasta do componente e guarda no kit.
// Só texto e pouco: é configuração e código, não disco inteiro.
func (g *Game) capturarComponente(ctx context.Context, l *Level, nodeID string) (ItemDoKit, error) {
	c := l.Produz
	it := ItemDoKit{Componente: *c, De: l.ID, Quando: time.Now(), Arquivos: map[string]string{}}
	alvo := path.Clean(c.Caminho)
	lista, code, err := g.docker.Run(ctx, nodeID, "bash", "-c",
		fmt.Sprintf("cd /root && find %q -type f -size -64k 2>/dev/null | head -n %d", alvo, kitMaxArquivos))
	if err != nil || code != 0 {
		return it, fmt.Errorf("listando %s: %v", alvo, err)
	}
	total := 0
	for _, p := range strings.Split(strings.TrimSpace(lista), "\n") {
		p = strings.TrimPrefix(strings.TrimSpace(p), "./")
		if p == "" || strings.Contains(p, "..") {
			continue
		}
		txt, code, err := g.docker.Run(ctx, nodeID, "cat", path.Join("/root", p))
		if err != nil || code != 0 || strings.ContainsRune(txt, 0) {
			continue // binário ou sumiu: fica de fora
		}
		if total += len(txt); total > kitMaxBytes {
			break
		}
		it.Arquivos[p] = txt
	}
	if len(it.Arquivos) == 0 {
		return it, fmt.Errorf("nada em %s para guardar", alvo)
	}
	if err := os.MkdirAll(g.kitDir(), 0o755); err != nil {
		return it, err
	}
	b, _ := json.MarshalIndent(it, "", "  ")
	return it, os.WriteFile(filepath.Join(g.kitDir(), c.ID+".json"), b, 0o644)
}
