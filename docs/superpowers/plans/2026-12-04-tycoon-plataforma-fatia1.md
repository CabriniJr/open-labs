# Tycoon de plataforma — fatia 1 — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o ciclo da observabilidade de ponta a ponta na startup iFomi: PDI em
par com Prometheus e Grafana reais (internet), desafio do alerta, peça em
prod no app 🏢 Empresa, eventos pelo 💬 Tims.

**Architecture:** primeiro a prática (o núcleo: fase `modo: par` e desafio,
com máquinas reais), depois a moldura (gamificação enxuta). Engine em Go,
com YAML embutido e fórmulas puras e testadas; UI React com apps novos no
Desktop. Spec: `docs/superpowers/specs/2026-12-04-tycoon-plataforma-fatia1-design.md`.

**Tech Stack:** Go 1.24 (engine, `go test`), React + TS + Vite (vitest),
k3s v1.31 (Prometheus v3.5.0 LTS, Grafana 12.1.0 do Docker Hub), Playwright (e2e).

**Spike feito (2026-12-04):** o k3s do jogo puxa do Docker Hub sem mudança
(Prometheus + Grafana em 28 s, ~500 MB). Validado num k3s de rascunho:
`fila` com `/metrics` → scrape `up` → `query` → regra `FilaCrescendo` em
`firing` (com `evaluation_interval: 5s`) → Grafana com acesso anônimo por
`GF_AUTH_*` → datasource criado pela API e lido pelo proxy de Service
(`/api/v1/namespaces/obs/services/grafana:3000/proxy/api/datasources`). Tags
do Hub pela API pública (`hub.docker.com/v2/repositories/prom/prometheus/tags`).

## Estrutura de arquivos

| arquivo | responsabilidade |
|---|---|
| `engine/game.go` (mod.) | `Level.Modo`, `Objective.Fala/Dica`; validação e checagem em ordem no modo par; conclusão sem estrela e sem pagamento |
| `engine/par.go` (novo) | regras puras do modo par: `proximoPasso`, `validarPar` |
| `engine/par_test.go` (novo) | testes do modo par |
| `engine/eco_game.go` (mod.) | modo par não gasta horas nem roda o relógio |
| `engine/niveis/02-01-poc-observabilidade.yaml` (novo) | a POC em par |
| `engine/niveis/02-02-alerta-da-fila.yaml` (novo) | o desafio |
| `engine/projetos.yaml`, `projetos.go` (mod.) | projeto `obs-ifomi` com `empresa: ifomi`; trava `empresa` |
| `engine/empresas.yaml`, `empresa.go` (novos) | as empresas (só iFomi nesta fatia) |
| `engine/plataforma.go`, `plataforma_test.go` (novos) | placares puros por time e da empresa |
| `engine/roteiros/ifomi.yaml`, `roteiro.go`, `roteiro_test.go` (novos) | eventos por mês/condição, efeitos, escolhas, mensagens do Tims |
| `engine/empresa_game.go` (novo) | estado no `Eco`, gancho diário, API (`/api/empresa*`, `/api/tims*`) |
| `engine/server.go` (mod.) | rotas |
| `web/src/world.ts` (mod.) | tipos e chamadas novas |
| `web/src/apps/TaskPane.tsx`, `LevelDone.tsx`, `Livro.tsx`, `Faculdade.tsx` (mod.) | UI do modo par |
| `web/src/apps/tims/Tims.tsx`, `tims.css`, `tims.ts`, `tims.test.ts` (novos) | o chat |
| `web/src/apps/empresa/Empresa.tsx`, `cena.ts`, `cena.test.ts`, `pixel.ts`, `empresa.css` (novos) | o escritório em pixel art |
| `web/src/desktop/Desktop.tsx` (mod.) | apps `tims` e `empresa`, ícones, papel de parede da iFomi |
| `web/src/buddy/tycoon.ts` (mod.) | "te mandei mensagem no Tims" |
| `.claude/skills/sre-journey-fase/SKILL.md`, `docs/jogo/*.md` (mod.) | documentação |
| `e2e/campanha.cjs` (mod.) | roteiros das duas fases |

---

## Parte A — a prática (núcleo)

### Task 1: modo par na engine

**Files:** create `engine/par.go`, `engine/par_test.go`; modify `engine/game.go`, `engine/eco_game.go`.

- [ ] **Step 1: testes que falham** (`engine/par_test.go`)

```go
func TestProximoPassoEmOrdem(t *testing.T) {
	l := &Level{Modo: "par", Objetivos: []Objective{{ID: "a"}, {ID: "b"}, {ID: "c"}}}
	if got := proximoPasso(l, map[string]bool{}); got != "a" { t.Fatalf("got %q", got) }
	if got := proximoPasso(l, map[string]bool{"a": true}); got != "b" { t.Fatalf("got %q", got) }
	if got := proximoPasso(l, map[string]bool{"a": true, "b": true, "c": true}); got != "" { t.Fatalf("got %q", got) }
}

func TestParPedeFalaEmTodoPasso(t *testing.T) {
	l := &Level{Modo: "par", Objetivos: []Objective{{ID: "a", Fala: "faz x"}, {ID: "b"}}}
	if err := validarPar(l); err == nil { t.Fatal("passo b sem fala deveria falhar") }
	l.Objetivos[1].Fala = "faz y"
	if err := validarPar(l); err != nil { t.Fatal(err) }
	l.Modo = "solo"
	if err := validarPar(l); err == nil { t.Fatal("modo desconhecido deveria falhar") }
}
```

- [ ] **Step 2:** `cd engine && go test -run 'Proximo|ParPede' ./...` → FAIL (indefinidos).
- [ ] **Step 3: implementar** (`engine/par.go`)

```go
// O modo par: a primeira vez de uma ferramenta, com o Marcão do lado. As
// máquinas sobem de verdade (com internet), os objetivos viram passos que
// aparecem um de cada vez, cada um com a fala dele; sem relógio, sem
// estrela, sem custo de horas no tycoon. No fim fica a POC (produz:).
package main

import "fmt"

const ModoPar = "par"

func (l *Level) emPar() bool { return l.Modo == ModoPar }

// proximoPasso: o primeiro objetivo ainda não feito ("" = acabou).
func proximoPasso(l *Level, feito map[string]bool) string {
	for _, o := range l.Objetivos {
		if !feito[o.ID] {
			return o.ID
		}
	}
	return ""
}

func validarPar(l *Level) error {
	switch l.Modo {
	case "":
		return nil
	case ModoPar:
	default:
		return fmt.Errorf("modo %q: use par (ou nada)", l.Modo)
	}
	for _, o := range l.Objetivos {
		if o.Fala == "" {
			return fmt.Errorf("modo par: o passo %s precisa de fala (o que o Marcão pede)", o.ID)
		}
	}
	return nil
}
```

  Em `game.go`: `Level` ganha `Modo string \`yaml:"modo" json:"modo,omitempty"\``;
  `Objective` ganha `Fala string \`yaml:"fala" json:"fala,omitempty"\`` e
  `Dica string \`yaml:"dica" json:"dica,omitempty"\``; `validate()` chama
  `validarPar(l)`. No laço de checagem: `if l.emPar() && o.ID != proximoPasso(l, g.done) { continue }`
  (com `g.mu` como já é feito). Na conclusão: `if l.emPar() { g.stars = 1 }`
  antes do cálculo de estrelas, que vira `else`; sem `pagarEntrega` no par;
  evento `level` com texto `POC pronta` no par.
  Em `eco_game.go`: `gastarTempo` retorna cedo com `g.level.emPar()`; no
  `relogio`, `emFase` exclui `g.level.emPar()`.

- [ ] **Step 4:** `go vet ./... && go test ./...` → PASS.

### Task 2: a UI do modo par

**Files:** modify `web/src/world.ts`, `web/src/apps/TaskPane.tsx`, `web/src/apps/LevelDone.tsx`, `web/src/apps/Livro.tsx`, `web/src/apps/Faculdade.tsx`.

- [ ] `world.ts`: `LevelInfo.modo?: 'par'`; o objetivo do snapshot ganha `fala?`, `dica?`.
- [ ] `TaskPane`: no par, mostra os passos feitos (✓), o atual (destaque + a fala do Marcão + "💡 dica" que abre a `dica`) e esconde os seguintes ("mais N passos"). Cabeçalho "🤝 POC em par com o Marcão · sem relógio".
- [ ] Ao virar o passo atual, `buddy.say` a fala dele (uma vez por passo).
- [ ] `Livro`: no par o Livro não tranca (é aula).
- [ ] `LevelDone`: no par, "POC pronta" e o que foi para o kit, sem estrelas nem entrega.
- [ ] `Faculdade`: botão "Começar a POC em par ▶" e texto "as máquinas sobem com internet; o Marcão te guia passo a passo".
- [ ] `npm run typecheck && npx vitest run` → PASS.

### Task 3: o conteúdo (a POC e o desafio)

**Files:** create `engine/niveis/02-01-poc-observabilidade.yaml`, `engine/niveis/02-02-alerta-da-fila.yaml`; modify `engine/projetos.yaml`, `engine/levels_test.go`, `e2e/campanha.cjs`.

- [ ] Projeto `obs-ifomi` (área observabilidade, nível Júnior I, `empresa: ifomi`, ferramentas Prometheus e Grafana, peça "POC de observabilidade").
- [ ] **POC em par** (`modo: par`, nós `estacao` + `cluster-1` k3s 2048 MB, arquivo `obs/fila.yaml` = o validado no spike). Passos (cada um com `fala` e `dica`):
  1. contexto `sj`, namespace `obs` criado e fixado (`contexto`);
  2. achar as tags do Prometheus no Hub (`historico`: `curl .*hub\.docker\.com.*prom/prometheus`);
  3. subir a app da fila (`kube deployment/fila`);
  4. subir o Prometheus pela imagem fixada, com o manifesto que você completa (`obs/prometheus.yaml` com o alvo em `TODO`) (`api` no ConfigMap com `fila:8000`; `kube deployment/prometheus`);
  5. o alvo `up` (`api` no proxy `/targets` com `"health":"up"`);
  6. a primeira consulta PromQL (`historico`: `curl .*query.*fila_pedidos`, via port-forward);
  7. subir o Grafana (`kube deployment/grafana`) com acesso anônimo de POC (`api` no Deployment com `GF_AUTH_ANONYMOUS_ENABLED`);
  8. datasource pela API do Grafana (`api` no proxy `/api/datasources` com `"type":"prometheus"`).
  `produz: { id: poc-observabilidade, no: estacao, caminho: obs }`. Capítulo:
  O que é observar (métrica, scrape, `/metrics`), Método: achar a imagem e a
  versão certa (Hub, tags, LTS, ler a doc da imagem), PromQL em um minuto,
  Grafana em cima, Em produção (demo). Armadilhas: `latest`/`main`; port-forward
  sem `&`; `localhost:9090` sem port-forward; Grafana ainda subindo (502).
- [ ] **Desafio** `alerta-da-fila` (`projeto: obs-ifomi`, pedido do Dev do Pedidos, `usa: [poc-observabilidade]`): aplicar o seu `prometheus.yaml` (`kube`), achar qual métrica cresce (`historico` da query), escrever a regra `FilaCrescendo` no ConfigMap (`api` com `fila_pedidos`), reiniciar o Prometheus para ler a regra (`historico` `rollout restart`), o alerta em `firing` (`api` no proxy `/alerts`). Capítulo com página de método ("ler a doc da regra de alerta") e Em produção.
- [ ] `TestOLivroEnsinaOQueAFasePede` com os comandos do Livro das duas fases.
- [ ] e2e: as duas fases na lista `FASES`.
- [ ] `go test ./...` → PASS; e2e das duas → CONCLUÍDA.

## Parte B — a moldura (gamificação enxuta)

### Task 4: empresa, placares e roteiro na engine

**Files:** create `engine/empresas.yaml`, `engine/empresa.go`, `engine/plataforma.go`, `engine/plataforma_test.go`, `engine/roteiros/ifomi.yaml`, `engine/roteiro.go`, `engine/roteiro_test.go`, `engine/empresa_game.go`; modify `engine/economia.go` (campos), `engine/server.go`, `engine/projetos.go`.

- [ ] Testes que falham (`plataforma_test.go`):

```go
func TestPlacarSemObservabilidadeEhCego(t *testing.T) {
	p := placarDoTime(TimeSpec{ID: "pedidos", Devs: 3}, EstadoPlataforma{}, nil)
	if p.Visivel || p.Toil != 12 || p.Deploys != 3 { t.Fatalf("%+v", p) }
}
func TestObservabilidadeMelhoraOTime(t *testing.T) {
	e := EstadoPlataforma{Pecas: []Peca{{ID: "observabilidade", Saude: 100}}}
	p := placarDoTime(TimeSpec{ID: "pedidos", Devs: 3}, e, nil)
	if !p.Visivel || p.Toil >= 12 || p.Deploys != 4 { t.Fatalf("%+v", p) }
}
func TestEventoDerrubaSLA(t *testing.T) {
	ev := []EventoAtivo{{Time: "pedidos", SLA: -3.5, Toil: 10}}
	p := placarDoTime(TimeSpec{ID: "pedidos", Devs: 3}, EstadoPlataforma{}, ev)
	if p.SLA > 96 || p.Toil != 22 { t.Fatalf("%+v", p) }
}
func TestPecaQuebradaCega(t *testing.T) {
	e := EstadoPlataforma{Pecas: []Peca{{ID: "observabilidade", Saude: 0}}}
	if placarDoTime(TimeSpec{ID: "pedidos", Devs: 3}, e, nil).Visivel { t.Fatal("peça quebrada não mostra") }
}
```

  e `roteiro_test.go`: o roteiro da iFomi carrega; `pipelines-saturaram` dispara no mês 2 e só uma vez; `disco-do-prometheus` só com a peça; escolher uma opção encerra o evento e aplica o efeito; mensagens do Tims com canal ou DM válidos.
- [ ] Implementação mínima: tipos `Empresa`, `TimeSpec`, `Peca`, `EstadoPlataforma`, `EventoAtivo`, `Placar`, `MsgTims`; `placarDoTime` (SLA 99 + efeitos; toil 12 −30% com peça saudável + efeitos; deploys 3 +1 com peça; `Visivel` = peça observabilidade com saúde > 0), `placarDaEmpresa` (custo das peças, adoção); `Roteiro.Disparar(estado, mes) []disparo`; `Escolher(evento, opcao)`.
- [ ] `Eco` ganha `Plataforma *EstadoEmpresa` (empresa, dia de entrada, peças, eventos ativos/feitos, Tims, lidas). Gancho na virada do dia; custo mensal das peças sai do orçamento (estouro vira `lanca` e pesa na prévia da avaliação).
- [ ] Oferta: empregado com cargo ≥ Júnior I (ou `-tudo-liberado`) e fora da iFomi → mensagem no Tims com ação "aceitar".
- [ ] API: `GET /api/empresa`, `POST /api/empresa/aceitar`, `POST /api/empresa/pecas/{id}` (só com a fase `alerta-da-fila` concluída), `POST /api/empresa/eventos/{id}/{opcao}`, `GET /api/tims`, `POST /api/tims/lidas`.
- [ ] Trava `empresa` nos projetos com `empresa:` quando você não trabalha lá.
- [ ] `go vet ./... && go test ./...` → PASS.

### Task 5: 💬 Tims

**Files:** create `web/src/apps/tims/{Tims.tsx,tims.ts,tims.test.ts,tims.css}`; modify `web/src/desktop/Desktop.tsx`, `web/src/world.ts`.

- [ ] `tims.ts` puro: agrupar por canal/DM, ordenar, contar não lidas (teste).
- [ ] App: lista de canais (#geral, #pedidos, #pagamentos, #alertas) e DMs (Marcão), mensagens com botões de ação (aceitar proposta, escolha do evento). Toast e contador na bandeja.

### Task 6: 🏢 Empresa (pixel art)

**Files:** create `web/src/apps/empresa/{Empresa.tsx,cena.ts,cena.test.ts,pixel.ts,empresa.css}`; modify `Desktop.tsx`.

- [ ] `cena.ts` puro: do estado da empresa para a cena (salas, devs por time, papel de toil, fumaça do evento, ❗ de alerta, vagas e peças, caixinhas de deploy). Teste: sem peça → vaga vazia e `SLA ??`; com evento → fumaça na sala de servidores; com peça → TV.
- [ ] `pixel.ts`: sprites originais em matrizes (dev, mesa, rack, TV, papel, fumaça), desenhados em canvas com escala inteira.
- [ ] `Empresa.tsx`: canvas animado (requestAnimationFrame só com a janela visível), topo com `Ano N, Mês M`, orçamento e aura; rodapé com placares; clique no time ou na peça abre detalhes; botão "colocar em prod" na vaga.

### Task 7: o Marcão vai junto e o papel de parede

- [ ] Na aceitação da iFomi: DM do Marcão "Cara, você entrou aqui também? Que legal! Mundo pequeno." e o balão "te mandei mensagem no Tims… você não vai acreditar".
- [ ] Papel de parede da iFomi (desenho do escritório, SVG nosso) destravado e aplicado ao entrar.

### Task 8: verificar, documentar, instalar

- [ ] `go vet ./... && go test ./...`; `npm run typecheck && npx vitest run`.
- [ ] e2e: as duas fases de observabilidade; foto do 🏢 Empresa e do Tims.
- [ ] Skill: seção do modo par e dos eventos de roteiro. `docs/jogo/tycoon.md`: a empresa e a fatia 1.
- [ ] `make web desktop`, copiar para `~/SRE-Journey`, commit.
