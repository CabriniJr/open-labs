# SRE Journey no Android: o cluster em proot

Data: 2026-12-08 · Status: rascunho para revisão

## Por quê

O jogo no Android (o APK, modo proot) hoje só tem o Ato 0 e a LEP-1: as fases
de cluster precisam de Docker e do k3s, que não rodam no app (sem namespaces,
cgroups nem iptables; o seccomp do Android bloqueia `unshare`). A VM do
Terminal Linux roda Docker, mas não aguenta o k3s: com 2 GB de cluster numa VM
de 4 GB o Android mata a VM (visto em 2026-12-08).

Decisão do usuário: **um port do jogo para o Android em modo proot**, só no
Android (no PC o Docker continua sendo a verdade). Perder um pouco de pureza é
aceito: o foco não é só rodar em nós diferentes, é o jogador aprender
Kubernetes com `kubectl` de verdade no tablet.

## A prova (2026-12-08, Tab S10 FE, via adb)

- `k3s server --cluster-init --disable-agent --disable=traefik,servicelb,metrics-server,local-storage`
  sobe dentro do proot do APK (~410 MB). Pegadinhas: `/proc/net` escondido
  (passar `--node-ip`), kine quebra no `chmod` do unix socket (usar o etcd
  embutido), `--node-ip 127.0.0.1` duplica a porta 2380 do etcd.
- Um kubelet de prova (script) registrou o nó `sj-node-1` (Ready, runtime
  `proot://5.1`) e rodou Pods como processos no `chroot` da imagem (o proot
  emula `chroot`). Deployment → ReplicaSet → Pods `Running`, autocura e
  `scale` funcionaram com o busybox arm64.
- Imagem OCI extraída dentro do proot com `--link2symlink` (o Android proíbe
  hard link).

## O que é real e o que é simulado

| real (o Kubernetes de verdade) | simulado pelo nosso kubelet |
|---|---|
| API, etcd, scheduler, controllers (k3s) | isolamento de rede: todos os Pods no mesmo kernel e IP |
| `kubectl` inteiro, YAML, Deployment, RS, Service, ConfigMap, Secret, eventos | Service por proxy do kubelet, não iptables |
| o processo do Pod roda o binário da imagem de verdade | limite de memória: medido no RSS e morto com 137/OOMKilled |
| logs, status, restarts, CrashLoopBackOff, ErrImagePull | probes executadas pelo kubelet |

O juiz não muda: ele lê a API do cluster (`checarKube`, `checarAPI`) igual ao PC.

## Componentes

### 1. O cluster no proot (`cluster_proot.go`)
O nó `tipo: k3s` da fase vira, no modo proot, o `k3s server` (binário arm64
no APK) rodando dentro do Ubuntu do jogo, com as flags da prova. O
kubeconfig do admin sai igual ao de hoje (`kube.go`), então o resto da engine
(viewport, juiz, kubectl do jogador) funciona sem saber que é proot.
Endereço do nó: estável e offline. Primeira tentativa:
`--node-ip 127.0.0.1` + `--etcd-arg=listen-peer-urls=https://127.0.0.1:2380`
(tira a porta duplicada); se não der, um IP de loopback alternativo.

### 2. O kubelet (`kubelet_proot.go`), sobre o virtual-kubelet
Usar a biblioteca **virtual-kubelet** (Go, Apache-2.0): ela já registra o
nó, mantém o Lease, sincroniza Pods e serve a API do kubelet (`:10250`) que o
`kubectl logs`, `exec` e `port-forward` usam. Nós escrevemos o **provider
proot**: criar, atualizar, apagar e listar Pods, e os streams de log, exec e
port-forward.
- Pod = processo `chroot /var/lib/sj/imagens/<imagem> <entrypoint+cmd>` dentro
  do proot, com o env do Pod (incluindo `valueFrom` de ConfigMap/Secret) e os
  volumes `configMap`/`secret`/`emptyDir` montados como pastas.
- Status de verdade: `Running`, `Completed`, `Error` com exit code,
  `CrashLoopBackOff` com o backoff do restartPolicy, `ErrImagePull` /
  `ImagePullBackOff` (imagem fora do cache), `CreateContainerConfigError`
  (ConfigMap/Secret faltando). São exatamente os erros que as fases 1.4, 1.5
  e 1.8 ensinam.
- Memória: o kubelet soma o RSS dos processos do Pod; passou do `limits` →
  mata com 137 e `OOMKilled` no `lastState`.
- Probes `exec`, `httpGet` e `tcpSocket` executadas pelo kubelet.

### 3. A rede virtual
O pedaço mais difícil. Todos os Pods dividem o 127.0.0.1, e o Android não
deixa ouvir em porta < 1024. Duas réplicas na porta 80 colidem.
Proposta: cada Pod roda no seu próprio proot (um tracer por Pod) com
**reescrita de `bind`/`connect`** no proot: o Pod acha que ouve na `:80` do
IP dele (10.42.0.N), e o proot reescreve para `127.0.0.1:<porta alocada>`.
`connect` para 10.42.0.N:80 (Pod) e 10.43.x.y:80 (Service, com o proxy do
kubelet balanceando) é reescrito do mesmo jeito. Nomes (`web.loja.svc`,
`web`) vão para o `/etc/hosts` da imagem. Pega binário estático (Prometheus,
Go) porque é no syscall, não em LD_PRELOAD.
Primeira tarefa do plano: provar a reescrita (extensão de porta do proot do
Termux, ou um patch nosso nele) antes de construir o resto.

**Resultado da prova (2026-12-08, Tab S10 FE):** porta < 1024 abre, tanto
para o usuário do adb quanto para o do app (uid 10459, via `run-as`), mesmo
com `ip_unprivileged_port_start=1024`; a fase 1.8 fica na etapa 1. O proot
do Termux tem `-p`, mas ele só soma 2000 às portas protegidas no `bind`
(80 → 2080) e não mexe no `connect`: não serve para a rede virtual.
Decisão: **PATCH**. A etapa 2 escreve a extensão de reescrita de
`bind`/`connect` no proot (ou acha outra saída), e começa por ela.

**Extensão port_map (2026-12-09):** `sre-journey/android/proot/port_map.c`,
aplicada sobre o fonte do proot do Termux (v5.1.107.104, o mesmo do .deb)
por `android/proot/build.sh` e compilada com o NDK pelo build do APK. O
fonte do Termux fica intocado. Ligada por `-p` com `PROOT_PORTAS=<arquivo>`:
`bind(P)` vira uma porta livre X e "P X" vai para o arquivo
(`PortasDoPod` lê); `connect` para loopback:P do mesmo Pod vai para X; o
`getsockname` devolve P (o `http.server` continua dizendo "port 80").
Testado no PC (`TestPodsNaMesmaPorta`, dois Pods na 80); falta medir no
tablet. Connect para o IP de outro Pod e Services ficam para a etapa 2.
No tablet (2026-12-09): 3 réplicas de `http.server 80` em Running juntas;
fases 1.1, 1.2 e 1.8 concluídas com 3 estrelas pela interface do PC
(`e2e/campanha.cjs 17 18` e `24 24` com `SJ_TELA=1317x823`).

### 4. O registry local
Um cache de imagens já extraídas, com o nome da imagem como chave:
- vem no APK: a imagem das máquinas (o próprio Ubuntu do jogo, apelido
  `sre-journey/node:0.1`) e busybox;
- o resto é baixado do Docker Hub na primeira vez (API do registry,
  manifesto arm64) e extraído com `--link2symlink`: nginx, prometheus,
  grafana. Precisa de internet uma vez; depois é offline;
- imagem que não está no cache e não baixa → `ErrImagePull`, igual ao PC.
Um `registry:2` local de verdade só entra se uma fase ensinar registry.

### 5. Memória
Orçamento num aparelho de 8 GB: k3s ~410 MB + Pods. O jogo mostra a RAM dos
Pods na barra de tarefas como já mostra a das máquinas, e o teto
`-memoria-max-mb` vale também para os Pods.


**Medido no Tab S10 FE (2026-12-09, fase 1.2 com 3 réplicas):** k3s
~440 MB RSS, engine com o kubelet ~60 MB, cada Pod ~17 MB de Python + ~3 MB
do proot dele.
## Escopo por etapa

1. **Cluster e Pods**: o k3s no APK, o provider com imagens do cache, logs e
   os status de erro. Fases 1.1, 1.2 e 1.8 (sem Service).
2. **Rede**: a reescrita de portas, Services, `port-forward`, probes. Fases
   1.3, 1.6 e 1.7.
3. **Configuração e limites**: ConfigMap/Secret (env e volume), OOMKilled.
   Fases 1.4 e 1.5; depois o Ato 2 (Prometheus raspando Pods, o alerta) e o
   chefão da iFomi.

Fora deste projeto: o prod vivo (Gitea, Argo CD), multi-nó de verdade e o
Terminal Linux do Android (a VM fica documentada como "fases sem cluster").

## Testes

- Unidade do provider no PC (Linux amd64, com o proot do sistema): Pod sobe,
  status, CrashLoop, ErrImagePull, OOM, apagar.
- No aparelho: o `e2e/celular.cjs` pelo adb ganha as fases de cluster da
  etapa em curso; a fase só entra no modo celular (`soNoCelular`) quando o
  e2e dela passa no tablet.
- Medir a RAM do k3s e dos Pods em cada etapa.

## Riscos

- A reescrita de portas no proot é a aposta do projeto: se não der, as
  fases de Service ficam fora e o resto continua valendo.
- O virtual-kubelet traz `client-go` e aumenta o binário do APK.
- O Android pode matar o app em segundo plano: o jogo precisa voltar com o
  cluster (o etcd fica nos dados do app).
