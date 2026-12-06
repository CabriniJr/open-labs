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

## Foco agora

Três ecossistemas, nesta ordem de profundidade:

1. **Release**: build, imagem, registry, deploy, rollout, canário, rollback,
   GitOps.
2. **Observabilidade**: métricas, logs, traces, Collector, alertas, SLO.
3. **Kubernetes**: Deployment, Service, probes, limits, HPA, namespaces.

## O tempo anda com as ações (✅ feito, `engine/tempo.go`)

O calendário não corre sozinho: **cada ação custa horas de trabalho**. Um dia
tem 8 horas úteis; gastou, vira o dia: sai o custo de vida, prod simula um dia
(tráfego, fatura, incidentes) e o prazo da entrega chega mais perto. A engine
já vê cada comando do terminal (o histórico do bash), então o custo vem do que
você realmente faz:

| ação (comando real) | custa |
|---|---|
| olhar (`ls`, `cat`, `kubectl get`, `logs`, `describe`) | quase nada (5 min) |
| testar local (`curl`, `kubectl port-forward`) | 15 min |
| build de imagem (`docker build`) | 1 h |
| apply no k3s local (`kubectl apply`, `rollout`) | 1 h |
| `sj deploy` para prod | 2 h (+ o risco: se quebrar, é incidente) |
| rollback em prod | 30 min (com GitOps: 5 min) |
| ficar parado com a fase aberta | o relógio de parede ainda anda, devagar |

- É isso que bota pressão: **testar é caro, não testar é mais caro.** Testar
  local antes de subir gasta horas; subir sem testar arrisca um incidente que
  gasta dias e reputação.
- As peças de plataforma **barateiam as ações**: CI faz o build sem você
  (custo cai), GitOps faz o rollback em minutos, observabilidade troca horas
  de `logs` no escuro por um alerta que já diz onde é.
- **SLA de entrega** (prazo em dias): no prazo paga cheio e conta na
  avaliação; atrasado perde dinheiro, nota e, para pleno/sênior, fama.

## A curva do jogo

1. **Desempregado e sem saber nada.** É ruim, mas quase não tem custo: mora
   com a família, miojo. Só o tutorial e as primeiras fases.
2. **As contas fixas chegam** (aluguel, internet, celular) depois do tutorial.
   Agora precisa de renda.
3. **Freelas de hospedagem**: o mercadinho, a barbearia, a padaria. **O foco
   não é a aplicação, é a plataforma**: te mandam o app pronto e você precisa
   deixar ele rodando em prod. Sem plataforma boa, é tudo na mão (ssh, script,
   deploy no susto), e dá problema.
4. **Eventos de prod** ensinam o que falta: volume grande de usuários (load
   balancing, réplicas, autoscaling), ataque hacker (rate limit, WAF, segredo
   vazado), disco cheio, certificado vencido, dependência fora.
5. **Emprego** via entrevista: salário melhor. Cada empresa e cada cargo muda
   como você mexe em prod (permissões, plantão, ferramentas que já existem,
   orçamento).
6. **O loop na empresa**: receber demandas (desafios que seguem a trilha de
   aprendizado) e cuidar do prod das suas apps.

**Prod é simulado**, não roda em tempo real na máquina. **Montar prod é real**:
o deploy local, com as ferramentas de verdade e o viewport, é o que vira prod.

## Cobrança proporcional ao cargo

| cargo | desafios | SLA ruim por muito tempo |
|---|---|---|
| estagiário | fáceis, com ajuda | "é estagiário": pouca consequência |
| júnior | médios | conversa com o chefe |
| pleno / sênior | difíceis, sem ajuda | **pênaltis** (advertência), demissão e **fama ruim** |

## Fama

Reputação no mercado, separada das estrelas (conhecimento) e do dinheiro.
Sobe com SLA bom, incidente bem resolvido, entrega no prazo, postmortem bem
feito; desce com demissão, incidente longo, SLA ruim como sênior. As empresas
top e os sistemas grandes (o "puta sistema") **pedem fama mínima** para
entrevistar. Demitido como sênior com fama baixa: só freela de novo.

## Decisão: comprar ou montar

O tycoon é decidir. Para cada peça dá para **comprar** (IaaS/serviço
gerenciado: caro por mês, zero trabalho, pronto já) ou **montar** (seu
Kubernetes na empresa: muito mais barato, mas pede a fase aprendida, tempo de
montar e manutenção, e quebra se você montou mal). Ex.: Kubernetes gerenciado
× k3s seu nas VMs; banco gerenciado × Postgres no cluster; observabilidade SaaS
× Collector + Prometheus próprios; CDN/WAF pago × ingress com rate limit.

## Late game: a plataforma roda sozinha, você gere

Quando a plataforma está boa (as peças montadas: release, observabilidade,
Kubernetes bem configurado), o jogo muda de mão: a parte "real" vai ficando
para trás e o **auto-sim** assume. É a trilha de **gestão** levada ao fim.

- **O que destrava**: plataforma madura (peças essenciais montadas, MTTR e
  lead time bons por alguns ciclos) e cargo de Coordenador/Gerente.
- **Contratar pessoas** (bots com nome, nível, salário, pontos fortes): um
  júnior barato que erra deploy, um sênior caro que resolve SEV1 sozinho, um
  especialista de observabilidade. Cada um custa salário e tem moral.
- **Agenda e plantão**: escala de on-call, férias, burnout (plantão demais
  derruba moral e aumenta erro), 1:1 para segurar quem está pensando em sair.
- **Decisões maiores**, de semanas e meses:
  - orçamento do trimestre: contratar × ferramenta × reserva de nuvem;
  - comprar × montar em escala (migrar do gerenciado para o próprio, ou o
    contrário);
  - assumir um produto novo, um cliente grande, uma região nova;
  - pagar dívida técnica × entregar feature (a dívida vira incidente depois);
  - postmortem: escolher as ações e quem cuida.
- **O tempo** aqui anda por semana, não por comando: você decide, o sim roda,
  chega o relatório (SLO, custo, moral, entregas), você ajusta.
- **O especialista** continua sendo a saída para quem prefere a mão na massa:
  o gerente chama para os SEV1 e para desenhar as peças novas; aí volta o
  tempo por comando, nas máquinas reais.

O arco do jogo inteiro: **desempregado sem saber nada → freela fazendo tudo
na mão → empregado montando a plataforma peça por peça (real) → gerente de
uma plataforma que roda sozinha (sim)**, ou → especialista, o que a empresa
chama quando o sim não dá conta.

## Primeira fatia

1. A Loja da cooperativa vira o prod da Cooperativa Digital; os manifests de
   *Sua primeira stack* são o estado de prod.
2. `sj pull` / `sj deploy` no terminal do jogo e um context `prod` no kubectl
   (só leitura, respondido pelo sim).
3. O sim calcula capacidade e custo a partir das réplicas e limits do YAML.
4. Um chamado de ponta a ponta: deploy v2 com vazamento → pull → OOMKilled de
   verdade → limit + rollback → deploy → o sim valida.
