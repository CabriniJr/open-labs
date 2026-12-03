# Cluster Zero — documento de design (rascunho v0)

> Nome provisório. Um jogo de progressão em que você monta uma plataforma de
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
   (containers/VMs leves na sua máquina). Se funciona no jogo, funciona no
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
5. **Linux primeiro.** O começo é Linux puro (processos, rede, namespaces). O
   Kubernetes só aparece depois que você já montou um container na mão.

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
- **Mesa de trabalho**: o datacenter em vista isométrica (as máquinas, a rede, o
  que roda em cada uma) e, embaixo, **abas de terminal**, uma por computador,
  com um editor simples de arquivos/manifestos.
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

## 4. Arquitetura (local-first)

```
┌────────────── cliente (navegador / app) ─────────────────────┐
│ mapa de fases │ cena iso (WebGL/Canvas) │ objetivos e dicas   │
│ abas: terminal (xterm.js) · editor (CodeMirror) · métricas    │
└───────────────▲──────────────────────────────────────────────┘
                │ WebSocket: PTY dos terminais + stream do "mundo"
┌───────────────┴──── engine (binário Go, roda na sua máquina) ─┐
│ máquinas : containers privilegiados com systemd (Docker/Podman)│
│            → depois, microVMs (Firecracker) para o isolamento  │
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

## 5. Formato de uma fase

```yaml
id: linux-03-primeiro-servico
ato: 0
titulo: O primeiro serviço
briefing: >
  O node-1 vai servir a primeira página do time. Suba o servidor e prove,
  a partir do node-2, que ele responde.
maquinas:
  - { nome: node-1, imagem: cz/linux-base, ip: 10.0.0.11 }
  - { nome: node-2, imagem: cz/linux-base, ip: 10.0.0.12 }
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

## 6. Campanha (rascunho)

| ato | tema | fases (exemplos) | destrava |
|---|---|---|---|
| 0 | **Linux** | shell e arquivos · processos e sinais · primeiro serviço · systemd · logs com journalctl | unit files |
| 1 | **Rede** | IP e rotas · bridge entre máquinas · DNS · iptables (o portão) · NAT | o cabo programável |
| 2 | **Container na mão** | namespaces com `unshare` · cgroups · rootfs · `runc` · containerd e `crictl` | o runtime |
| 3 | **Control plane do zero** | PKI e certificados · etcd · kube-apiserver · scheduler · controller-manager | o cérebro |
| 4 | **Workers** | kubelet · CNI · kube-proxy · CoreDNS · o primeiro Pod agendado de verdade | o cluster |
| 5 | **Apps e microsserviços** | Deployment · Service · probes · Ingress · fila entre serviços · carga e HPA | o tráfego |
| 6 | **Plataforma** | Git local + Argo CD · drift e self-heal · Helm/Kustomize · canary | GitOps |
| 7 | **Observabilidade** | métricas RED · traces com OTel · SLO e error budget | o painel |
| 8 | **Operators em Go** | CRD · reconcile · status · finalizers · o seu operator sobe as fases seguintes | a automação |
| 9 | **Incidentes** | plantão: algo quebrou e você só tem telemetria · postmortem | — |

O fio da história é ficcional: você é a primeira pessoa de plataforma de uma
cooperativa de entregas que acabou de ganhar um datacenter vazio. Cada ato é um
pedido do negócio, e o datacenter enche à medida que você avança.

## 7. MVP

O objetivo é provar a parte difícil, a cadeia **estado real → cena viva → juiz**.

1. Engine em Go: sobe 2 máquinas (containers com systemd), transmite o PTY
   e uma sonda (`ss` + `/proc`) que vira o estado do mundo.
2. Cliente: cena iso com as 2 máquinas, abas de terminal e painel de
   objetivos.
3. Três fases do Ato 0: *primeiro serviço*, *processos e sinais*, *systemd*.

O protótipo visual (`docs/jogo/prototipo.html`) mostra a tela-alvo da fase
*primeiro serviço*, com um shell simulado. A engine real o substitui.

## 8. Riscos e perguntas em aberto

- **Containers privilegiados** para ter systemd/containerd dentro: aceitável na
  máquina do jogador, mas o isolamento de verdade pede microVM (Firecracker), só
  Linux. Mac/Windows ficam com a engine remota.
- **Como ver as partículas de rede de verdade**: logs do app (simples) →
  conntrack → eBPF (rico, mas complexo). Começar pelos logs.
- **Juiz determinístico**: checks de carga variam. Fazer tolerâncias e
  repetição.
- **Tamanho da imagem base** com todos os binários do Kubernetes: alguns
  centenas de MB. Baixar por ato.
- **Repositório**: nasce aqui em `docs/jogo/` como design, e o código vai para
  um repositório próprio quando a engine começar.
