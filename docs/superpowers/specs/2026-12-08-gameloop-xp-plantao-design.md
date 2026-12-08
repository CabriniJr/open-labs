# SRE Journey — gameloop: XP contínua, domínio, capítulos e plantão relâmpago

Data: 2026-12-08 · Estado: aprovado no brainstorm, aguardando revisão da spec

## Por quê

Hoje o loop é puxado pelo app Níveis: você escolhe a fase, ganha estrelas, e
as estrelas destravam o cargo em degraus (Estagiário 2★ … Sênior 34★). A
carreira para enquanto você não junta estrelas, a coleção só se compra, a
iFomi tem dois eventos e não existe sessão curta para revisar o que já
aprendeu. A missão do jogo é introduzir conteúdo de forma mais legal, com
recursos práticos e divertidos, e trocar o doom scrolling por prática.

Este documento cobre o **item A** (o coração do loop). Os itens B–H ficam no
roadmap no fim, cada um com o seu ciclo de spec → plano → build.

## Os três loops

1. **Plantão relâmpago (2–5 min)** — o que traz de volta. Incidente pequeno
   sorteado entre habilidades já aprendidas, com revisão espaçada.
2. **Missão (10–30 min)** — o que ensina. A dor chega por um evento no Tims →
   PDI em par ensina → desafio sozinho → a peça entra em prod → a peça quebra
   e você escolhe → a habilidade entra nos plantões.
3. **Empresa e carreira (semanas)** — o que dá sentido. Capítulos por cargo,
   escala crescente (estilo Factorio: começa fazendo na mão, termina gerindo
   a frota), avaliação, promoção.

## A.1 — Habilidades, XP, domínio e capítulos

### Catálogo de habilidades

`engine/habilidades.yaml`, ~30 habilidades:

```yaml
- { id: linux-processos, nome: Processos, area: linux, capitulo: garagem }
- { id: rede-portas, nome: Portas e sockets, area: rede, capitulo: garagem }
- { id: obs-cardinalidade, nome: Cardinalidade, area: observabilidade, capitulo: ifomi }
```

Áreas: linux, go, rede, container, kubernetes, observabilidade, gitops,
incidente.

### Etiquetas nas fases

`Level` ganha `ensina: [hab]` e `pratica: [hab]` (YAML e JSON). Testes:

- toda fase não tutorial ensina ≥ 1 habilidade;
- toda habilidade é ensinada por alguma fase;
- toda habilidade citada existe no catálogo;
- a habilidade ensinada pertence ao capítulo da fase ou a um anterior.

### Domínio

Por habilidade: `estagio` (0 nova · 1 vista · 2 praticada · 3 dominada),
`caixa` (0–4, Leitner), `proxima` (data real), `erros`.

| Estágio | Como chega |
|---|---|
| vista | concluiu uma fase que a `ensina` |
| praticada | passou num plantão ou num desafio que a `pratica` |
| dominada | passou em plantões com a caixa chegando a 4 |

Intervalos por caixa, em **dias reais**: 1 · 3 · 7 · 21. Passou: caixa+1.
Errou ou desistiu: caixa−1 (mínimo 0), próxima = amanhã. O estágio nunca
desce.

Salvo em `habilidades.json` ao lado do `progresso.json` (entra na lista de
arquivos por usuário em `usuarios.go`).

### XP

Só sobe. Salvo junto do domínio.

| Ação | XP |
|---|---|
| Fase concluída (primeira vez) | 100 + 25 por estrela; melhorar estrelas depois paga só a diferença |
| Plantão relâmpago | 30, +10 sem dica, +10 abaixo do tempo alvo |
| Primeira vez numa habilidade (vira "vista") | 20 |
| Evento resolvido (item B) | 50 |
| Certificação obtida | 300 |

Anti-farm: só os 5 primeiros plantões do dia (data real) pagam XP; os demais
contam para o domínio.

### Capítulos = cargos

| Capítulo | Cargo(s) | Escala | Temas | Fases hoje |
|---|---|---|---|---|
| garagem | Desempregado | o seu PC | Linux, Go, primeiro serviço, systemd | 00-01…00-14, 00-16 |
| ifomi | Estagiário | startup, 1 node | container, compose, 1ª observabilidade | 00-15, 02-01, 02-02 |
| roxinho | Júnior I–III | empresa média | Kubernetes, probes, limites, prod vivo, GitOps | 01-01…01-08, 03-01, 03-02 |
| livrinho | Pleno I–II | grande | escala, gateway, SLO, capacity | 03-03 (+ item D) |
| ibn | Sênior | multinacional | arquitetura, decisões, migrações | (item D) |
| marcao | Staff / Gerente | — | pós-jogo: mentorar, plantão dos bots | — |

- Cada capítulo tem uma faixa de XP; a barra enche dentro do capítulo.
- Barra cheia libera o **chefão**: fase com `chefao: true` que mistura as
  habilidades do capítulo. Passar no chefão libera o PDI ou a entrevista, que
  continuam como hoje (`carreira.go`), só que conferem XP + chefão em vez de
  estrelas.
- Os capítulos sem fases suficientes (livrinho, ibn) ficam com a faixa de XP
  definida e o chefão a criar no item D; até lá, a promoção para lá usa a
  regra atual.
- `Level` ganha `capitulo:` (obrigatório fora das certificações). O Ato 1
  (Kubernetes) sai de antes da iFomi: muda a ordem e a etiqueta, não o
  conteúdo. `desbloqueia`/travas passam a respeitar o capítulo.
- Certificações seguem paralelas: dão XP e marcam `pratica`, não são
  requisito de promoção.

Faixas de XP (calibrar no plano com a campanha atual; alvo: Sênior pede a
campanha até o Ato 3 mais ~3 semanas de plantões):

| Para | XP acumulado |
|---|---|
| Estagiário | 1 200 |
| Júnior I | 2 400 |
| Júnior II | 3 400 |
| Júnior III | 4 400 |
| Pleno I | 5 600 |
| Pleno II | 7 000 |
| Sênior | 8 800 |
| Staff / Coordenador | 11 000 |
| Principal / Gerente | 14 000 |

### Migração

No primeiro boot com a versão nova: XP = soma do que as fases concluídas
pagariam (+ certificações obtidas); fases concluídas marcam as habilidades
que `ensina` como "vista" (sem dar os 20 XP de novo). Ninguém perde cargo: o
cargo atual vale mesmo que o XP migrado fique abaixo da faixa.

## A.2 — Plantão relâmpago

### Modelo

`engine/plantoes/<id>.yaml`:

```yaml
id: rede-portas-1
habilidades: [rede-portas, linux-processos]
capitulo: garagem
tempo_alvo: 180            # segundos
alerta: '🔴 api-{{processo}} não sobe: address already in use (:{{porta}})'
params:
  porta: { de: 3000, ate: 9000 }
  processo: [pedidos, fila, worker]
nos:
  - { nome: node-1, ip: 10.77.0.11, memoria_mb: 256 }
preparo:
  node-1: ['nohup python3 -m http.server {{porta}} >/dev/null 2>&1 &']
objetivos:
  - id: livre
    texto: 'Libere a porta {{porta}}'
    check: { tipo: porta, no: node-1, porta: '{{porta}}', ausente: true }
dica: '`ss -ltnp` mostra quem está ouvindo em cada porta.'
solucao:
  node-1: ['fuser -k {{porta}}/tcp']
so_no_pc: false
```

### Motor

- `plantao.go`: carrega os modelos, sorteia os parâmetros com uma semente,
  renderiza o **texto** do YAML (text/template) antes de fazer o parse — assim
  `porta: '{{porta}}'` vira inteiro — e gera um `*Level` com `Modo: plantao`. Roda pelo
  motor de fases de sempre: funciona no PC, no tablet e no celular. Modelos
  com `so_no_pc` ficam fora do modo proot.
- Escolha: (1) revisões vencidas, a mais atrasada primeiro; (2) senão, a
  habilidade "praticada" com a menor caixa; (3) senão, uma "vista" ainda não
  praticada. Nunca de capítulo não aberto. Sem nada elegível: o botão diz
  "nada para revisar hoje" e sugere a próxima fase.
- Resultado: aplica as regras de domínio e XP de A.1. Dica pedida tira o
  bônus. Desistir conta como erro.
- API: `GET /api/plantao` (vencidas, próximo sugerido, XP do dia),
  `POST /api/plantao/comecar`, resultado pelo fluxo normal de conclusão.

### Testes

- Para cada modelo, 20 sementes: renderiza sem placeholder sobrando; a
  máquina quebrada **não** passa nos objetivos; depois da `solucao` passa
  (teste com máquinas reais, mesmo esquema dos testes de fase).
- Teste puro do agendador (Leitner, ordem de escolha, anti-farm, capítulo).
- e2e `e2e/plantao.cjs`: joga um plantão pela UI.

### Primeira leva

~2 modelos por habilidade dos capítulos garagem e ifomi (linux, rede, go,
container, compose): 25–30 modelos.

## A.3 — Interface

O app 📈 Progresso vira o painel da carreira:

```
┌ 📈 Progresso ──────────────────────────────────────────────┐
│ Cap. 2 · iFomi — Estagiário            ▓▓▓▓▓▓▓▓▓░░░  740/1000 XP │
│ ➜ Próximo: 🚨 3 revisões vencendo  ·  ou  🗺️ fase 02-02         │
├────────────────────────────────────────────────────────────┤
│ CAPÍTULOS  🏠Garagem ✔  🍔iFomi ●  🏦Roxinho 🔒  🛒Livrinho 🔒  🌐IBN 🔒 │
├────────────────────────────────────────────────────────────┤
│ DOMÍNIO           ○ nova  ◔ vista  ◑ praticada  ● dominada  │
│ Linux    ● ● ● ◑ ◑ ◔        Rede     ● ◑ ◔ ○                │
│ Go       ● ◑ ◔              Container ◑ ◔ ○ ○               │
├────────────────────────────────────────────────────────────┤
│ 👑 Promoção a Júnior: libera com a barra cheia               │
│    chefão: "a iFomi caiu na hora do almoço" (compose + obs)  │
└────────────────────────────────────────────────────────────┘
```

- Barra de XP do capítulo no topo do Progresso, mini-indicador na barra de
  tarefas do desktop e no topo do modo celular; "+30 XP" flutuante a cada
  ganho.
- Capítulos trancados mostram o que ensinam.
- Bolinha de domínio clicável: o que é, onde se aprende (abre a página do
  Livro), próxima revisão.
- Próximo passo: revisões vencidas → próxima fase do capítulo → chefão.
- Ícone 🚨 Plantão no desktop e no modo celular, com contador de vencidas; o
  Marcão chama no Tims quando há revisão atrasada há mais de 2 dias.
- O que some: a frente "Campanha" em estrelas como métrica principal (as
  estrelas seguem visíveis no app Níveis).
- Tablet: usa a interface do PC (teclado e mouse externos); sem ajustes de
  toque.

## Fora do escopo do item A

- Eventos de calendário e incidentes ligados às peças (B).
- Itens colecionáveis novos (C).
- Fases novas de Pleno/Sênior e chefões desses capítulos (D).

## Roadmap (itens seguintes)

- **B. Eventos**: calendário (Black Friday, congelamento de fim de ano,
  auditoria, Dia do Sysadmin), incidentes sorteados das peças que você pôs em
  prod, a 3.3 chegando como alerta no Tims.
- **C. Colecionáveis que vêm de jogar**: cartas de postmortem (cada
  incidente resolvido vira carta de estudo), adesivos de ferramenta no
  notebook, lembranças de empresa e de evento, papéis de parede e temas por
  marco.
- **D. Estrutura dos níveis**: preencher Pleno e Sênior. Sênior = casos reais
  escritos à mão, com stack grande montada e decisões grandes: introdução de
  IDP, observabilidade como código, migração de vendor para open source
  (observabilidade ou release), estruturar um projeto que atenda a escala.
  Curva de dificuldade explícita; certificação como prova de domínio.
- **E. Papel de parede em pixel art**: céu azul, colina verde e nuvens no
  clima do XP, desenho original (não a foto Bliss), no lugar do colina.svg.
- **F. Tab S10 FE**: jogo completo dentro do Terminal Linux do Android 16
  (VM Debian 13 arm64, 8 vCPU, 3,8 GB); Docker e k3s na VM; README dizendo o
  que roda.
- **G. Showcase**: definir o que melhorar no showcase automático.
- **H. Capacity na Nuvenzinha + chaos** (Pleno/Sênior): throughput simulado
  pela pontuação da arquitetura do jogador; se escalável, escalar custa
  dinheiro; ferramenta de chaos engineering opcional. É o "bots
  autoescalando a fábrica" do Factorio.
