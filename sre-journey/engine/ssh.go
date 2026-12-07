package main

// Trocar de máquina por SSH. Nas fases com duas ou mais máquinas de shell, só
// a primeira tem aba no terminal. As outras você alcança como no trabalho:
// `ssh node-2` de dentro da que você já tem. Na primeira vez que a engine vê
// você logado numa máquina (o processo `sshd: root@pts/N` dentro dela), a
// aba dela abre, e fica aberta: o jogo guarda, por usuário, as máquinas que
// você já alcançou (ssh.json, ao lado do progresso).
//
// O sshd e a chave do root são de verdade: a engine sobe o sshd nas máquinas
// que pedem SSH e distribui o mesmo par de chaves (gerado na primeira máquina, a
// cada fase), então não há senha. A pergunta "Are you sure you want to
// continue connecting (yes/no)?" fica: é a primeira vez daquela máquina.

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

// sshPrimeira devolve a máquina que já começa com aba e as que pedem SSH
// numa fase: só as máquinas de shell (k3s e prod não têm sshd).
func sshTrancadas(l *Level) (primeira string, trancadas []string) {
	for _, ln := range l.Nos {
		if ln.k3s() {
			continue
		}
		if primeira == "" {
			primeira = ln.Nome
			continue
		}
		trancadas = append(trancadas, ln.Nome)
	}
	return primeira, trancadas
}

func (g *Game) sshPath() string { return filepath.Join(filepath.Dir(g.progPath), "ssh.json") }

// carregarSSH lê as máquinas que o usuário já alcançou (com g.mu travado).
func (g *Game) carregarSSH() {
	g.sshFeito = map[string]int64{}
	if b, err := os.ReadFile(g.sshPath()); err == nil {
		_ = json.Unmarshal(b, &g.sshFeito)
	}
}

// reSessaoSSH: o processo de uma sessão aberta ("sshd: root@pts/0"). O
// "sshd: root [priv]" ainda está autenticando, não conta.
var reSessaoSSH = regexp.MustCompile(`^sshd: [^\s@]+@`)

func temSessaoSSH(procs []Proc) bool {
	for _, p := range procs {
		if reSessaoSSH.MatchString(p.Args) {
			return true
		}
	}
	return false
}

// sshEntrou: alguém logou na máquina por SSH. Na primeira vez a aba abre.
func (g *Game) sshEntrou(nome string) {
	g.mu.Lock()
	if _, ok := g.sshFeito[nome]; ok || g.sshFeito == nil {
		g.mu.Unlock()
		return
	}
	g.sshFeito[nome] = time.Now().Unix()
	b, _ := json.MarshalIndent(g.sshFeito, "", "  ")
	_ = os.MkdirAll(filepath.Dir(g.progPath), 0o755)
	_ = os.WriteFile(g.sshPath(), b, 0o644)
	g.mu.Unlock()
	g.emit(Event{Kind: "ssh", Node: nome, OK: true, Text: fmt.Sprintf("você entrou no %s por ssh: a aba dele abriu no terminal", nome)})
	g.changed()
}

// trancada: a máquina ainda não tem aba (pede SSH antes). Com g.mu travado.
func (g *Game) trancada(n *node) bool {
	if !n.ssh {
		return false
	}
	_, ok := g.sshFeito[n.spec.Name]
	return !ok
}

// prepararSSH liga o sshd nas máquinas de shell e põe nelas o mesmo par de
// chaves do root. Só no Docker: no celular (proot) não há sshd nem rede
// própria, e as abas ficam como sempre.
func (g *Game) prepararSSH(ctx context.Context, nos []*node) error {
	if len(nos) < 2 {
		return nil
	}
	if _, ok := g.docker.(*Docker); !ok {
		return nil
	}
	rodar := func(n *node, script string) error {
		out, code, err := g.docker.Run(ctx, n.id, "bash", "-c", script)
		if err == nil && code != 0 {
			err = fmt.Errorf("saiu com %d: %s", code, strings.TrimSpace(out))
		}
		if err != nil {
			return fmt.Errorf("ssh em %s: %w", n.spec.Name, err)
		}
		return nil
	}
	primeiro := nos[0]
	if err := rodar(primeiro, "mkdir -p /root/.ssh && chmod 700 /root/.ssh && "+
		"{ test -f /root/.ssh/id_ed25519 || ssh-keygen -q -t ed25519 -N '' -C sre-journey -f /root/.ssh/id_ed25519; }"); err != nil {
		return err
	}
	priv, _, err := g.docker.Run(ctx, primeiro.id, "cat", "/root/.ssh/id_ed25519")
	if err != nil {
		return err
	}
	pub, _, err := g.docker.Run(ctx, primeiro.id, "cat", "/root/.ssh/id_ed25519.pub")
	if err != nil {
		return err
	}
	if !strings.Contains(priv, "PRIVATE KEY") || !strings.HasPrefix(pub, "ssh-ed25519 ") {
		return fmt.Errorf("a chave ssh saiu estranha")
	}
	for _, n := range nos {
		if n != primeiro {
			if err := rodar(n, "mkdir -p /root/.ssh && chmod 700 /root/.ssh"); err != nil {
				return err
			}
			if err := g.docker.PutFile(ctx, n.id, "/root/.ssh", "id_ed25519", []byte(priv)); err != nil {
				return err
			}
			if err := g.docker.PutFile(ctx, n.id, "/root/.ssh", "id_ed25519.pub", []byte(pub)); err != nil {
				return err
			}
		}
		chave := "chmod 600 /root/.ssh/id_ed25519 && touch /root/.ssh/authorized_keys && " +
			"{ grep -qxF \"$(cat /root/.ssh/id_ed25519.pub)\" /root/.ssh/authorized_keys || cat /root/.ssh/id_ed25519.pub >> /root/.ssh/authorized_keys; } && " +
			"chmod 600 /root/.ssh/authorized_keys"
		if err := rodar(n, chave); err != nil {
			return err
		}
		if !n.ssh {
			continue // a primeira máquina não precisa de sshd: ninguém chega nela, ela é de onde se sai
		}
		// o sshd, com o login limpo: sem o aviso legal do Ubuntu nem o motd
		// duas vezes (o do jogo o .bashrc já mostra). No systemd ele pode já
		// estar de pé (ou no ssh.socket); senão, sobe na mão.
		liga := "printf 'PrintMotd no\\nPrintLastLog no\\n' > /etc/ssh/sshd_config.d/sre-journey.conf && " +
			"sed -i '/pam_motd/s/^[^#]/#&/' /etc/pam.d/sshd && mkdir -p /run/sshd && " +
			"{ ss -Hltn 'sport = :22' | grep -q . || /usr/sbin/sshd; }"
		if err := rodar(n, liga); err != nil {
			return err
		}
	}
	return nil
}
