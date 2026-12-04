# Tycoon de plataforma — fatia 1: a startup e a observabilidade

Data: 2026-12-04 · Estado: proposta para revisão

## Por que

Hoje, depois do tutorial, o tycoon é freela e emprego genérico, e prod é uma
loja na Nuvenzinha. Na visão nova, **você é quem monta a plataforma onde os
times de dev vivem**: você não escreve as apps, roda e gerencia as apps dos
outros. Cada empresa (paródias de empresas reais, das pequenas às grandes) é
um tycoon diferente, no estilo dos jogos de gerenciar empresa em pixel art,
com o calendário passando. A plataforma começa quase vazia. Cada capacidade
que você aprende de verdade (nas máquinas reais) e coloca em prod melhora os
placares dos times, e também pode quebrar.

Esta fatia constrói o ciclo inteiro **uma vez**, com uma empresa e uma
capacidade, para validar antes de replicar.

## O que entra na fatia

1. **A empresa iFomi** (paródia de app de entrega de comida): startup, paga
   mal, dois times de dev, plataforma quase vazia (Git e `apply` direto no
   cluster, sem observabilidade).
2. **O app 🏢 Empresa**: o escritório em pixel art, animado, com os placares
   e o calendário em ano e mês.
3. **O app 💬 Tims** (paródia do Teams): onde chegam os eventos e as mensagens
   do Marcão e dos times.
4. **O ciclo da capacidade Observabilidade**, de ponta a ponta: dor → POC
   guiada com internet → desafio → peça em prod → placares → a peça
   quebrando → upgrade (só anunciado nesta fatia).

Também entra a primeira fala da piada do Marcão indo junto (§8) e o papel de
parede da iFomi (§9).

Fica **fora** (fatias seguintes): as outras empresas e as propostas pelo
cargo, a progressão cosmética completa e a migração para a UI Linux, o final
em que você vira o Marcão, as outras capacidades (registry, CI, cofre, GitOps…), Helm, decisões
de arquitetura da empresa grande, relatório anual completo, migrar os
produtos da Nuvenzinha.

## Como o jogador vive a fatia

1. Contratado como Júnior I (fim da carreira na cooperativa ou save com
   `-tudo-liberado`), chega a proposta da iFomi pelo Tims. Ele aceita, e o
   app 🏢 Empresa abre: dois times (Pedidos e Pagamentos), a sala de
   servidores com o cluster e **vagas vazias**.
2. O tempo anda como hoje (dia de 8 h, gasto pelos comandos), e o topo mostra
   `Ano 1, Mês 1`. Os times fazem deploy (caixinhas andando até a sala de
   servidores) e gastam toil (dev com papel e suor).
3. **Evento roteirizado "as pipelines saturaram"** (mês 2): o SLA do Pedidos
   cai, o canal #pedidos no Tims enche de "alguém sabe o que houve?", o rack
   solta fumaça. Sem observabilidade, o painel do time mostra `SLA ??` e o
   jogador não tem como saber a causa. O Marcão, por DM: "Você está no
   escuro. Antes de comprar qualquer coisa, aprende a enxergar."
4. Abre o **PDI em par**: as máquinas sobem com internet, e o Marcão guia
   passo a passo. O jogador acha as imagens oficiais (Prometheus, Grafana) no
   Docker Hub, lê a doc, sobe as duas, aponta o Prometheus para uma app de
   exemplo e monta um painel no Grafana. Sem relógio, sem estrela. No fim a
   POC fica no kit (a config do Prometheus e o JSON do painel).
5. **Desafio** (com relógio e estrelas): numa app da iFomi que está
   saturando, usar a POC para achar a causa no painel e criar a regra de
   alerta.
6. Concluído, a vaga **Observabilidade** na sala de servidores fica
   disponível: o jogador coloca a peça (aparece uma TV com gráficos), com
   custo mensal no orçamento da plataforma.
7. Com a peça: o SLA volta a aparecer, os alertas chegam ao time dono (um
   "❗" na mesa e uma mensagem no canal), o toil cai e a produtividade sobe.
   A aura e a avaliação melhoram.
8. **A peça quebra** (evento roteirizado, mês 4): o disco do Prometheus
   enche, o painel fica cinza, os times voltam a ficar no escuro. O jogador
   escolhe a ação (aumentar a retenção, ou mais disco com custo, ou reduzir
   as métricas), e o resultado ensina retenção e cardinalidade.
9. O Marcão anuncia o próximo degrau: observabilidade como código e
   autoinstrumentação (fatia seguinte) aumentam a adoção e melhoram os SLAs
   dos outros times.

## Desenho

### 1. Empresa (engine)

`engine/empresas.yaml` descreve cada empresa, escrita à mão:

```yaml
- id: ifomi
  nome: iFomi
  parodia: app de entrega de comida   # só para nós; o jogo nunca mostra marca real
  cargo_minimo: Júnior I
  salario: 3200
  orcamento_plataforma: 600            # R$/mês para as peças em prod
  times:
    - { id: pedidos, nome: Pedidos, devs: 3, apps: [pedidos-api, cardapio] }
    - { id: pagamentos, nome: Pagamentos, devs: 2, apps: [pagamentos] }
  vagas: [observabilidade]             # o que dá para colocar na sala de servidores nesta fatia
  roteiro: ifomi                       # os eventos (engine/roteiros/ifomi.yaml)
```

Estado salvo por jogador (`usuarios/<você>/empresa.json`): empresa atual,
mês de início, peças colocadas (id, mês, saúde), eventos já disparados e o
histórico mensal dos placares.

### 2. Os placares (simulação simples e determinística)

Por time, a cada dia de jogo:

| placar | base | com a peça Observabilidade |
|---|---|---|
| SLA | 99,0%, menos o efeito do evento ativo | o jogador **vê** o número; evento resolvido mais rápido (MTTR menor) |
| Toil (h/semana) | 12 por time | −30% (os devs param de investigar no escuro) |
| Produtividade (deploys/semana) | 3 por time | +1 |
| Visibilidade | `??` | número real e alerta para o time dono |

Agregados da empresa: custo da plataforma (soma das peças, saindo do
orçamento; estourar corta o bônus e pesa na avaliação), aura e adoção (times
que usam a peça ÷ times; nesta fatia, 1 de 2 sem as melhorias de código).

As fórmulas moram num só lugar (`engine/plataforma.go`), puras e testadas,
como a Aura e a economia hoje. Nada de simulação de tráfego: os números vêm
das peças e dos eventos.

### 3. Roteiro de eventos

`engine/roteiros/ifomi.yaml`, com eventos disparados por mês e por condição:

```yaml
- id: pipelines-saturaram
  quando: { mes: 2 }
  efeito: { time: pedidos, sla: -3.5, toil: +10, dura_dias: 6 }
  tims:
    - { canal: pedidos, de: 'Dev do Pedidos', texto: 'deploy travado há 40 min, alguém sabe?' }
    - { dm: Marcão, texto: 'Você está no escuro. Antes de comprar qualquer coisa, aprende a enxergar.' }
  abre_fase: obs-poc-prometheus      # o PDI em par que esse evento destrava
- id: disco-do-prometheus
  quando: { mes: 4, tem_peca: observabilidade }
  efeito: { peca: observabilidade, saude: 0, visibilidade: false }
  escolhas: [retencao, disco, cardinalidade]   # cada uma com custo e consequência escritos
```

Um evento sem peça que o resolva só pode ser esperado (ele passa com
`dura_dias`) e custa SLA. Com a peça, ele é visto e resolvido mais rápido.

### 4. App 🏢 Empresa (web)

- `web/src/apps/Empresa.tsx`, desenhado em canvas 2D (pixel art, escala
  inteira, sem 3D), com sprites originais gerados por um script irmão de
  `web/tools/sprites.py` (escritório, devs, rack, TV, papel, fumaça).
- Salas: uma por time, a sala de servidores com as vagas, a sua mesa.
- Animações ligadas aos placares: deploy (caixinha até o rack), toil (papel e
  gotinha), evento (fumaça e luz vermelha), alerta ("❗" na mesa do time
  dono), peça nova (aparece com brilho).
- Topo: empresa, `Ano N, Mês M`, orçamento, aura. Rodapé: placares por time
  (`SLA ??` sem observabilidade). Clicar num time ou numa peça abre os
  detalhes.
- A vaga só aceita a peça depois da fase do desafio concluída (a mesma regra
  de "aprender na fase real antes", que já vale para prod).

### 5. App 💬 Tims (web)

- `web/src/apps/Tims.tsx`: canais (#geral, um por time, #alertas) e DMs (o
  Marcão), com mensagens que chegam por evento da engine.
- Notificação na bandeja e um toast curto. O balão do Marcão continua, mas
  as mensagens de trabalho passam a chegar pelo Tims (o balão diz "te mandei
  mensagem no Tims").
- Sem resposta digitada nesta fatia: as escolhas de evento são botões na
  mensagem.

### 6. PDI em par com internet (engine + web)

Fase nova com `modo: par` no YAML:

- As máquinas sobem com internet (`internet: true` na fase). A rede do jogo
  já sai para fora; o que muda é que a fase não pré-carrega nada e o jogador
  puxa as imagens do Docker Hub de verdade (`docker pull`/`docker run`, ou
  `kubectl` apontando para a imagem).
- **Passos** (`passos:` no YAML): cada passo tem a fala do Marcão, o que
  conferir (os mesmos `check` dos objetivos) e uma dica. O próximo passo só
  aparece quando o atual fecha. Sem relógio, sem estrela, sem custo de tempo
  no tycoon.
- Primeira capacidade: Prometheus e Grafana numa máquina com Docker (versões
  fixas nos passos, como `prom/prometheus:v3.x` e `grafana/grafana:12.x`), e
  uma app de exemplo que expõe `/metrics`.
- Ao concluir, a fase `produz` a POC para o kit (`prometheus.yml` e o JSON
  do painel), e o desafio seguinte `usa` a peça.
- O orçamento de RAM continua valendo (`memoria_mb`, teto do jogo).

**Precisa de spike antes do plano:**
- Docker dentro do nó: o jeito mais simples é `docker` (rootless ou DinD) no
  nó, ou subir os dois como Pods no k3s, que já existe. Medir o que cabe em
  16 GB e o tempo do primeiro pull.
- Sem internet na hora: a fase avisa e não começa (nada de pulls pela
  metade).

### 7. O desafio da capacidade

Fase normal (`projeto:` novo, `obs-ifomi`), com relógio e estrelas, que
`usa` a POC: uma app da iFomi saturando (fila crescendo, latência subindo) e
os objetivos de achar a causa no painel (`historico`/`http` na API do
Prometheus) e criar a regra de alerta (`arquivo` com a regra, e o alerta
disparando, conferido pela API do Prometheus). Aula no PDI normal, com
página de método ("ler a doc de uma imagem: portas, volumes, variáveis").

### 8. O Marcão vai junto (a piada do jogo)

O Marcão **sempre** aparece na empresa nova, e fica cada vez mais
inconformado com isso. É uma piada que corre o jogo inteiro e dá fio à
narrativa: ele continua sendo o seu gerente e mentor em todas as empresas.

- A fala muda conforme a empresa, em degraus (`engine/empresas.yaml`, campo
  `marcao_chegada`), e chega por DM no Tims no primeiro dia:
  1. iFomi: "Cara, você entrou aqui também? Que legal! Mundo pequeno."
  2. Roxinho Bank: "Pera. De novo? Isso é coincidência demais."
  3. Mercado Livrinho: "Man, você tá me seguindo. Não é possível."
  4. IBN: "Eu mudei de cidade. Mudei de cidade, e você tá aqui."
- Nesta fatia entra só o degrau 1, mais um gancho no balão ("te mandei
  mensagem no Tims… você não vai acreditar").
- **O final**: na empresa grande você chega a Staff e **vira o Marcão** de
  alguém. Um estagiário novo chega, e agora quem faz o PDI é você. É a
  inversão do tutorial, com as mesmas falas do começo na sua boca. Fica para
  a fatia final; o desenho é registrado aqui para não se perder.

### 9. Progressão cosmética (fatia própria, depois desta)

Senso de progressão também na área de trabalho, não só no cargo:

- **Coletáveis** (já existem como easter eggs lidos com `cat`) passam a dar
  também papel de parede, temas de janela e ícones.
- **Estilizações da área de trabalho** destravadas por empresa e cargo: o
  desktop de hoje (anos 2000) é o do estagiário; mais adiante você **migra
  para uma UI Linux** (um desktop no estilo dos ambientes Linux, com
  terminal-first e barra própria, desenho nosso). A troca de UI é uma
  conquista visível: o seu computador amadurece junto com você.
- O app de Conquistas mostra o que falta destravar. Nada de cosmético se
  compra com dinheiro do jogo nesta primeira versão: vem de conquista e de
  coletável.

Nesta fatia: nenhuma mudança cosmética. Só o papel de parede da iFomi (um
desenho do escritório) como recompensa de entrar na empresa, para validar o
gancho.

## O que muda no que existe

- A carreira ganha "empresa atual". Na cooperativa, tudo continua como hoje.
  Aceitar a iFomi troca o empregador, o salário e o produto que aparece em
  prod.
- A Nuvenzinha fica como está para os produtos da cooperativa. Na iFomi,
  prod é o app 🏢 Empresa. A unificação é uma fatia futura.
- O Marcão: as falas de evento de trabalho passam a ir pelo Tims, e ele
  "chega" na empresa nova junto com você (§8).
- Skill `sre-journey-fase`: uma seção nova para fase `modo: par` (passos,
  internet, versões fixas, `produz` da POC) e para eventos de roteiro.

## Testes

- Engine: fórmulas dos placares (puras); roteiro carrega e dispara nas
  condições; vaga só aceita a peça depois da fase; custo sai do orçamento;
  `modo: par` valida passos e checks; `TestFaseAlinhadaComASkill` estendido
  para fases em par (todo passo com fala e check).
- Web: a cena da Empresa desenha os estados certos a partir de um snapshot
  (o mesmo esquema testável do `roteiro.ts` da demonstração); o Tims ordena
  as mensagens e conta as não lidas.
- e2e: aceitar a iFomi → evento → POC em par (com internet) → desafio →
  colocar a peça → ver o placar mudar → evento do disco.

## Riscos

- **Internet e tamanho:** o primeiro pull de Prometheus e Grafana é de
  centenas de MB. Versões fixas, mensagem clara enquanto baixa, e o cache do
  Docker do jogador acelera da segunda vez.
- **RAM:** Prometheus e Grafana com uma app de exemplo cabem em ~1 GB. Kafka e
  JFrog (fatias futuras) vão exigir orçamento por fase.
- **Paródias:** nome com trocadilho, nunca logo nem marca real; o campo
  `parodia` é só documentação interna.
