# SRE Journey

Um jogo de progressão para aprender plataforma — Linux, rede, containers,
Kubernetes do zero, GitOps, observabilidade e operators — **com as ferramentas
reais**. O SRE Journey não simula nada: ele sobe máquinas de verdade
(containers), liga os terminais da tela a shells de verdade e observa o que
acontece. O jogo é a camada por cima: fases, objetivos, estrelas e uma
representação visual que tira o mistério do que as ferramentas fazem.

> Design e metodologia: [`docs/jogo/design.md`](../docs/jogo/design.md).
> O plano do viewport (lentes, peças, fiação, fluxo): [`docs/jogo/viewport.md`](../docs/jogo/viewport.md).
> O protótipo visual que veio antes (shell simulado) está em
> [`docs/jogo/prototipo.html`](../docs/jogo/prototipo.html).

## Sinopse

Você começa desempregado, com uma máquina Linux vazia e um colega sênior, o
Marcão, num canto da tela. A cooperativa de entregas do bairro precisa de
alguém para pôr o site no ar. Daí em diante, cada emprego é um capítulo, e
cada empresa é maior que a anterior: a garagem com systemd, a iFomi com
compose, o Roxinho Bank com Kubernetes em produção, e depois escala, SLO e
arquitetura. A promoção vem quando você passa pelo chefão do capítulo, um
incidente que junta tudo o que você aprendeu.

**Para quem é.** Engenheiros: devs que querem entender onde o código roda,
gente de infra que quer chegar a SRE e plataforma, estudantes que querem
chegar na primeira vaga sabendo usar um terminal de verdade. Não precisa
saber Linux para começar; precisa querer digitar.

**A proposta de ensino.** A gamificação é a moldura; quem ensina é a
prática real.

- **Ferramenta de verdade, resultado de verdade.** Os comandos rodam em
  máquinas e clusters reais. O juiz confere o estado (o arquivo existe, o
  Pod está Running), não se você digitou o comando exato.
- **Aula, desafio, consequência.** Cada fase abre com uma aula curta (a
  Faculdade, sem relógio), depois vem o desafio com objetivos. Mais adiante,
  a peça que você montou quebra em produção, e você volta para consertar.
- **Primeiro na mão, depois do jeito certo.** Como numa fábrica: no começo
  você faz tudo com as próprias mãos; subindo de cargo, você automatiza e
  passa a cuidar da escala e da confiabilidade.
- **Progresso que mede o que você sabe.** XP contínua e domínio por
  habilidade (vista, praticada, dominada). O plantão relâmpago traz de volta,
  em incidentes de 2 a 5 minutos, o que está perto de ser esquecido
  (revisão espaçada).
- **Mentor, não manual.** O Marcão comenta o que você faz, dá dicas quando
  você trava e zoa quando você erra. O foguinho acende com acertos seguidos.
  O Livro guarda tudo o que você já viu.
- **Feito para trocar o scroll pela prática.** Grátis e aberto. Roda no PC,
  e no tablet e no celular, inclusive offline.

## Baixar e jogar

Não precisa clonar nem compilar. Você precisa de **Linux (x86-64)** e
**Docker** rodando. O jogo sobe as máquinas das fases como containers.

**1. Baixe o jogo** da release
[**SRE Journey (última versão da main)**](https://github.com/CabriniJr/open-labs/releases/tag/sre-journey):

| arquivo | o que é |
|---|---|
| `sre-journey-desktop-linux-amd64` | **recomendado**: abre numa janela própria. Precisa da WebKitGTK (passo 2) |
| `sre-journey-linux-amd64` | sem dependência nenhuma: abre no seu navegador, em http://127.0.0.1:7777 |

Pelo terminal:

```bash
curl -LO https://github.com/CabriniJr/open-labs/releases/download/sre-journey/sre-journey-desktop-linux-amd64
chmod +x sre-journey-desktop-linux-amd64
```

**2. Só para a versão em janela, instale a WebKitGTK** (uma vez):

```bash
sudo apt install libwebkit2gtk-4.1-0     # Ubuntu / Debian
sudo dnf install webkit2gtk4.1           # Fedora
```

**3. Garanta que o seu usuário fala com o Docker** (uma vez; depois saia e
entre de novo na sessão):

```bash
sudo usermod -aG docker $USER
docker ps                                # tem que responder sem sudo
```

**4. Jogue:**

```bash
./sre-journey-desktop-linux-amd64        # ou ./sre-journey-linux-amd64
```

Na primeira fase o jogo **monta a imagem das máquinas** (um Ubuntu com as
ferramentas), uma vez só: leva uns 2 minutos e precisa de internet. As fases de
cluster baixam o k3s na primeira vez que aparecem.

- **Seu progresso** fica em `~/.sre-journey/` e passa de uma versão para a
  outra: para atualizar, baixe o binário novo por cima.
- **Fechar o jogo** desliga e remove as máquinas. Se sobrar alguma, rode
  `docker rm -f $(docker ps -aq --filter label=sre-journey)`.
- **Conferir o download:** a release tem o `SHA256SUMS`
  (`sha256sum -c SHA256SUMS --ignore-missing`).
- A release é refeita a cada mudança no jogo que entra na `main`.

### No tablet Android, pelo APK (com cluster)

O APK traz o jogo inteiro, sem VM e sem Docker: as máquinas são um Ubuntu em
proot, e o cluster é um **k3s de verdade** (API, etcd, scheduler e o
`kubectl` inteiro). No tablet (tela de 600 dp ou mais) o app abre deitado,
com **a mesma interface do PC**. No celular, abre a versão em pé.

```bash
UBUNTU=/caminho/ubuntu.tgz make apk    # precisa de JDK, Android SDK e NDK
adb install -r bin/sre-journey.apk
```

O que muda é o nó: o kubelet é do jogo, e cada Pod é um processo em proot
com a imagem como raiz. Cada Pod tem **as próprias portas** (a extensão
`port_map` do proot, em `android/proot/`): três réplicas com
`python3 -m http.server 80` sobem juntas, e cada uma acha que está na 80.

Testado no Galaxy Tab S10 FE (2026-12-09): as fases 1.1 (Entrando no
cluster), 1.2 (Deployment e réplicas) e 1.8 (Quando uma peça cai), com 3
estrelas pela interface do PC. Memória: k3s ~440 MB, engine ~60 MB, cada
Pod ~20 MB (Python + proot). Ainda não: Service, `kubectl exec`,
`port-forward`, limites de memória e probes. A RAM das máquinas aparece como
0 MB na barra de tarefas.

### No tablet ou celular Android, pelo Terminal Linux

O Android 16 tem o app **Terminal**: uma máquina virtual Debian de verdade
(ARM64). O jogo roda nela com Docker de verdade, e você joga no navegador do próprio
aparelho (veja abaixo o que cabe na memória). Testado no Galaxy Tab S10 FE, com
teclado e mouse externos (recomendado).

**1. Ligue o Terminal** (uma vez): Configurações → Opções do desenvolvedor →
*Ambiente de desenvolvimento Linux*. Abra o app **Terminal** e espere ele
instalar o Debian. No disco, deixe uns 20 GB para a VM.

**2. Instale o Docker na VM** (uma vez):

```bash
sudo apt update && sudo apt install -y docker.io curl
sudo usermod -aG docker $USER
# os containers não alcançam o DNS da VM (169.254.169.254): use um público
echo '{"dns": ["8.8.8.8", "1.1.1.1"]}' | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker
exit                                   # e abra o Terminal de novo
```

**3. Baixe e rode o jogo:**

```bash
curl -LO https://github.com/CabriniJr/open-labs/releases/download/sre-journey/sre-journey-linux-arm64
chmod +x sre-journey-linux-arm64
./sre-journey-linux-arm64 -memoria-max-mb 3000
```

**4. Abra `http://localhost:7777` no navegador do Android.** Na primeira vez,
o Terminal mostra uma notificação pedindo para liberar a porta 7777:
toque em *Aceitar*.

O que roda lá (testado em 2026-12-08):

- **Roda**: tutorial, Linux, Go, as certificações de Linux, o plantão
  relâmpago e o chefão da garagem: as fases de máquinas comuns. A primeira
  fase monta a imagem das máquinas, uns 4 minutos no ARM.
- **Não use ainda**: as fases de cluster (k3s), o prod vivo e o chefão da
  iFomi. O cluster pede 2 GB dentro de uma VM de 4 GB, o Android fica sem
  memória e mata a VM (ela pode não voltar sem recuperação).
- **Deixe o Terminal aberto** enquanto joga: se o Android fechar o app (ou o
  aparelho reiniciar sozinho quando fica ocioso), o jogo cai junto. O
  progresso fica salvo em `~/.sre-journey/`.

### No Windows, pelo WSL

O jogo roda no WSL2 numa máquina Intel/AMD (x86-64), e serve qualquer um dos
binários acima. Tem também um pacote pronto na mesma release, refeito a cada
push na `main`:
[`sre-journey-linux-amd64.tar.gz`](https://github.com/CabriniJr/open-labs/releases/download/sre-journey/sre-journey-linux-amd64.tar.gz).
Ele traz os dois binários e o `SHA256SUMS`. Para atualizar, baixe de novo e
extraia por cima.

```bash
curl -fLO https://github.com/CabriniJr/open-labs/releases/download/sre-journey/sre-journey-linux-amd64.tar.gz
tar xzf sre-journey-linux-amd64.tar.gz
sha256sum -c SHA256SUMS
./sre-journey-linux-amd64        # e abra http://127.0.0.1:7777 no navegador do Windows
```

- **Docker:** Docker Desktop com a integração WSL ligada para a sua distro, ou
  o Docker Engine instalado dentro do WSL. `docker ps` tem que responder sem `sudo`.
- **Janela própria:** `sre-journey-desktop-linux-amd64` abre pelo WSLg
  (Windows 11). Antes, rode `sudo apt install libwebkit2gtk-4.1-0`. Precisa de
  glibc 2.34+, ou seja, Ubuntu 22.04 ou mais novo.
- **Ato 3 (DNS no cluster):** depende do módulo `br_netfilter`, que o kernel
  do WSL nem sempre traz. Se o DNS falhar, rode `sudo modprobe br_netfilter`.

## Rodar a partir do código

Requisitos: **Linux**, Docker, Go 1.24+ e Node 22+. Para a janela nativa,
também `libwebkit2gtk-4.1-dev` e `libgtk-3-dev` (no Ubuntu/Debian:
`sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev`; no Fedora:
`sudo dnf install webkit2gtk4.1-devel gtk3-devel`).

No Fedora, Arch e outras distros que não carregam o módulo `br_netfilter`, o DNS
de dentro do cluster (Ato 3) falha com "Temporary failure in name resolution". A
engine carrega o módulo sozinha antes de subir o k3s (uma máquina privilegiada
de vida curta roda `modprobe br_netfilter`, ver `engine/kernel.go`). Se isso não
der certo, rode `sudo modprobe br_netfilter`.

```bash
cd sre-journey
make play         # imagem das máquinas + UI + engine, numa janela própria
```

O jogo roda no seu PC, numa **janela nativa** (WebKitGTK), sem navegador: sem
barra de endereço e sem abas. Fechar a janela desliga o jogo e remove as
máquinas. A engine continua escutando só em `127.0.0.1`, porque os terminais e
o 3D falam com ela por WebSocket.

Sem as bibliotecas da janela, `make run` gera um binário estático (sem CGO) e
o jogo abre em http://127.0.0.1:7777 no navegador que você já tem.

`Ctrl+C` na engine desliga e remove as máquinas do jogo; `make clean` remove o
que tiver sobrado (só o que tem o label `sre-journey`). O progresso (estrelas)
fica em `~/.sre-journey/progresso.json`.

Papel de parede: o padrão é um desenho nosso (`web/src/desktop/colina.svg`).
Para usar uma imagem sua, aponte para o arquivo; ele é servido só para a sua UI
e nunca entra no repositório:

```bash
make run ARGS="-papel-de-parede ~/Imagens/meu-fundo.jpg"
```

## Cabe em 16 GB

Uma fase por vez; cada máquina tem limite de RAM (`memoria_mb` na fase, sem
swap) e CPU, e a engine recusa fases acima do teto (`-memoria-max-mb`, padrão
6144). O uso real de cada nó aparece no rack e o total na bandeja (🧠). As
fases do Ato 0 usam 256 MB por nó; o orçamento por ato está em
[`docs/jogo/design.md`](../docs/jogo/design.md) (seção 5.1).

## Prévia

Vídeo: [`docs/jogo/demo/sre-journey-demo.mp4`](../docs/jogo/demo/sre-journey-demo.mp4)
· O Marcão de perto (tiques, explicação com as mãos, item achado, bronca):
[`docs/jogo/demo/marcao-demo.mp4`](../docs/jogo/demo/marcao-demo.mp4)

**Tycoon: viver de plataforma.** Você começa liso (R$ 250, desempregado). Cada
fase é uma entrega paga por qualidade (estrelas) e prazo (dias de jogo de 8
horas de trabalho; cada comando que você digita gasta horas: `kubectl get`
5 min, `curl` 15 min, `docker build` e `kubectl apply` 1h); entrevistas com perguntas do que as fases ensinam dão cargo e
salário; e o que você entrega vai para "prod" na **Nuvenzinha**, um negócio
simulado com demanda, pico, eventos, máquinas spot, reserva e fatura — FinOps
na prática. Estourou o cheque especial: bad ending, motorista de aplicativo.
Empregado, a cada 30 dias tem avaliação (SLOs de prod, prazo, MTTR dos
incidentes): duas advertências e é rua. Sobe pelo **PDI com o Marcão** (seguro)
ou por **entrevista em outro lugar** (paga mais, mas se reprovar ele pode ver
o seu "open to work"). Prod quebra sozinho, e sem **observabilidade** você só
sabe quando o cliente reclama. No Sênior, a carreira bifurca: **gestão** (bots
plantonistas) ou **especialista** (a empresa paga a fatura, você só pega SEV1).
Detalhes em [`docs/jogo/tycoon.md`](../docs/jogo/tycoon.md)
([vídeo do tycoon](../docs/jogo/demo/tycoon.mp4),
[vídeo da carreira](../docs/jogo/demo/carreira.mp4)).

**Dimensões do viewport**: o seu kubectl leva o viewport do datacenter para
dentro do cluster e do namespace — `kubectl config use-context sj` mergulha na
máquina do k3s; `set-context --namespace=loja` entra na árvore do namespace,
estilo Argo CD, desenhada direto da API do Kubernetes
([vídeo](../docs/jogo/demo/viewport-dimensoes.mp4))

![Dimensão cluster](../docs/jogo/demo/dimensao-cluster.png)
![Dimensão namespace](../docs/jogo/demo/dimensao-namespace.png)

**Lente Planos** (fase "Sua primeira stack"): dentro do namespace, a stack em
três andares — Services em cima, Pods no meio, Nodes embaixo — com o tráfego
de verdade passando. Cada ficha é uma linha do log de acesso de um Pod, lida
pela API: o pedido sobe no Service de quem é chamado e desce no Pod que
atendeu; a resposta volta verde, amarela se lenta, vermelha se 5xx. Cada
Service mostra taxa, erro e tempo (RED). A lente destrava quando o primeiro
serviço sobe ([vídeo](../docs/jogo/demo/viewport-planos.mp4)).

![Planos com tráfego](../docs/jogo/demo/planos-trafego.png)
![Planos com o estoque fora](../docs/jogo/demo/planos-erro.png)

**Lentes do datacenter**: a mesma fase no Físico, na Rede, no Docker e no
Kubernetes, e a vista chapada (2D). Por cima, o HUD: status ao vivo,
telemetria, feed de eventos e o cartão da máquina sob o mouse
([vídeo da troca](../docs/jogo/demo/viewport-lentes.mp4))

![Lente Físico](../docs/jogo/demo/viewport-fisico.png)
![Lente Rede](../docs/jogo/demo/viewport-rede.png)
![Lente Docker com o HUD](../docs/jogo/demo/viewport-docker.png)
![Atalhos do viewport](../docs/jogo/demo/viewport-atalhos.png)
![Lente Kubernetes](../docs/jogo/demo/viewport-k8s.png)
![Vista 2D](../docs/jogo/demo/viewport-2d.png)

**Na janela nativa** (WebKitGTK, sem navegador)

![Janela nativa](../docs/jogo/demo/janela-nativa.png)

![Workspace: painel de tarefas, editor, 3D e terminais, com o Marcão zoando um sudo](../docs/jogo/demo/workspace.png)

**O Marcão**: as poses e as roupas (saem de `web/tools/sprites.py`)

![Sprites do Marcão](../docs/jogo/demo/marcao-sprites.png)

**A chegada no container**, quadro a quadro

![Entrada do Marcão](../docs/jogo/demo/marcao-entrada.png)

**As reações**: desconfiado com a cola, impaciente, irritado, puto

![Reações do Marcão](../docs/jogo/demo/marcao-reacoes.png)

**Animações novas**: empurrando os óculos, coçando a barba, celular,
espreguiçando, mão aberta, "presta atenção", contando nos dedos, punho
sacudindo, dedo na cara batendo o pé, e os itens (headset, gorro, coroa, boné)

![Animações do Marcão](../docs/jogo/demo/marcao-animacoes.png)

**Conquistas e coletáveis**

![Conquistas](../docs/jogo/demo/conquistas.png)

![Itens do Marcão: canecas e chapéus](../docs/jogo/demo/itens.png)

**A fase 2 em andamento**

![Fase 2](../docs/jogo/demo/workspace-fase2.png)

## A tela

- **Desktop** no estilo dos anos 2000 (homenagem com desenho próprio): ícones,
  menu iniciar, barra de tarefas e balões na bandeja para o que acontece nas
  máquinas ("🔌 Nova porta encontrada").
- **Níveis**: a campanha, com estrelas e fases trancadas.
- **Workspace**: um programa de janela clássica, com menus, barra de
  ferramentas, painel de tarefas azul (missão, objetivos com caixas de
  seleção, dicas, máquinas com barra de RAM) e barra de status. No meio, o
  editor à esquerda; à direita, o viewport 3D em cima (a única parte moderna,
  com brilho e partículas) e os terminais embaixo, em abas, junto da aba
  **Eventos** com tudo o que a engine observou. As divisórias e as janelas são
  redimensionáveis. Nas fases com mais de uma máquina, só a primeira começa
  com aba: as outras você alcança como no trabalho, com `ssh node-2` de dentro
  dela, e na primeira entrada a aba abre (o jogo lembra, por usuário).
- **Viewport com lentes** (barra no canto, teclas 1 a 4): o mesmo mundo em
  quatro níveis de abstração, e trocar de lente leva a mesma peça de uma forma à
  outra. **Físico**, no padrão de datacenter: servidores empilhados no rack
  (seis por rack), LED por processo e RJ45 por porta em LISTEN na frente,
  switch top-of-rack (a bridge) no topo, cabos pela lateral e, entre racks,
  pela bandeja. **Rede**: a altura é a camada (L2 a bridge, L3 um card por
  IP, L4 as portas com o processo dono, tirado do `ss -p`). **Docker**: o que
  cada servidor é de verdade aqui — um container (caixa de vidro) na laje do
  Docker Engine da sua máquina, com os processos dentro, as portas no teto e a
  `sj-net` na frente; a etiqueta traz container, imagem, IP, CPU e RAM.
  **Kubernetes**: a
  vista do `kubectl` — cada máquina é um Node, cada programa (menos o shell)
  um Pod em cima dele, a porta vira `containerPort`, embaixo a rede dos Pods
  e, tracejado, o lugar do control plane que você monta no Ato 3. No canto
  direito: **2D** (tecla V, câmera ortográfica de frente) e **Pixel** (tecla
  P, desenha em 1/3 da resolução e amplia sem suavizar: mais leve, não mais
  pesado). **HUD** (tecla H): moldura, status ao vivo, telemetria, feed de
  eventos e o cartão da máquina sob o mouse; duplo clique chega perto, Tab
  anda pelas máquinas, Esc volta, `?` mostra os atalhos. Cada fase escolhe a lente com que abre (`viewport:` no YAML). Plano completo em
  [`docs/jogo/viewport.md`](../docs/jogo/viewport.md).
- **Navegador**: abre as páginas e UIs que rodam nas máquinas.
- **O Marcão**, o colega sênior do canto da tela: um barbudo em pixel art
  (personagem original), animado quadro a quadro. Não é IA. Fala o roteiro da
  fase (`mentor:` no YAML) e reage ao que acontece de verdade: porta aberta,
  conexão recusada, objetivo concluído e cada comando que você digita (a
  engine transforma o `.bash_history` em eventos `cmd`). É irônico de
  propósito e zoa o que você fez: `sudo` sendo root, typo, `vim`,
  `chmod 777`, o quinto `ls`, a terceira recusa na mesma porta, dica pedida.
  São dois humores: **zoeiro** (o padrão, com palavrão) e **família** (a mesma
  ironia sem palavrão). As falas ficam em `web/src/buddy/zoeira.ts`. O balão
  cresce enquanto ele digita; clique nele para o menu, arraste para mudar de
  lugar ou mande ficar quieto. Tem voz robótica opcional.
- **O Marcão vivo**:
  - *À toa*, ele tem tiques a cada 5 a 11 s, sem repetir: olha para os lados,
    empurra os óculos, coça a barba, olha o celular (que vibra), espreguiça,
    toma um gole de café, confere o relógio. Os olhos seguem o seu mouse.
  - *Explicando*, a boca acompanha o texto do balão letra por letra (vogal
    abre, "m/b/p" aperta, espaço fecha) e as mãos gesticulam: palma aberta,
    indicador para cima, contando um, dois, três nos dedos.
  - *Bronca*: irritado, ele fala sacudindo o punho; puto, aponta o dedo na
    sua cara e bate o pé, levantando poeira.
  - Cutucar três vezes dá susto; cinco, ele perde a paciência. Ficar com o
    mouse parado em cima dele também rende comentário.
- **Reações do Marcão**:
  - *Chegada*: um container de carga cai do céu, quica, solta poeira, abre as
    portas e ele sobe lá de dentro acenando. Para ir embora, ele volta para o
    container e é "escalado para zero" para cima.
  - *Irritação* (medidor no balão): erro, comando repetido, dica e fluxo
    parado fazem a paciência cair; objetivo concluído acalma. São quatro
    níveis: tranquilo, impaciente (olha o relógio, cruza os braços, bate o pé),
    irritado (rosto vermelho e veia na testa) e puto (fumaça na cabeça,
    tremendo). No máximo, mais um erro e ele larga tudo para tomar café; volta
    sozinho 20 s depois, cansado.
  - *Desconfiança*: vários comandos no mesmo segundo ("colou do ChatGPT?"),
    objetivos em sequência rápida sem nenhum erro, ou a fase inteira perfeita
    em um terço do tempo. Ele pega a lupa, insinua que você está roubando e,
    no fim, absolve de má vontade.
  - *Tédio e afins*: boceja e toma café quando ninguém faz nada, cochila
    depois de 5 min e grita quando é arrastado.
- **Conquistas e coletáveis** (ícone 🏆): medalhas de bronze, prata e ouro, e
  as secretas, que só aparecem depois da besteira. As roupas do Marcão são os
  coletáveis: moletom do crachá (padrão), preto de plantão (jogar de
  madrugada), **Jaqueta Dourada** (três estrelas no ato inteiro) e **traje de
  astronauta** (o primeiro cluster Kubernetes, no Ato 3). Além das roupas, há
  **itens**: canecas e o que vai na cabeça (headset do war room, gorro do
  datacenter, boné, coroa de papel). Uns saem de conquistas; outros estão
  **escondidos em arquivos** nas máquinas das fases (o editor esconde os
  ocultos, como o Explorer da época). Quem acha com `ls -a` e lê com `cat`
  leva: a engine confere no histórico de verdade. Tudo fica guardado em
  `~/.sre-journey/conquistas.json`. Os sprites saem de `web/tools/sprites.py`
  (`python3 tools/sprites.py`; com `--png` gera uma folha de prévia).
- **Camada de jogo**: as três estrelas da fase acendem ao vivo no painel de
  tarefas (com o cronômetro da estrela de tempo), e as estrelas somadas viram
  um cargo na **carreira**: Estagiário, Júnior I, II, III, Pleno, Sênior, Staff.
- **Foguinho**: comandos certos em sequência fazem o pé do terminal pegar
  fogo, em pixel art (faísca com 3, foguinho com 5, fogo com 10 e fogo azul com
  20; os dois últimos viram conquista). O certo é o **código de saída de
  verdade**: a engine instala na máquina um gancho que grava o `$?` de cada
  comando ao lado do histórico (`/var/lib/sj/saidas`). Um erro apaga o fogo com
  fumaça. Comando trivial (`ls`, `cd`, `clear`) não conta, e Ctrl+C não pune.
  Objetivo cumprido vale 3. O recorde fica guardado.
- **Certificados em pixel art**: cada certificação tem o seu diploma desenhado
  em canvas, com moldura na cor do emissor, selo com a sigla e a assinatura do
  Marcão. Dá para baixar o PNG ampliado. Trancado, aparece a silhueta cinza.
- **Loja do seu canto** (na 🏢 Empresa): a grana do tycoon compra itens
  (pato de borracha, cacto, lâmpada de lava, gato, servidor 1U de leilão…), e
  o botão **Decorar** põe cada um onde você quiser no seu canto: a bancada da
  garagem no começo, a salinha "SEU CANTO" no escritório depois. Os
  certificados obtidos viram quadrinho para pendurar. O catálogo e os preços
  ficam em `engine/loja.yaml`; os desenhos, em `web/src/apps/empresa/decor.ts`.
- **A empresa reage**: moedas sobem quando entra dinheiro, fumaça quando sai,
  confete na promoção e no certificado, brilho no item novo e na peça que entra
  em prod. A luz muda com a hora do expediente (manhã fria, sol laranja no fim
  da tarde). As etiquetas usam uma fonte pixel 3×5 própria, nítida em qualquer
  escala.
- **Progresso** (ícone 📈): o painel da carreira. Mostra o capítulo e o
  cargo, a barra de XP do capítulo, os capítulos já abertos e os trancados, o
  domínio de cada habilidade em bolinhas (nova, vista, praticada, dominada) e
  um botão com o **próximo passo**: revisão vencendo, chefão, promoção ou a
  próxima fase. Embaixo ficam certificações, conquistas, coleção e o foguinho.
- **Plantão relâmpago** (ícone 🚨, com o número de revisões vencidas no selo).
  Uma mini barra de XP fica ao lado do relógio, e cada ganho sobe na tela como
  "+N XP".

## Carreira e plantão relâmpago

A carreira anda por **XP**, que nunca desce. Cada capítulo é um cargo e uma
escala de problema: Garagem (desempregado, uma máquina) → iFomi (estagiário)
→ Roxinho Bank → Mercado Livrinho → IBN → Você é o Marcão. Fase nova paga
100 XP, mais 25 por estrela; refazer paga só a diferença. Primeira vez numa
habilidade dá +20, certificação +300. As estrelas medem só a qualidade da
fase. A promoção para um capítulo novo pede o XP do cargo e o **chefão** do
capítulo atual: uma fase escrita à mão, sem aula, com vários problemas
escondidos um atrás do outro. Hoje existem os chefões da garagem e da iFomi.

Cada fase é etiquetada com as **habilidades** que ensina e que pratica (30 ao
todo, em `engine/habilidades.yaml`). O domínio de cada uma segue a revisão
espaçada de Leitner: ela volta para revisão em 1, 3, 7 e 21 dias reais. Na
quarta revisão certa fica dominada; errar volta uma caixa. Quando uma revisão
atrasa mais de 2 dias, o Marcão chama no Tims.

O **🚨 Plantão** é a revisão em forma de incidente de 3 minutos. Ele sorteia
um dos modelos de `engine/plantoes/`, escolhendo primeiro a habilidade mais
atrasada, e sorteia também os parâmetros (porta, nome do processo, IP), então
cada plantão é diferente. Paga 30 XP, +10 sem dica, +10 no tempo, e só os 5
primeiros do dia pagam (o domínio conta sempre). Funciona no PC e no celular;
no celular ficam de fora os modelos que dependem de algo que o proot não tem.
Os modelos são testados com 20 sementes cada, e no Docker cada um sobe
quebrado e é consertado pela solução
(`SJ_DOCKER=1 go test -run TestPlantoesComDocker`).

## O que é real

| na tela | o que roda de fato |
|---|---|
| cada máquina (node-1, node-2…) | um container `sre-journey/node` (Ubuntu 24.04) com limite de RAM/CPU, numa rede bridge `sj-net` (10.77.0.0/24) |
| aba de terminal | `docker exec` de um `bash` com TTY, ligado por WebSocket ao xterm.js |
| `ssh node-2` | um `sshd` de verdade na máquina de destino, com a chave do root distribuída pela engine; a sessão `sshd: root@pts/N` vista por `ps` abre a aba (`engine/ssh.go`) |
| editor | lê e grava arquivos **dentro** do container (API de arquivos do Docker); nada do seu disco é montado |
| LED no rack | um processo visto por `ps` dentro da máquina |
| anel na lateral do rack | uma porta em `LISTEN` vista por `ss -ltn` |
| partícula no cabo | um aperto de mão TCP visto por `tcpdump` dentro do nó (SYN → SYN-ACK = verde, RST = vermelho) |
| navegador | um iframe que passa pelo proxy da engine: `http://node-1:8080` → `http://node-1-8080.localhost:7777` → `10.77.0.11:8080` |
| documentação no navegador | só os sites https que os Livros citam, buscados pela engine em `docs.localhost:7777` (outra origem, CSP `sandbox` e sem scripts), para fixar a doc ao lado do terminal |
| 🧪 sandbox | um container `sj-sandbox` fora da rede das fases, com internet, e o `/root` num volume por usuário (`sj-sandbox-<usuário>`); "zerar" apaga o volume |
| editor | CodeMirror com Go colorido e o `gopls` (dentro da imagem 0.2) ligado por WebSocket: erro sublinhado, completar e documentação ao passar o mouse; segue o tema do jogo |
| tema claro, escuro e OLED | escolhido no menu iniciar, no botão da bandeja ou em Exibir; guardado no navegador (`web/src/tema.ts`). A moldura é ajustada à mão (`web/src/tema.css`); o resto dos apps tem a versão escura gerada no build a partir das próprias cores, com a luminosidade invertida e o tom mantido (`web/tools/tema-escuro.ts`). No OLED o fundo é preto puro, inclusive o viewport 3D |
| objetivo concluído | o juiz confere o estado real: histórico do bash, arquivo, porta, uma requisição HTTP repetida pelo próprio juiz, página aberta no navegador |

## Arquitetura

```
sre-journey/
├── engine/          # binário Go: Docker API, terminais, sondas, juiz, proxy, UI embutida
│   ├── docker.go    #   cliente mínimo da Engine API (socket unix, sem SDK)
│   ├── world.go     #   sondas: ps, ss e tcpdump → estado do mundo e eventos
│   ├── game.go      #   fases (YAML), subida das máquinas, juiz, estrelas
│   ├── server.go    #   WebSockets (mundo, terminal), arquivos, proxy do navegador
│   └── niveis/      #   as fases
├── web/             # UI: React + three.js + xterm.js + CodeMirror (Vite)
│   └── src/
│       ├── desktop/ #   o desktop, janelas, menu iniciar, bandeja e balões
│       └── apps/    #   Workspace (editor | mapa 3D / terminais), Navegador, Níveis
└── engine/maquina/  # a imagem das máquinas (embutida: a engine constrói se faltar)
```

A UI nunca inventa estado. Ela recebe da engine um retrato do mundo (nós,
processos, portas, objetivos) e eventos (conexões, portas que abrem, processos
que nascem) e desenha a partir deles. O mapa 3D renderiza sob demanda (só
quando algo muda) e o Workspace é carregado só quando abre: o desktop inicial
pesa ~75 KB (gzip).

## Escrever uma fase

Uma fase é um YAML em `engine/niveis/`:

```yaml
id: linux-02-primeiro-servico
ato: 0
ato_titulo: Linux
ordem: 2
titulo: O primeiro serviço
briefing: >
  ...
nos:
  - { nome: node-1, ip: 10.77.0.11 }
  - { nome: node-2, ip: 10.77.0.12 }
arquivos:                 # sementes dentro das máquinas (relativo a /root)
  node-1:
    site/LEIA-ME.md: "..."
objetivos:
  - id: listen
    texto: Deixe um servidor HTTP ouvindo na porta 8080 do node-1
    check: { tipo: porta, no: node-1, porta: 8080 }
dicas: ['...']
tempo_max: 600            # ⭐ por terminar dentro do tempo
viewport: rede            # lente com que a fase abre: fisico (padrão), rede, docker ou k8s
conclusao: '...'
desbloqueia: '...'
mentor:                   # o que o Marcão diz (tudo opcional)
  intro: ['...', '...']   # ao começar a fase, uma fala por balão
  objetivos:              # ao concluir cada objetivo (pelo id)
    listen: 'O anel verde acendeu: tem processo ouvindo na 8080.'
  eventos:                # na primeira vez que acontece; {no} {porta} {de}
    recusada: '{de} bateu na :{porta} do {no} e ninguém atendeu.'
  perguntas:              # o menu "Tenho uma pergunta…"
    - pergunta: 'Refused ou timeout?'
      resposta: ['...', '...']
```

**Cluster Kubernetes de verdade.** Uma máquina com `tipo: k3s` vira um nó k3s
(control plane + kubelet num container, ~400 MB). A engine importa as imagens
sem internet, entrega `kubectl` e um kubeconfig às outras máquinas (com o
contexto `sj` pronto mas não escolhido) e observa a API a cada segundo. Dois
checks novos:

```yaml
nos:
  - { nome: estacao, ip: 10.77.0.11 }
  - { nome: cluster-1, ip: 10.77.0.20, tipo: k3s, memoria_mb: 1024, cpus: 2 }
objetivos:
  - id: contexto            # para onde o kubectl do jogador aponta
    check: { tipo: contexto, contexto: sj, namespace: loja }
  - id: escala              # um objeto da API: prontas (replicas) ou pedidas (desejadas)
    check: { tipo: kube, recurso: deployment/web, namespace: loja, desejadas: 3 }
  - id: quebra              # tráfego visto nos logs de acesso: de um Deployment para outro
    check: { tipo: trafego, namespace: loja, de: cliente, para: loja, erro: true }
  - id: conserta            # depois: só conta o que aconteceu depois daquele objetivo
    check: { tipo: trafego, namespace: loja, de: api, para: estoque, depois: quebra }
lentes: { arvore: '', planos: estoque }   # lente do namespace → objetivo que destrava
entrega: { valor: 2600, prazo_dias: 40 }  # o que a fase paga (padrão: pelo ato e pelo tempo_max)
produto: { nome: Loja da cooperativa, demanda: 9, crescimento: 0.05, receita_mil: 0.08, mercado: 80 }  # vai para prod
```

O tráfego sai do log de acesso no formato comum (`IP - - [data] "GET / HTTP/1.1"
200 -`, o do `http.server` do Python e do nginx), com o tempo opcional no fim
(` 12ms`). A origem é o Pod dono do IP. O k3s sobe com
`restrict_oom_score_adj` no containerd, para os Pods rodarem também em VMs e
containers aninhados que não deixam baixar o `oom_score_adj`.

Coletáveis escondidos (o item com cada id fica em `web/src/game/medals.ts`):

```yaml
coletaveis:
  - id: headset             # vira a conquista "item-headset"
    no: node-2
    caminho: /srv/.war-room/headset.txt
    conteudo: |
      HEADSET DO WAR ROOM ...
```

A engine semeia o arquivo e, quando um comando do histórico daquele nó o lê
(`cat`, `less`, `head`, `tail`, `vim`…), grava o item e manda o evento
`coletavel`. Só os ids vão para a UI; o caminho fica no servidor.

O mentor explica o que a pessoa acabou de ver, ligando o comando ao que
aparece no 3D. Ele não resolve a fase: a solução fica nas `dicas`, que custam
estrela.

Tipos de checagem: `historico` (regex no histórico do bash), `arquivo` (regex
no conteúdo), `porta` (LISTEN), `http` (o juiz repete a requisição de verdade,
depois que o jogador a fez) e `navegador` (a página foi aberta no navegador do
jogo). Estrelas: ★ concluir · ★ sem dicas · ★ dentro do `tempo_max`.

Para testar fases sem jogar as anteriores:
`./bin/sre-journey -tudo-liberado -niveis engine/niveis`.

## Segurança

- A engine escuta só em `127.0.0.1` por padrão.
- WebSockets só aceitam a origem da própria UI: uma página qualquer da internet
  não consegue abrir um terminal nas suas máquinas.
- As máquinas não são privilegiadas e nada do seu disco é montado nelas.
- O navegador do jogo só alcança as máquinas da fase atual.

## Próximos passos

- Fase 3 (systemd) e o Ato 1 (rede: bridge, rotas, iptables, NAT).
- Máquinas privilegiadas por ato (do Ato 2 em diante: namespaces, containerd e
  kubelet de verdade dentro dos nós).
- Imagem por ato com os binários do Kubernetes em versão fixa, para subir
  rápido e offline.
- Medidor de mudança manual e o arco de release (design, seção 4).
