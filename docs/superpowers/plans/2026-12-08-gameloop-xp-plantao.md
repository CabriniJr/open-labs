# Gameloop do SRE Journey (XP, domínio, capítulos e plantão relâmpago): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a carreira por estrelas por XP contínua + domínio por habilidade, organizar as fases em capítulos (um por cargo) com chefão, e criar o plantão relâmpago (incidentes curtos sorteados com revisão espaçada).

**Architecture:** O motor Go ganha três módulos puros e testáveis (`habilidades.go` catálogo, `dominio.go` XP/Leitner, `plantao.go` modelos + agendador) e um arquivo por usuário, `habilidades.json`. O plantão é uma fase gerada (modelo + semente) que roda pelo motor de sempre, então funciona no PC, no tablet e no celular. A web troca a conta de cargo por estrelas (`game/cargo.ts`) pela resposta de `GET /api/progresso` e o app 📈 Progresso vira o painel da carreira.

**Tech Stack:** Go 1.2x (engine, `gopkg.in/yaml.v3`, `text/template`), React + TypeScript + Vite (web, vitest), Playwright (e2e `.cjs`).

**Spec:** `docs/superpowers/specs/2026-12-08-gameloop-xp-plantao-design.md`

**Ambiente:** o Go está em `~/.local/go/bin` (faça `export PATH=$HOME/.local/go/bin:$PATH`). Testes do engine: `cd sre-journey/engine && go vet ./... && go test ./...`. Web: `cd sre-journey/web && npx vitest run && npx tsc --noEmit -p .`. Branch: `sre-journey-gameloop`. Entrega na main por PR (aberto e mesclado por nós).

---

## Mapa de arquivos

Engine (`sre-journey/engine/`):

| Arquivo | Novo? | Responsabilidade |
|---|---|---|
| `habilidades.yaml` | novo | catálogo de habilidades e capítulos |
| `habilidades.go` | novo | carrega o catálogo; `Capitulos`, `habilidade(id)`, `capituloIdx(id)` |
| `habilidades_test.go` | novo | catálogo válido; fases etiquetadas; cobertura |
| `dominio.go` | novo | estado puro: XP, domínio, Leitner, anti-farm, migração |
| `dominio_test.go` | novo | regras de XP e domínio |
| `dominio_game.go` | novo | `Game`: carregar/salvar `habilidades.json`, ganchos de conclusão, `GET /api/progresso` |
| `plantao.go` | novo | modelos de plantão, render com semente, agendador, `Game.StartPlantao` |
| `plantao_test.go` | novo | render, agendador, integração com Docker (`SJ_DOCKER=1`) |
| `plantoes/*.yaml` | novo | 26 modelos (primeira leva) |
| `game.go` | muda | campos `Capitulo/Ensina/Pratica/Chefao` no `Level`; validação; gancho na conclusão; `porta` com `ausente`; `findLevel` acha o plantão |
| `carreira.go` | muda | `Cargo.XP`; `ProximoCargo(xp)`; `PodePDI(xp, chefao)` |
| `eco_game.go` | muda | `ecoJSON` e entrevista usam XP e chefão |
| `projetos.yaml` | muda | `obs-ifomi` vira Estagiário; `loja-no-cluster` vira Júnior I |
| `niveis/*.yaml` | muda | etiquetas `capitulo/ensina/pratica`; 01-01 e 01-03 saem do tutorial |
| `niveis/00-17-chefao-garagem.yaml`, `niveis/02-03-chefao-ifomi.yaml` | novo | chefões |
| `usuarios.go`, `server.go` | muda | `habilidades.json` por usuário; rotas `/api/progresso` e `/api/plantao` |

Web (`sre-journey/web/src/`):

| Arquivo | Novo? | Responsabilidade |
|---|---|---|
| `world.ts` | muda | tipos `Progresso`, `PlantaoInfo`; `api.progresso`, `api.plantao`, `api.comecarPlantao` |
| `game/xp.ts` + `game/xp.test.ts` | novo | contas puras: barra do capítulo, próximo passo, agrupar domínio por área |
| `game/useProgresso.ts` | novo | hook que recarrega `/api/progresso` quando fase termina |
| `apps/Progresso.tsx`, `apps/progresso.css` | muda | painel: capítulos, barra de XP, mapa de domínio, chefão |
| `apps/Plantao.tsx` | novo | app 🚨 Plantão (vencidas, começar) |
| `apps/XpFlutuante.tsx` | novo | "+30 XP" flutuante a partir do evento `xp` |
| `desktop/Desktop.tsx` | muda | ícone e app 🚨 Plantão; mini barra de XP na barra de tarefas; monta `XpFlutuante` |
| `celular/Celular.tsx` | muda | botão 🚨 Plantão |
| `game/cargo.ts`, `game/career.ts` | muda | passam a ler o cargo do `/api/progresso` (sem estrelas) |
| `e2e/plantao.cjs` | novo | joga um plantão pela UI |

---

## Fase 1: catálogo e etiquetas

### Task 1: catálogo de habilidades

**Files:**
- Create: `sre-journey/engine/habilidades.yaml`
- Create: `sre-journey/engine/habilidades.go`
- Test: `sre-journey/engine/habilidades_test.go`

- [ ] **Step 1: Escrever o catálogo**

`sre-journey/engine/habilidades.yaml`:

```yaml
# Capítulos = cargos (spec 2026-12-08). xp_de/xp_ate: a faixa de XP em que a
# barra do capítulo anda; o cargo de entrada é o cargo em que o capítulo começa.
capitulos:
  - { id: garagem,  titulo: Garagem,          ico: '🏠', cargo: Desempregado, xp_de: 0,    xp_ate: 1200,  ensina: 'Linux, Go, o primeiro serviço' }
  - { id: ifomi,    titulo: iFomi,            ico: '🍔', cargo: Estagiário,   xp_de: 1200, xp_ate: 2400,  ensina: 'container, compose, a primeira observabilidade' }
  - { id: roxinho,  titulo: Roxinho Bank,     ico: '🏦', cargo: Júnior I,     xp_de: 2400, xp_ate: 5600,  ensina: 'Kubernetes, prod vivo, GitOps' }
  - { id: livrinho, titulo: Mercado Livrinho, ico: '🛒', cargo: Pleno I,      xp_de: 5600, xp_ate: 8800,  ensina: 'escala, gateway, SLO, capacity' }
  - { id: ibn,      titulo: IBN,              ico: '🌐', cargo: Sênior,       xp_de: 8800, xp_ate: 11000, ensina: 'arquitetura, decisões grandes, migrações' }
  - { id: marcao,   titulo: Você é o Marcão,  ico: '🧔', cargo: Staff,        xp_de: 11000, xp_ate: 14000, ensina: 'mentorar, o plantão dos bots' }

habilidades:
  # garagem
  - { id: linux-navegacao,  nome: Andar pelas pastas,        area: linux,  capitulo: garagem }
  - { id: linux-editor,     nome: Editar no terminal,        area: linux,  capitulo: garagem }
  - { id: linux-texto,      nome: Texto e pipes,             area: linux,  capitulo: garagem }
  - { id: linux-permissoes, nome: Usuários e permissões,     area: linux,  capitulo: garagem }
  - { id: linux-processos,  nome: Processos,                 area: linux,  capitulo: garagem }
  - { id: linux-ambiente,   nome: Variáveis de ambiente,     area: linux,  capitulo: garagem }
  - { id: linux-recursos,   nome: Memória, CPU e disco,      area: linux,  capitulo: garagem }
  - { id: rede-enderecos,   nome: Endereço e nome,           area: rede,   capitulo: garagem }
  - { id: rede-portas,      nome: Portas e sockets,          area: rede,   capitulo: garagem }
  - { id: http-cliente,     nome: Cliente HTTP,              area: rede,   capitulo: garagem }
  - { id: go-programa,      nome: Um programa em Go,         area: go,     capitulo: garagem }
  - { id: go-servidor,      nome: Servidor em Go,            area: go,     capitulo: garagem }
  - { id: go-rotas,         nome: Rotas e respostas,         area: go,     capitulo: garagem }
  - { id: servico-subir,    nome: Subir um serviço,          area: linux,  capitulo: garagem }
  - { id: container-dentro, nome: O container por dentro,    area: container, capitulo: garagem }
  - { id: incidente-servico, nome: Serviço que não sobe,     area: incidente, capitulo: garagem }
  # ifomi
  - { id: obs-metricas,     nome: Métricas e painéis,        area: observabilidade, capitulo: ifomi }
  - { id: obs-alertas,      nome: Alertas,                   area: observabilidade, capitulo: ifomi }
  - { id: obs-collector,    nome: Collector do OpenTelemetry, area: observabilidade, capitulo: ifomi }
  # roxinho
  - { id: k8s-cluster,      nome: Entrar no cluster,         area: kubernetes, capitulo: roxinho }
  - { id: k8s-deployment,   nome: Deployment e réplicas,     area: kubernetes, capitulo: roxinho }
  - { id: k8s-service,      nome: Service,                   area: kubernetes, capitulo: roxinho }
  - { id: k8s-config,       nome: Configuração e segredos,   area: kubernetes, capitulo: roxinho }
  - { id: k8s-limites,      nome: Limites de recursos,       area: kubernetes, capitulo: roxinho }
  - { id: k8s-probes,       nome: Probes,                    area: kubernetes, capitulo: roxinho }
  - { id: k8s-stack,        nome: Uma stack inteira,         area: kubernetes, capitulo: roxinho }
  - { id: k8s-incidente,    nome: Peça que cai no cluster,   area: incidente,  capitulo: roxinho }
  - { id: prod-logs,        nome: Logs no prod,              area: incidente,  capitulo: roxinho }
  - { id: gitops-drift,     nome: GitOps e drift,            area: gitops,     capitulo: roxinho }
  # livrinho
  - { id: capacity-pico,    nome: Pico de carga,             area: incidente,  capitulo: livrinho }
```

- [ ] **Step 2: Escrever o teste que falha**

`sre-journey/engine/habilidades_test.go`:

```go
package main

import "testing"

// O catálogo carrega, os capítulos estão em ordem de XP e toda habilidade
// aponta para um capítulo e uma área conhecidos.
func TestCatalogoDeHabilidades(t *testing.T) {
	if len(Capitulos) != 6 || Capitulos[0].ID != "garagem" {
		t.Fatalf("capítulos: %+v", Capitulos)
	}
	for i := 1; i < len(Capitulos); i++ {
		if Capitulos[i].XPDe != Capitulos[i-1].XPAte {
			t.Errorf("%s começa em %d, o anterior acaba em %d", Capitulos[i].ID, Capitulos[i].XPDe, Capitulos[i-1].XPAte)
		}
	}
	areas := map[string]bool{"linux": true, "go": true, "rede": true, "container": true, "kubernetes": true, "observabilidade": true, "gitops": true, "incidente": true}
	vistos := map[string]bool{}
	for _, h := range Habilidades {
		if vistos[h.ID] {
			t.Errorf("habilidade repetida: %s", h.ID)
		}
		vistos[h.ID] = true
		if capituloIdx(h.Capitulo) < 0 {
			t.Errorf("%s: capítulo %q não existe", h.ID, h.Capitulo)
		}
		if !areas[h.Area] {
			t.Errorf("%s: área %q não existe", h.ID, h.Area)
		}
	}
	if _, ok := habilidade("rede-portas"); !ok {
		t.Error("rede-portas devia existir")
	}
}
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd sre-journey/engine && go test -run TestCatalogoDeHabilidades ./...`
Expected: FAIL, `undefined: Capitulos`.

- [ ] **Step 4: Implementar**

`sre-journey/engine/habilidades.go`:

```go
package main

// O catálogo de habilidades e os capítulos (habilidades.yaml). Capítulo é o
// cargo: muda a escala e os temas; a barra de XP anda dentro dele. Habilidade
// é o que a fase ensina e o plantão revisa.

import (
	_ "embed"

	"gopkg.in/yaml.v3"
)

//go:embed habilidades.yaml
var habilidadesYAML []byte

type Capitulo struct {
	ID     string `yaml:"id" json:"id"`
	Titulo string `yaml:"titulo" json:"titulo"`
	Ico    string `yaml:"ico" json:"ico"`
	Cargo  string `yaml:"cargo" json:"cargo"`
	XPDe   int    `yaml:"xp_de" json:"xpDe"`
	XPAte  int    `yaml:"xp_ate" json:"xpAte"`
	Ensina string `yaml:"ensina" json:"ensina"`
}

type Habilidade struct {
	ID       string `yaml:"id" json:"id"`
	Nome     string `yaml:"nome" json:"nome"`
	Area     string `yaml:"area" json:"area"`
	Capitulo string `yaml:"capitulo" json:"capitulo"`
}

var Capitulos, Habilidades = func() ([]Capitulo, []Habilidade) {
	var c struct {
		Capitulos   []Capitulo   `yaml:"capitulos"`
		Habilidades []Habilidade `yaml:"habilidades"`
	}
	if err := yaml.Unmarshal(habilidadesYAML, &c); err != nil {
		panic("habilidades.yaml: " + err.Error())
	}
	return c.Capitulos, c.Habilidades
}()

func habilidade(id string) (Habilidade, bool) {
	for _, h := range Habilidades {
		if h.ID == id {
			return h, true
		}
	}
	return Habilidade{}, false
}

// capituloIdx: a posição do capítulo (-1 se não existe).
func capituloIdx(id string) int {
	for i, c := range Capitulos {
		if c.ID == id {
			return i
		}
	}
	return -1
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `go test -run TestCatalogoDeHabilidades ./...`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add sre-journey/engine/habilidades.yaml sre-journey/engine/habilidades.go sre-journey/engine/habilidades_test.go
git commit -m "sre-journey: catálogo de habilidades e capítulos"
```

### Task 2: etiquetas nas fases (capitulo, ensina, pratica, chefao)

**Files:**
- Modify: `sre-journey/engine/game.go` (struct `Level` ~linha 33-95; `validate()` ~linha 338; `LevelInfo` ~linha 670)
- Modify: todos os `sre-journey/engine/niveis/*.yaml`
- Test: `sre-journey/engine/habilidades_test.go`

- [ ] **Step 1: Escrever os testes que falham** (acrescentar em `habilidades_test.go`)

```go
// Toda fase da campanha tem capítulo e ensina pelo menos uma habilidade;
// toda habilidade citada existe e é do capítulo da fase ou de um anterior;
// toda habilidade do catálogo é ensinada por alguma fase.
func TestFasesEtiquetadas(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	ensinada := map[string]bool{}
	for _, l := range ls {
		for _, h := range l.Ensina {
			ensinada[h] = true
		}
		if l.Certificacao != "" {
			continue
		}
		if capituloIdx(l.Capitulo) < 0 {
			t.Errorf("%s: capítulo %q", l.ID, l.Capitulo)
			continue
		}
		if l.Tutorial == 0 && len(l.Ensina) == 0 && !l.Chefao {
			t.Errorf("%s: não ensina nenhuma habilidade", l.ID)
		}
		for _, h := range append(append([]string{}, l.Ensina...), l.Pratica...) {
			hb, ok := habilidade(h)
			if !ok {
				t.Errorf("%s: habilidade %q não existe", l.ID, h)
				continue
			}
			if capituloIdx(hb.Capitulo) > capituloIdx(l.Capitulo) {
				t.Errorf("%s (%s): %s é do capítulo %s, que vem depois", l.ID, l.Capitulo, h, hb.Capitulo)
			}
		}
	}
	for _, h := range Habilidades {
		if !ensinada[h.ID] {
			t.Errorf("ninguém ensina %s", h.ID)
		}
	}
}
```

E em `levels_test.go`, um teste de validação:

```go
func TestEtiquetaInexistenteNaoCarrega(t *testing.T) {
	y := `id: x
capitulo: garagem
ensina: [nao-existe]
nos: [{ nome: n1 }]
objetivos: [{ id: a, texto: t, check: { tipo: porta, no: n1, porta: 1 } }]
mentor: { intro: [oi] }
`
	_, err := LoadLevels(fstest.MapFS{"x.yaml": {Data: []byte(y)}})
	if err == nil || !strings.Contains(err.Error(), "nao-existe") {
		t.Fatalf("esperava erro da habilidade, veio %v", err)
	}
}
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `go test -run 'TestFasesEtiquetadas|TestEtiquetaInexistente' ./...`
Expected: FAIL (`l.Ensina undefined`).

- [ ] **Step 3: Campos no `Level` e no `LevelInfo`** (`game.go`, junto dos outros campos do `Level`)

```go
	// O gameloop (spec 2026-12-08): o capítulo (= cargo) da fase, as
	// habilidades que ela ensina (viram "vista") e pratica (contam como
	// prática), e se é o chefão do capítulo (libera a promoção).
	Capitulo string   `yaml:"capitulo" json:"capitulo,omitempty"`
	Ensina   []string `yaml:"ensina" json:"ensina,omitempty"`
	Pratica  []string `yaml:"pratica" json:"pratica,omitempty"`
	Chefao   bool     `yaml:"chefao" json:"chefao,omitempty"`
```

No `LevelInfo` acrescente `Capitulo string \`json:"capitulo,omitempty"\`` e `Chefao bool \`json:"chefao,omitempty"\``, e em `Levels()` preencha `Capitulo: l.Capitulo, Chefao: l.Chefao`.

No fim de `validate()`, antes do `return nil`:

```go
	if l.Capitulo != "" && capituloIdx(l.Capitulo) < 0 {
		return fmt.Errorf("capítulo %q não existe (habilidades.yaml)", l.Capitulo)
	}
	for _, h := range append(append([]string{}, l.Ensina...), l.Pratica...) {
		if _, ok := habilidade(h); !ok {
			return fmt.Errorf("habilidade %q não existe (habilidades.yaml)", h)
		}
	}
```

- [ ] **Step 4: Etiquetar as fases**

Acrescente as linhas logo abaixo de `ato_titulo:` em cada arquivo. Tabela exata:

| Arquivo | capitulo | ensina | pratica |
|---|---|---|---|
| 00-01-ola-maquina | garagem | [linux-navegacao] | |
| 00-02-arquivos | garagem | [linux-navegacao] | |
| 00-03-nano | garagem | [linux-editor] | |
| 00-04-texto | garagem | [linux-texto] | [linux-navegacao] |
| 00-05-permissoes | garagem | [linux-permissoes] | |
| 00-06-processos | garagem | [linux-processos] | |
| 00-07-ambiente | garagem | [linux-ambiente] | |
| 00-08-recursos | garagem | [linux-recursos] | [linux-processos] |
| 00-09-rede | garagem | [rede-enderecos] | |
| 00-10-tour-go-1 | garagem | [go-programa] | [linux-editor] |
| 00-11-tour-go-2 | garagem | [go-servidor] | [linux-processos] |
| 00-12-tour-go-3 | garagem | [go-rotas] | [go-servidor] |
| 00-13-primeiro-servico | garagem | [servico-subir] | [go-rotas] |
| 00-14-cliente | garagem | [http-cliente, rede-portas] | [servico-subir] |
| 00-15-container | ifomi | [container-dentro] | [linux-processos] |
| 00-16-quando-cai | garagem | [incidente-servico] | [rede-portas, linux-processos] |
| 01-01-entrando-no-cluster | roxinho | [k8s-cluster] | |
| 01-02-deployment | roxinho | [k8s-deployment] | [k8s-cluster] |
| 01-03-service | roxinho | [k8s-service] | [k8s-deployment] |
| 01-04-configuracao | roxinho | [k8s-config] | |
| 01-05-limites | roxinho | [k8s-limites] | |
| 01-06-probes | roxinho | [k8s-probes] | |
| 01-07-sua-primeira-stack | roxinho | [k8s-stack] | [k8s-service, k8s-config] |
| 01-08-quando-cai | roxinho | [k8s-incidente] | [k8s-probes] |
| 02-01-poc-observabilidade | ifomi | [obs-metricas] | |
| 02-02-alerta-da-fila | ifomi | [obs-alertas] | [obs-metricas] |
| 03-01-logs-no-prod | roxinho | [prod-logs] | [linux-texto] |
| 03-02-conhecendo-o-prod | roxinho | [gitops-drift] | [prod-logs] |
| 03-03-black-friday | livrinho | [capacity-pico] | [prod-logs, gitops-drift] |
| c-otp1-01-aula | (sem capitulo) | [obs-collector] | |
| c-otp1-02, -03, -04 | | | [obs-collector] |
| c-lep1-* (todas) | | | [linux-navegacao, linux-texto] |
| c-lpp1-01..04 | | | [linux-processos, linux-recursos] |

Formato (exemplo `00-06-processos.yaml`):

```yaml
ato_titulo: Linux
capitulo: garagem
ensina: [linux-processos]
```

Observação: `00-15-container` fica em ifomi (container é o começo da escala do Estagiário); ele é desafio do projeto `plantao-coop` e continua onde está na lista. Os testes só exigem que a habilidade seja do capítulo da fase ou de um anterior.

- [ ] **Step 5: Rodar e ver passar**

Run: `go test ./...`
Expected: PASS (todos, incluindo `TestFasesEtiquetadas`).

- [ ] **Step 6: Commit**

```bash
git add sre-journey/engine/game.go sre-journey/engine/niveis sre-journey/engine/habilidades_test.go sre-journey/engine/levels_test.go
git commit -m "sre-journey: fases etiquetadas com capítulo e habilidades"
```

### Task 3: a ordem da escada (Kubernetes depois da iFomi)

**Files:**
- Modify: `sre-journey/engine/projetos.yaml` (`obs-ifomi.nivel`, `loja-no-cluster.nivel`)
- Modify: `sre-journey/engine/niveis/01-01-entrando-no-cluster.yaml`, `01-03-service.yaml` (tirar `tutorial:`, pôr `projeto: loja-no-cluster`)
- Test: `sre-journey/engine/levels_test.go`

- [ ] **Step 1: Teste que falha** (em `levels_test.go`)

```go
// A escada (2026-12-08): o tutorial termina na garagem; Kubernetes é do
// Júnior (Roxinho) e a observabilidade da iFomi abre para o Estagiário.
func TestEscadaDosCapitulos(t *testing.T) {
	ls, err := LoadLevels(mustSub(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, l := range ls {
		if l.Tutorial > 0 && l.Capitulo != "garagem" {
			t.Errorf("%s: tutorial fora da garagem (%s)", l.ID, l.Capitulo)
		}
	}
	if n := nivelDoProjeto("obs-ifomi"); Cargos[n].Nome != "Estagiário" {
		t.Errorf("obs-ifomi abre em %s", Cargos[n].Nome)
	}
	if n := nivelDoProjeto("loja-no-cluster"); Cargos[n].Nome != "Júnior I" {
		t.Errorf("loja-no-cluster abre em %s", Cargos[n].Nome)
	}
	// dentro do projeto loja-no-cluster, a primeira fase é a de entrar no cluster
	var primeira string
	for _, l := range ls {
		if l.Projeto == "loja-no-cluster" {
			primeira = l.ID
			break
		}
	}
	if primeira != "k8s-01-entrando-no-cluster" {
		t.Errorf("loja-no-cluster começa em %s", primeira)
	}
}
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `go test -run TestEscadaDosCapitulos ./...`
Expected: FAIL (tutorial 9 e 10 estão em roxinho).

- [ ] **Step 3: Mudar os dados**

Em `projetos.yaml`: no bloco `- id: loja-no-cluster` troque `nivel: Estagiário` por `nivel: Júnior I`; no bloco `- id: obs-ifomi` troque `nivel: Júnior I` por `nivel: Estagiário`.

Em `01-01-entrando-no-cluster.yaml` e `01-03-service.yaml`: apague a linha `tutorial: N` e acrescente `projeto: loja-no-cluster`. A ordem dentro do projeto vem de `ato`/`ordem` (01-01 tem ordem 1, então fica primeiro).

- [ ] **Step 4: Rodar a suíte inteira**

Run: `go test ./...`
Expected: PASS. Se `TestFaseAlinhadaComASkill` ou um teste de curva do tutorial reclamar de fase de tutorial que não existe mais, ajuste a lista esperada nesse teste (tutorial = 00-01, 00-02, 00-03, 00-06, 00-10, 00-11, 00-12, 00-13). Não mude o conteúdo das fases.

- [ ] **Step 5: Commit**

```bash
git add sre-journey/engine/projetos.yaml sre-journey/engine/niveis sre-journey/engine/levels_test.go
git commit -m "sre-journey: a escada dos capítulos (Kubernetes é do Júnior, a iFomi do Estagiário)"
```

---

## Fase 2: XP e domínio

### Task 4: estado puro de XP e domínio

**Files:**
- Create: `sre-journey/engine/dominio.go`
- Test: `sre-journey/engine/dominio_test.go`

- [ ] **Step 1: Testes que falham**

`sre-journey/engine/dominio_test.go`:

```go
package main

import (
	"testing"
	"time"
)

var dia0 = time.Date(2026, 12, 8, 10, 0, 0, 0, time.UTC)

func TestFaseDaXPEMarcaVista(t *testing.T) {
	d := NovoDominio()
	l := &Level{ID: "f", Ensina: []string{"linux-processos"}, Pratica: []string{"linux-navegacao"}}
	ganho := d.Fase(l, 2, dia0)
	// 100 + 25*2 + 20 (primeira vez em linux-processos) + 20 (linux-navegacao vista pela prática)
	if ganho != 190 || d.XP != 190 {
		t.Fatalf("ganho %d, xp %d", ganho, d.XP)
	}
	if d.Hab["linux-processos"].Estagio != Vista {
		t.Errorf("processos: %+v", d.Hab["linux-processos"])
	}
	if d.Hab["linux-navegacao"].Estagio != Praticada {
		t.Errorf("navegação devia estar praticada: %+v", d.Hab["linux-navegacao"])
	}
	// refazer com 3 estrelas paga só a diferença (25)
	if g := d.Fase(l, 3, dia0); g != 25 {
		t.Errorf("refazer pagou %d", g)
	}
	if g := d.Fase(l, 1, dia0); g != 0 {
		t.Errorf("refazer pior pagou %d", g)
	}
}

func TestPlantaoLeitner(t *testing.T) {
	d := NovoDominio()
	d.Hab["rede-portas"] = &EstadoHab{Estagio: Vista}
	g := d.Plantao([]string{"rede-portas"}, true, false, true, dia0)
	if g != 50 { // 30 + 10 sem dica + 10 no tempo
		t.Errorf("plantão pagou %d", g)
	}
	h := d.Hab["rede-portas"]
	if h.Estagio != Praticada || h.Caixa != 1 || !h.Proxima.Equal(dia0.AddDate(0, 0, 3)) {
		t.Errorf("depois do 1º acerto: %+v", h)
	}
	// errou: caixa desce, volta amanhã, estágio não desce
	d.Plantao([]string{"rede-portas"}, false, false, false, dia0)
	if h.Caixa != 0 || h.Estagio != Praticada || !h.Proxima.Equal(dia0.AddDate(0, 0, 1)) || h.Erros != 1 {
		t.Errorf("depois do erro: %+v", h)
	}
	// quatro acertos seguidos: dominada
	for i := 0; i < 4; i++ {
		d.Plantao([]string{"rede-portas"}, true, true, false, dia0)
	}
	if h.Estagio != Dominada || h.Caixa != 4 {
		t.Errorf("devia estar dominada: %+v", h)
	}
}

func TestPlantaoAntiFarm(t *testing.T) {
	d := NovoDominio()
	d.Hab["linux-texto"] = &EstadoHab{Estagio: Vista}
	total := 0
	for i := 0; i < 7; i++ {
		total += d.Plantao([]string{"linux-texto"}, true, true, false, dia0)
	}
	if total != 5*30 {
		t.Errorf("7 plantões no dia pagaram %d (esperado 150)", total)
	}
	if g := d.Plantao([]string{"linux-texto"}, true, true, false, dia0.AddDate(0, 0, 1)); g != 30 {
		t.Errorf("no dia seguinte pagou %d", g)
	}
}

func TestMigracaoDasEstrelas(t *testing.T) {
	ls := []*Level{
		{ID: "a", Ensina: []string{"linux-processos"}},
		{ID: "b", Ensina: []string{"rede-portas"}},
		{ID: "c", Certificacao: "lep1"},
	}
	d := MigrarDasEstrelas(ls, map[string]int{"a": 3, "c": 3}, 1)
	if d.XP != 175+300 { // fase a com 3★, uma certificação; sem os 20 da primeira vez
		t.Errorf("xp migrado %d", d.XP)
	}
	if d.Hab["linux-processos"].Estagio != Vista || d.Hab["rede-portas"] != nil {
		t.Errorf("domínio migrado: %+v", d.Hab)
	}
}

func TestCapituloDoXP(t *testing.T) {
	if c, f := CapituloDoXP(1800); c.ID != "ifomi" || f != 0.5 {
		t.Errorf("1800 → %s %.2f", c.ID, f)
	}
	if c, f := CapituloDoXP(99999); c.ID != "marcao" || f != 1 {
		t.Errorf("topo → %s %.2f", c.ID, f)
	}
}
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `go test -run 'TestFaseDaXP|TestPlantao|TestMigracao|TestCapituloDoXP' ./...`
Expected: FAIL (`undefined: NovoDominio`).

- [ ] **Step 3: Implementar**

`sre-journey/engine/dominio.go`:

```go
package main

// XP e domínio (spec 2026-12-08), sem Game nem disco: dá para testar sozinho.
// XP só sobe. Domínio por habilidade: nova → vista (fase que ensina) →
// praticada (plantão ou fase que pratica) → dominada (caixa 4 no Leitner).
// Os intervalos são em dias reais: a memória é de verdade.

import "time"

type Estagio int

const (
	Nova Estagio = iota
	Vista
	Praticada
	Dominada
)

// intervalos do Leitner, em dias, pela caixa depois do acerto (caixa 0 = amanhã)
var intervalos = []int{1, 3, 7, 21, 21}

const (
	XPFase          = 100
	XPEstrela       = 25
	XPPrimeiraVez   = 20
	XPPlantao       = 30
	XPSemDica       = 10
	XPNoTempo       = 10
	XPEvento        = 50
	XPCertificacao  = 300
	PlantoesPorDia  = 5
	CaixaDominada   = 4
)

type EstadoHab struct {
	Estagio Estagio   `json:"estagio"`
	Caixa   int       `json:"caixa"`
	Proxima time.Time `json:"proxima"`
	Erros   int       `json:"erros"`
}

type Dominio struct {
	XP  int                   `json:"xp"`
	Hab map[string]*EstadoHab `json:"hab"`
	// estrelas já pagas por fase (refazer paga só a diferença)
	Pago map[string]int `json:"pago"`
	// plantões pagos no dia (data AAAA-MM-DD → quantos)
	Dia      string `json:"dia"`
	PagosDia int    `json:"pagosDia"`
	// fases de chefão vencidas (capítulo → true)
	Chefoes map[string]bool `json:"chefoes"`
	Certs   map[string]bool `json:"certs"`
}

func NovoDominio() *Dominio {
	return &Dominio{Hab: map[string]*EstadoHab{}, Pago: map[string]int{}, Chefoes: map[string]bool{}, Certs: map[string]bool{}}
}

func (d *Dominio) hab(id string) *EstadoHab {
	h := d.Hab[id]
	if h == nil {
		h = &EstadoHab{}
		d.Hab[id] = h
	}
	return h
}

// marca sobe o estágio (nunca desce); devolve o XP de primeira vez.
func (d *Dominio) marca(id string, e Estagio, agora time.Time) int {
	h := d.hab(id)
	ganho := 0
	if h.Estagio == Nova {
		ganho = XPPrimeiraVez
		h.Proxima = agora.AddDate(0, 0, intervalos[0])
	}
	if e > h.Estagio {
		h.Estagio = e
	}
	return ganho
}

// Fase: concluiu uma fase com tantas estrelas. Devolve o XP ganho agora.
func (d *Dominio) Fase(l *Level, estrelas int, agora time.Time) int {
	ganho := 0
	antes, feita := d.Pago[l.ID]
	valor := XPFase + XPEstrela*estrelas
	switch {
	case !feita:
		ganho = valor
		d.Pago[l.ID] = estrelas
	case estrelas > antes:
		ganho = XPEstrela * (estrelas - antes)
		d.Pago[l.ID] = estrelas
	}
	for _, h := range l.Ensina {
		ganho += d.marca(h, Vista, agora)
	}
	for _, h := range l.Pratica {
		ganho += d.marca(h, Praticada, agora)
	}
	if l.Chefao && l.Capitulo != "" {
		d.Chefoes[l.Capitulo] = true
	}
	d.XP += ganho
	return ganho
}

// Plantao: resultado de um plantão relâmpago nas habilidades dele.
func (d *Dominio) Plantao(habs []string, passou, semDica, noTempo bool, agora time.Time) int {
	for _, id := range habs {
		h := d.hab(id)
		if passou {
			if h.Caixa < CaixaDominada {
				h.Caixa++
			}
			if h.Estagio < Praticada {
				h.Estagio = Praticada
			}
			if h.Caixa >= CaixaDominada {
				h.Estagio = Dominada
			}
			h.Proxima = agora.AddDate(0, 0, intervalos[h.Caixa])
		} else {
			if h.Caixa > 0 {
				h.Caixa--
			}
			h.Erros++
			h.Proxima = agora.AddDate(0, 0, 1)
		}
	}
	if !passou {
		return 0
	}
	hoje := agora.Format("2006-01-02")
	if d.Dia != hoje {
		d.Dia, d.PagosDia = hoje, 0
	}
	if d.PagosDia >= PlantoesPorDia {
		return 0
	}
	d.PagosDia++
	ganho := XPPlantao
	if semDica {
		ganho += XPSemDica
	}
	if noTempo {
		ganho += XPNoTempo
	}
	d.XP += ganho
	return ganho
}

// Certificacao: paga uma vez por certificação.
func (d *Dominio) Certificacao(id string) int {
	if d.Certs[id] {
		return 0
	}
	d.Certs[id] = true
	d.XP += XPCertificacao
	return XPCertificacao
}

// MigrarDasEstrelas: o save antigo vira XP (sem os 20 de primeira vez) e as
// habilidades das fases feitas viram "vista". certs = certificações obtidas.
func MigrarDasEstrelas(levels []*Level, progress map[string]int, certs int) *Dominio {
	d := NovoDominio()
	for _, l := range levels {
		s := progress[l.ID]
		if s == 0 || l.Certificacao != "" {
			continue
		}
		d.XP += XPFase + XPEstrela*s
		d.Pago[l.ID] = s
		for _, h := range l.Ensina {
			d.hab(h).Estagio = Vista
		}
		if l.Chefao && l.Capitulo != "" {
			d.Chefoes[l.Capitulo] = true
		}
	}
	d.XP += XPCertificacao * certs
	return d
}

// CapituloDoXP: em que capítulo o XP está e quanto da barra dele andou.
func CapituloDoXP(xp int) (Capitulo, float64) {
	for _, c := range Capitulos {
		if xp < c.XPAte {
			return c, float64(xp-c.XPDe) / float64(c.XPAte-c.XPDe)
		}
	}
	return Capitulos[len(Capitulos)-1], 1
}

// Vencidas: habilidades com revisão vencida (praticada ou mais, e Proxima <= agora).
func (d *Dominio) Vencidas(agora time.Time) []string {
	var out []string
	for id, h := range d.Hab {
		if h.Estagio >= Vista && !h.Proxima.IsZero() && !h.Proxima.After(agora) {
			out = append(out, id)
		}
	}
	return out
}
```

Nota sobre `TestFaseDaXPEMarcaVista`: `linux-navegacao` entra por `Pratica` e vai direto para Praticada, ganhando os 20 da primeira vez. Isso está certo: a prática conta como primeira vez.

Nota sobre `TestCapituloDoXP`: `CapituloDoXP` usa os capítulos do catálogo, então o teste fica no mesmo pacote e depende de `habilidades.yaml` (Task 1).

- [ ] **Step 4: Rodar e ver passar**

Run: `go test -run 'TestFaseDaXP|TestPlantao|TestMigracao|TestCapituloDoXP' ./...`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add sre-journey/engine/dominio.go sre-journey/engine/dominio_test.go
git commit -m "sre-journey: XP e domínio por habilidade (Leitner, anti-farm, migração)"
```

### Task 5: o Game guarda o domínio e paga XP na conclusão

**Files:**
- Create: `sre-journey/engine/dominio_game.go`
- Modify: `sre-journey/engine/game.go` (struct `Game`: campo `dominio *Dominio`; `NewGame` ~linha 586; `judge` no bloco `if all {` ~linha 1145)
- Modify: `sre-journey/engine/usuarios.go` (lista de arquivos ~linha 69; recarga em `Entrar` ~linha 168)
- Modify: `sre-journey/engine/world.go` (comentário do `Kind`: acrescentar `xp`)
- Test: `sre-journey/engine/dominio_test.go`

- [ ] **Step 1: Teste que falha** (acrescentar em `dominio_test.go`)

```go
// O Game sem save migra das estrelas, grava habilidades.json e paga XP na
// conclusão de uma fase.
func TestGameGuardaODominio(t *testing.T) {
	dir := t.TempDir()
	ls := []*Level{{ID: "a", Capitulo: "garagem", Ensina: []string{"linux-processos"}}}
	_ = os.WriteFile(filepath.Join(dir, "progresso.json"), []byte(`{"a":2}`), 0o644)
	g := NewGame(nil, "img", ls, filepath.Join(dir, "progresso.json"), false, 0)
	if g.dominio.XP != 150 {
		t.Fatalf("migração: %d", g.dominio.XP)
	}
	g.mu.Lock()
	ganho := g.pagarXPFase(ls[0], 3)
	g.mu.Unlock()
	if ganho != 25 {
		t.Errorf("melhorar para 3★ pagou %d", ganho)
	}
	b, err := os.ReadFile(filepath.Join(dir, "habilidades.json"))
	if err != nil || !strings.Contains(string(b), `"xp": 175`) {
		t.Errorf("habilidades.json: %s %v", b, err)
	}
}
```

(acrescente `os`, `path/filepath`, `strings` nos imports do arquivo de teste)

- [ ] **Step 2: Rodar e ver falhar**

Run: `go test -run TestGameGuardaODominio ./...`
Expected: FAIL (`g.dominio undefined`).

- [ ] **Step 3: Implementar `dominio_game.go`**

```go
package main

// O domínio no Game: habilidades.json ao lado do progresso (por usuário),
// XP pago na conclusão de fase, plantão e certificação, e GET /api/progresso.

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"time"
)

func (g *Game) dominioPath() string { return filepath.Join(filepath.Dir(g.progPath), "habilidades.json") }

// carregarDominio: chamar com g.mu travado (ou antes do Game existir para os outros).
func (g *Game) carregarDominio() {
	d := NovoDominio()
	if b, err := os.ReadFile(g.dominioPath()); err == nil && json.Unmarshal(b, d) == nil {
		if d.Hab == nil {
			d.Hab = map[string]*EstadoHab{}
		}
		if d.Pago == nil {
			d.Pago = map[string]int{}
		}
		if d.Chefoes == nil {
			d.Chefoes = map[string]bool{}
		}
		if d.Certs == nil {
			d.Certs = map[string]bool{}
		}
		g.dominio = d
		return
	}
	certs := 0
	if g.eco != nil {
		certs = len(g.eco.Certificados)
	}
	g.dominio = MigrarDasEstrelas(g.levels, g.progress, certs)
	if g.eco != nil {
		for id := range g.eco.Certificados { // map[string]float64: id → dia
			g.dominio.Certs[id] = true
		}
	}
	g.salvarDominio()
}

func (g *Game) salvarDominio() {
	b, err := json.MarshalIndent(g.dominio, "", "  ")
	if err != nil {
		return
	}
	_ = os.MkdirAll(filepath.Dir(g.progPath), 0o755)
	_ = os.WriteFile(g.dominioPath(), b, 0o644)
}

// pagarXPFase: com g.mu travado. Grava e devolve o ganho.
func (g *Game) pagarXPFase(l *Level, estrelas int) int {
	ganho := g.dominio.Fase(l, estrelas, time.Now())
	g.salvarDominio()
	return ganho
}

func (g *Game) pagarXPCertificacao(id string) int {
	ganho := g.dominio.Certificacao(id)
	g.salvarDominio()
	return ganho
}

// xp: com g.mu travado.
func (g *Game) xp() int { return g.dominio.XP }

// ---------- GET /api/progresso ----------

type HabInfo struct {
	Habilidade
	Estagio Estagio `json:"estagio"`
	Caixa   int     `json:"caixa"`
	Proxima int64   `json:"proxima,omitempty"` // unix
	Ensina  string  `json:"ensinaEm,omitempty"` // id da fase que ensina
}

type ProgressoInfo struct {
	XP        int        `json:"xp"`
	Capitulo  Capitulo   `json:"capitulo"`
	Frac      float64    `json:"frac"`
	Capitulos []Capitulo `json:"capitulos"`
	Abertos   int        `json:"abertos"` // capítulos abertos (índice do atual + 1)
	Chefoes   map[string]bool `json:"chefoes"`
	Chefao    string     `json:"chefao,omitempty"` // id da fase-chefão do capítulo atual
	Hab       []HabInfo  `json:"hab"`
	Vencidas  int        `json:"vencidas"`
	PagosHoje int        `json:"pagosHoje"`
}

func (g *Game) Progresso() ProgressoInfo {
	g.mu.Lock()
	defer g.mu.Unlock()
	agora := time.Now()
	c, f := CapituloDoXP(g.dominio.XP)
	p := ProgressoInfo{XP: g.dominio.XP, Capitulo: c, Frac: f, Capitulos: Capitulos, Abertos: g.capitulosAbertos(), Chefoes: g.dominio.Chefoes}
	for _, l := range g.levels {
		if l.Chefao && l.Capitulo == c.ID {
			p.Chefao = l.ID
		}
	}
	ensinaEm := map[string]string{}
	for _, l := range g.levels {
		for _, h := range l.Ensina {
			if ensinaEm[h] == "" {
				ensinaEm[h] = l.ID
			}
		}
	}
	for _, h := range Habilidades {
		hi := HabInfo{Habilidade: h, Ensina: ensinaEm[h.ID]}
		if e := g.dominio.Hab[h.ID]; e != nil {
			hi.Estagio, hi.Caixa = e.Estagio, e.Caixa
			if !e.Proxima.IsZero() {
				hi.Proxima = e.Proxima.Unix()
			}
		}
		p.Hab = append(p.Hab, hi)
	}
	sort.SliceStable(p.Hab, func(i, j int) bool { return capituloIdx(p.Hab[i].Capitulo) < capituloIdx(p.Hab[j].Capitulo) })
	p.Vencidas = len(g.dominio.Vencidas(agora))
	if g.dominio.Dia == agora.Format("2006-01-02") {
		p.PagosHoje = g.dominio.PagosDia
	}
	return p
}

// capitulosAbertos: com g.mu travado. Abre o capítulo do XP atual e todos os
// anteriores; o capítulo do cargo também conta (quem já foi promovido).
func (g *Game) capitulosAbertos() int {
	c, _ := CapituloDoXP(g.dominio.XP)
	n := capituloIdx(c.ID) + 1
	if g.eco != nil {
		for i, cp := range Capitulos {
			if Cargos[g.eco.Cargo].Nome == cp.Cargo && i+1 > n {
				n = i + 1
			}
		}
	}
	return n
}

func (s *Server) progresso(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "use GET", http.StatusMethodNotAllowed)
		return
	}
	writeJSON(w, s.g.Progresso())
}

var _ = fmt.Sprintf
```

Nomes conferidos: `g.eco.Certificados` é `map[string]float64` (id → dia) em `economia.go:164`, e `writeJSON(w, v)` existe em `server.go:278`. Apague a linha `var _ = fmt.Sprintf` e o import de `fmt` se o compilador reclamar.

- [ ] **Step 4: Ligar no `Game`**

Em `game.go`, no struct `Game`, acrescente `dominio *Dominio`. Em `NewGame`, depois de `g.carregarEco()`, acrescente `g.carregarDominio()`. Em `usuarios.go`, em `Entrar`, depois de `g.carregarEco()`, acrescente `g.carregarDominio()`, e na lista de arquivos copiados acrescente `"habilidades.json"`.

No `judge` (`game.go`), dentro de `if all {`, logo depois do bloco que grava `g.progress`:

```go
		ganhoXP := 0
		if !l.emPar() || l.Capitulo != "" {
			ganhoXP = g.pagarXPFase(l, g.stars)
		}
		if certificou != nil {
			ganhoXP += g.pagarXPCertificacao(l.Certificacao)
		}
		if ganhoXP > 0 {
			defer g.emit(Event{Kind: "xp", OK: true, Text: fmt.Sprintf("+%d XP", ganhoXP)})
		}
```

Em `server.go`, acrescente a rota: `case r.URL.Path == "/api/progresso": s.progresso(w, r)` junto das outras.

Em `world.go`, no comentário do `Kind`, acrescente `| xp`.

- [ ] **Step 5: Rodar tudo**

Run: `go vet ./... && go test ./...`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add sre-journey/engine
git commit -m "sre-journey: o jogo guarda o domínio e paga XP (habilidades.json, /api/progresso)"
```

### Task 6: carreira por XP e chefão

**Files:**
- Modify: `sre-journey/engine/carreira.go` (`Cargo`, `Cargos`, `ProximoCargo`, `PodePDI`, `ComecaEntrevista`)
- Modify: `sre-journey/engine/eco_game.go` (`ecoJSON` ~linha 213; entrevista ~linha 279; `EcoSnap`)
- Test: `sre-journey/engine/carreira_test.go`

- [ ] **Step 1: Ver os testes atuais de carreira**

Run: `grep -n "ProximoCargo\|PodePDI\|ComecaEntrevista\|Estrelas" engine/*_test.go`
Anote cada chamada: elas vão passar XP no lugar de estrelas.

- [ ] **Step 2: Teste que falha** (em `carreira_test.go`)

```go
// A carreira anda por XP; a promoção para o capítulo seguinte pede o chefão
// do capítulo atual (quando ele existe).
func TestCarreiraPorXPEChefao(t *testing.T) {
	e := NovaEco()
	e.Cargo = 1 // Estagiário, capítulo ifomi
	if alvo, ok := e.ProximoCargo(2399); Cargos[alvo].Nome != "Júnior I" || ok {
		t.Errorf("2399 XP: alvo %s ok %v", Cargos[alvo].Nome, ok)
	}
	if _, ok := e.ProximoCargo(2400); !ok {
		t.Error("2400 XP devia deixar tentar Júnior I")
	}
	if pode, porque := e.PodePDI(2400, false); pode || !strings.Contains(porque, "chefão") {
		t.Errorf("sem chefão: %v %q", pode, porque)
	}
}
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `go test -run TestCarreiraPorXPEChefao ./...`
Expected: FAIL (assinatura de `PodePDI`).

- [ ] **Step 4: Implementar**

Em `carreira.go`, troque o campo e a tabela:

```go
type Cargo struct {
	Nome    string  `json:"nome"`
	XP      int     `json:"xp"`      // para poder tentar
	Salario float64 `json:"salario"` // por mês, de tabela
	Trilha  string  `json:"trilha,omitempty"`
}

var Cargos = []Cargo{
	{"Desempregado", 0, 0, ""},
	{"Estagiário", 1200, 1600, ""},
	{"Júnior I", 2400, 3200, ""},
	{"Júnior II", 3400, 4500, ""},
	{"Júnior III", 4400, 6000, ""},
	{"Pleno I", 5600, 8500, ""},
	{"Pleno II", 7000, 11000, ""},
	{"Sênior", 8800, 15000, ""},
	{"Staff", 11000, 22000, TrilhaEspecialista},
	{"Principal", 14000, 30000, TrilhaEspecialista},
	{"Coordenador(a)", 11000, 20000, TrilhaGestao},
	{"Gerente de Engenharia", 14000, 28000, TrilhaGestao},
}
```

`ProximoCargo(xp int)` compara `xp >= Cargos[alvo].XP`. `PodePDI(xp int, chefao bool)`: depois das regras de hoje, se o cargo-alvo abre um capítulo novo (o `Cargo` de algum `Capitulo` é igual a `Cargos[alvo].Nome`) e `!chefao`, devolve `false, "Falta vencer o chefão do capítulo: ele está no app Níveis."`. A mensagem de XP vira `fmt.Sprintf("Para %s precisa de %d XP (você tem %d).", ...)`. `ComecaEntrevista(tipo string, xp int, chefao bool, banco, rng)` repassa `chefao` para `PodePDI` e usa XP nas mensagens.

Em `eco_game.go`: `EcoSnap.Estrelas` vira `XP int \`json:"xp"\``. Acrescente uma função (com `g.mu` travado):

```go
// chefaoDoCapitulo: venceu o chefão do capítulo em que o cargo atual está?
// Capítulo sem chefão escrito ainda (livrinho, ibn) não trava.
func (g *Game) chefaoDoCapitulo() bool {
	for _, c := range Capitulos {
		if c.Cargo != Cargos[g.eco.Cargo].Nome && !(g.eco.Cargo >= 2 && g.eco.Cargo <= 4 && c.ID == "roxinho") && !(g.eco.Cargo >= 5 && g.eco.Cargo <= 6 && c.ID == "livrinho") {
			continue
		}
		for _, l := range g.levels {
			if l.Chefao && l.Capitulo == c.ID {
				return g.dominio.Chefoes[c.ID]
			}
		}
		return true
	}
	return true
}
```

e troque `g.estrelas()` por `g.xp()` em `ecoJSON` e na entrevista, passando `g.chefaoDoCapitulo()` para `PodePDI`/`ComecaEntrevista`. Atualize as chamadas anotadas no Step 1.

O frontend lê `eco.estrelas` em alguns lugares. Rode `grep -rn "estrelas" sre-journey/web/src --include=*.tsx --include=*.ts | grep -v "\.estrelas\b.*Passo"` e anote as ocorrências para a Task 12.

- [ ] **Step 5: Rodar tudo**

Run: `go vet ./... && go test ./...`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add sre-journey/engine
git commit -m "sre-journey: a carreira anda por XP e a promoção pede o chefão"
```

---

## Fase 3: plantão relâmpago

### Task 7: `porta` com `ausente`

**Files:**
- Modify: `sre-journey/engine/game.go` (`case "porta":` ~linha 1209)
- Test: `sre-journey/engine/juiz_test.go`

- [ ] **Step 1: Teste que falha**

```go
func TestPortaAusente(t *testing.T) {
	g := &Game{nodes: map[string]*node{"n": {st: NodeState{Up: true, Listen: []int{8080}}}}}
	if g.check(context.Background(), Check{Tipo: "porta", No: "n", Porta: 8080, Ausente: true}, nil) {
		t.Error("8080 está ouvindo: ausente não devia passar")
	}
	if !g.check(context.Background(), Check{Tipo: "porta", No: "n", Porta: 9090, Ausente: true}, nil) {
		t.Error("9090 não está ouvindo: ausente devia passar")
	}
}
```

Confira os nomes `node`, `NodeState`, `st`, `Up`, `Listen` com `grep -n "type node struct\|type NodeState struct" -A8 engine/*.go` e ajuste o literal se preciso.

- [ ] **Step 2: Rodar e ver falhar**

Run: `go test -run TestPortaAusente ./...`
Expected: FAIL na segunda asserção.

- [ ] **Step 3: Implementar** (troque o `case "porta":`)

```go
	case "porta":
		n := g.node(c.No)
		if n == nil {
			return false
		}
		n.mu.Lock()
		defer n.mu.Unlock()
		ouvindo := false
		for _, p := range n.st.Listen {
			if p == c.Porta {
				ouvindo = true
			}
		}
		// ausente: a máquina de pé e ninguém na porta (liberou → passou)
		return n.st.Up && ouvindo != c.Ausente
```

- [ ] **Step 4: Rodar tudo**

Run: `go test ./...`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add sre-journey/engine/game.go sre-journey/engine/juiz_test.go
git commit -m "sre-journey: o juiz confere porta liberada (ausente)"
```

### Task 8: modelos de plantão e render com semente

**Files:**
- Create: `sre-journey/engine/plantao.go`
- Create: `sre-journey/engine/plantoes/rede-portas-1.yaml` (os outros 25 na Task 10)
- Test: `sre-journey/engine/plantao_test.go`

- [ ] **Step 1: Primeiro modelo**

`sre-journey/engine/plantoes/rede-portas-1.yaml`:

```yaml
id: rede-portas-1
habilidades: [rede-portas, linux-processos]
capitulo: garagem
tempo_alvo: 180
alerta: '🔴 api-{{.processo}} não sobe: address already in use (:{{.porta}})'
params:
  porta: { de: 3000, ate: 9000 }
  processo: [pedidos, fila, worker]
nos:
  - { nome: node-1, ip: 10.77.0.11, memoria_mb: 256 }
preparo:
  node-1:
    - 'nohup python3 -m http.server {{.porta}} >/dev/null 2>&1 &'
objetivos:
  - id: livre
    texto: 'Libere a porta {{.porta}} para a api-{{.processo}} subir'
    check: { tipo: porta, no: node-1, porta: {{.porta}}, ausente: true }
dica: '`ss -ltnp` mostra quem está ouvindo em cada porta, com o PID.'
solucao:
  node-1:
    - 'pkill -f "http.server {{.porta}}"'
```

- [ ] **Step 2: Testes que falham**

`sre-journey/engine/plantao_test.go`:

```go
package main

import (
	"strings"
	"testing"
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
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `go test -run 'TestModelosDePlantao|TestMesmaSemente' ./...`
Expected: FAIL (`undefined: carregarPlantoes`).

- [ ] **Step 4: Implementar o carregamento e o render** (`plantao.go`, parte 1)

```go
package main

// O plantão relâmpago (spec 2026-12-08): um incidente curto sorteado entre
// as habilidades que você já viu, com revisão espaçada. O modelo
// (plantoes/*.yaml) tem parâmetros sorteados por semente; o texto do YAML é
// renderizado (text/template) ANTES do parse, e vira uma fase comum com
// Modo "plantao", que roda pelo motor de sempre (PC, tablet, celular).

import (
	"bytes"
	"embed"
	"fmt"
	"io/fs"
	"math/rand"
	"sort"
	"text/template"

	"gopkg.in/yaml.v3"
)

//go:embed plantoes/*.yaml
var plantoesFS embed.FS

type ModeloPlantao struct {
	ID          string   `yaml:"id"`
	Habilidades []string `yaml:"habilidades"`
	Capitulo    string   `yaml:"capitulo"`
	TempoAlvo   int      `yaml:"tempo_alvo"`
	SoNoPC      bool     `yaml:"so_no_pc"`
	Params      map[string]yaml.Node `yaml:"params"`
	Texto       string   `yaml:"-"` // o YAML cru, com {{ }}
	Solucao     string   `yaml:"-"` // marcador: o modelo tem solucao
}

// o que sai do render (o YAML já sem {{ }})
type corpoPlantao struct {
	Alerta    string              `yaml:"alerta"`
	Nos       []LevelNode         `yaml:"nos"`
	Preparo   map[string][]string `yaml:"preparo"`
	Arquivos  map[string]map[string]string `yaml:"arquivos"`
	Objetivos []Objective         `yaml:"objetivos"`
	Dica      string              `yaml:"dica"`
	Solucao   map[string][]string `yaml:"solucao"`
}

type Plantao struct {
	Modelo  *ModeloPlantao
	Semente int64
	Texto   string
	Alerta  string
	Level   *Level
	Solucao map[string][]string
}

func carregarPlantoes() ([]*ModeloPlantao, error) {
	sub, _ := fs.Sub(plantoesFS, "plantoes")
	files, err := fs.Glob(sub, "*.yaml")
	if err != nil {
		return nil, err
	}
	var out []*ModeloPlantao
	for _, f := range files {
		b, err := fs.ReadFile(sub, f)
		if err != nil {
			return nil, err
		}
		// o cabeçalho (id, habilidades, params) não tem {{ }}: parse direto,
		// ignorando o resto que só vale depois do render
		var m ModeloPlantao
		var cab struct {
			ModeloPlantao `yaml:",inline"`
			Solucao       map[string][]string `yaml:"solucao"`
		}
		if err := yaml.Unmarshal(cabecalho(b), &cab); err != nil {
			return nil, fmt.Errorf("plantão %s: %w", f, err)
		}
		m = cab.ModeloPlantao
		m.Texto = string(b)
		if bytes.Contains(b, []byte("\nsolucao:")) {
			m.Solucao = "sim"
		}
		if m.ID == "" || len(m.Habilidades) == 0 || capituloIdx(m.Capitulo) < 0 {
			return nil, fmt.Errorf("plantão %s: precisa de id, habilidades e capítulo", f)
		}
		if m.TempoAlvo == 0 {
			m.TempoAlvo = 180
		}
		out = append(out, &m)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}

// cabecalho: só as linhas de topo que não usam template (id, habilidades,
// capitulo, tempo_alvo, so_no_pc, params com o que vem indentado abaixo).
func cabecalho(b []byte) []byte {
	var out bytes.Buffer
	dentro := false
	for _, ln := range bytes.Split(b, []byte("\n")) {
		topo := len(ln) > 0 && ln[0] != ' ' && ln[0] != '#'
		if topo {
			k := string(bytes.SplitN(ln, []byte(":"), 2)[0])
			dentro = k == "id" || k == "habilidades" || k == "capitulo" || k == "tempo_alvo" || k == "so_no_pc" || k == "params"
		}
		if dentro {
			out.Write(ln)
			out.WriteByte('\n')
		}
	}
	return out.Bytes()
}

// sortear: o valor de cada parâmetro para a semente. Faixa {de, ate} vira
// inteiro; lista vira um item dela.
func (m *ModeloPlantao) sortear(seed int64) (map[string]any, error) {
	rng := rand.New(rand.NewSource(seed))
	nomes := make([]string, 0, len(m.Params))
	for k := range m.Params {
		nomes = append(nomes, k)
	}
	sort.Strings(nomes) // ordem fixa: a mesma semente dá o mesmo sorteio
	v := map[string]any{}
	for _, k := range nomes {
		n := m.Params[k]
		switch n.Kind {
		case yaml.MappingNode:
			var f struct{ De, Ate int }
			if err := n.Decode(&f); err != nil || f.Ate < f.De {
				return nil, fmt.Errorf("param %s: use { de, ate }", k)
			}
			v[k] = f.De + rng.Intn(f.Ate-f.De+1)
		case yaml.SequenceNode:
			var l []string
			if err := n.Decode(&l); err != nil || len(l) == 0 {
				return nil, fmt.Errorf("param %s: lista vazia", k)
			}
			v[k] = l[rng.Intn(len(l))]
		default:
			return nil, fmt.Errorf("param %s: use faixa ou lista", k)
		}
	}
	return v, nil
}

// Gerar: o plantão desta semente, já como fase.
func (m *ModeloPlantao) Gerar(seed int64) (*Plantao, error) {
	v, err := m.sortear(seed)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", m.ID, err)
	}
	t, err := template.New(m.ID).Option("missingkey=error").Parse(m.Texto)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", m.ID, err)
	}
	var buf bytes.Buffer
	if err := t.Execute(&buf, v); err != nil {
		return nil, fmt.Errorf("%s: %w", m.ID, err)
	}
	var c corpoPlantao
	if err := yaml.Unmarshal(buf.Bytes(), &c); err != nil {
		return nil, fmt.Errorf("%s (render): %w", m.ID, err)
	}
	l := &Level{
		ID: fmt.Sprintf("plantao:%s:%d", m.ID, seed), Ato: 99, AtoTitulo: "Plantão", Titulo: "🚨 Plantão relâmpago",
		Briefing: c.Alerta, Nos: c.Nos, Preparo: c.Preparo, Arquivos: c.Arquivos, Objetivos: c.Objetivos,
		TempoMax: m.TempoAlvo, Modo: "plantao", Interface: "terminal", Capitulo: m.Capitulo, Pratica: m.Habilidades,
		Mentor: Mentor{Intro: []string{c.Alerta}},
	}
	if c.Dica != "" {
		l.Dicas = []string{c.Dica}
	}
	return &Plantao{Modelo: m, Semente: seed, Texto: buf.String(), Alerta: c.Alerta, Level: l, Solucao: c.Solucao}, nil
}
```

Antes de compilar, confira em `game.go` os tipos `LevelNode`, `Objective`, `Mentor` (campo `Intro []string`) e o tipo de `Arquivos` no `Level`; ajuste o literal se algum nome for outro. `validate()` não tem lista de modos (conferido), e `l.emPar()` só é verdade para `"par"`.

- [ ] **Step 5: Rodar e ver passar**

Run: `go test -run 'TestModelosDePlantao|TestMesmaSemente' ./...`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add sre-journey/engine/plantao.go sre-journey/engine/plantao_test.go sre-journey/engine/plantoes
git commit -m "sre-journey: modelos de plantão com parâmetros sorteados por semente"
```

### Task 9: agendador, começar o plantão e pagar o resultado

**Files:**
- Modify: `sre-journey/engine/plantao.go` (parte 2)
- Modify: `sre-journey/engine/game.go` (`findLevel`, `StartLevel` aceita o plantão, `judge` paga plantão, desistência em `Stop`)
- Modify: `sre-journey/engine/server.go` (rotas)
- Test: `sre-journey/engine/plantao_test.go`

- [ ] **Step 1: Testes que falham** (acrescentar em `plantao_test.go`)

```go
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `go test -run TestAgendadorEscolhe ./...`
Expected: FAIL (`undefined: escolherPlantao`).

- [ ] **Step 3: Implementar o agendador** (`plantao.go`, parte 2)

```go
// escolherPlantao: (1) revisão vencida, a mais atrasada primeiro; (2) senão a
// habilidade praticada com a menor caixa; (3) senão uma vista ainda não
// praticada. Só modelos de capítulos abertos (índice < abertos) e, no
// celular, sem os so_no_pc. nil: nada para revisar.
func escolherPlantao(ms []*ModeloPlantao, d *Dominio, abertos int, celular bool, agora time.Time) *ModeloPlantao {
	type cand struct {
		m     *ModeloPlantao
		grupo int       // 1 vencida, 2 praticada, 3 vista
		atraso time.Duration
		caixa int
	}
	var cs []cand
	for _, m := range ms {
		if capituloIdx(m.Capitulo) >= abertos || (celular && m.SoNoPC) {
			continue
		}
		melhor := cand{m: m, grupo: 9}
		for _, id := range m.Habilidades {
			h := d.Hab[id]
			if h == nil || h.Estagio == Nova {
				continue
			}
			c := cand{m: m, caixa: h.Caixa}
			switch {
			case !h.Proxima.IsZero() && !h.Proxima.After(agora):
				c.grupo, c.atraso = 1, agora.Sub(h.Proxima)
			case h.Estagio >= Praticada:
				c.grupo = 2
			default:
				c.grupo = 3
			}
			if c.grupo < melhor.grupo || (c.grupo == melhor.grupo && (c.atraso > melhor.atraso || c.caixa < melhor.caixa)) {
				melhor = c
			}
		}
		if melhor.grupo < 9 {
			cs = append(cs, melhor)
		}
	}
	if len(cs) == 0 {
		return nil
	}
	sort.SliceStable(cs, func(i, j int) bool {
		a, b := cs[i], cs[j]
		if a.grupo != b.grupo {
			return a.grupo < b.grupo
		}
		if a.atraso != b.atraso {
			return a.atraso > b.atraso
		}
		if a.caixa != b.caixa {
			return a.caixa < b.caixa
		}
		return a.m.ID < b.m.ID
	})
	return cs[0].m
}
```

(acrescente `"time"` nos imports)

Nota sobre o teste: no caso de 2 capítulos abertos no celular, `container-dentro` é de ifomi (aberto), mas é `so_no_pc`, então fica fora; `k8s-probes` é de roxinho (índice 2), fechado. Por isso o esperado é `b`.

- [ ] **Step 4: Começar o plantão e pagar o resultado** (`plantao.go`, parte 3)

```go
var modelosPlantao = func() []*ModeloPlantao {
	ms, err := carregarPlantoes()
	if err != nil {
		panic(err)
	}
	return ms
}()

// celularAtivo: o modo proot (textoDoCelular é ligado por ele em main.go).
func celularAtivo() bool { return textoDoCelular }

type PlantaoInfo struct {
	Vencidas  int    `json:"vencidas"`
	PagosHoje int    `json:"pagosHoje"`
	PorDia    int    `json:"porDia"`
	Sugerido  string `json:"sugerido,omitempty"` // id do modelo
	Habs      []string `json:"habilidades,omitempty"`
}

func (g *Game) InfoPlantao() PlantaoInfo {
	g.mu.Lock()
	defer g.mu.Unlock()
	agora := time.Now()
	pi := PlantaoInfo{Vencidas: len(g.dominio.Vencidas(agora)), PorDia: PlantoesPorDia}
	if g.dominio.Dia == agora.Format("2006-01-02") {
		pi.PagosHoje = g.dominio.PagosDia
	}
	if m := escolherPlantao(modelosPlantao, g.dominio, g.capitulosAbertos(), celularAtivo(), agora); m != nil {
		pi.Sugerido, pi.Habs = m.ID, m.Habilidades
	}
	return pi
}

// StartPlantao: escolhe, gera com uma semente nova e sobe como fase.
func (g *Game) StartPlantao() (*Plantao, error) {
	g.mu.Lock()
	m := escolherPlantao(modelosPlantao, g.dominio, g.capitulosAbertos(), celularAtivo(), time.Now())
	g.mu.Unlock()
	if m == nil {
		return nil, fmt.Errorf("nada para revisar agora: faça a próxima fase do capítulo")
	}
	p, err := m.Gerar(time.Now().UnixNano())
	if err != nil {
		return nil, err
	}
	g.mu.Lock()
	g.plantao = p
	g.mu.Unlock()
	if err := g.StartLevel(p.Level.ID); err != nil {
		return nil, err
	}
	return p, nil
}

// pagarPlantao: com g.mu travado. passou=false é desistência ou troca de fase.
func (g *Game) pagarPlantao(passou bool) int {
	p := g.plantao
	if p == nil {
		return 0
	}
	g.plantao = nil
	semDica := g.hints == 0
	noTempo := time.Since(g.started) <= time.Duration(p.Modelo.TempoAlvo)*time.Second
	ganho := g.dominio.Plantao(p.Modelo.Habilidades, passou, semDica, noTempo, time.Now())
	g.salvarDominio()
	return ganho
}

func (s *Server) plantao(w http.ResponseWriter, r *http.Request) {
	switch {
	case r.Method == http.MethodGet:
		writeJSON(w, s.g.InfoPlantao())
	case r.Method == http.MethodPost && r.URL.Path == "/api/plantao/comecar":
		p, err := s.g.StartPlantao()
		if err != nil {
			http.Error(w, err.Error(), http.StatusConflict)
			return
		}
		writeJSON(w, map[string]any{"id": p.Level.ID, "alerta": p.Alerta})
	default:
		http.Error(w, "rota de plantão desconhecida", http.StatusNotFound)
	}
}
```

(acrescente `"net/http"` nos imports)

Em `game.go`:
- struct `Game`: acrescente `plantao *Plantao`.
- `findLevel`: no começo,
  ```go
  	if g.plantao != nil && g.plantao.Level.ID == id {
  		return g.plantao.Level
  	}
  ```
  `findLevel` é chamado em `StartLevel` sem `g.mu`. Leia `g.plantao` com `g.mu` travado: em `StartLevel`, troque `l := g.findLevel(id)` por
  ```go
  	g.mu.Lock()
  	l := g.findLevel(id)
  	g.mu.Unlock()
  ```
  e confira que `findLevel` não trava `g.mu` por dentro (hoje não trava).
- `StartLevel`: a checagem `for _, li := range g.Levels()` (trancada) só vale se `l.Modo != "plantao"`. No bloco que zera o estado (`g.hints, g.completed, g.stars = ...`), antes dele: se havia um plantão em andamento diferente deste e não concluído, `g.pagarPlantao(false)` (é desistência). Para o plantão novo isso não roda, porque `g.plantao` já é ele: compare `g.level != nil && g.level.Modo == "plantao" && !g.completed && g.level.ID != id`.
- `judge`, dentro de `if all {`: se `l.Modo == "plantao"`, não pague entrega nem estrelas nem `progress` (pule esses blocos com `if l.Modo != "plantao"`), chame `ganho := g.pagarPlantao(true)` e emita `Event{Kind: "xp", OK: true, Text: fmt.Sprintf("+%d XP (plantão)", ganho)}` quando `ganho > 0`. A mensagem `level` vira `"plantão resolvido"`.
- `Stop()`: se `g.level != nil && g.level.Modo == "plantao" && !g.completed`, `g.pagarPlantao(false)`.

Em `server.go`: `case r.URL.Path == "/api/plantao" || r.URL.Path == "/api/plantao/comecar": s.plantao(w, r)`.

- [ ] **Step 5: Rodar tudo**

Run: `go vet ./... && go test ./...`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add sre-journey/engine
git commit -m "sre-journey: agendador do plantão, começar e pagar (/api/plantao)"
```

### Task 10: a primeira leva de modelos (25 a mais)

**Files:**
- Create: `sre-journey/engine/plantoes/*.yaml` (25 arquivos)
- Test: `TestModelosDePlantao` (já existe)

Todos usam um nó `node-1` (`{ nome: node-1, ip: 10.77.0.11, memoria_mb: 256 }`), `capitulo: garagem` e `tempo_alvo: 180`, a não ser que a tabela diga outra coisa. Cada arquivo segue o formato de `rede-portas-1.yaml`. A tabela traz os campos que mudam. `{{.x}}` é o parâmetro.

| id | habilidades | params | preparo (node-1) | objetivo (texto · check) | solucao |
|---|---|---|---|---|---|
| rede-portas-2 | [rede-portas] | porta 4000–8999 | `nohup python3 -m http.server {{.porta}} >/dev/null 2>&1 &` | "Descubra o PID de quem ouve na {{.porta}} e grave em /root/pid.txt" · `{ tipo: comando, no: node-1, comando: 'test "$(cat /root/pid.txt)" = "$(pgrep -f "http.server {{.porta}}")"' }` | `pgrep -f "http.server {{.porta}}" > /root/pid.txt` |
| linux-processos-1 | [linux-processos] | nome [lento, preso, zumbi-de-teste]; seg 600–900 | `cp /bin/sleep /usr/local/bin/{{.nome}}; nohup {{.nome}} {{.seg}} >/dev/null 2>&1 &` | "Mate o processo {{.nome}}, que está travando a máquina" · `{ tipo: processo, no: node-1, regex: '^{{.nome}} ', ausente: true }` | `pkill -x {{.nome}}` |
| linux-processos-2 | [linux-processos] | nome [backup, relatorio, indexador] | `cp /bin/sleep /usr/local/bin/{{.nome}}; nohup {{.nome}} 3600 >/dev/null 2>&1 &` | "Grave em /root/ppid.txt o PID do pai do {{.nome}}" · `{ tipo: comando, no: node-1, comando: 'test "$(cat /root/ppid.txt)" = "$(ps -o ppid= -C {{.nome}} \| tr -d " ")"' }` | `ps -o ppid= -C {{.nome}} \| tr -d " " > /root/ppid.txt` |
| linux-texto-1 | [linux-texto] | codigo [500, 502, 503]; n 3–9 | `mkdir -p /var/log/app; for i in $(seq 1 40); do echo "GET /ok 200" >> /var/log/app/acesso.log; done; for i in $(seq 1 {{.n}}); do echo "GET /pedido {{.codigo}}" >> /var/log/app/acesso.log; done` | "Quantas linhas com {{.codigo}} tem em /var/log/app/acesso.log? Grave o número em /root/erros.txt" · `{ tipo: arquivo, no: node-1, caminho: /root/erros.txt, regex: '^\s*{{.n}}\s*$' }` | `grep -c " {{.codigo}}$" /var/log/app/acesso.log > /root/erros.txt` |
| linux-texto-2 | [linux-texto] | ip [10.0.0.7, 10.0.0.42, 10.0.0.99] | `mkdir -p /var/log/app; for i in $(seq 1 30); do echo "{{.ip}} GET /login 401" >> /var/log/app/acesso.log; echo "10.0.0.1 GET / 200" >> /var/log/app/acesso.log; done; for i in 1 2 3; do echo "10.0.0.5 GET /login 401" >> /var/log/app/acesso.log; done` | "Ache o IP que mais tomou 401 e grave em /root/atacante.txt" · `{ tipo: arquivo, no: node-1, caminho: /root/atacante.txt, regex: '^\s*{{.ip}}\s*$' }` | `grep " 401$" /var/log/app/acesso.log \| cut -d" " -f1 \| sort \| uniq -c \| sort -rn \| head -1 \| awk "{print \$2}" > /root/atacante.txt` |
| linux-permissoes-1 | [linux-permissoes] | arq [segredo.env, chave.pem, token.txt] | `mkdir -p /srv/app; echo SENHA=123 > /srv/app/{{.arq}}; chmod 666 /srv/app/{{.arq}}` | "O /srv/app/{{.arq}} está legível por todo mundo. Deixe só o dono ler e escrever" · `{ tipo: arquivo, no: node-1, caminho: /srv/app/{{.arq}}, modo: '600' }` | `chmod 600 /srv/app/{{.arq}}` |
| linux-permissoes-2 | [linux-permissoes] | script [deploy.sh, limpa.sh, backup.sh] | `mkdir -p /srv/bin; printf '#!/bin/sh\necho ok\n' > /srv/bin/{{.script}}; chmod 644 /srv/bin/{{.script}}` | "O cron não consegue rodar /srv/bin/{{.script}}: permission denied. Conserte" · `{ tipo: arquivo, no: node-1, caminho: /srv/bin/{{.script}}, executavel: true }` | `chmod +x /srv/bin/{{.script}}` |
| linux-ambiente-1 | [linux-ambiente] | var [API_URL, DB_HOST, FILA_URL]; valor [http://10.77.0.20:8080, 10.77.0.30, amqp://10.77.0.40] | `echo 'echo "conectando em ${{.var}}"' > /root/app.sh; chmod +x /root/app.sh` | "O /root/app.sh lê {{.var}}. Deixe {{.var}}={{.valor}} no /root/.bashrc para toda sessão nova" · `{ tipo: comando, no: node-1, comando: 'bash -ic "echo ${{.var}}"', regex: '^{{.valor}}$' }` | `echo 'export {{.var}}={{.valor}}' >> /root/.bashrc` |
| linux-ambiente-2 | [linux-ambiente] | dir [/opt/ferramenta/bin, /srv/tools/bin] | `mkdir -p {{.dir}}; printf '#!/bin/sh\necho ferramenta ok\n' > {{.dir}}/sjtool; chmod +x {{.dir}}/sjtool` | "O comando sjtool existe em {{.dir}} mas o shell não acha. Ponha a pasta no PATH do /root/.bashrc" · `{ tipo: comando, no: node-1, comando: 'bash -ic "sjtool"', regex: 'ferramenta ok' }` | `echo 'export PATH=$PATH:{{.dir}}' >> /root/.bashrc` |
| linux-recursos-1 | [linux-recursos] | dir [/var/cache/app, /srv/tmp, /var/log/velho]; mb 40–80 | `mkdir -p {{.dir}}; dd if=/dev/zero of={{.dir}}/lixo.bin bs=1M count={{.mb}} status=none` | "O disco está enchendo. Ache o arquivo grande (mais de 30 MB) e apague" · `{ tipo: arquivo, no: node-1, caminho: {{.dir}}/lixo.bin, ausente: true }` | `rm {{.dir}}/lixo.bin` |
| linux-recursos-2 | [linux-recursos, linux-processos] | nome [comilao, minerador, loop] | `printf 'while :; do :; done\n' > /usr/local/bin/{{.nome}}; chmod +x /usr/local/bin/{{.nome}}; nohup /usr/local/bin/{{.nome}} >/dev/null 2>&1 &` | "Um processo está comendo 100% de CPU. Ache e mate" · `{ tipo: processo, no: node-1, regex: '{{.nome}}', ausente: true }` | `pkill -f /usr/local/bin/{{.nome}}` |
| rede-enderecos-1 | [rede-enderecos] | nome [banco, fila, cache]; ip [10.77.0.21, 10.77.0.22, 10.77.0.23] | (vazio) | "A app procura o host {{.nome}}.interno, que fica em {{.ip}}. Faça o nome resolver nesta máquina" · `{ tipo: comando, no: node-1, comando: 'getent hosts {{.nome}}.interno', regex: '^{{.ip}}\s' }` | `echo "{{.ip}} {{.nome}}.interno" >> /etc/hosts` |
| rede-enderecos-2 | [rede-enderecos] | (sem params) | (vazio) | "Grave em /root/ip.txt o IP desta máquina na rede do jogo" · `{ tipo: arquivo, no: node-1, caminho: /root/ip.txt, regex: '^\s*10\.77\.0\.11\s*$' }` | `hostname -I \| tr " " "\n" \| grep ^10.77 > /root/ip.txt` |
| http-cliente-1 | [http-cliente] | porta 5000–5999; status [204, 418, 503] | `mkdir -p /srv/web; cat > /srv/web/s.py <<'EOF'`↵`import http.server`↵`class H(http.server.BaseHTTPRequestHandler):`↵`  def do_GET(s): s.send_response({{.status}}); s.end_headers()`↵`http.server.HTTPServer(("",{{.porta}}),H).serve_forever()`↵`EOF`↵`nohup python3 /srv/web/s.py >/dev/null 2>&1 &` (um item da lista por linha do heredoc: use um único item com bloco `\|`) | "Que status a URL http://localhost:{{.porta}}/ devolve? Grave o número em /root/status.txt" · `{ tipo: arquivo, no: node-1, caminho: /root/status.txt, regex: '^\s*{{.status}}\s*$' }` | `curl -s -o /dev/null -w "%{http_code}" localhost:{{.porta}}/ > /root/status.txt` |
| http-cliente-2 | [http-cliente] | porta 5000–5999; cab [X-Versao, X-Regiao]; val [v2, sa-east-1] | servidor python igual ao anterior, mas `s.send_response(200); s.send_header("{{.cab}}","{{.val}}"); s.end_headers()` | "Grave em /root/cab.txt o valor do cabeçalho {{.cab}} da resposta de localhost:{{.porta}}" · `{ tipo: arquivo, no: node-1, caminho: /root/cab.txt, regex: '^\s*{{.val}}\s*$' }` | `curl -sI localhost:{{.porta}} \| grep -i "^{{.cab}}:" \| cut -d" " -f2 \| tr -d "\r" > /root/cab.txt` |
| servico-subir-1 | [servico-subir] | porta 7000–7999 | `mkdir -p /srv/oi && cd /srv/oi && printf 'package main\nimport ("fmt";"net/http")\nfunc main(){http.HandleFunc("/",func(w http.ResponseWriter,r *http.Request){fmt.Fprint(w,"oi")});http.ListenAndServe(":{{.porta}}",nil)}\n' > main.go && go mod init oi >/dev/null 2>&1` | "Suba o serviço em /srv/oi (Go) para ele ouvir na {{.porta}}, em segundo plano" · `{ tipo: porta, no: node-1, porta: {{.porta}} }` | `cd /srv/oi && go build -o oi . && nohup ./oi >/dev/null 2>&1 &` |
| servico-subir-2 | [servico-subir, linux-ambiente] | porta 7000–7999 | igual ao anterior, mas o main lê a porta: `http.ListenAndServe(":"+os.Getenv("PORTA"),nil)` (import `"os"`) | "O serviço em /srv/oi lê a porta da variável PORTA. Suba ele na {{.porta}}" · `{ tipo: porta, no: node-1, porta: {{.porta}} }` | `cd /srv/oi && go build -o oi . && PORTA={{.porta}} nohup ./oi >/dev/null 2>&1 &` |
| incidente-servico-1 | [incidente-servico, rede-portas] | porta 8000–8999 | sobe um `python3 -m http.server {{.porta}}` "velho" e grava `/srv/api/subir.sh` que roda outro na mesma porta e falha (`python3 -m http.server {{.porta}} 2>>/var/log/api.log`) e roda ele uma vez | "A api não sobe (veja /var/log/api.log). Faça a /srv/api/subir.sh funcionar e a api ficar ouvindo na {{.porta}}" · objetivo 1 `{ tipo: processo, no: node-1, regex: 'http.server {{.porta}}' }` e objetivo 2 `{ tipo: historico, no: node-1, regex: 'subir\.sh' }` | `pkill -f "http.server {{.porta}}"; sleep 1; nohup sh /srv/api/subir.sh >/dev/null 2>&1 &` |
| incidente-servico-2 | [incidente-servico, linux-permissoes] | porta 8000–8999 | `mkdir -p /srv/api/log; chmod 555 /srv/api/log; printf '#!/bin/sh\necho subiu >> /srv/api/log/api.log && exec python3 -m http.server {{.porta}}\n' > /srv/api/subir.sh; chmod +x /srv/api/subir.sh` | "A /srv/api/subir.sh morre na hora. Descubra por quê e deixe a api ouvindo na {{.porta}}" · `{ tipo: porta, no: node-1, porta: {{.porta}} }` | `chmod 755 /srv/api/log; nohup /srv/api/subir.sh >/dev/null 2>&1 &` |
| linux-navegacao-1 | [linux-navegacao] | arq [relatorio-q3.csv, fatura-0042.pdf, contrato.txt] | `mkdir -p /srv/dados/2026/{jan,fev,mar}/{a,b}; echo x > /srv/dados/2026/fev/b/{{.arq}}` | "Ache o {{.arq}} em /srv/dados e copie para /root/" · `{ tipo: arquivo, no: node-1, caminho: /root/{{.arq}}, regex: 'x' }` | `cp "$(find /srv/dados -name {{.arq}})" /root/` |
| linux-navegacao-2 | [linux-navegacao] | pasta [entregas, deploys, backups] | `mkdir -p /srv` | "Crie /srv/{{.pasta}}/hoje e dentro um arquivo LEIAME vazio" · `{ tipo: arquivo, no: node-1, caminho: /srv/{{.pasta}}/hoje/LEIAME, regex: '' }` com `ausente: false`; para arquivo vazio use `{ tipo: comando, no: node-1, comando: 'test -f /srv/{{.pasta}}/hoje/LEIAME' }` | `mkdir -p /srv/{{.pasta}}/hoje && touch /srv/{{.pasta}}/hoje/LEIAME` |
| linux-editor-1 | [linux-editor] | porta 3000–3999 | `mkdir -p /etc/app; printf 'nome=api\nporta=80\nlog=info\n' > /etc/app/app.conf` | "Edite /etc/app/app.conf: a porta tem que ser {{.porta}} (o resto fica igual)" · `{ tipo: arquivo, no: node-1, caminho: /etc/app/app.conf, regex: '(?m)^porta={{.porta}}$', sem: '(?m)^porta=80$' }` | `sed -i "s/^porta=80$/porta={{.porta}}/" /etc/app/app.conf` |
| go-programa-1 | [go-programa] | n 3–9 | `mkdir -p /srv/conta && cd /srv/conta && printf 'package main\nimport "fmt"\nfunc main(){ fmt.Println(soma(%s)) }\nfunc soma(n int) int { t := 0; for i := 1; i < n; i++ { t += i }; return t }\n' {{.n}} > main.go && go mod init conta >/dev/null 2>&1` | "O /srv/conta soma de 1 até n, mas erra o último. Conserte e rode: a saída tem que ser a soma de 1 a {{.n}}" · `{ tipo: comando, no: node-1, comando: 'cd /srv/conta && go run .', regex: '^SOMA{{.n}}$' }` — troque `SOMA{{.n}}` pelo valor: use o parâmetro `total` calculado (ver nota) | `cd /srv/conta && sed -i "s/i < n/i <= n/" main.go` |
| go-rotas-1 | [go-rotas, http-cliente] | porta 6000–6999; rota [/saude, /status, /ping] | Go com `http.HandleFunc("/",...)` respondendo "ok" em `/srv/r/main.go`, já compilado e rodando na {{.porta}} | "Acrescente a rota {{.rota}} (responde 200 com o texto ok) no /srv/r, recompile e suba de novo na {{.porta}}" · `{ tipo: comando, no: node-1, comando: 'curl -sf localhost:{{.porta}}{{.rota}}', regex: 'ok' }` | `cd /srv/r && sed -i 's#http.HandleFunc("/"#http.HandleFunc("{{.rota}}",func(w http.ResponseWriter,r *http.Request){fmt.Fprint(w,"ok")});http.HandleFunc("/"#' main.go && pkill -f /srv/r/r; go build -o r . && nohup ./r >/dev/null 2>&1 &` |
| container-dentro-1 | [container-dentro] | (sem params); `capitulo: ifomi`; `so_no_pc: true` | (vazio) | "Grave em /root/pid1.txt o nome do processo que é o PID 1 desta máquina" · `{ tipo: comando, no: node-1, comando: 'test "$(cat /root/pid1.txt)" = "$(ps -o comm= -p 1)"' }` | `ps -o comm= -p 1 > /root/pid1.txt` |

Notas para escrever os arquivos:
- Comando com aspas, `$` ou `|`: escreva o item do `preparo`/`solucao` com bloco literal YAML (`- |` e o comando nas linhas de baixo). O `\|` da tabela é só o `|` escapado da tabela markdown.
- `go-programa-1`: o texto do modelo não faz conta. Ponha os valores aceitos num parâmetro de lista casada: troque `n 3–9` por `caso: ['4:10', '5:15', '6:21', '7:28', '8:36', '9:45']` e use `{{index (split .caso ":") 0}}`… Isso exige funções no template. **Decisão para simplificar:** dê ao `template` duas funções, `campo` (`campo .caso 0` → parte antes do `:`) e `campo .caso 1`. Implemente no `Gerar`: `template.New(m.ID).Funcs(template.FuncMap{"campo": func(s string, i int) string { return strings.Split(s, ":")[i] }})`. No modelo, use `{{campo .caso 0}}` para n e `{{campo .caso 1}}` para a soma esperada.
- `linux-navegacao-2`: use só o check `comando` com `test -f`.
- Para cada modelo, gere uma semente localmente (`go test -run TestModelosDePlantao`) e leia o `Texto` renderizado se o YAML falhar no parse.

- [ ] **Step 1: Escrever os 25 arquivos** seguindo a tabela e as notas.
- [ ] **Step 2: Rodar** `go test -run 'TestModelosDePlantao' ./...`. Expected: PASS.
- [ ] **Step 3: Commit**

```bash
git add sre-journey/engine/plantoes sre-journey/engine/plantao.go
git commit -m "sre-journey: primeira leva de plantões (garagem e iFomi)"
```

### Task 11: integração com máquinas de verdade (a máquina quebrada não passa; a solução passa)

**Files:**
- Test: `sre-journey/engine/plantao_test.go`

- [ ] **Step 1: Escrever o teste** (só roda com `SJ_DOCKER=1`, como o `maquina_test.go`)

```go
// Com Docker de verdade: para cada modelo e 3 sementes, sobe o plantão,
// confere que ele NÃO vem resolvido, aplica a solucao e espera o juiz passar.
func TestPlantoesComDocker(t *testing.T) {
	if os.Getenv("SJ_DOCKER") != "1" {
		t.Skip("SJ_DOCKER=1 para subir máquinas de verdade")
	}
	img := os.Getenv("SJ_IMAGEM")
	if img == "" {
		img = "sre-journey/node:0.3" // o padrão da flag -imagem em main.go
	}
	d := NewDocker("")
	for _, m := range modelosPlantao {
		for _, seed := range []int64{1, 2, 3} {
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
				esperar(t, 120*time.Second, func() bool { g.mu.Lock(); defer g.mu.Unlock(); return g.status == "running" })
				g.judge(context.Background())
				time.Sleep(3 * time.Second) // o agente atualiza portas e processos
				g.judge(context.Background())
				if g.completed {
					t.Fatal("o plantão veio resolvido antes da solução")
				}
				for no, cmds := range p.Solucao {
					for _, c := range cmds {
						if out, code, err := d.Run(context.Background(), g.node(no).id, "bash", "-c", c); err != nil || code != 0 {
							t.Fatalf("solução %q: %d %v %s", c, code, err, out)
						}
					}
				}
				esperar(t, 30*time.Second, func() bool { g.judge(context.Background()); g.mu.Lock(); defer g.mu.Unlock(); return g.completed })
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
```

Conferido: o status de máquinas prontas é `"running"` (`game.go:1011`) e a imagem padrão é `sre-journey/node:0.3` (flag `-imagem`). Se a imagem mudar de versão, rode com `SJ_IMAGEM=...`.

- [ ] **Step 2: Rodar**

Run: `SJ_DOCKER=1 go test -run TestPlantoesComDocker -timeout 30m ./...`
Expected: PASS em todos. Modelo que vem resolvido ou cuja solução não passa tem bug: conserte o YAML, não o teste.

- [ ] **Step 3: Limpar as máquinas**

Run: `make -C sre-journey clean` (remove containers e rede do jogo).

- [ ] **Step 4: Commit**

```bash
git add sre-journey/engine/plantao_test.go sre-journey/engine/plantoes
git commit -m "sre-journey: plantões testados em máquinas de verdade"
```

### Task 12: os chefões da garagem e da iFomi

**Files:**
- Create: `sre-journey/engine/niveis/00-17-chefao-garagem.yaml`
- Create: `sre-journey/engine/niveis/02-03-chefao-ifomi.yaml`
- Modify: `sre-journey/e2e/` (o e2e de fases que já existe, para jogar os dois)

Fase escrita à mão, seguindo a skill do projeto `.claude/skills/sre-journey-fase` (case, curva, aula com demonstração, método, viewport). Leia a skill antes e siga o que ela cobra. `TestFaseAlinhadaComASkill` confere.

- [ ] **Step 1: Chefão da garagem**, `00-17-chefao-garagem.yaml`:
  - `id: chefao-garagem`, `ato: 0`, `ordem: 17`, `capitulo: garagem`, `chefao: true`, `projeto: plantao-coop`, `pratica: [servico-subir, rede-portas, linux-processos, linux-recursos, linux-permissoes]`, `ensina: []`.
  - Case: "o servidor da cooperativa caiu na hora do almoço". Uma máquina com quatro problemas que se escondem um atrás do outro: o disco cheio de log velho (`linux-recursos`), um processo antigo segurando a 8080 (`rede-portas`/`linux-processos`), o binário sem permissão de execução (`linux-permissoes`) e o serviço que tem de voltar a ouvir na 8080 (`servico-subir`).
  - Objetivos com `depois:` encadeado nessa ordem, e o último confere `porta 8080` + `http` 200.
  - `tempo_max` de 900 s. Mentor (Marcão) com intro de chefão: "Hoje não tem aula: é você e a máquina."
- [ ] **Step 2: Chefão da iFomi**, `02-03-chefao-ifomi.yaml`:
  - `id: chefao-ifomi`, `ato: 2`, `ordem: 3`, `capitulo: ifomi`, `chefao: true`, `projeto: obs-ifomi`, `pratica: [obs-metricas, obs-alertas, container-dentro, incidente-servico]`.
  - Case: "a iFomi caiu na hora do almoço", com a stack da POC da 02-01 já de pé: o painel mostra a fila de pedidos crescendo, o alerta não dispara (regra com o nome da métrica errado), e o consumidor da fila está parado. Objetivos: consertar a regra (arquivo de regras do Prometheus), religar o consumidor e ver a fila esvaziar (check `api`/`http` na métrica).
  - Reaproveite nós, arquivos e preparo da `02-01-poc-observabilidade.yaml` e da `02-02-alerta-da-fila.yaml`. Copie o que for preciso, porque a fase precisa subir sozinha.
- [ ] **Step 3: Rodar** `go test ./...`. Expected: PASS (incluindo `TestFasesEtiquetadas`, `TestFaseAlinhadaComASkill`, `TestOLivroEnsinaOQueAFasePede`).
- [ ] **Step 4: Jogar os dois pela UI** com o e2e de fases (`SJ_FASE=chefao-garagem node e2e/<o e2e de fase que existe>.cjs`; veja o nome com `ls sre-journey/e2e`). Expected: concluídas.
- [ ] **Step 5: Commit**

```bash
git add sre-journey/engine/niveis sre-journey/e2e
git commit -m "sre-journey: os chefões da garagem e da iFomi"
```

---

## Fase 4: a interface

### Task 13: tipos e api na web

**Files:**
- Modify: `sre-journey/web/src/world.ts`

- [ ] **Step 1: Acrescentar os tipos e as chamadas**

Junto dos outros tipos:

```ts
/** Gameloop (spec 2026-12-08): capítulo = cargo; domínio por habilidade. */
export type Capitulo = { id: string; titulo: string; ico: string; cargo: string; xpDe: number; xpAte: number; ensina: string };
export type Estagio = 0 | 1 | 2 | 3;
export type HabInfo = { id: string; nome: string; area: string; capitulo: string; estagio: Estagio; caixa: number; proxima?: number; ensinaEm?: string };
export type Progresso = { xp: number; capitulo: Capitulo; frac: number; capitulos: Capitulo[]; abertos: number; chefoes: Record<string, boolean>; chefao?: string; hab: HabInfo[]; vencidas: number; pagosHoje: number };
export type PlantaoInfo = { vencidas: number; pagosHoje: number; porDia: number; sugerido?: string; habilidades?: string[] };
```

No `LevelInfo`, acrescente `capitulo?: string; chefao?: boolean;` e, em `modo?`, `'par' | 'plantao'`.

No objeto `api`:

```ts
  progresso: (): Promise<Progresso> => fetch('/api/progresso').then((r) => r.json()),
  plantao: (): Promise<PlantaoInfo> => fetch('/api/plantao').then((r) => r.json()),
  comecarPlantao: (): Promise<{ id: string; alerta: string }> => fetch('/api/plantao/comecar', { method: 'POST' })
    .then(async (r) => { if (!r.ok) throw new Error((await r.text()).trim()); return r.json(); }),
```

- [ ] **Step 2: Rodar** `cd sre-journey/web && npx tsc --noEmit -p .`. Expected: sem erro.
- [ ] **Step 3: Commit** `git commit -am "sre-journey web: tipos do progresso e do plantão"`

### Task 14: contas puras do XP (`game/xp.ts`)

**Files:**
- Create: `sre-journey/web/src/game/xp.ts`
- Test: `sre-journey/web/src/game/xp.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { porArea, proximoPasso, rotuloEstagio } from './xp';
import type { HabInfo, Progresso } from '../world';

const h = (id: string, area: string, estagio: 0 | 1 | 2 | 3, capitulo = 'garagem'): HabInfo => ({ id, nome: id, area, capitulo, estagio, caixa: 0 });

describe('xp', () => {
  it('agrupa o domínio por área, na ordem em que a área aparece', () => {
    const g = porArea([h('a', 'linux', 3), h('b', 'rede', 1), h('c', 'linux', 0)]);
    expect(g.map((x) => x.area)).toEqual(['linux', 'rede']);
    expect(g[0].habs.map((x) => x.id)).toEqual(['a', 'c']);
  });
  it('próximo passo: revisão vencida antes de tudo; depois chefão com a barra cheia', () => {
    const base = { xp: 0, capitulo: { id: 'garagem' }, frac: 0.4, capitulos: [], abertos: 1, chefoes: {}, hab: [], vencidas: 0, pagosHoje: 0 } as unknown as Progresso;
    expect(proximoPasso({ ...base, vencidas: 2 }).tipo).toBe('plantao');
    expect(proximoPasso({ ...base, frac: 1, chefao: 'chefao-garagem' }).tipo).toBe('chefao');
    expect(proximoPasso({ ...base, frac: 1, chefao: 'chefao-garagem', chefoes: { garagem: true } }).tipo).toBe('promocao');
    expect(proximoPasso(base).tipo).toBe('fase');
  });
  it('rótulos dos estágios', () => {
    expect([0, 1, 2, 3].map((e) => rotuloEstagio(e as 0 | 1 | 2 | 3))).toEqual(['nova', 'vista', 'praticada', 'dominada']);
  });
});
```

- [ ] **Step 2: Rodar** `npx vitest run src/game/xp.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar** `game/xp.ts`:

```ts
// As contas do painel de carreira (sem React): agrupar o domínio, o próximo
// passo do loop e os rótulos. O número vem da engine (/api/progresso).
import type { Estagio, HabInfo, Progresso } from '../world';

export const ESTAGIOS = ['nova', 'vista', 'praticada', 'dominada'] as const;
export const BOLINHA = ['○', '◔', '◑', '●'] as const;
export const rotuloEstagio = (e: Estagio) => ESTAGIOS[e];

export function porArea(habs: HabInfo[]): { area: string; habs: HabInfo[] }[] {
  const m = new Map<string, HabInfo[]>();
  for (const h of habs) m.set(h.area, [...(m.get(h.area) ?? []), h]);
  return [...m.entries()].map(([area, habs]) => ({ area, habs }));
}

export type Passo = { tipo: 'plantao' | 'chefao' | 'promocao' | 'fase'; texto: string };

/** revisões vencidas → chefão (barra cheia) → promoção (chefão vencido) → próxima fase */
export function proximoPasso(p: Progresso): Passo {
  if (p.vencidas > 0) return { tipo: 'plantao', texto: `🚨 ${p.vencidas} ${p.vencidas === 1 ? 'revisão vencendo' : 'revisões vencendo'}` };
  if (p.frac >= 1 && p.chefao && !p.chefoes[p.capitulo.id]) return { tipo: 'chefao', texto: '👑 O chefão do capítulo te espera' };
  if (p.frac >= 1) return { tipo: 'promocao', texto: '📈 Hora de pedir a promoção (PDI ou entrevista)' };
  return { tipo: 'fase', texto: '🗺️ A próxima fase do capítulo' };
}
```

- [ ] **Step 4: Rodar** `npx vitest run src/game/xp.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `git add sre-journey/web/src/game/xp.ts sre-journey/web/src/game/xp.test.ts && git commit -m "sre-journey web: contas do painel de carreira"`

### Task 15: hook `useProgresso` e a carreira sem estrelas

**Files:**
- Create: `sre-journey/web/src/game/useProgresso.ts`
- Modify: `sre-journey/web/src/game/cargo.ts`, `game/career.ts`, `game/career.test.ts`, e os usos anotados na Task 6 (`TaskPane.tsx`, `Conquistas.tsx`, `Desktop.tsx`)

- [ ] **Step 1: O hook**

```ts
// Recarrega o /api/progresso quando uma fase começa/termina ou chega XP.
import { useEffect, useState } from 'react';
import { api, useWorld, world, type Progresso } from '../world';

export function useProgresso(): Progresso | null {
  const snap = useWorld();
  const [p, setP] = useState<Progresso | null>(null);
  const [n, setN] = useState(0);
  const chave = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';
  useEffect(() => world.onEvent((e) => { if (e.kind === 'xp') setN((x) => x + 1); }), []);
  useEffect(() => { api.progresso().then(setP).catch(() => {}); }, [chave, n]);
  return p;
}
```

`world.onEvent(f)` existe e devolve a função de cancelar (conferido em `world.ts:95`).

- [ ] **Step 2: A carreira lê o cargo da engine**

`careerOf` passa a receber o `Progresso` e os níveis:

```ts
export type Career = { stars: number; max: number; rank: string; next: string | null; nextAt: number; frac: number; levels: LevelInfo[]; xp: number };

export function careerOf(todas: LevelInfo[], p: Pick<Progresso, 'xp' | 'capitulo' | 'capitulos' | 'frac'>): Career {
  const levels = todas.filter((l) => !l.certificacao);
  const stars = levels.reduce((a, l) => a + l.stars, 0);
  const i = p.capitulos.findIndex((c) => c.id === p.capitulo.id);
  const nx = p.capitulos[i + 1];
  return { stars, max: levels.length * 3, rank: p.capitulo.cargo, next: nx?.cargo ?? null, nextAt: nx?.xpDe ?? p.xp, frac: p.frac, levels, xp: p.xp };
}
```

Apague `RANKS`. Atualize `career.test.ts` para montar um `Progresso` falso e conferir `rank`, `next` e `nextAt`. `useCareer` busca `api.levels()` e `api.progresso()` juntos (`Promise.all`). Nos usos que mostravam "N★ para o próximo cargo", troque por "N XP".

- [ ] **Step 3: Rodar** `npx vitest run && npx tsc --noEmit -p .`. Expected: PASS.
- [ ] **Step 4: Commit** `git commit -am "sre-journey web: a carreira lê o XP da engine"`

### Task 16: o app 📈 Progresso vira o painel da carreira

**Files:**
- Modify: `sre-journey/web/src/apps/Progresso.tsx`, `sre-journey/web/src/apps/progresso.css`

- [ ] **Step 1: Reescrever o topo e acrescentar as seções**

Estrutura do componente (mantém `Barra` e as frentes de certificações, conquistas e coleção; tira a frente "Campanha"):

```tsx
export function Progresso() {
  const p = useProgresso();
  const shell = useShell();
  // ...(certs, loja, md, seq como hoje)
  if (!p) return <div className="pg">carregando…</div>;
  const passo = proximoPasso(p);
  const abrirPasso = () => passo.tipo === 'plantao' ? shell.open('plantao') : shell.open(passo.tipo === 'promocao' ? 'grana' : 'niveis');
  return (
    <div className="pg">
      <header className="pg-topo">
        <div className="pg-cap">{p.capitulo.ico} Cap. {p.capitulos.findIndex((c) => c.id === p.capitulo.id) + 1} · {p.capitulo.titulo} — <b>{p.capitulo.cargo}</b></div>
        <Barra f={p.frac} blocos={24} />
        <small>{p.xp - p.capitulo.xpDe}/{p.capitulo.xpAte - p.capitulo.xpDe} XP · {p.pagosHoje}/5 plantões pagos hoje</small>
      </header>
      <button className="pg-prox" onClick={abrirPasso}><span>➜ Próximo</span> {passo.texto}</button>
      <section className="pg-caps">
        {p.capitulos.map((c, i) => (
          <span key={c.id} className={`pg-capi${i < p.abertos ? ' aberto' : ''}${c.id === p.capitulo.id ? ' atual' : ''}`} title={i < p.abertos ? c.ensina : `Trancado: ${c.ensina}`}>
            {c.ico} {c.titulo} {p.chefoes[c.id] ? '✔' : i < p.abertos ? '●' : '🔒'}
          </span>
        ))}
      </section>
      <section className="pg-dominio">
        <h3>Domínio <small>{BOLINHA.map((b, e) => `${b} ${ESTAGIOS[e]}`).join('  ')}</small></h3>
        {porArea(p.hab.filter((h) => p.capitulos.findIndex((c) => c.id === h.capitulo) < p.abertos)).map((g) => (
          <div key={g.area} className="pg-area"><b>{g.area}</b>
            {g.habs.map((h) => (
              <button key={h.id} className={`pg-bol e${h.estagio}`} onClick={() => setAberta(h)} title={h.nome}>{BOLINHA[h.estagio]}</button>
            ))}
          </div>
        ))}
        {aberta && (
          <div className="pg-hab">
            <b>{aberta.nome}</b> · {rotuloEstagio(aberta.estagio)}
            {aberta.proxima ? <> · próxima revisão {new Date(aberta.proxima * 1000).toLocaleDateString('pt-BR')}</> : null}
            {aberta.ensinaEm && <button onClick={() => shell.open('livro')}>abrir no Livro</button>}
          </div>
        )}
      </section>
      {p.chefao && (
        <section className="pg-chefao">👑 Promoção a {p.capitulos[p.capitulos.findIndex((c) => c.id === p.capitulo.id) + 1]?.cargo ?? '—'}:
          {p.chefoes[p.capitulo.id] ? ' chefão vencido, já pode pedir' : p.frac >= 1 ? ' a barra encheu, vença o chefão' : ' libera com a barra cheia'}
        </section>
      )}
      {/* as frentes de hoje: certificações, conquistas, coleção, foguinho */}
    </div>
  );
}
```

(`const [aberta, setAberta] = useState<HabInfo | null>(null)`; importe `useProgresso`, `proximoPasso`, `porArea`, `BOLINHA`, `ESTAGIOS`, `rotuloEstagio`.) Os `AppId` `grana`, `niveis` e `livro` existem (conferido em `Desktop.tsx:41`); o id `plantao` nasce na Task 17.

CSS em `progresso.css`: `.pg-caps` com `display:flex; gap:8px; flex-wrap:wrap`; `.pg-capi` opaco 0.45 quando não `.aberto` e borda na cor de destaque quando `.atual`; `.pg-bol` sem fundo, `font-size:18px`, cores `e0` cinza, `e1` amarelo, `e2` azul, `e3` verde (use as variáveis de tema de `tema.css`: `grep -n "^\s*--" sre-journey/web/src/tema.css | head -30`).

- [ ] **Step 2: Rodar** `npx tsc --noEmit -p . && npx vitest run`. Expected: PASS.
- [ ] **Step 3: Ver no navegador** (`make -C sre-journey run` ou o alvo de dev que existe, abrir o app Progresso) e conferir os capítulos, a barra e as bolinhas.
- [ ] **Step 4: Commit** `git commit -am "sre-journey web: o Progresso vira o painel da carreira"`

### Task 17: app 🚨 Plantão, "+XP" flutuante e mini barra

**Files:**
- Create: `sre-journey/web/src/apps/Plantao.tsx`
- Create: `sre-journey/web/src/apps/XpFlutuante.tsx`
- Modify: `sre-journey/web/src/desktop/Desktop.tsx`, `sre-journey/web/src/apps/apps.css`

- [ ] **Step 1: O app**

```tsx
// 🚨 Plantão relâmpago: incidente curto sorteado entre o que você já viu.
import { useEffect, useState } from 'react';
import { api, type PlantaoInfo } from '../world';
import { useShell } from '../desktop/Desktop';

export function Plantao() {
  const [i, setI] = useState<PlantaoInfo | null>(null);
  const [erro, setErro] = useState('');
  const shell = useShell();
  useEffect(() => { api.plantao().then(setI).catch(() => {}); }, []);
  const comecar = () => api.comecarPlantao().then(() => shell.open('workspace')).catch((e: Error) => setErro(e.message));
  if (!i) return <div className="plt">carregando…</div>;
  return (
    <div className="plt">
      <h2>🚨 Plantão relâmpago</h2>
      <p>{i.vencidas ? `${i.vencidas} ${i.vencidas === 1 ? 'revisão vencendo' : 'revisões vencendo'}.` : 'Nada vencido: dá para treinar o que você já viu.'}</p>
      <p className="plt-dia">{i.pagosHoje}/{i.porDia} plantões pagam XP hoje. Depois disso eles ainda contam para o domínio.</p>
      {i.sugerido ? <button className="plt-bt" onClick={comecar}>Atender o plantão</button> : <p>Nada para revisar ainda: faça a próxima fase do capítulo.</p>}
      {erro && <p className="plt-erro">{erro}</p>}
    </div>
  );
}
```

O terminal mora no app `workspace` (o `AppId` não tem `terminal`); acrescente `'plantao'` ao tipo `AppId` em `Desktop.tsx:41`.

- [ ] **Step 2: O "+XP"**

```tsx
// "+30 XP" que sobe e some, a cada evento xp.
import { useEffect, useState } from 'react';
import { world } from '../world';

export function XpFlutuante() {
  const [itens, setItens] = useState<{ k: number; t: string }[]>([]);
  useEffect(() => world.onEvent((e) => {
    if (e.kind !== 'xp') return;
    const k = Date.now();
    setItens((l) => [...l, { k, t: e.text }]);
    setTimeout(() => setItens((l) => l.filter((x) => x.k !== k)), 2200);
  }), []);
  return <div className="xp-voa">{itens.map((x) => <span key={x.k}>{x.t}</span>)}</div>;
}
```

CSS em `apps.css`: `.xp-voa{position:fixed;right:24px;bottom:64px;pointer-events:none;display:flex;flex-direction:column;gap:4px;z-index:9999}` e `.xp-voa span{font:700 18px var(--fonte-pixel,monospace);color:#ffd84a;text-shadow:0 2px 0 #0008;animation:xpsobe 2.2s ease-out forwards}` com `@keyframes xpsobe{from{opacity:0;transform:translateY(12px)}15%{opacity:1}to{opacity:0;transform:translateY(-40px)}}`. Mais `.plt` (padding 16px; `.plt-bt` grande, vermelho, no estilo XP dos widgets de `apps/xp/xp.css`).

- [ ] **Step 3: Ligar no Desktop**

Em `Desktop.tsx`: acrescente `plantao: { title: 'Plantão relâmpago', icon: '🚨', short: 'Plantão' }` no mapa de apps, `{app === 'plantao' && <Plantao />}` no switch, `<DeskIcon ico="🚨" label="Plantão" onOpen={() => open('plantao')} />` com um selo de contador (`api.plantao()` quando o desktop monta e a cada evento `level`), o item no menu Iniciar, e `<XpFlutuante />` uma vez no topo do desktop. Na barra de tarefas, ao lado do relógio, uma mini barra: `useProgresso()` e um `<span className="tb-xp" title={`${p.xp} XP`}><i style={{ width: `${Math.round(p.frac * 100)}%` }} /></span>` (CSS: 60×8 px, borda, preenchimento verde).

- [ ] **Step 4: Rodar** `npx tsc --noEmit -p . && npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit** `git add -A sre-journey/web/src && git commit -m "sre-journey web: app Plantão, +XP flutuante e a barra na barra de tarefas"`

### Task 18: o Marcão chama no Tims e o celular ganha o botão

**Files:**
- Modify: `sre-journey/engine/plantao.go` (aviso no Tims)
- Modify: `sre-journey/web/src/celular/Celular.tsx`
- Test: `sre-journey/engine/plantao_test.go`

- [ ] **Step 1: Teste que falha**

```go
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
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `go test -run TestAvisoDeRevisao ./...`. Expected: FAIL.
- [ ] **Step 3: Implementar**

```go
// avisoDeRevisao: a fala do Marcão quando alguma revisão está atrasada há
// mais de 2 dias ("" se não).
func avisoDeRevisao(d *Dominio, agora time.Time) string {
	n := 0
	for _, h := range d.Hab {
		if !h.Proxima.IsZero() && agora.Sub(h.Proxima) > 48*time.Hour {
			n++
		}
	}
	if n == 0 {
		return ""
	}
	return fmt.Sprintf("Tem %d coisa(s) que você aprendeu e não revisa faz dias. Esquecer é o normal: abre o 🚨 Plantão, são 3 minutos.", n)
}
```

Para entregar no Tims: ache a função que manda DM do Marcão (`grep -n "func (g \*Game).*[Tt]ims\|DM\b" engine/empresa_game.go engine/roteiro.go | head`) e chame com o texto acima uma vez por dia real (guarde a data do último aviso em `Dominio`, campo novo `Avisou string \`json:"avisou"\``). O ponto de chamada é `g.relogio()` (o laço que já roda): a cada volta, com `g.mu` travado, se `avisoDeRevisao(...) != ""` e `g.dominio.Avisou != hoje`, manda a DM, marca `Avisou` e salva.

No celular (`Celular.tsx`): na tela inicial, ao lado da lista de níveis, um botão `🚨 Plantão (N)` que chama `api.comecarPlantao()` e abre o jogo como a lista de níveis faz (siga o padrão do clique em nível de lá). O motor já tira os `so_no_pc` no modo celular.

- [ ] **Step 4: Rodar** `go test ./... && cd ../web && npx tsc --noEmit -p .`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "sre-journey: o Marcão chama para revisar e o celular ganha o Plantão"`

### Task 19: e2e do plantão e fechamento

**Files:**
- Create: `sre-journey/e2e/plantao.cjs`

- [ ] **Step 1: Escrever o e2e**, copiando a estrutura de `sre-journey/e2e/certificacoes.cjs` (como sobe a engine com HOME separado, faz login e abre apps). Roteiro:
  1. Sobe a engine com um save em que `linux-processos` está "praticada" e vencida (escreva `habilidades.json` no HOME de teste antes de subir: `{"xp":1300,"hab":{"linux-processos":{"estagio":2,"caixa":1,"proxima":"2026-01-01T00:00:00Z","erros":0}},"pago":{},"chefoes":{},"certs":{}}`).
  2. Abre o app 🚨 Plantão e confere o texto "1 revisão vencendo".
  3. Clica "Atender o plantão" e espera o terminal com o alerta.
  4. Lê o id do plantão em `GET /api/levels`/snapshot, e no terminal digita a solução do modelo sorteado (busque o `solucao` do modelo pelo id; o e2e pode ler o YAML de `engine/plantoes/` e renderizar com a semente que vem no id `plantao:<modelo>:<semente>`, chamando um endpoint de teste ou repetindo o sorteio. **Mais simples:** suba a engine com a flag de teste `-plantao-semente 1` (acrescente essa flag em `main.go`: quando presente, `StartPlantao` usa a semente fixa) e mantenha no e2e a solução já renderizada dos modelos de `linux-processos` com semente 1.
  5. Espera o evento "plantão resolvido" e o "+XP" na tela.
  6. Abre o Progresso e confere que a barra mudou e a bolinha de `linux-processos` continua praticada (caixa 2).
- [ ] **Step 2: Rodar** `node sre-journey/e2e/plantao.cjs`. Expected: passa. Depois, `make -C sre-journey clean`.
- [ ] **Step 3: Rodar tudo**

```bash
cd sre-journey/engine && go vet ./... && go test ./...
cd ../web && npx vitest run && npx tsc --noEmit -p .
node ../e2e/certificacoes.cjs && node ../e2e/celular.cjs
```

Expected: tudo passa. O `celular.cjs` pode precisar do ajuste do botão novo, se ele contar elementos da tela inicial.

- [ ] **Step 4: Atualizar o README** (`sre-journey/README.md`): uma seção "Carreira e plantão relâmpago" com três parágrafos (XP e capítulos, domínio e revisão espaçada, o app 🚨 Plantão).
- [ ] **Step 5: Commit e PR**

```bash
git add -A sre-journey
git commit -m "sre-journey: e2e do plantão e README da carreira"
git push
gh pr create --base main --title "sre-journey: gameloop (XP, domínio, capítulos e plantão relâmpago)" --body "<resumo + testes rodados + 🤖 Generated with Claude Code + link da sessão>"
gh pr merge --merge
```

---

## Self-review (feito)

- **Cobertura da spec:** A.1 catálogo (T1), etiquetas e testes (T2), escada (T3), domínio/Leitner/XP/anti-farm/migração (T4), persistência e `/api/progresso` (T5), cargos por XP + chefão (T6), faixas de XP (T1 capítulos + T6 cargos). A.2 modelos (T8), render antes do parse (T8), agendador (T9), resultado/desistência/API (T9), testes de 20 sementes (T8) e com máquina quebrada/solução (T11), primeira leva (T10). A.3 barra/capítulos/domínio/próximo passo/chefão (T16), ícone/contador/"+XP"/mini barra (T17), Marcão no Tims e celular (T18), e2e (T19). Chefões (T12).
- **Fora:** eventos (B), colecionáveis (C), fases de Pleno/Sênior (D). Livrinho e IBN ficam sem chefão, e `chefaoDoCapitulo` não trava sem chefão escrito.
- **Consistência de nomes:** `Dominio`, `EstadoHab`, `Estagio` (`Nova/Vista/Praticada/Dominada`), `CapituloDoXP`, `escolherPlantao`, `ModeloPlantao.Gerar`, `Plantao{Level,Solucao,Alerta}`, `g.dominio`, `g.plantao`, `pagarXPFase`, `pagarPlantao`, `Progresso()`/`ProgressoInfo`, `InfoPlantao()`/`PlantaoInfo`, web `Progresso`/`PlantaoInfo`/`HabInfo`. Iguais em todas as tasks.
- **Nomes conferidos no código:** `g.eco.Certificados` (map), `writeJSON`, imagem `sre-journey/node:0.3`, status `"running"`, `AppId` (terminal = `workspace`), `world.onEvent`. Ficam para conferir na hora: `NodeState.Up/Listen` no teste da T7 e os tipos `LevelNode/Objective/Mentor` na T8.
