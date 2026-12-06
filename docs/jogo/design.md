# SRE Journey — documento de design (rascunho v1)

> Um jogo de progressão em que você monta uma plataforma de
> nuvem **do zero**, com ferramentas reais rodando na sua máquina. A entrada do
> jogo é **shell e manifestos**. O que o jogo acrescenta é a **representação**:
> cada coisa que você faz aparece como um objeto vivo, animado, que mostra o que
> o sistema realmente está fazendo.

Inspirações de *formato*: os jogos de aprender git no navegador e os mistérios
resolvidos em SQL (o conteúdo é a mecânica); os jogos de automação e de
construção por progressão (o que você constrói vira peça da próxima fase). Do
gênero vêm as mecânicas, mas o tema, os nomes, o visual e as fases são nossos.

---

## 1. Pilares

1. **Mão na massa de verdade.** Nada de simulador de comando. `systemctl`,
   `ip`, `crictl`, `kubectl`, `git push` rodam de fato, em máquinas reais
   (containers na sua máquina). Se funciona no jogo, funciona no
   trabalho.
2. **A representação é o produto.** O desenho é **derivado do estado real**
   observado, nunca roteirizado. Se a porta 8080 abriu, o socket acende porque
   a engine viu o `LISTEN`. Se o pacote não passou, ele bate na regra do
   iptables que o barrou. A tela tira o mistério.
3. **Leve e responsivo.** 60 fps num notebook comum, a interface responde ao
   toque/clique em menos de 100 ms, e a primeira tela abre em menos de 2 s. Os
   efeitos servem para explicar e não podem pesar.
4. **Progressão que ensina.** Cada fase introduz **um** conceito, cobra o
   anterior e destrava uma ferramenta, uma peça ou uma máquina.
5. **Linux primeiro, nos dois sentidos.** O conteúdo começa em Linux puro
   (processos, rede, namespaces), e o Kubernetes só aparece depois que você já
   montou um container na mão. A plataforma-alvo também é Linux: a engine fala
   direto com o Docker do host, sem VM no meio.
7. **Cabe em 16 GB.** O jogo inteiro roda num notebook de 16 GB de RAM, com o
   navegador e o resto do sistema abertos. Ver a seção 5.1.
6. **Primeiro na mão, depois do jeito certo.** Ninguém ganha uma boa prática de
   graça. O jogador faz do jeito ingênuo, o jogo cobra o preço e só então a
   ferramenta aparece, como resposta a uma dor que ele sentiu. Ver a seção 4.

## 2. O loop de jogo

```
briefing curto ─► abrir as abas dos computadores ─► shell / editar manifesto
      ▲                                                   │
      │                                    a cena 3D reage ao estado real
      │                                                   │
 desbloqueio ◄── estrelas ◄── juiz verifica os objetivos ◄┘
```

- **Briefing**: 3 a 5 linhas de contexto, com o objetivo dito em linguagem de
  gente ("o time de pagamentos precisa que a API sobreviva à queda de um nó").
- **Mesa de trabalho**: um desktop (seção 9) com o datacenter em vista
  isométrica numa janela e **uma janela de terminal por computador**, mais um
  editor simples de arquivos/manifestos.
- **Juiz**: checa os objetivos no estado real (porta aberta, pod `Ready`,
  p99 abaixo de X sob carga) e mostra *por que* falhou.
- **Estrelas**, que nunca bloqueiam: ⭐ concluiu · ⭐⭐ sem dica · ⭐⭐⭐ um
  desafio extra (menos recursos, sobreviver ao caos, menos comandos).

## 3. A linguagem visual (o mais importante)

Toda metáfora é **1:1** com uma coisa real e observável. A tabela é o contrato:

| coisa real | como aparece | de onde a engine lê |
|---|---|---|
| máquina / nó | bloco do rack com CPU/RAM como barras de luz | cgroup do container/VM |
| processo | LED na frente da máquina; o nome aparece ao passar o mouse | `/proc` |
| porta em `LISTEN` | socket que acende na lateral, com `:8080` | `ss -ltn` |
| conexão / requisição | partícula que viaja pelo cabo (verde = ok, vermelho = erro) | conntrack / eBPF / logs do app |
| regra de firewall | portão no cabo que barra a partícula | `iptables -S` / `nft` |
| namespace / container | caixa translúcida dentro da máquina | `lsns`, `crictl ps` |
| etcd | livro-razão que ganha páginas a cada escrita | API do etcd |
| scheduler | um braço que pega o pod da fila e o coloca num nó | eventos do apiserver |
| controller | anel girando em volta do recurso enquanto reconcilia | eventos + `status` |
| Service / kube-proxy | um distribuidor que divide as partículas entre os pods | endpoints + regras |
| Argo CD | fio dourado do repositório Git até o cluster; pulsa no sync | API do Argo CD |
| carga / SLO | tráfego em densidade de partículas e um medidor de p99 com a meta | Prometheus / OTel |

**Regras de animação.** Toda animação responde a um evento real e dura de 150 a
600 ms. Respeita `prefers-reduced-motion`. Câmera descendo de nível (rack →
máquina → container → processo) é o recurso de profundidade, como no OpenLabs.

## 4. Metodologia: primeiro na mão, depois do jeito certo

Toda trilha do jogo segue o mesmo arco de cinco tempos. É o que faz versionamento
e engenharia de release deixarem de ser "burocracia" e virarem alívio.

| tempo | o que o jogador faz | o que o jogo faz |
|---|---|---|
| **1. Na mão** | resolve direto: `kubectl apply`, edita o arquivo no servidor, `ALTER TABLE` no banco | deixa funcionar, e funciona |
| **2. A dor** | — | provoca um evento real: um colega faz `kubectl edit`, o negócio pede "volta para o que estava na terça", a auditoria pergunta quem mudou o quê, o segundo ambiente não fica igual ao primeiro |
| **3. Versionar** | põe no Git, escreve um commit que explica o porquê | o evento seguinte agora tem resposta: `git log`, `git revert`, `diff` entre ambientes |
| **4. Release** | marca uma versão (SemVer), escreve o changelog e as release notes | um "cliente" pergunta o que mudou na v1.3. A resposta é o texto que ele escreveu |
| **5. Automatizar** | entrega a decisão para o sistema: pipeline, GitOps, operator | o caos volta, e o sistema se conserta sozinho, na frente dele |

**O medidor de mudança manual.** O jogo conta toda alteração feita direto na
API ou no servidor, sem passar por um repositório. O medidor não pune: ele
alimenta os eventos do tempo 2. Quanto mais coisa fora do Git, mais o mundo
diverge, e mais difícil fica o próximo incidente.

### O arco aplicado em cada contexto

| contexto | 1. na mão | 2. a dor | 3. versionar | 4. release | 5. automatizar |
|---|---|---|---|---|---|
| **Servidor Linux** | edita `/etc/...` via ssh | o node-2 nunca fica igual ao node-1 | arquivos e unit files num repo | pacote/imagem com versão | provisionamento declarativo (cloud-init) |
| **Container** | roda o binário | "na minha máquina funciona" | `Dockerfile` no Git | tag imutável (o `latest` muda por baixo e quebra) | build no pipeline, deploy por digest |
| **Deploy no K8s** | `kubectl apply` / `edit` direto | drift: alguém mudou e ninguém sabe | manifestos no Git | `v1.2.0` com changelog | Argo CD com self-heal; canary com rollback |
| **Configuração e segredos** | `env` na mão | segredo vazado no histórico do shell | ConfigMap versionado | config por versão de release | External Secrets / Sealed Secrets |
| **Banco** | `ALTER` no console | o rollback do app não desfaz o schema | migrations numeradas | release com migração reversível | migração como job do deploy |
| **Observabilidade** | painel montado na mão | o painel sumiu na troca de ambiente | dashboards e alertas como código | SLO por versão | alerta do burn rate dispara o rollback |
| **Operator (Go)** | script com `kubectl` em loop | o script morre e ninguém percebe | controller com testes | versões do CRD (`v1alpha1` → `v1`) | o operator sobe as fases seguintes |
| **Incidente** | apaga o fogo | o mesmo fogo volta | runbook | postmortem publicado | automação do runbook |

### A trilha de escrita

A escrita técnica também é uma trilha de progressão, com o mesmo arco, e o que
o jogador escreve é usado mais tarde no jogo:

`mensagem de commit` → `descrição de PR` → `CHANGELOG` → `release notes` →
`runbook` → `postmortem` → `ADR`

- O juiz da escrita é determinístico: formato de commit (Conventional Commits),
  tag SemVer coerente com o tipo da mudança (um `feat` não é patch), changelog
  com as seções certas, release notes que citam cada mudança do intervalo.
- Revisão por LLM, opcional e depois: comenta a clareza, mas nunca decide a fase.
- O texto escrito volta como recurso: no incidente do Ato 9, o runbook que você
  escreveu no Ato 5 é o que aparece na tela. Se estiver ruim, você sente.

### Exemplo: o arco de release (Ato 5 → 6)

1. **"Suba a API de pedidos."** `kubectl apply -f` direto. ⭐ fácil.
2. **"Aumente para 3 réplicas."** `kubectl scale`. Funciona.
3. **Evento:** "o plantão mudou o limite de memória ontem à noite; desde então
   está dando OOM. Volte para como estava." Não há histórico, e o jogador tem
   que reconstruir de memória.
4. **Desbloqueia o Git local.** "Ponha os manifestos num repositório." O
   evento se repete, e agora `git log` + `git revert` resolvem em 10 segundos.
5. **"O time de app pergunta o que muda para eles."** Tag `v1.1.0`, CHANGELOG e
   release notes. O juiz confere se cada commit do intervalo aparece.
6. **Desbloqueia o Argo CD.** Alguém faz `kubectl edit` de novo, e o jogador
   vê o fio dourado puxar o cluster de volta para a versão da release.

## 5. Arquitetura (local-first)

```
┌────────────── cliente (navegador / app) ─────────────────────┐
│ mapa de fases │ cena iso (WebGL/Canvas) │ objetivos e dicas   │
│ abas: terminal (xterm.js) · editor (CodeMirror) · métricas    │
└───────────────▲──────────────────────────────────────────────┘
                │ WebSocket: PTY dos terminais + stream do "mundo"
┌───────────────┴──── engine (binário Go, roda na sua máquina) ─┐
│ máquinas : containers com limite de RAM/CPU (Docker)           │
│            privilegiados só nos atos que pedem (2 a 4)         │
│ PTY      : um shell por máquina, transmitido para a aba        │
│ sondas   : /proc, ss, iptables, crictl, kube API, Argo, Prom   │
│            → normalizadas num único "estado do mundo"          │
│ juiz     : asserções sobre o estado do mundo + carga + caos    │
│ fases    : pacotes declarativos (YAML) com imagem e checks     │
└────────────────────────────────────────────────────────────────┘
```

- **A engine é em Go e é, ela própria, um controller**: observa, normaliza e
  reconcilia a cena. Construí-la ensina a mesma stack que o jogo ensina.
- **Offline e rápido**: a imagem base já traz os binários (containerd, runc,
  etcd, kube-*, CNI) baixados e com versão fixada. Uma fase sobe em segundos.
- **Reaproveitado do OpenLabs**: `stage3d` (iso), `motion` (filmes de
  transição), `kubernetes-domain` e os ícones.
- **Celular (depois)**: o cliente já nasce responsivo e com toque. A engine
  passa a rodar remota (um servidor seu ou do telecentro) e o celular é só a
  tela. Nada no cliente pressupõe que a engine é local.

### 5.1 Orçamento de memória: 16 GB

O jogo roda num notebook Linux de 16 GB. A regra é **uma fase por vez**: ao
abrir outra, as máquinas da anterior são destruídas. Cada máquina declara
`memoria_mb` na fase, o Docker aplica o limite (sem swap) e a engine recusa uma
fase cuja soma passe do teto (`-memoria-max-mb`, padrão 6 GB).

| quem | quanto (aprox.) |
|---|---|
| sistema e desktop Linux | 2–3 GB |
| navegador com a UI aberta (three.js, xterm, editor) | 0,6–1 GB |
| engine (Go) + Docker | ~150 MB |
| **máquinas do jogo (teto)** | **6 GB** |
| folga para IDE, música, o que for | o resto |

| atos | máquinas | RAM das máquinas |
|---|---|---|
| 0–1 · Linux e rede | 2–3 nós × 256–384 MB | ≤ 1,2 GB |
| 2 · container na mão | 2 nós × 768 MB | ~1,5 GB |
| 3–4 · Kubernetes do zero | control-plane 2 GB + 2 workers × 1 GB | ~4 GB |
| 5–7 · apps, GitOps, observabilidade | o cluster do ato 4 + Argo CD + Prometheus/Grafana enxutos | ≤ 6 GB |
| 8–9 · operators e incidentes | idem | ≤ 6 GB |

Por que containers e não VMs: uma VM reserva a memória do kernel dela e o
excesso de cada uma; um container só gasta o que os processos usam. Com três nós
de Kubernetes, a diferença é de alguns GB, e é isso que faz caber em 16 GB.

**O limite também ensina.** Sem swap, estourar a memória de uma máquina é um
OOM de verdade. O uso real de cada nó (lido do cgroup) aparece no rack e na
bandeja, e nos atos de SRE o limite vira mecânica: *requests/limits*, OOMKilled,
capacidade.

## 6. Formato de uma fase

```yaml
id: linux-03-primeiro-servico
ato: 0
titulo: O primeiro serviço
briefing: >
  O node-1 vai servir a primeira página do time. Suba o servidor e prove,
  a partir do node-2, que ele responde.
maquinas:
  - { nome: node-1, imagem: sj/linux-base, ip: 10.0.0.11 }
  - { nome: node-2, imagem: sj/linux-base, ip: 10.0.0.12 }
ferramentas: [ip, ss, ps, curl, hello]
objetivos:
  - id: ip
    texto: Descubra o IP do node-1
    check: { tipo: comando-executado, maquina: node-1, padrao: "^ip (a|addr)" }
  - id: listen
    texto: Deixe o hello ouvindo na porta 8080 do node-1
    check: { tipo: porta, maquina: node-1, porta: 8080, estado: LISTEN }
  - id: req
    texto: Do node-2, receba um 200 do node-1
    check: { tipo: http, de: node-2, url: "http://10.0.0.11:8080", status: 200 }
estrelas:
  - sem-dica
  - { desafio: "o serviço continua de pé depois de fechar o terminal" }  # nohup / systemd
desbloqueia: [systemd-unit]
```

## 7. Campanha

Decidido em dezembro de 2026: **usar o Kubernetes antes de instalar**. Montar o
cluster peça por peça logo depois do Linux era um paredão de fases de
infraestrutura antes do primeiro Pod; usando primeiro, cada fase de instalação
responde uma pergunta que o jogador já fez. A instalação **abre a caixa do k3s**
(desliga e religa uma peça por fase), em vez de montar do zero.

| ato | tema | fases | estado |
|---|---|---|---|
| 0 | **Linux** | terminal · arquivos · texto e pipes · permissões · processos · ambiente · recursos · rede · primeiro servidor · cliente · o container por dentro · quando o serviço não sobe | jogável (12) |
| 1 | **Kubernetes por fora** | entrando no cluster · Deployment · Service · a stack · quando cai · ConfigMap e Secret · limits e OOMKilled · probes | 5 jogáveis + 3 |
| 2 | **Instalar o Kubernetes** | um comando, um cluster · o que tem dentro · etcd (backup e restore) · sem scheduler · sem controller-manager · um worker entra · o nó que some · DNS do cluster · certificado vencido | a escrever |
| 3 | **Apps e microsserviços** | probes · Ingress · fila entre serviços · carga e HPA | |
| 4 | **Plataforma** | Git local + Argo CD · drift e self-heal · Helm/Kustomize · canary | |
| 5 | **Observabilidade** | métricas RED · traces com OTel · SLO e error budget | |
| 6 | **Operators em Go** | CRD · reconcile · status · finalizers | |
| 7 | **Incidentes** | plantão: algo quebrou e você só tem telemetria · postmortem | |

**Ritmo** (vale para todo ato):

- Abre curto (3–4 objetivos) e com recompensa visível; no meio, uma peça nova
  por fase; perto do fim, "junta tudo"; por último, "quando quebra".
- A cada 2–3 fases aparece algo: produto em produção, rack ou lente no 3D, app
  novo no desktop.
- Todo ato termina com a pergunta que o próximo responde (o Linux termina em
  "container é um processo"; o Ato 1, em "quem decide onde o Pod roda?").
- 5–10 minutos por fase, perto de uma hora por ato.

As máquinas não têm internet: imagem que uma fase reinstala (o CoreDNS, por
exemplo) precisa estar carregada antes. Com dois nós k3s, uma fase gasta 2–3 GB.

O fio da história é ficcional: você é a primeira pessoa de plataforma de uma
cooperativa de entregas que acabou de ganhar um datacenter vazio. Cada ato é um
pedido do negócio, e o datacenter enche à medida que você avança.

## 8. MVP (feito: `sre-journey/`)

O MVP existe e roda com ferramentas reais: ver
[`sre-journey/README.md`](../../sre-journey/README.md). Desktop clássico →
app **Níveis** → **Workspace** (editor à esquerda; mapa 3D em cima e terminais
embaixo, à direita; tudo redimensionável) → **Navegador** para as UIs das
máquinas. As fases 1 e 2 do Ato 0 são jogáveis, com o juiz conferindo o estado
real. O plano original fica abaixo, como registro.

### Plano original do MVP

O objetivo é provar a parte difícil, a cadeia **estado real → cena viva → juiz**.

1. Engine em Go: sobe 2 máquinas (containers com systemd), transmite o PTY
   e uma sonda (`ss` + `/proc`) que vira o estado do mundo.
2. Cliente: cena iso com as 2 máquinas, abas de terminal e painel de
   objetivos.
3. Três fases do Ato 0: *primeiro serviço*, *processos e sinais*, *systemd*.

O protótipo visual (`docs/jogo/prototipo.html`) mostra a tela-alvo da fase
*primeiro serviço*, com um shell simulado. A engine real o substitui.

## 9. Interface: o desktop do SRE Journey

A IDE é um **desktop**: cada máquina do datacenter é uma janela de terminal que
você abre, arrasta e minimiza. O mapa, os objetivos e o editor de manifestos
também são janelas. Eventos importantes chegam como **balões na bandeja do
sistema** ("Nova porta encontrada: :8080 no node-1").

- **Tema Clássico (padrão, pelo meme)**: homenagem à estética de desktop do
  começo dos anos 2000, com barra de título azul em degradê, botão verde de
  iniciar, colina verde de papel de parede e balões amarelos. Os desenhos são
  nossos: sem logo, nome ou papel de parede de nenhum produto real.
- **Os programas também são clássicos.** O Workspace é um software de janela
  da época: menus com letra sublinhada, barra de ferramentas com ícones,
  painel de tarefas azul à esquerda, abas com a linha laranja, lista detalhada
  de eventos e barra de status com painéis afundados. O console é preto e o
  editor é branco, com realce simples. **Só o viewport 3D é moderno**: o
  datacenter com brilho, partículas e LEDs fica dentro de uma moldura afundada,
  como uma janela para dentro da máquina. A ideia é fugir do visual escuro e
  vítreo genérico e deixar o contraste dizer o que é ferramenta e o que é
  representação.
- **O colega do canto: Marcão, dev sênior.** Um barbudo em pixel art,
  personagem nosso, animado quadro a quadro: acena, aponta, cruza os braços,
  revira os olhos, dá facepalm, comemora e cochila. Sem IA: lê o roteiro
  `mentor:` da fase e reage aos eventos reais da engine, incluindo cada comando
  digitado. **A ironia é um dos humores do jogo**: ele zoa o que a pessoa fez
  (nunca quem ela é), com palavrão no modo zoeiro e sem no modo família. É a
  voz da representação (explica o anel, a partícula vermelha, o RST) e o
  alívio cômico do erro: errar vira piada em vez de frustração. Regras: fala
  pouco de cada coisa, nunca entrega a solução sem a pessoa pedir (dica custa
  estrela) e some quando mandado.
- **Reações e humor do Marcão**: ele tem um medidor de paciência que
  mostra o estado do jogo sem números. Erro e fluxo parado irritam (até ele
  largar tudo para tomar café); acerto acalma. Fazer tudo certo demais vira
  desconfiança (lupa, "tá colando?"). Chega e sai num container de carga que
  cai do céu. O erro vira piada e o acerto vira provocação: os dois mantêm a
  pessoa jogando.
- **Conquistas e coletáveis**: medalhas (algumas secretas, ganhas fazendo
  besteira) e roupas para o Marcão, ganhas por mérito, no espírito das
  jaquetas que as certificações dão: Jaqueta Dourada por fechar um ato com
  três estrelas e traje de astronauta pelo primeiro cluster Kubernetes. Roupa
  se ganha, não se compra. Além das roupas, **itens** (canecas, headset,
  gorro, boné, coroa): uns por conquista, outros **escondidos em arquivos**
  nas máquinas das fases. Achar um item é exercício de verdade (`ls -a`,
  `ls -la /srv`, `cat`), e a engine confere pelo histórico, não por clique.
- **O Marcão é personagem, não enfeite.** Ele precisa parecer vivo mesmo
  calado: tiques de quem está à toa (óculos, barba, celular, espreguiçar,
  café), olhos que seguem o mouse, lip sync pelo texto que está saindo no
  balão e gestos de quem explica (palma aberta, indicador, contando nos
  dedos). A raiva tem corpo: punho sacudindo, dedo na cara, pé batendo.
- **Roda no PC, não no navegador.** O jogo abre numa janela nativa
  (WebKitGTK no Linux) com `make play`. A UI continua sendo web por dentro,
  servida pela engine em `127.0.0.1`, mas o jogador não vê navegador, barra de
  endereço nem abas. Sem as bibliotecas da janela, cai no navegador.
- **Carreira**: as estrelas somadas viram cargo (Estagiário → Júnior → Pleno →
  Sênior → Staff). As três estrelas da fase ficam visíveis e acendem ao vivo.
- **Papel de parede**: o padrão é um desenho nosso de céu e colina. Uma
  imagem da própria pessoa entra pela flag `-papel-de-parede` e fica só na
  máquina dela.
- **Tema Moderno**: o mesmo desktop, escuro e plano, para quem quer foco.
- No celular, as janelas viram cartões empilhados e a barra de tarefas troca
  entre eles.

## 10. Riscos e perguntas em aberto

- **Containers privilegiados** para ter containerd e kubelet dentro dos nós (atos
  2 a 4): aceitável na máquina do jogador, ligado só nesses atos. MicroVMs
  isolariam melhor, mas não cabem no orçamento de 16 GB. Mac/Windows ficam para
  depois, com a engine remota.
- **Como ver as partículas de rede de verdade**: logs do app (simples) →
  conntrack → eBPF (rico, mas complexo). Começar pelos logs.
- **Juiz determinístico**: checks de carga variam. Fazer tolerâncias e
  repetição.
- **Tamanho da imagem base** com todos os binários do Kubernetes: alguns
  centenas de MB. Baixar por ato.
- **Repositório**: o código está em `sre-journey/` neste repositório; pode ir
  para um repositório próprio quando crescer.
