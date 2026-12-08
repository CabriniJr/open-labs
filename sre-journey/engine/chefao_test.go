package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// Com Docker de verdade: os chefões sobem, não vêm vencidos e a solução de
// referência (passo a passo, esperando o objetivo de cada passo) vence.
// SJ_CHEFAO=<id> roda um só.
func TestChefoesComDocker(t *testing.T) {
	if os.Getenv("SJ_DOCKER") != "1" {
		t.Skip("SJ_DOCKER=1 para subir máquinas de verdade")
	}
	type passo struct {
		no, cmd, espera string
		max         time.Duration
	}
	casos := map[string][]passo{
		"chefao-garagem": {
			{"node-1", "rm /var/log/loja/debug-2025.log", "disco", 30 * time.Second},
			{"node-1", "kill $(pgrep -f '^cardapio-antigo')", "velho", 30 * time.Second},
			{"node-1", "chmod +x /root/loja/loja", "executa", 30 * time.Second},
			{"node-1", "cd /root/loja && setsid ./subir.sh < /dev/null", "responde", 45 * time.Second},
		},
		"chefao-ifomi": {
			{"estacao", "kubectl config use-context sj && kubectl create namespace obs --dry-run=client -o yaml | kubectl apply -f - && kubectl config set-context --current --namespace=obs", "ns", 60 * time.Second},
			{"estacao", "cd /root && kubectl apply -f obs/", "sobe", 5 * time.Minute},
			{"estacao", "cd /root && sed -i 's/fila_pedido >/fila_pedidos >/' obs/prometheus.yaml && kubectl apply -f obs/prometheus.yaml && kubectl rollout restart deployment prometheus", "regra", 60 * time.Second},
			{"estacao", "true", "dispara", 4 * time.Minute},
			{"estacao", "kubectl scale deploy/consumidor --replicas=1", "consumidor", 3 * time.Minute},
			{"estacao", "true", "esvazia", 5 * time.Minute},
		},
	}
	img := os.Getenv("SJ_IMAGEM")
	if img == "" {
		img = "sre-journey/node:0.3"
	}
	sock := os.Getenv("SJ_SOCK")
	if sock == "" {
		sock = "/var/run/docker.sock"
	}
	d := NewDocker(sock)
	levels, err := LoadLevels(os.DirFS("niveis"))
	if err != nil {
		t.Fatal(err)
	}
	for id, passos := range casos {
		if só := os.Getenv("SJ_CHEFAO"); só != "" && só != id {
			continue
		}
		t.Run(id, func(t *testing.T) {
			g := NewGame(d, img, levels, filepath.Join(t.TempDir(), "progresso.json"), true, 0)
			defer g.Stop()
			if err := g.StartLevel(id); err != nil {
				t.Fatal(err)
			}
			esperar(t, 6*time.Minute, func() bool {
				g.mu.Lock()
				defer g.mu.Unlock()
				if g.status == "error" {
					t.Fatalf("subir: %s", g.errMsg)
				}
				return g.status == "running"
			})
			time.Sleep(3 * time.Second)
			g.judge(context.Background())
			g.mu.Lock()
			veio := g.done[passos[0].espera]
			g.mu.Unlock()
			if veio && id == "chefao-garagem" {
				t.Fatal("o primeiro objetivo veio feito")
			}
			for _, p := range passos {
				ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
				out, code, err := d.Run(ctx, g.node(p.no).id, "bash", "-lc", p.cmd)
				cancel()
				if err != nil || code != 0 {
					t.Fatalf("%q: %d %v %s", p.cmd, code, err, out)
				}
				esperar(t, p.max, func() bool {
					g.judge(context.Background())
					g.mu.Lock()
					defer g.mu.Unlock()
					return g.done[p.espera]
				})
				t.Logf("✔ %s", p.espera)
			}
			g.mu.Lock()
			ok := g.completed
			g.mu.Unlock()
			if !ok {
				t.Fatal("todos os passos, mas a fase não concluiu")
			}
		})
	}
}
