# Visão: o tycoon de plataforma

> O SRE Journey está para engenharia de plataforma como um simulador de
> garagem está para mecânica: um jogo engraçado que **ensina de verdade**,
> porque você monta as peças com as próprias mãos e sente quando esqueceu uma.

Este documento guarda a direção combinada; o que já existe está em
[`tycoon.md`](tycoon.md).

## Os três lugares

| lugar | o que é | real ou sim |
|---|---|---|
| **as fases** | onde você aprende cada peça (systemd, Deployment, probe, limits, Collector…) e destrava a ferramenta | real (containers e k3s na sua máquina) |
| **seu ambiente local** | o seu k3s, onde você puxa o que está em prod, reproduz, conserta e testa | real |
| **prod da empresa** | persistente; roda os **seus manifests** e simula tráfego, custo, SLO, incidentes e a cobrança do Marcão | sim |

```
   prod da empresa (sim)  ── sj pull ──▶  seu k3s (real)
   lê os seus YAMLs       ◀─ sj deploy ─  reproduz, conserta, testa
```

- O sim **não inventa números: lê o YAML**. Réplicas × limits = capacidade e
  custo; sem readinessProbe, o deploy com bug leva todo o tráfego; sem limit,
  o vazamento derruba o Node; uma réplica só, reiniciar vira downtime.
- O problema chega como **chamado** (Marcão) ou **alerta** (se você montou
  observabilidade). `sj pull` traz prod para o seu k3s **com o bug junto, de
  verdade**: a imagem que vaza, vaza; o probe errado, falha.
- `sj deploy` sobe a correção; o sim valida pelo manifest e pelo
  comportamento. Deploy quebrado derruba prod: rollback é reaplicar a versão
  anterior (GitOps).

## A plataforma é o tycoon

A especialização de verdade é **montar uma boa plataforma**. Cada peça é um
"prédio" do tycoon: custa para montar e manter, e muda os números de prod e
dos times que usam.

| peça (aprendida numa fase real) | o que muda no sim |
|---|---|
| observabilidade (Collector, métricas, alertas) | incidente detectado na hora; MTTR cai |
| CI/CD com testes | menos deploy com bug; lead time cai |
| canário / rollout progressivo | bug pega só a fatia canário |
| HPA / autoscaling | capacidade segue o pico; regra ruim cobra caro |
| GitOps (Argo) | rollback em um clique; drift some |
| quotas e LimitRange | um time não derruba os outros |
| tail sampling, cardinalidade sob controle | conta do backend de observabilidade cai |
| catálogo / templates de serviço | times novos sobem sozinhos (adoção) |

- **Clientes da plataforma** são os times de produto da empresa (bots), que
  chegam com serviços novos. A nota da plataforma é a de verdade: **adoção,
  lead time, MTTR, custo por serviço e satisfação** dos times.
- **Trilhas** no Sênior: o **especialista** desenha as peças difíceis e pega os
  SEV1; a **gestão** distribui chamados aos bots, cuida de agenda, plantão e
  prioridades da plataforma.
- **Tycoon clássico**: começar com uma VM e um script, e terminar com uma
  plataforma que roda dezenas de times — cada peça comprada com dinheiro,
  tempo e conhecimento aprendido nas fases.

## Primeira fatia

1. A Loja da cooperativa vira o prod da Cooperativa Digital; os manifests de
   *Sua primeira stack* são o estado de prod.
2. `sj pull` / `sj deploy` no terminal do jogo e um context `prod` no kubectl
   (só leitura, respondido pelo sim).
3. O sim calcula capacidade e custo a partir das réplicas e limits do YAML.
4. Um chamado de ponta a ponta: deploy v2 com vazamento → pull → OOMKilled de
   verdade → limit + rollback → deploy → o sim valida.
