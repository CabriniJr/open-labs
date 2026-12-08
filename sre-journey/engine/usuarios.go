package main

// Os usuários da tela de entrada: cada um é um save, numa pasta própria
// (~/.sre-journey/usuarios/<id>/), com progresso, conquistas, economia e
// colas. Entrar num usuário troca o save do jogo inteiro. O save de antes dos
// usuários vira o "Jogador" na primeira vez (copiado; o original fica).

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

type Perfil struct {
	ID     string `json:"id"`
	Nome   string `json:"nome"`
	Avatar string `json:"avatar"`
	Criado int64  `json:"criado"`
	Ultimo int64  `json:"ultimo"`
}

type UsuarioInfo struct {
	Perfil
	Estrelas int  `json:"estrelas"`
	Fases    int  `json:"fases"` // concluídas
	Atual    bool `json:"atual"`
}

var AVATARES = []string{"🐧", "🦝", "🐙", "🦊", "🐢", "🚀", "☕", "🧊", "🌵", "🎸"}
var usuarioID = regexp.MustCompile(`^[a-z0-9-]{1,24}$`)

func (g *Game) pastaUsuarios() string { return filepath.Join(g.raiz, "usuarios") }

func slug(nome string) string {
	s := strings.NewReplacer("á", "a", "à", "a", "â", "a", "ã", "a", "é", "e", "ê", "e", "í", "i", "ó", "o", "ô", "o", "õ", "o", "ú", "u", "ü", "u", "ç", "c", "ñ", "n").
		Replace(strings.ToLower(strings.TrimSpace(nome)))
	var b strings.Builder
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case b.Len() > 0 && !strings.HasSuffix(b.String(), "-"):
			b.WriteRune('-')
		}
	}
	out := strings.Trim(b.String(), "-")
	if len(out) > 24 {
		out = strings.Trim(out[:24], "-")
	}
	return out
}

// migrarSaveAntigo: na primeira vez, o save solto vira o usuário "Jogador".
func (g *Game) migrarSaveAntigo() {
	if ents, _ := os.ReadDir(g.pastaUsuarios()); len(ents) > 0 {
		return
	}
	if _, err := os.Stat(filepath.Join(g.raiz, "progresso.json")); err != nil {
		return
	}
	dst := filepath.Join(g.pastaUsuarios(), "jogador")
	_ = os.MkdirAll(dst, 0o755)
	for _, f := range []string{"progresso.json", "conquistas.json", "economia.json", "colas.json", "habilidades.json"} {
		if b, err := os.ReadFile(filepath.Join(g.raiz, f)); err == nil {
			_ = os.WriteFile(filepath.Join(dst, f), b, 0o644)
		}
	}
	p := Perfil{ID: "jogador", Nome: "Jogador", Avatar: "🦝", Criado: time.Now().Unix()}
	b, _ := json.MarshalIndent(p, "", "  ")
	_ = os.WriteFile(filepath.Join(dst, "perfil.json"), b, 0o644)
}

func (g *Game) Usuarios() []UsuarioInfo {
	g.migrarSaveAntigo()
	ents, _ := os.ReadDir(g.pastaUsuarios())
	g.mu.Lock()
	atual := g.usuario
	g.mu.Unlock()
	out := []UsuarioInfo{}
	for _, e := range ents {
		if !e.IsDir() || !usuarioID.MatchString(e.Name()) {
			continue
		}
		dir := filepath.Join(g.pastaUsuarios(), e.Name())
		var u UsuarioInfo
		if b, err := os.ReadFile(filepath.Join(dir, "perfil.json")); err != nil || json.Unmarshal(b, &u.Perfil) != nil {
			continue
		}
		u.ID = e.Name()
		prog := map[string]int{}
		if b, err := os.ReadFile(filepath.Join(dir, "progresso.json")); err == nil {
			_ = json.Unmarshal(b, &prog)
		}
		for _, s := range prog {
			u.Estrelas += s
			if s > 0 {
				u.Fases++
			}
		}
		u.Atual = u.ID == atual
		out = append(out, u)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Ultimo > out[j].Ultimo })
	return out
}

func (g *Game) CriarUsuario(nome, avatar string) (Perfil, error) {
	nome = strings.TrimSpace(nome)
	id := slug(nome)
	if id == "" || len([]rune(nome)) > 24 {
		return Perfil{}, fmt.Errorf("escolha um nome de 1 a 24 letras")
	}
	ok := false
	for _, a := range AVATARES {
		ok = ok || a == avatar
	}
	if !ok {
		avatar = AVATARES[0]
	}
	dir := filepath.Join(g.pastaUsuarios(), id)
	if _, err := os.Stat(dir); err == nil {
		return Perfil{}, fmt.Errorf("já existe alguém chamado %q", nome)
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return Perfil{}, err
	}
	p := Perfil{ID: id, Nome: nome, Avatar: avatar, Criado: time.Now().Unix()}
	b, _ := json.MarshalIndent(p, "", "  ")
	return p, os.WriteFile(filepath.Join(dir, "perfil.json"), b, 0o644)
}

// Entrar troca o save: para a fase que estiver rodando e carrega tudo do usuário.
func (g *Game) Entrar(id string) error {
	if !usuarioID.MatchString(id) {
		return fmt.Errorf("usuário inválido")
	}
	dir := filepath.Join(g.pastaUsuarios(), id)
	var p Perfil
	b, err := os.ReadFile(filepath.Join(dir, "perfil.json"))
	if err != nil || json.Unmarshal(b, &p) != nil {
		return fmt.Errorf("usuário %q não existe", id)
	}
	g.mu.Lock()
	if g.usuario != id && g.cancel != nil {
		g.cancel()
		g.cancel = nil
	}
	trocou := g.usuario != id && g.sandbox != nil
	if g.usuario != id {
		g.level, g.status, g.completed, g.stars = nil, "idle", false, 0
	}
	g.usuario = id
	g.progPath = filepath.Join(dir, "progresso.json")
	g.progress = map[string]int{}
	if b, err := os.ReadFile(g.progPath); err == nil {
		_ = json.Unmarshal(b, &g.progress)
	}
	g.medals = map[string]int64{}
	if b, err := os.ReadFile(g.medalsPath()); err == nil {
		_ = json.Unmarshal(b, &g.medals)
	}
	g.carregarEco()
	g.carregarDominio()
	g.carregarColas()
	g.carregarSSH()
	g.aprendeu()
	g.mu.Unlock()
	// a sandbox é de cada um: a do usuário anterior desliga (o volume dele fica)
	if trocou {
		go func() {
			c, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			defer cancel()
			_ = g.DesligarSandbox(c)
		}()
	}
	p.Ultimo = time.Now().Unix()
	b, _ = json.MarshalIndent(p, "", "  ")
	_ = os.WriteFile(filepath.Join(dir, "perfil.json"), b, 0o644)
	g.hub.Dirty()
	return nil
}
