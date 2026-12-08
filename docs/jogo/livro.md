# O Livro do SRE

Toda fase tem um capítulo. A ideia vem dos jogos de puzzle de engenharia, em que
um livrinho ensina o tema antes do nível e vai acumulando o que você aprendeu:
a fase nunca pede algo que o capítulo não mostrou.

## A Faculdade e o desafio

- **Jogar** (nos Níveis ou no Livro) abre a **Faculdade**: a aula da fase. À
  esquerda a página do capítulo, à direita o quadro **"📝 Anota no seu caderno"**
  (o caderno de papel, da vida real) com o que a página manda anotar. O Marcão
  explica cada página na videochamada e cobra se você passar sem marcar nada.
- **Sem relógio:** enquanto a aula está aberta, a engine para o tempo do jogo
  (`POST /api/faculdade`), inclusive o da produção. Estudar não tem limite.
- A última página, **O desafio**, mostra o briefing e os objetivos.
  **Começar o desafio** sobe as máquinas, e o relógio das estrelas começa ali.
- **Durante o desafio o Livro fica trancado:** o app mostra "Livro fechado" e o
  botão da barra vira "Livro 🔒". A consulta é o caderno de papel. Terminada a
  fase, o Livro abre de novo, com os capítulos de todas as fases destrancadas.

### Faculdade no tutorial, PDI depois

No tutorial a aula é a **Faculdade**. Contratado, ela vira o **PDI**: um 1:1
com o Marcão, agora seu gerente, antes de cada desafio. A metodologia é a
mesma (páginas, caderno de papel, sem relógio, a demonstração na call); muda
a moldura: título e ícone da janela (📈 PDI), capa azul-marinho de agenda
corporativa, a abertura dele ("1:1 de PDI. Fecha a porta…") e o pedido do
trabalho na página do desafio. As estrelas dos desafios contam para a
promoção pelo PDI.

### O livro aberto e a demonstração

A Faculdade se desenha como um livro aberto: capa de couro, lombada no meio,
a página do capítulo à esquerda e o caderno à direita. Trocar de página vira a
folha em 3D (para frente ou para trás).

Página com snippets ganha **▶ Ver o Marcão fazer**: abre uma call (estilo
Teams) em que ele compartilha a tela. Ela demora um pouco a conectar e então
mostra o notebook dele, com um terminal (abas por máquina) e um viewport
simples. O mouse dele vai até o terminal, ele digita cada comando da página, a
saída de verdade aparece e o viewport reage: tabela do kubectl ou `ps` vira
cartões, servidor de pé acende a porta na máquina, `curl` manda um pacote
(vermelho se recusado), `>`/`touch` cria arquivo. A legenda é a fala dele (a
`nota` do snippet), e aparece junto com a saída, não antes.

**Toda página tem demonstração.** Além dos snippets (que o jogador cola),
uma página pode ter `demo:`: a **tela do Marcão**, o notebook dele ligado ao
cluster da firma (contextos `firma-prod`/`firma-teste`). É onde a aula mostra
o conceito no lugar em que ele importa antes do jogador chegar lá (no Ato 0,
o Pod e o cluster; no Ato 1, o cluster de produção). No Livro aparece como
"🎥 Na tela do Marcão", sem botão de colar. Comando com `kubectl` leva a API
do cluster para o mini viewport: o pedido sai da máquina, chega na API, e a
resposta vira cartões. A última página de cada capítulo é **Na nuvem** (Ato
0) ou **Em produção** (Ato 1 em diante), sempre com uma `demo`.

**Método, não só conceito.** Algumas páginas ensinam a achar a resposta
sozinho: `go doc net/http.ListenAndServe` antes de escrever o servidor (0.9,
que tem objetivo para isso) e `kubectl explain` em vez de decorar YAML (1.3).
Os projetos seguem com o método de trazer uma ferramenta open source (achar a
imagem oficial no registry, ler a doc dela, rodar local).

No PDI, a primeira fala sai do pedido: "Chegou pedido de X, e pra ele você
precisa de Y". `TestFaseAlinhadaComASkill` cobra tudo isso em toda fase. O roteiro sai de `web/src/apps/demo/roteiro.ts` (puro,
testado): é o mesmo caminho que os testes jogam, encenado. A câmera do Marcão
na área de trabalho acompanha (digitando, apontando, joinha no fim).

## Página

- Texto curto em parágrafos e listas, com `**negrito**` e `` `código` ``.
- **Snippets:** cada um tem o comando, uma saída de exemplo e uma nota com o que
  olhar nela. O botão **▶ terminal** cola o comando no terminal da máquina certa
  (troca de aba se precisar) **sem apertar Enter**: você lê e roda.
- **Última página, "Agora é com você":** o briefing e os objetivos da fase, com o
  botão para começar.

## Onde mora

| peça | arquivo |
|---|---|
| conteúdo | `manual:` no YAML de cada fase (`engine/niveis/*.yaml`) |
| tipos e validação | `Pagina` e `Snippet` em `engine/game.go`; `TestTodaFaseTemCapitulo` exige capítulo com ≥ 2 páginas e snippet apontando para máquina que a fase tem |
| a janela | `web/src/apps/Livro.tsx`; a aula em `web/src/apps/Faculdade.tsx`; a demonstração em `web/src/apps/demo/` |
| colar no terminal | evento `sj-digitar` (`Livro.tsx` → `Terminals.tsx`) |

## Escrevendo um capítulo

1. Primeiro o conceito, depois o porquê (onde isso aparece em produção), depois o comando.
2. A saída de exemplo é a de verdade (rode na imagem do jogo antes).
3. A nota diz **o que olhar** na saída, não repete o comando.
4. Se a fase pede um código, o capítulo explica cada peça dele, inclusive os erros
   que o esqueleto vai dar (ex.: o `"fmt" imported and not used` da fase 5).

## A campanha: um conceito por fase

Cada fase ensina **um** conceito, e a seguinte usa o que a anterior ensinou.
Nenhuma pede o que o Livro ainda não explicou.

**Tutorial e desafios.** Seis fases formam o tutorial (campo `tutorial: 1..6`
no YAML, coluna T abaixo): o básico de Linux e o básico de entregar em Pods,
em ordem. Ele termina na **entrevista de Estagiário** (que a engine só abre com
o tutorial feito); as contas fixas do tycoon chegam junto. Contratado, o resto
vira **desafio do trabalho**: cada um tem um `pedido` (quem pede e por quê, na
voz de quem pede), aparece nos Níveis como um pedido a aceitar e abre em ordem
de ato. Os ids nunca mudam (são a chave do save).

**Projetos.** Depois do tutorial a linha de aprendizado continua, só que em
**projetos com cases reais** (`engine/projetos.yaml`): cada um tem área, case
e o cargo que o abre. Todo desafio aponta para um (`projeto:`), e dentro dele
as fases abrem em ordem; projetos diferentes andam em paralelo. A aula de
cada desafio é o PDI com o Marcão. Na promoção ele apresenta o projeto que
abriu.

| projeto | área | cargo | estado |
|---|---|---|---|
| Plantão da cooperativa | operação | Estagiário | 8 fases (Linux 0.3–0.12) |
| A loja vai pro cluster | plataforma | Estagiário | 6 fases (Kubernetes 1.2, 1.4–1.8) |
| Enxergar a iFomi (empresa iFomi) | observabilidade | Júnior I | 2 fases (iFomi 2.1 POC em par, 2.2 alerta) |
| Plantão no prod da Nuvenzinha | SRE | Júnior II | 3 fases no prod vivo (3.1 logs com grep, 3.2 GitOps e drift, ambas em par; 3.3 o caso Black Friday) |
| O deploy de sexta | engenharia de release | Júnior I | roteiro: Git, semver, CI, imagem imutável, rollout/rollback, canary |
| O cofre | segurança | Júnior II | roteiro: subir um Vault, unseal, KV, políticas, token curto, injeção no Pod, rotação |
| Do zero ao deploy em 10 minutos | DevEx | Júnior III | roteiro: template, dev em um comando, golden path, catálogo, métricas de entrega |
| Git manda no cluster | plataforma | Pleno I | roteiro: cluster próprio, Argo CD, drift, ambientes |
| Enxergar prod | observabilidade | Pleno II | roteiro: RED, logs, traces, SLO e burn rate |
| Um operador nosso | SRE | Sênior | roteiro: CRD, reconcile, status, plantão e postmortem |

Projeto sem fase aparece nos Níveis com o roteiro (`em_breve`).

| # | T | fase | conceito | a prática |
|---|---|---|---|---|
| 0.1 | 1 | Olá, máquina | prompt, comando, `--help` | `hostname`, `whoami`, `pwd` |
| 0.2 | 2 | Arquivos e pastas | a árvore, caminho absoluto e relativo, ocultos | `ls -a`, `cat /etc/os-release`, `mkdir`, editor + `cat` |
| 0.3 |  | Texto e pipes | tudo é texto, filtrar sem se enganar, pipe | `wc -l`, `grep '" 500 '`, `cut \| sort \| uniq -c \| sort -rn`, `>` |
| 0.4 |  | Usuários e permissões | uid, root, `rwx`, menor privilégio | `id`, `useradd`, `chmod +x`, `chmod 600`, `su deploy -c` |
| 0.5 | 3 | Processos | PID, primeiro e segundo plano, sinais | `ps aux`, `sleep 300 &`, `jobs`, `kill` |
| 0.6 |  | Variáveis de ambiente | ambiente herdado, `export`, PATH, config fora do código | `env`, `echo $PATH`, `export`, `VAR=x cmd` |
| 0.7 |  | Memória, CPU e disco | os três recursos que acabam | `free -m`, `top`/`ps --sort`, matar o minerador, `df -h`, `du -sh`, `rm` |
| 0.8 |  | Endereço e nome | IP, interface, `/24`, DNS, entrar na outra máquina | `ip a`, `ping`, `getent hosts`, `ssh node-2`, ping pelo IP |
| 0.9 | 4 | O primeiro servidor (Go) | servidor = processo ouvindo numa porta | `go doc` (método: ler a doc), termina o `main.go`, `go run &`, `ss -ltnp`, `curl localhost` |
| 0.10 |  | Cliente e servidor | HTTP, status, recusado × timeout | `curl` do node-2, `curl -i`, porta sem ninguém, Navegador; vira produto |
| 0.11 |  | O container por dentro | namespaces, cgroups, OOM killer, 137 | `/proc/1/cmdline`, `lsns`, `memory.max`, o comilão morre, `echo $?` |
| 0.12 |  | Quando o serviço não sobe | o método: ler, consertar uma coisa, repetir | `./iniciar.sh` sem `x`, `LOJA_MODO`, porta ocupada (`ss -ltnp`, `kill`), `curl` |
| 0.13 |  | 👑 Chefão: o almoço da cooperativa | revisão do capítulo garagem na pressão (sem aula), trava a promoção | disco (`du -sh`), porta (`ss -ltnp`, `kill`), `chmod +x`, `./subir.sh`, `curl` |
| 1.1 | 5 | Entrando no cluster | API, kubeconfig, namespace | `use-context`, `get nodes`, `create ns`, fixar o namespace |
| 1.2 |  | Deployment e réplicas | estado desejado e reconciliação | `create deployment`, `scale`, apagar um Pod e ver voltar |
| 1.3 | 6 | Deployment e Service | Deployment em um minuto, rótulos, seletores, endpoints | `apply -f`, `--show-labels`, `expose`, `port-forward`, `kubectl explain` (método) |
| 1.4 |  | Configuração e segredos | ConfigMap, Secret, base64 não é cifra, env lido no nascimento | CreateContainerConfigError, `create configmap/secret`, `base64 -d`, `rollout restart` |
| 1.5 |  | Limites de memória | `limits` = memory.max, OOMKilled 137, `requests` = reserva | `describe` (Last State), limite que cabe o trabalho, `requests` |
| 1.6 |  | Saúde (probes) | Running ≠ funcionando, liveness reinicia, readiness tira do tráfego | travar por `port-forward`, livenessProbe, RESTARTS sobe, readinessProbe |
| 1.7 |  | Sua primeira stack | a stack inteira e o tráfego | três Deployments, cliente, derrubar e consertar |
| 1.8 |  | Quando uma peça cai | STATUS, eventos, logs | ImagePullBackOff pelo `describe`, CrashLoopBackOff pelos `logs`, corrigir o YAML |
| 2.1 |  | Enxergar pela primeira vez (POC em par) | métrica, scrape, PromQL, datasource; o método de achar e fixar a imagem | tags pela API do Docker Hub, completar o `prometheus.yaml`, `port-forward`, `/api/v1/targets`, Grafana por `GF_*` e datasource pela API |
| 2.2 |  | O alerta da fila | regra de alerta, `for`, `evaluation_interval`; deixar a ferramenta conferir | `rule_files`, `promtool check config`, `rollout restart`, `firing` em `/api/v1/alerts` |
| 2.3 |  | 👑 Chefão: a iFomi caiu no almoço | alerta que nunca toca (métrica errada), consumidor desligado; trava a promoção | `apply -f obs/`, `expr` × `/metrics`, `rollout restart`, `firing`, `scale deploy/consumidor`, fila no número |
| 3.1 |  | Ler o prod (logs com grep), aula em par no prod vivo | o log do nginx, ler pelo rótulo e pela janela, o pipeline em cima do log | `kubectl logs --tail`, `-l app=`, `--since`, `--tail=-1`, `grep -c ' 404 '`, `awk \| sort \| uniq -c \| sort -rn`, `-f` |
| 3.2 |  | Conhecendo o prod (git manda no cluster), aula em par | GitOps: a Application, o repositório como verdade, o drift e o selfHeal | `get applications`, `port-forward` no Gitea, `git clone`/`config`/`diff`/`commit`/`push`, `kubectl scale` desfeito, `get events` |
| 3.3 |  | Black Friday na Nuvenzinha (caso) | incidente de verdade: o commit ruim do Léo (uma mudança certa e duas erradas), alerta real, conserto pelo git | Alertmanager `/api/v2/alerts`, `grep ' 504 '` e o `upstream=`, `git show`, saúde do datasource do Grafana, anotação no template, Argo `Synced` |

As contas fixas do tycoon só chegam quando o tutorial acaba: o básico é
estudo, não emprego.

## Armadilhas: a dica na hora do erro

Cada fase lista em `mentor.armadilhas` os erros previsíveis do seu conceito. O
gatilho é uma regex no **comando** (`cmd`) ou na **saída do terminal** (`saida`),
e a fala aponta o caminho sem dar a resposta inteira:

```yaml
armadilhas:
  - saida: 'imported and not used'
    fala: ['Go não compila com import sobrando…', 'Termina os TODOs e roda de novo.']
  - cmd: '^\s*kubectl\s+delete\s+(pods?|po)\b'
    fala: ['Apagar o Pod não conserta: o ReplicaSet cria outro igual…']
```

- O terminal emite cada pedaço de saída como o evento `sj-saida`; o cérebro do
  Marcão (`buddy/brain.ts`) junta as linhas e confere as armadilhas da fase e as
  genéricas (`buddy/armadilhas.ts`: `command not found`, `No such file`,
  `Permission denied`, `address already in use`, kubectl sem contexto).
- Cada armadilha fala no máximo duas vezes por fase, com pelo menos 12 s entre
  dicas; a segunda vez é a versão curta ("De novo: …").

## Colas

A cola é o resumo de bolso da fase: um comando por linha, com o que ele faz
(`cola:` no YAML; `TestTodaFaseTemCola` exige ≥ 3 linhas).

- Cada estrela ganha vale um **ponto de estudo**. A cola de uma fase concluída
  custa **2★** (`PrecoCola` em `engine/colas.go`) e fica sua para sempre
  (`~/.sre-journey/colas.json`).
- O app **Colas** (📋, área de trabalho e menu Iniciar) é estreito para ficar ao
  lado do terminal. Comando completo ganha o botão ⧉, que cola no terminal sem Enter.
- O diálogo de fase concluída avisa que a cola daquela fase está à venda.
- API: `GET /api/colas` (saldo, as que você tem, as à venda) e `POST /api/colas/<fase>`.

## O porquê na nuvem

Todo capítulo do Ato Linux termina na página **Na nuvem**: onde aquele conceito
aparece em plataforma (VPC, Pods, `requests`/`limits`, `securityContext`,
ConfigMap e Secret, OOMKilled, CrashLoopBackOff). A ideia é que o jogador chegue ao
Kubernetes sabendo o que cada peça é por baixo.

Fases que precisam de máquina "com problema" usam `preparo:` (comandos rodados
depois dos arquivos: o minerador comendo CPU, a loja velha na 8080). O check
`arquivo` aceita `ausente: true` (o arquivo sumiu) e `modo: '600'` (permissão
exata). No cluster, `api` confere qualquer objeto pelo caminho REST (regex no
JSON) e `logs` lê o que os Pods de um rótulo escreveram (inclusive a execução
que morreu). Armadilha com `boa: true` é reação a algo esperado: o Marcão comenta e
não conta erro.

## Página: o que anotar

- **`anotar`:** o que vale escrever à mão, de 2 a 4 itens por página (`TestTodaPaginaDizOQueAnotar`).
- **`marcao`** (opcional): a fala do Marcão naquela página da aula.

## Escrevendo fases novas

O passo a passo está na skill `.claude/skills/sre-journey-fase/SKILL.md`: o
desenho do ato, a anatomia do YAML, as verificações, a voz do Marcão, as
armadilhas, o que anotar, a cola, os testes e o e2e. O e2e que joga a campanha
pela UI é `sre-journey/e2e/campanha.cjs`.


## Certificações (fora do tycoon)

| sigla | trilha | aula · desafio · prova |
|---|---|---|
| LPP-1 | Linux de Plantão: processos por dentro | `/proc` (status, fd, `(deleted)`, STOP/CONT) · Disco cheio, e o du não acha · A porta ocupada por um fantasma · prova: serviço congelado + log apagado + porta com fantasma |
| OTP-1 | Observabilidade de Plantão: o Collector por dentro | Collector do zero (sha256, validate, receiver, pipeline, OTLP com curl) · Tá tudo verde · O e-mail do jurídico (attributes, transform/OTTL, filter, memory_limiter) · prova: Collector que não sobe + sinais sem pipeline + privacidade |
