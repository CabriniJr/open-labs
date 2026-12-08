# O viewport do SRE Journey: para onde ele vai

O viewport é o motivo do jogo existir. O terminal é igual ao de qualquer
curso; o que muda é **ver** o que o comando fez. Este documento junta as
ideias para evoluí-lo, na ordem do que mais importa: modelos que se parecem
com a coisa, fiação bonita que se organiza sozinha, informação passando pelos
fios e níveis de abstração diferentes para o mesmo mundo. A régua é a mesma
dos labs do OpenLabs (`.claude/skills/openlabs-lab/SKILL.md`): cor só por
sentido, altura com significado, rótulo que cede, nada se mexe sem motivo.

## Dimensões (o viewport como navegação)

O viewport não é uma vista só: é um lugar por onde você anda, e quem anda é a
**API**. A dimensão segue o kubectl do jogador, lido do kubeconfig da máquina
a cada `kubectl config …`:

| kubectl | dimensão | motor |
|---|---|---|
| sem contexto | **datacenter**: as máquinas, com as lentes Físico/Rede/Kubernetes | three.js (`cena/Viewport3D.ts`) |
| `config use-context sj` | **cluster**: control plane, um tile por namespace (com a árvore em miniatura), os Nodes | SVG (`dimensoes/ClusterView.tsx`) |
| `config set-context --current --namespace=loja` | **namespace**: a árvore estilo Argo CD — Namespace → Deployment → ReplicaSet → Pod, Service ligado aos Pods pelo seletor | o mesmo SVG, a câmera mergulha no tile |

Cada dimensão tem o motor que melhor a ensina: o datacenter é espaço (3D); o
cluster é um grafo de objetos (2D, texto nítido, cartões). A passagem é um
mergulho: a câmera 3D voa até a máquina do k3s e o mapa do cluster abre por
cima; entrar num namespace é dar zoom no tile até a miniatura virar a árvore
em tamanho de leitura (a descida de nível dos labs do OpenLabs).

- **Saúde como no Argo CD**: Healthy (coração), Progressing (girando),
  Degraded, Missing (Service sem Pod que case com o seletor), histórico
  (ReplicaSet antigo, zerado: o rollout).
- **Eventos da API viram fichas**: `Scheduled` sai do scheduler e chega no
  Node; `SuccessfulCreate`/`ScalingReplicaSet` saem do controller-manager e
  chegam no objeto, que pisca. O letreiro mostra os últimos.
- **Clicar** num namespace entra nele sem mexer no kubectl, e o viewport mostra
  o comando que faria o mesmo ("pro kubectl ir junto: …"). Clicar num cartão
  abre o inspetor com o `kubectl describe` equivalente. Esc sobe um nível.
- Modelo puro e testado em `dimensoes/modelo.ts` (dimensão a partir da API,
  saúde, árvore, mapa, câmera).

### Lente Planos: a stack rodando

Dentro do namespace há lentes, cada uma com o seu motor, e a fase decide
quando cada uma destrava (`lentes: { planos: estoque }` no YAML: a aba mostra
o cadeado com o objetivo que falta e um selo NOVO quando abre).

| lente | ensina | motor |
|---|---|---|
| Árvore | quem é dono de quem | `ClusterView.tsx` (cartões estilo Argo) |
| Planos | por onde o pedido passa | `PlanosView.tsx` (três andares em perspectiva oblíqua) |

- **Andares**: Services (nome e IP estáveis), Pods (onde o código roda),
  Nodes (as máquinas). Verticais: o seletor do Service até os Pods (tracejado
  correndo) e cada Pod no seu Node. Colunas por app, na ordem de quem chama
  quem (aprendida do próprio tráfego).
- **Tráfego de verdade**: a engine lê, pela API, o log recente de cada Pod
  (`/api/v1/namespaces/<ns>/pods/<pod>/log?sinceSeconds=10&timestamps=true`)
  uma vez por segundo, tira as linhas de log de acesso e resolve a origem pelo
  IP do Pod. O snapshot leva uma janela de 8 s (`kube.trafego`).
- **Fichas**: o pedido desce a stack salto a salto (sobe no Service do
  chamado, desce no Pod que atendeu); a resposta volta de baixo para cima na
  cor do salto — verde, amarela se passou de 300 ms (e anda mais devagar),
  vermelha se 5xx. Quem recebe pisca. Cada Service mostra RED: req/s, % de
  erro e a mediana do tempo.
- O lote de cada segundo é tocado com o espaçamento real entre as linhas, e as
  fichas andam num laço de rAF fora do React.
- Modelo puro e testado em `dimensoes/planos.ts`.

Vídeo: [`demo/viewport-planos.mp4`](demo/viewport-planos.mp4).

**Próximo:** traces do OpenTelemetry no lugar do log de acesso (um span por
salto, com o trace inteiro destacado ao clicar), lente de rede dos Pods
(CNI, kube-proxy), mais tipos (StatefulSet, Ingress, ConfigMap, Job), rollout
animado ReplicaSet a ReplicaSet, e a lente 3D "Kubernetes" do datacenter
aposentada se as dimensões cobrirem o que ela ensina.

### Contexto dinâmico: a câmera segue o kubeconfig

- **Quem manda é o arquivo, não o comando.** A engine vigia o `~/.kube/config` de
  cada máquina (um `exec` por máquina, que avisa quando o arquivo muda). Então
  `kubectl config use-context`, `set-context --namespace`, `kubens`, `kubectx`,
  o editor, um `sed` ou um script movem o viewport, em menos de meio segundo.
- **O cluster visto de cima.** O mapa fica inclinado em perspectiva, como uma
  maquete sobre a mesa: o control plane no alto, os seus namespaces em quadros
  grandes, o `default` e os `kube-*` numa fileira menor ("sistema e default"),
  e os nós no chão.
- **O voo** (`vooEntre`, `duracaoDoVoo` e `subidaDoVoo` em `dimensoes/modelo.ts`,
  com testes):
  - O zoom é geométrico, com aceleração no começo e desaceleração no fim.
  - Mergulhar no namespace endireita a maquete.
  - Trocar de namespace sobe no meio do caminho, com o mapa aceso e inclinado,
    e desce no outro.
  - Do datacenter para o cluster, a câmera desce de longe.
  - Se a API mudar objetos no meio do voo, só o destino é corrigido; o voo não
    recomeça.
  - Num namespace quase vazio, o enquadramento mínimo é de três colunas de
    cartões.
- **Letreiro de chegada.** No alto aparece "namespace loja · 4 deploys · 4 pods"
  (ou o cluster, com quantos namespaces e nós tem), e some sozinho.

## Estado

**Feito (passo 1 e parte do 2):** modelo de cena puro (`web/src/cena/modelo.ts`),
layout por lente (`layout.ts`, com testes em `modelo.test.ts`), quatro lentes com
a passagem animada (cada peça tem uma forma por lente e troca de forma no
meio do caminho), peças vetoriais com contorno grosso, catálogo `ICONES_SRE`,
porta ligada ao processo dono (`ss -ltnp` na engine) e `viewport:` no YAML.
Teclas 1 a 4 trocam a lente; V liga a vista 2D; P liga o pixelado; o
Marcão explica a lente atual.

- **Físico**, no padrão de datacenter: servidor 2U empilhado no rack (seis por
  rack, de cima para baixo), switch top-of-rack 1U no topo com uma luz de link
  por cabo, cabos saindo por trás, descendo pelo canal lateral e, de outro
  rack, passando pela bandeja acima dos racks.
- **Rede**: a altura é a camada (L2 bridge, L3 card por IP, L4 soquetes).
- **Docker** (tecla 3): o que cada "servidor" é de verdade no jogo. Cada
  máquina é um container (caixa de vidro) em cima da laje do Docker Engine (a
  sua máquina), com os processos dentro (chip com pid), as portas em LISTEN no
  teto e a `sj-net` (bridge do Docker) passando na frente, ligada pela `veth`.
  A etiqueta traz container, imagem, IP, CPU e RAM, que a engine agora manda
  no snapshot (`NodeState.container/imagem/rede/cpus`, `estadoInicial` em
  `engine/world.go`). É a mesma planta do Node do Kubernetes, um degrau abaixo:
  processo vira Pod, container vira Node.
- **HUD** (tecla H, `web/src/cena/Hud.tsx`): a camada de "filme" por cima do
  3D, que só diz o que o 3D não diz. Moldura de mira nos cantos; status ao
  vivo (lente, máquinas, processos, portas, conexões por minuto, relógio);
  telemetria (RAM por máquina, sparkline das conexões do último minuto); feed
  dos eventos da engine (CMD, LISTEN, CONN/RECUSADA, PROC, OBJETIVO) com hora;
  cartão da máquina sob o mouse (container, imagem, IP, CPU, RAM, processos com
  pid, portas com dono) e, sem mouse, uma linha com a máquina ativa. A troca de
  lente passa como um scan com o nome grande. Encolhe com container queries
  em viewport pequeno. Fora do gerador do tema escuro: o viewport é sempre
  escuro.
- **Interação**: duplo clique chega perto da máquina (`focar`), Tab/Shift+Tab
  anda pelas máquinas na ordem do nome, Esc volta a câmera para a lente, `?`
  abre os atalhos. Com uma máquina escolhida, as etiquetas das outras apagam
  um pouco; o contorno de destaque vale em todas as lentes.
- **Desempenho**: um `IntersectionObserver` para o laço de desenho quando o
  viewport sai da tela (janela minimizada, painel fechado) e volta com um
  quadro novo; o HUD re-renderiza uma vez por segundo (relógio) e a cada evento.
- **Kubernetes**: Node (base com kubelet), Pod por programa (o shell não é
  Pod: é você entrando, o `kubectl exec`), `containerPort` em cima do Pod dono,
  rede dos Pods (CNI) embaixo, control plane tracejado à esquerda.
- **2D**: câmera ortográfica de frente, sem névoa, enquadrando altura e
  largura do layout (`plano.meiaAltura`/`meiaLargura`).
- **Retrô** (era Pixel; desligado por padrão, pixel de 2): o renderer desenha em 1/2 da resolução e o canvas é ampliado com
  `image-rendering: pixelated`; a espessura do contorno é escalada para
  continuar inteira em "pixels grandes". O `RenderPixelatedPass` do three foi
  testado e descartado: picotava as linhas e custava mais. Ganha linhas de
  varredura de monitor de tubo (CSS por cima, sem custo no 3D).
- **⟳ Girar** (R): `OrbitControls.autoRotate`, só no 3D. É a única opção que
  redesenha todo quadro; desligada por padrão.
- **⌖ Centralizar** (C): leva a câmera de volta ao enquadramento da lente.
- **Aa Rótulos** (L) e **✦ Brilho** (B): esconder as etiquetas e desligar o
  bloom, o passe mais caro.
- **Qualidade** Auto / Alta / Leve: o Leve tira o bloom e limita a resolução
  a 1×. No Auto, 60 quadros seguidos com média acima de 34 ms ligam o Leve
  sozinho e o botão mostra "Auto ↓".
- A máquina selecionada respira com um brilho em volta da etiqueta: anima só
  `opacity` de um `::after`, para o compositor fazer sem o 3D redesenhar.
  (Animar `box-shadow` custava 60 recálculos de estilo por segundo.)

**Próximo (não prioritário):** montar os racks e o switch você mesmo
(arrastar servidor para o rack, ligar cabo na porta do switch, rotas entre
redes) — vira fase do Ato de redes.

Prévia: `docs/jogo/demo/viewport-lentes.mp4`, `viewport-fisico.png`,
`viewport-rede.png`, `viewport-k8s.png`, `viewport-2d.png`.

## Efeitos (tudo que acontece de verdade deixa rastro)

No datacenter 3D (`Viewport3D.efeito`), cada evento da engine vira um efeito
curto, desenhado só enquanto anima:

| evento | efeito |
|---|---|
| comando digitado (`cmd`) | uma onda azul sai do chão da máquina |
| custo do comando (`tempo`) | a etiqueta "−1h build de imagem" sobe da máquina (vermelha se custa hora) |
| porta em LISTEN | o soquete estoura em anel e faíscas verdes |
| conexão recusada | depois da ficha bater, uma onda de choque vermelha |
| processo novo | faíscas da cor do processador sobem do servidor |
| objetivo concluído | confete onde está a ação |

Por cima do viewport inteiro (`SceneView`): **alerta de prod** (borda e
vinheta vermelhas piscando, no ALERTA ou quando o cliente reclama) e o
**dia virando** (escurece, "🌙 virou o dia · dia N", clareia). Com
`prefers-reduced-motion`, nada disso aparece. Dentro do cluster, os cards da
árvore já entram, pingam e somem com a API, e os Planos mostram o tráfego.

![O custo do comando subindo da máquina](demo/efeito-custo-comando.png)

Vídeo (datacenter › cluster › namespace, Árvore e Planos, efeitos, o Marcão
no incidente): [`demo/kubernetes-efeitos-marcao.mp4`](demo/kubernetes-efeitos-marcao.mp4).

## Onde estávamos

`web/src/apps/Scene3D.ts` desenha à mão, direto do snapshot da engine:
rack = nó, LED = processo, anel = porta em LISTEN, partícula = conexão vista
pelo `tcpdump`, cabo curvo até um switch fixo. Funciona e é honesto (tudo vem
do estado real), mas tem três limites:

1. **Uma vista só.** Tudo é "datacenter físico", até quando a fase é sobre
   processo ou sobre o handshake.
2. **Layout fixo.** Os racks entram em fila e os cabos são curvas soltas; com
   5+ máquinas, vira espaguete.
3. **A partícula não diz o que é.** Um SYN, uma resposta HTTP de 2 MB e um RST
   são a mesma bolinha com cores diferentes.

## 1. Um modelo de cena, várias vistas

A mudança estrutural que destrava o resto, e o mesmo princípio dos labs:
**modelo primeiro, desenho derivado**.

```
snapshot + eventos ──► cenaDe(estado, lente) ──► Grafo ──► layout ──► desenho
                       (puro, testável)          nós, portas,   (worker)   (3D ou SVG)
                                                 arestas, fluxos
```

- `cenaDe` é uma função pura em `web/src/cena/`: recebe o estado observado e
  a lente, devolve um grafo com ids estáveis (nome do nó, `pid`, `ip:porta`).
  Sem `Math.random`; posição inicial semeada pelo hash do id.
- O teste interroga o grafo, não o pixel: "com `python3 -m http.server 8080`
  rodando, a lente Processos tem um soquete 8080 ligado ao pid do python".
- Cada lente é um renderizador desse grafo. Trocar de lente **anima a
  passagem**: o mesmo id vira outra forma no mesmo lugar e desliza até a nova
  posição (o rack encolhe até virar o card do host; o LED do processo sai do
  rack e vira o chip na árvore de processos). A pessoa entende que é a mesma
  coisa vista de outro jeito, que é a lição inteira.

## 2. As lentes (níveis de abstração)

Barra de botões no viewport, no estilo XP (`Físico | Rede | Processos |
Tempo`), atalho 1–4, e a lente padrão vem da fase (`viewport: rede` no YAML).
A legenda e o "O que eu tô vendo no 3D?" do Marcão mudam com a lente.

| Lente | O que é cada coisa | A altura significa | Ensina |
|---|---|---|---|
| **Físico** (a de hoje, melhorada) | servidor 1U/2U, switch, patch panel, cabos em bandeja | o rack de verdade | "é uma máquina, ligada num fio" |
| **Rede** | host como card com interfaces (`eth0 10.77.0.11`), bridge como barramento, gateway, soquetes nas bordas | camada: L2 embaixo, L3 no meio, L4 (portas) em cima | IP, porta, bridge, rota, NAT (Ato 1) |
| **Processos** (dentro de um nó) | árvore de processos `pid 1 → bash → python3`, soquete como tomada no processo dono, arquivos abertos, cgroup como caixa d'água de RAM | hierarquia pai → filho | processo + porta, por que matar o bash mata o filho, limite de memória |
| **Tempo** | diagrama de sequência: uma raia por ponta, cada pacote uma seta | o tempo vira profundidade (como nos filmes do OpenLabs) | handshake, RST, timeout vs refused |

E as que chegam com os atos:

- **Container (Ato 2)**: a caixa translúcida do namespace em volta do
  processo; "descer" mostra mount/pid/net como camadas de vidro.
- **Kubernetes (Atos 3–5)**: a altura vira abstração. Deployment em cima,
  ReplicaSet, Pod, container, nó no chão. Service como um funil com as
  Endpoints. O reconcile aparece como o controlador "olhando" e corrigindo.
- **GitOps (Ato 6)**: repositório → Argo → cluster, com o drift como uma peça
  fora do lugar que volta sozinha.
- **Observabilidade (Ato 7)**: o mesmo request vira um span, e os spans se
  empilham num trace ao lado (conversa direto com o handbook de OTel).

**Descer de nível**: clicar num rack na lente Físico mergulha a câmera para
dentro dele e abre a lente Processos daquele nó, com LOD (de longe, o rack;
de perto, a placa; mais perto, os processos). É o "profundidade" do
`@ovh/motion` aplicado ao vivo.

## 3. Modelos que se parecem com a coisa

Caixa é o último recurso. Um catálogo de peças em `web/src/cena/pecas/`,
cada uma com versão 3D e versão plana (SVG), e o mesmo ícone nos dois:

- **Servidor**: frente com grade de ventilação, LEDs de status (verde vivo,
  âmbar com RAM alta, vermelho morto), um LED por processo numa fileira
  própria, e **patch panel com uma porta RJ45 por soquete em LISTEN**, com o
  número da porta impresso. Porta acesa = alguém conectado agora.
- **Switch/bridge**: uma luz por interface `veth`, piscando com o tráfego
  real daquela interface (bytes de `/proc/net/dev`).
- **Gateway / sua máquina**: um monitor com o navegador do jogo, que já existe
  e ganha a mesma linguagem.
- **Processo**: chip com o ícone do programa (bash, python, nginx, binário
  Go, curl), pid em mono, e o soquete como uma tomada saindo do chip.
- **Disco/arquivo**: cilindro; arquivo semeado como folha dobrada.
- **cgroup**: recipiente que enche com a RAM usada, com a marca do limite.

**Ícones**: catálogo `ICONES_SRE` (traço 24×24, como `ICONES_K8S` e
`ICONES_OTEL`). Um papel tem o mesmo ícone em todas as lentes, nos balões da
bandeja e nas falas do Marcão.

**Visual vetorial**: nada de textura realista. Faces chapadas em 2–3 tons
por peça, contorno escuro (arestas grossas com `LineMaterial`, não o
`EdgesGeometry` de 1 px de hoje), texto nítido (SDF), brilho só no que está
vivo. Fica com cara de ilustração técnica, combina com o pixel art do Marcão e
com o XP em volta, e é barato de desenhar. As lentes Rede e Tempo podem ser
**SVG puro**: nítidas em qualquer zoom e baratas.

**Cor só por sentido**, com os tons do OpenLabs: `container` para nó e
namespace, `processor` para processo, `conduit` para fio e rede, `controller`
para plano de controle, `live` para tráfego acontecendo, `high` para erro e
atenção. Nunca cor por enfeite.

## 4. Fiação que se organiza sozinha

- **Layout por camadas + força**: o papel decide a faixa (gateway → bridge →
  hosts → processos) e uma relaxação de forças acerta a posição dentro dela,
  minimizando cruzamentos. Roda num Web Worker, é incremental (máquina nova
  entra animando, as outras abrem espaço) e determinística (mesma fase, mesmo
  desenho). Arrastar fixa a peça.
- **Roteamento de cabo**:
  - *Físico*: cabos ortogonais com cantos arredondados, subindo para uma
    **bandeja aérea** e descendo no destino, como num datacenter. Cabos que
    vão para o mesmo lugar se **agrupam num feixe** e só se separam no fim
    (edge bundling).
  - *Rede*: barramento da bridge com derivações retas.
  - *Processos* e *K8s*: curvas suaves de pai para filho.
- **Rótulo cede**: um rótulo que cobriria outro some até ter espaço
  (prioridade: aceso, depois peça maior), a mesma regra do `@ovh/stage3d`.
  Não se aperta o layout para caber texto.

## 5. Informação passando pelos fios

A regra continua: **cada coisa que se mexe é um evento real** que a engine
viu. O que muda é que a ficha diz o que ela é.

- **Fichas com forma**: SYN é um losango pequeno; SYN-ACK, um losango de
  volta; dado é um envelope cujo tamanho cresce com o log dos bytes; RST é um
  X vermelho que bate na porta e volta; FIN fecha em dois traços. Uma
  requisição HTTP é o **papelzinho** do OpenLabs: clicou, ele abre e mostra a
  primeira linha (`GET / HTTP/1.1`) e o status da resposta.
- **Vazão no próprio fio**: o fio ganha tracejado andando (deslocamento de UV
  no shader); a velocidade e a densidade do tracejado são os bytes/s reais. O
  fio parado está ocioso; o fio correndo está ocupado. Custa zero partículas.
- **Fila**: o backlog de `accept` (Recv-Q do `ss`) aparece como fichas
  empilhando na porta. Servidor lento vira visível antes de virar timeout.
- **Rajadas**: acima de N pacotes por segundo, as fichas se juntam numa
  rajada com contador (`×120`), para nunca virar chuva e nunca pesar.
- **Linha do tempo com replay**: os últimos 60 s de eventos ficam guardados;
  uma régua embaixo do viewport deixa voltar, pausar e ver em **câmera
  lenta** (0,1×) o handshake que aconteceu em 2 ms. É a lente Tempo e a
  Física no mesmo relógio, como as vistas Sequence/Topology/Iso de um filme
  do OpenLabs. Para aprender, talvez seja a ideia mais forte desta lista.
- **Rastro de narrativa**: uma tela lateral, opcional, que soma em verbos
  curtos o que cada peça fez ("node-2 *abre* conexão para 10.77.0.11:8080",
  "python3 *aceita*", "python3 *responde* 200 · 1,2 kB"), igual ao hero do
  protobuf.

## 6. O que a engine precisa observar a mais

Já temos `ps`, `ss -lnt`, memória do cgroup e SYN/RST pelo `tcpdump`. Para o
acima:

| Para | Coletar | Custo |
|---|---|---|
| soquete ligado ao processo dono | `ss -ltnp` / `ss -tnp` (pid por soquete) | baixo |
| árvore de processos | `ps -o pid,ppid,comm,args` | baixo (já quase) |
| vazão por fio | bytes de `/proc/net/dev` do `veth` no host, a cada segundo | baixo |
| tipo de pacote e tamanho | `tcpdump` com flags e `length` (todos os flags, não só SYN/RST) | médio, com teto |
| papelzinho HTTP | primeira linha do payload (`tcpdump -A`, cortada em 120 B) | médio, só porta HTTP |
| fila de accept | Recv-Q do `ss -lnt` | baixo |
| rotas e NAT (Ato 1) | `ip route`, `iptables -S`, `conntrack -L` | baixo |

Tudo vira eventos tipados (`pkt`, `bytes`, `sock`), em lote de 100 ms pelo
mesmo WebSocket, com teto por segundo para caber nos 16 GB e não afogar a UI.

## 7. Desempenho (a régua do OpenLabs, aplicada)

- Fichas e LEDs em `InstancedMesh`: milhares de fichas num draw call.
- Um tubo por cabo, tracejado no shader; nada de geometria nova por pacote.
- Desenho sob demanda (já é assim) e pausa fora da tela ou com a janela
  minimizada.
- Layout no worker; troca de lente com o layout pronto antes de animar.
- DPR ≤ 1,5, bloom só nas peças "vivas" (camada seletiva), `dispose()` em tudo.
- Nada de `filter`/`blur` em CSS no que se mexe; halo é disco translúcido.

## 8. Reaproveitar o OpenLabs, sem acoplar

- **Linguagem, sim**: tons, regras de rótulo, altura com significado, ícones
  por catálogo, "modelo que se parece com a coisa". Vale copiar as regras para
  um `docs/jogo/viewport-regras.md` e checar com um script, como o
  `pnpm catalogo`.
- **Código, onde cabe**: a lente Tempo e o replay são exatamente o que o
  `@ovh/motion` faz (fichas, raias, câmera, capítulos). Um adaptador
  `eventos → Film` deixa o replay ser um filme de verdade, com os mesmos
  verbos. A lente Físico ao vivo continua no three.js próprio do jogo, porque
  é estado contínuo, não roteiro.
- **O caminho de volta**: o que nascer aqui (servidor com patch panel, cabo
  em bandeja, fichas de TCP) pode virar peça do `@ovh/stage3d` para os
  handbooks de rede e Kubernetes.

## 9. Ordem sugerida

1. ✅ **Modelo de cena + duas lentes (Físico e Rede) com a passagem animada.**
   Fica pronto quando trocar de lente na fase 2 leva o mesmo rack e a mesma
   porta 8080 de um desenho ao outro, e o teste do grafo passa.
2. **Peças vetoriais e ícones**: servidor com patch panel, switch com luz por
   interface, chip de processo. A caixa de hoje sai.
3. **Layout automático e cabos em bandeja com feixes**, no worker, testado
   com 1, 2, 5 e 12 máquinas sem cruzamento evitável.
4. **Fichas com forma, vazão no fio e o papelzinho HTTP** (precisa dos novos
   coletores da engine).
5. **Linha do tempo com replay e câmera lenta**, junto com a lente Tempo.
6. **Lente Processos com o mergulho para dentro do rack.**
7. As lentes dos atos seguintes, conforme as fases saírem.

Os passos 1 e 2 já mudam a cara do jogo; o 5 é o que mais ensina.


## A resposta do kubectl (consultas)

Dentro do cluster, o viewport responde ao que você pergunta para a API. Cada
`kubectl` digitado passa por `dimensoes/consulta.ts` (puro, testado em
`consulta.test.ts`), que vira uma consulta: verbo, tipos, nome, `-n`, `-A`, `-l`.

- **Lista** (`get pods`, `get deploy,svc`, `get all`, `-l app=x`): um painel
  por cima do namespace; cada objeto chega voando do centro (zoom in, com
  atraso em cascata) e se encaixa na grade. Ao vivo: Pod novo entra voando,
  Pod que quebra fica vermelho. `-A` agrupa por namespace.
- **Família** (`describe deployment web`, `get svc loja`, `logs deploy/web`,
  `scale`, `rollout`): a câmera mergulha no objeto e em tudo que é dele (por
  `ownerReferences`, em qualquer profundidade) mais o que se liga por rótulo
  (Service ↔ Pods); o resto apaga. Se o objeto está em outro namespace, o
  viewport vai até lá.
- Esc ou ✕ fecha; sair do cluster limpa.
- Sem cluster não existe a lente Kubernetes do datacenter (fica 🔒).
- Com um namespace aberto, os outros viram ícones numa **doca** à esquerda.
- **Grade ou carrossel**: no nível do cluster, os namespaces podem ficar num
  tambor (como um talão de números): a frente é onde o kubectl aponta; roda ou
  ↑↓ gira, clique na frente entra. Fixar o namespace no kubectl gira o tambor
  até ele e mergulha.
- Na primeira vez de cada jeito (lista, família, `-A`) o Marcão explica.

**Falta:** vários clusters (contextos) ao mesmo tempo. A engine sobe um k3s
por fase; quando houver mais de um, cada contexto vira uma entrada no nível
de cima, antes do cluster.
