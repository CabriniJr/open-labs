package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// Todo modelo renderiza com 20 sementes sem sobrar {{ }}, vira uma fase
// válida, e as habilidades existem e são do capítulo do modelo ou anterior.
func TestModelosDePlantao(t *testing.T) {
	ms, err := carregarPlantoes()
	if err != nil {
		t.Fatal(err)
	}
	if len(ms) == 0 {
		t.Fatal("nenhum modelo")
	}
	for _, m := range ms {
		for _, h := range m.Habilidades {
			hb, ok := habilidade(h)
			if !ok {
				t.Errorf("%s: habilidade %q", m.ID, h)
			} else if capituloIdx(hb.Capitulo) > capituloIdx(m.Capitulo) {
				t.Errorf("%s: %s é de capítulo posterior", m.ID, h)
			}
		}
		if m.Solucao == "" {
			t.Errorf("%s: sem solucao", m.ID)
		}
		for seed := int64(1); seed <= 20; seed++ {
			p, err := m.Gerar(seed)
			if err != nil {
				t.Fatalf("%s semente %d: %v", m.ID, seed, err)
			}
			if strings.Contains(p.Texto, "{{") {
				t.Errorf("%s semente %d: sobrou placeholder", m.ID, seed)
			}
			if err := p.Level.validate(); err != nil {
				t.Errorf("%s semente %d: %v", m.ID, seed, err)
			}
			if p.Level.Modo != "plantao" || len(p.Solucao) == 0 {
				t.Errorf("%s: modo %q, solução %v", m.ID, p.Level.Modo, p.Solucao)
			}
		}
	}
}

func TestMesmaSementeMesmoPlantao(t *testing.T) {
	ms, _ := carregarPlantoes()
	a, _ := ms[0].Gerar(42)
	b, _ := ms[0].Gerar(42)
	c, _ := ms[0].Gerar(43)
	if a.Texto != b.Texto {
		t.Error("mesma semente devia dar o mesmo plantão")
	}
	if a.Texto == c.Texto && len(ms[0].Params) > 0 {
		t.Log("sementes 42 e 43 deram o mesmo texto (possível, mas raro)")
	}
}

func TestAgendadorEscolhe(t *testing.T) {
	ms := []*ModeloPlantao{
		{ID: "a", Habilidades: []string{"linux-texto"}, Capitulo: "garagem"},
		{ID: "b", Habilidades: []string{"rede-portas"}, Capitulo: "garagem"},
		{ID: "k", Habilidades: []string{"k8s-probes"}, Capitulo: "roxinho"},
		{ID: "pc", Habilidades: []string{"container-dentro"}, Capitulo: "ifomi", SoNoPC: true},
	}
	d := NovoDominio()
	agora := dia0
	// nada visto: nada a escolher
	if m := escolherPlantao(ms, d, 1, false, agora); m != nil {
		t.Fatalf("sem nada visto escolheu %s", m.ID)
	}
	d.Hab["linux-texto"] = &EstadoHab{Estagio: Praticada, Caixa: 2, Proxima: agora.AddDate(0, 0, 5)}
	d.Hab["rede-portas"] = &EstadoHab{Estagio: Praticada, Caixa: 1, Proxima: agora.AddDate(0, 0, -2)}
	d.Hab["k8s-probes"] = &EstadoHab{Estagio: Vista, Proxima: agora.AddDate(0, 0, -9)}
	d.Hab["container-dentro"] = &EstadoHab{Estagio: Vista, Proxima: agora.AddDate(0, 0, -9)}
	// k8s é de capítulo fechado (só 1 aberto): ignora; rede-portas está vencida
	if m := escolherPlantao(ms, d, 1, false, agora); m == nil || m.ID != "b" {
		t.Fatalf("esperava b, veio %v", m)
	}
	// com 2 capítulos abertos e no celular: container-dentro (só PC) fica fora
	if m := escolherPlantao(ms, d, 2, true, agora); m == nil || m.ID != "b" {
		t.Fatalf("no celular esperava b, veio %v", m)
	}
	// nada vencido: a praticada com a menor caixa
	d.Hab["rede-portas"].Proxima = agora.AddDate(0, 0, 3)
	if m := escolherPlantao(ms, d, 1, false, agora); m == nil || m.ID != "b" {
		t.Fatalf("menor caixa: esperava b, veio %v", m)
	}
}

// Com Docker de verdade: para cada modelo e semente (SJ_SEMENTES, padrão
// 1,2,3), sobe o plantão, confere que ele NÃO vem resolvido, aplica a
// solucao e espera o juiz passar. SJ_PLANTAO=<id> roda um modelo só.
func TestPlantoesComDocker(t *testing.T) {
	if os.Getenv("SJ_DOCKER") != "1" {
		t.Skip("SJ_DOCKER=1 para subir máquinas de verdade")
	}
	img := os.Getenv("SJ_IMAGEM")
	if img == "" {
		img = "sre-journey/node:0.3" // o padrão da flag -imagem em main.go
	}
	sementes := []int64{1, 2, 3}
	if s := os.Getenv("SJ_SEMENTES"); s != "" {
		sementes = nil
		for _, x := range strings.Split(s, ",") {
			n, _ := strconv.ParseInt(x, 10, 64)
			sementes = append(sementes, n)
		}
	}
	sock := os.Getenv("SJ_SOCK")
	if sock == "" {
		sock = "/var/run/docker.sock"
	}
	d := NewDocker(sock)
	for _, m := range modelosPlantao {
		if só := os.Getenv("SJ_PLANTAO"); só != "" && só != m.ID {
			continue
		}
		for _, seed := range sementes {
			t.Run(fmt.Sprintf("%s/%d", m.ID, seed), func(t *testing.T) {
				dir := t.TempDir()
				g := NewGame(d, img, nil, filepath.Join(dir, "progresso.json"), true, 0)
				defer g.Stop()
				p, err := m.Gerar(seed)
				if err != nil {
					t.Fatal(err)
				}
				g.mu.Lock()
				g.plantao = p
				g.mu.Unlock()
				if err := g.StartLevel(p.Level.ID); err != nil {
					t.Fatal(err)
				}
				esperar(t, 180*time.Second, func() bool {
					g.mu.Lock()
					defer g.mu.Unlock()
					if g.status == "error" {
						t.Fatalf("subir: %s", g.errMsg)
					}
					return g.status == "running"
				})
				time.Sleep(3 * time.Second) // o agente atualiza portas e processos
				g.judge(context.Background())
				g.mu.Lock()
				veio := g.completed
				g.mu.Unlock()
				if veio {
					t.Fatal("o plantão veio resolvido antes da solução")
				}
				for no, cmds := range p.Solucao {
					for _, c := range cmds {
						ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
						out, code, err := d.Run(ctx, g.node(no).id, "bash", "-c", c)
						cancel()
						if err != nil || code != 0 {
							t.Fatalf("solução %q: %d %v %s", c, code, err, out)
						}
					}
				}
				esperar(t, 45*time.Second, func() bool {
					g.judge(context.Background())
					g.mu.Lock()
					defer g.mu.Unlock()
					return g.completed
				})
			})
		}
	}
}

func esperar(t *testing.T, max time.Duration, ok func() bool) {
	t.Helper()
	fim := time.Now().Add(max)
	for time.Now().Before(fim) {
		if ok() {
			return
		}
		time.Sleep(time.Second)
	}
	t.Fatal("tempo esgotado")
}

func TestAvisoDeRevisaoAtrasada(t *testing.T) {
	d := NovoDominio()
	d.Hab["linux-texto"] = &EstadoHab{Estagio: Praticada, Proxima: dia0.AddDate(0, 0, -1)}
	if avisoDeRevisao(d, dia0) != "" {
		t.Error("1 dia de atraso ainda não chama")
	}
	d.Hab["linux-texto"].Proxima = dia0.AddDate(0, 0, -3)
	if s := avisoDeRevisao(d, dia0); !strings.Contains(s, "Plantão") {
		t.Errorf("3 dias de atraso devia chamar, veio %q", s)
	}
}
