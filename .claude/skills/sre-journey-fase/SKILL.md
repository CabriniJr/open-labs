---
name: sre-journey-fase
description: Write, extend or review SRE Journey campaign content — a new act, a new level (fase), or a level's chapter (Livro/Faculdade), mentor lines (Marcão), traps (armadilhas), notes (anotar) and cheat sheet (cola). Use when asked to add or change levels, acts, teaching content or the learning curve of the sre-journey game, or to QA that a level teaches what it asks.
---

# Escrever uma fase (ou um ato) do SRE Journey

O jogo ensina plataforma com máquinas de verdade. Cada fase é **um conceito**,
apresentado na **Faculdade** (a aula, sem relógio, com o Marcão e o Livro) e
depois aplicado no **desafio** (as máquinas sobem, o relógio conta, o Livro
fecha). Durante o desafio a única consulta é o caderno de papel do jogador.
Isso define tudo abaixo: **nenhuma fase pede algo que a aula não ensinou**, e
a aula diz explicitamente o que vale anotar.

## 0. As cinco coisas que precisam estar alinhadas

Toda fase nova (e toda revisão) confere estas cinco, nesta ordem. O teste
`TestFaseAlinhadaComASkill` (`engine/levels_test.go`) cobra o que dá para
cobrar por máquina; o resto é você jogando.

1. **O case.** Tutorial ensina o básico sem emprego; desafio chega como
   `pedido` de alguém, dentro de um `projeto` (case real, área, cargo). O
   pedido diz o problema na voz de quem tem o problema, nunca o comando.
2. **A curva.** Um conceito novo por fase, só usando os anteriores (§1). A
   fase seguinte reusa; o projeto adiante reusa a peça (`produz`/`usa`).
3. **A aula (Faculdade no tutorial, PDI depois).** Cada página tem **o
   conceito e uma demonstração**: snippets (que o jogador cola) e/ou `demo`
   (a tela do Marcão). Sem página só de texto. O PDI abre pelo pedido
   (a engine monta: "Chegou pedido de X, e pra ele você precisa de Y").
4. **O método.** Além de conceitos, ensine **como achar a resposta sozinho**
   (§5.1): ler a documentação, perguntar para a ferramenta, achar a imagem
   oficial. Pelo menos uma página de método a cada ato.
5. **O viewport.** A fase abre na lente que mostra o conceito (§2,
   `viewport:`), e a demonstração desenha igual: máquinas, pacotes, portas e,
   quando tem `kubectl`, a API do cluster recebendo o pedido.

Fases moram em `sre-journey/engine/niveis/<ato>-<ordem>-<slug>.yaml`, embutidas
na engine. O roteiro da campanha (o que cada fase ensina, em ordem) está em
`docs/jogo/livro.md`; atualize a tabela de lá no mesmo commit.

## 1. Desenhe o ato antes das fases

- Liste os conceitos do ato e ordene: cada um só usa os anteriores. Se uma
  fase precisa de dois conceitos novos, são duas fases.
- Curva: a primeira fase de um ato é curta (3–4 objetivos); a última junta
  tudo (a "stack") e uma depois dela ensina a **diagnosticar** quando quebra.
- A ordem dos atos está em `docs/jogo/design.md` §7 (usar o Kubernetes antes
  de instalar; a instalação abre a caixa do k3s). Siga as regras de ritmo de lá:
  recompensa visível a cada 2–3 fases e um gancho no fim de cada ato.
- Cada fase tem um "porquê de produção": onde isso derruba sistema de
  verdade. Ele abre o capítulo e a conclusão.
- Não copie conteúdo de outros jogos (Turing Complete é inspiração de formato,
  nunca de texto). Personagens e assets são originais.

Tutorial × desafios: as 10 fases com `tutorial:` abrem em ordem e terminam na
entrevista de Estagiário. A curva é em duas partes (spec
`docs/superpowers/specs/2026-12-05-curva-do-tutorial-design.md`):

- **Parte 1, terminal** (`interface: terminal`, tutorial 1 a 4): olá, arquivos,
  nano e processos, só no monitor retrô. Nada nessas fases pode mandar usar
  editor, viewport ou rack (`TestParteUmSoTerminal`).
- **Parte 2, Go** (Workspace inteiro): os três tours em `modo: par` (o
  programa, o que não termina, rotas e status), o servidor e o cluster.
  Programa que fica no fundo roda como binário (`go build` e depois `./x &`),
  porque o `kill` no `go run` deixa o filho órfão com a porta.
- O tutorial antigo (as 6 de antes) feito conta como tutorial feito
  (`tutorialAntigo` em game.go): as fases novas entram abertas.

O resto é o resto é **desafio do trabalho**, que só abre com o
jogador contratado, em ordem de arquivo, e chega como um `pedido`. Fase nova
de conceito novo é desafio (com pedido e projeto), não tutorial. Os projetos
(`engine/projetos.yaml`) são cases reais com área (release, segurança,
DevEx…) e o cargo que os abre; um assunto novo de carreira começa como projeto
com `em_breve`, e as fases entram nele em ordem. Só open source rodando
local, TUI quando existir (lazygit, k9s). Quando a fase constrói algo que um
projeto adiante reusa (um repo configurado, um Jenkinsfile), ela `produz` a
peça; quem vem depois `usa` (docs/jogo/kit.md). `desbloqueia` diz
`Tutorial N: …` ou `Desafio: …`.

## 2. A anatomia do YAML (nesta ordem)

```yaml
id: linux-processos        # estável para sempre: é a chave do save (progresso, colas)
ato: 0
ato_titulo: Linux
ordem: 3                   # posição no ato (a ordem do arquivo é a ordem dos desafios)
tutorial: 3                # só nas 10 do tutorial (1..10, em ordem); as outras são desafios
interface: terminal        # só na parte 1 do tutorial: a fase é jogada no monitor retrô, sem Workspace
projeto: plantao-coop      # obrigatório em desafio: o projeto (engine/projetos.yaml) e o case real
produz: { id, titulo, descricao, no, caminho }   # opcional: o que vai para o kit do jogador (docs/jogo/kit.md)
usa: [servidor-coop]       # opcional: sobe a versão DO JOGADOR desse componente por cima dos arquivos
pedido:                    # obrigatório em desafio: quem pede e por quê, na voz de quem pede
  de: Financeiro           # Marcão, cliente, plantão, um time da cooperativa…
  texto: 'A conta de luz subiu e o node-1 está uma carroça. Acha e corta.'
titulo: Processos
briefing: >                # 2–4 frases: a situação e o que fazer, sem comandos
nos:                       # máquinas reais (containers); memoria_mb pesa no teto do jogo
  - { nome: node-1, ip: 10.77.0.11, memoria_mb: 256 }
  # k3s: { nome: cluster-1, ip: 10.77.0.20, tipo: k3s, memoria_mb: 1024, cpus: 2 }
arquivos: { node-1: { caminho/relativo/a/root: "conteúdo" } }
preparo:                   # opcional: comandos (bash -c) depois dos arquivos; o que fica
  node-1:                  #   rodando precisa de setsid ... > /dev/null 2>&1 < /dev/null &
    - 'setsid bash -c "exec -a minerador yes" > /dev/null 2>&1 < /dev/null &'
objetivos: [...]           # ver §3
dicas: [...]               # 3–4, da mais vaga à quase-resposta; cada uma custa estrela
tempo_max: 300             # segundos para a 3ª estrela (conta só no desafio)
conclusao: >               # o conceito em uma frase + onde ele volta mais adiante
desbloqueia: 'Fase 4: Endereço e nome'
viewport: rede             # fisico (padrão) | rede | k8s — a lente que mostra o conceito:
                           #   rede quando duas máquinas conversam (obrigatório com 2+ nós comuns),
                           #   fisico para processo/arquivo/recurso; fases k3s seguem o kubectl
                           #   (contexto mergulha no cluster, namespace na árvore)
mentor: { intro, objetivos, eventos, perguntas, armadilhas }   # §4
coletaveis: [...]          # opcional: easter egg lido com cat (vira item do Marcão)
produto / habilita / entrega   # opcional: o que vira produto no tycoon
manual: [...]              # o capítulo (§5)
cola: [...]                # o resumo de bolso (§6)
```

Imagem das máquinas: `sre-journey/node:0.3` (Ubuntu 24.04 não minimizado: bash, python3, go,
gopls, curl, iproute2, ping, procps, man com as páginas, ssh, sudo, zip, xz,
file, tree e systemd instalado). O k3s **não tem internet**: só essa
imagem existe no nó (`docker.io/sre-journey/node:0.1`).

## 3. Objetivos e verificações

| tipo | confere | campos |
|---|---|---|
| `historico` | um comando digitado no nó | `no`, `regex` |
| `arquivo` | conteúdo de um arquivo; ou que sumiu; ou a permissão exata; ou que é pasta / executável | `no`, `caminho`, `regex`, `ausente: true`, `modo: '600'`, `dir: true`, `executavel: true` |
| `pasta` | algum terminal da máquina está nessa pasta (o `cd`) | `no`, `caminho` |
| `comando` | o juiz roda um teste (bash -c) e vale se sair com 0 (e a saída casar a `regex`) | `no`, `comando`, `regex` |
| `porta` | algo em LISTEN | `no`, `porta` |
| `processo` | processo rodando (ou não, com `ausente: true`) | `no`, `regex` (na linha de comando) |
| `http` | o juiz repete a requisição | `de`, `url`, `status`, `contem` |
| `navegador` | o jogador abriu no Navegador do jogo | `no`, `porta` |
| `kube` | objeto na API | `recurso: deployment/web`, `namespace`, `replicas`, `desejadas` |
| `contexto` | kubeconfig do jogador | `contexto`, `namespace` |
| `trafego` | requisições nos logs dos Pods | `namespace`, `de`, `para`, `erro` |
| `api` | qualquer objeto do cluster, regex no JSON (compacto, sem espaços) | `caminho: /api/v1/namespaces/loja/configmaps/x`, `regex`, `ausente` |
| `logs` | o que os Pods de um rótulo escreveram (atual ou a anterior) | `namespace`, `seletor: app=x`, `regex` |

`depois: <objetivo>` faz qualquer verificação só valer depois de outra
(quebrar → consertar, subir → matar).

Regras que já custaram bug:

- **Confira o resultado, não a receita.** Passo que muda a máquina (criar
  pasta ou arquivo, dar permissão, entrar na pasta, subir processo) usa
  `arquivo`/`pasta`/`processo`/`porta`. O `historico` é para passos de
  **observar** (ler, listar, perguntar), com regex larga. Um jogador travou
  porque criou o arquivo com `touch` e a fase esperava o `>`. O juiz
  (`engine/juiz.go`) já testa cada pedaço da linha (`&&`, `;`, `||`) e tira
  `sudo`, `time`, `nohup` e `env` da frente. Arquivo de passo que existe e
  não confere faz o Marcão dizer o que falta (evento `quase`).
- O histórico é o da máquina inteira (`/var/lib/sj/historico`, imagem 0.3):
  comandos depois de um `su - ana` contam.

- O `http` só vê requisições que passam pela rede da máquina: `curl localhost`
  não aparece. Para "prove que responde" no próprio nó, use `historico` do curl
  (com `depois:`) e confira o efeito por log ou arquivo.

- **A regex aceita tudo o que o Livro ensina.** Se o capítulo mostra
  `kubectl describe pod -l app=api`, o objetivo não pode exigir o nome do Pod
  logo depois de `pod`. Acrescente os comandos do Livro em
  `TestOLivroEnsinaOQueAFasePede` (`engine/levels_test.go`).
- Aceite as variações razoáveis (`ps aux | ps -ef | top`, `-c 3` em qualquer
  posição), mas não aceite o comando errado do conceito.
- O `api` lê o JSON do apiserver, que escapa `<`, `>` e `&` como `\u003c`,
  `\u003e`, `\u0026`. Regex de conteúdo com esses caracteres aceita os dois
  (`(>|\\u003e)` no YAML), senão nunca casa.
- Objetivo é observável e um verbo: "Mate o sleep com kill", não "Entenda sinais".
- Cada fase k3s começa do zero (cluster novo): o primeiro objetivo refaz
  contexto/namespace, que o jogador já sabe — rápido, mas presente.

### 3.1 POC em par (`modo: par`) e projetos de empresa

A **primeira vez de uma ferramenta grande** (Prometheus, Gitea, Kafka…) é
uma fase `modo: par`: o Marcão instala junto com o jogador, com as máquinas
ligadas e a internet real (as imagens vêm do Docker Hub de verdade). Regras:

- Todo objetivo tem `fala:` (o pedido do Marcão, com o porquê) e `dica:` (o
  comando, para quem travar). Só o passo atual aparece e só ele é conferido,
  em ordem. Sem relógio, uma estrela, sem pagamento: a fase produz a POC no
  kit (`produz:`), e é o **desafio seguinte** (`usa:`) que cobra de verdade.
- O método vem antes do comando: achar a imagem oficial, escolher e
  **fixar** a versão pelas tags do registry (API do Hub), ler a doc da
  imagem (portas, volumes, variáveis). Uma página de método no capítulo.
- Confira pelo apiserver o que dá: `api` com o proxy de Service
  (`/api/v1/namespaces/obs/services/prometheus:9090/proxy/api/v1/targets`)
  enxerga a ferramenta por dentro sem depender de `http`.
- Configuração de POC (login anônimo, `kubectl create`) é dita como POC; a
  última página ("Em produção") diz o que muda em prod.

Projeto com `empresa: <id>` (`engine/projetos.yaml`, empresas em
`engine/empresas.yaml`) só abre trabalhando lá. A vaga da sala de servidores
(`vagas[].fase`) só libera com o desafio feito: aprender antes de pôr em prod.
O roteiro de eventos (`engine/roteiros/<empresa>.yaml`) cria a dor que a
próxima fase resolve; o tycoon é moldura, o ensino está nas fases.

### 3.2 Certificações (trilhas fora do tycoon)

Certificação é o **mesmo fluxo de ensino, mais fundo**, desligado do
emprego (spec: `docs/superpowers/specs/2026-12-04-certificacoes-design.md`).
A lista mora em `engine/certificacoes.yaml` (`id`, `sigla`, `titulo`,
`emissor` inventado, `descricao`, `aura`, `habilita`, `fases` em ordem), e
as fases em `engine/niveis/c-<sigla>-<ordem>-<slug>.yaml` com
`certificacao: <id>`, `ato: 90` e `ato_titulo: 'Certificação <SIGLA>'`.

- **Aula:** `modo: par` (fala e dica por passo, como a POC). **Desafio:**
  normal, com relógio, dicas e estrelas. **Prova:** `prova: true`, a última
  da lista. Na prova a engine recusa dica, o app Colas fecha e o Livro fica
  fechado. Passa quem conclui sem dica e dentro do `tempo_max` (3
  estrelas). O certificado é gravado uma vez e sobrevive ao Recomeçar.
- Sem `projeto` e sem `tutorial`: o que tranca é o tutorial e a fase
  anterior da trilha. Não paga e não gasta horas do relógio da empresa.
- A trilha aprofunda o que a campanha só apresentou e cobra resolver como
  sênior (sem reiniciar, lendo o estado). A prova junta a trilha inteira
  num caso só, sem nada que a aula e o desafio não tenham ensinado.
- **Demonstração coerente** (`TestDemoCoerenteComOConceito`): a demo de
  cada página usa pelo menos um comando que a própria página manda anotar.
  Nas certificações é obrigatório; na campanha o teste só conta as páginas
  que ainda não cumprem (`SJ_COERENCIA=1` lista quais são).
- **Casos de certificação são enrolados:** vários defeitos em fila, um
  escondendo o outro, e o "verde" enganando (processo de pé, dado não
  chegando). Cada defeito tem que ser reproduzido de verdade antes de virar
  fase (subir o cenário num container e ver o erro real).
- Software de fora (o Collector do OTel) entra por `baixar:` com o sha256
  oficial e fica no volume `sj-cache`. Arquivo usado por várias fases vai em
  `engine/anexos/` e entra com `anexos:`.
- Para "o que chegou depois da correção", use o check `arquivo` com
  `ultimas: N`; para "isso não pode sair", `sem: <regex>`.
- Jogue a trilha inteira no e2e próprio:
  `SJ_TRILHA=LPP-1|OTP-1 node e2e/certificacoes.cjs` (cada comando diz em
  que máquina é digitado).

## 4. O Marcão (mentor)

Voz: dev sênior brasileiro, sarcástico e carinhoso, frases curtas, nunca
humilha. Ele **explica o que acabou de acontecer**, não o que fazer a seguir.

- `intro` (2–3 falas): situa e diz por onde começar, sem comando.
- `objetivos.<id>`: ao completar, o porquê daquilo (o que o jogador viu).
- `eventos`: `listen`, `aceita`, `recusada`, `processo` (com `{no}`, `{porta}`, `{de}`).
- `perguntas`: 2–3 que o jogador pode clicar; respostas em 2 falas.
- `armadilhas`: **os erros previsíveis do conceito**, cada um com a dica certa,
  ditos na hora do erro. Gatilho `cmd` (regex no comando) ou `saida` (regex na
  saída do terminal), **um ou outro**: cada um dispara sozinho, então os dois
  juntos viram um "ou" e o Marcão fala na hora errada (a validação recusa).
  Erro que a aula pede de propósito (`ls /naoexiste`) ganha uma armadilha
  `boa: true` da fase, senão a genérica reclama. A dica aponta o caminho sem
  entregar a resposta inteira.
  Pense: o que um iniciante digita errado aqui? (`sleep 300` sem `&`,
  `curl localhost` no nó errado, `kubectl delete pod` para "consertar",
  `cat etc/os-release` sem a barra.) Erros genéricos (`command not found`,
  `No such file`, `Permission denied`, `address already in use`, kubectl sem
  contexto) já estão em `web/src/buddy/armadilhas.ts`; não repita.
- **Armadilha conta como erro** (tira estrela de "zero erro" e irrita o Marcão).
  Nunca escreva uma que dispara quando o jogador faz o certo (`top`, `uniq -c`
  depois de `sort`). Quando a fase *quer* que ele veja um erro (o `Killed` do
  OOM, o `Permission denied` que prova a tranca, o problema que o log revela),
  use `boa: true`: o Marcão comenta e não conta erro. E ponha uma `boa` também
  quando o erro esperado bateria numa genérica (o `Permission denied` genérico
  ganharia da fase sem ela).

## 5. O capítulo (Livro e Faculdade)

2–5 páginas. Cada página:

```yaml
- titulo: Sinais (como se pede para um processo parar)
  anotar:                       # o quadro "📝 Anota no seu caderno" (papel!)
    - '`kill` manda sinal, não "mata": TERM (15) é o pedido educado'
    - '`kill -9` = KILL, o kernel arranca: último recurso'
  marcao: '...'                 # opcional: a fala do Marcão nesta página
  texto: |                      # **negrito**, `código`, listas com "- "
  snippets:                     # o jogador cola (▶ terminal) e o Marcão faz na demonstração
    - { cmd: 'kill %1', no: node-1, saida: '[1]+  Terminated  sleep 300', nota: 'o que olhar na saída' }
  demo:                         # opcional: a tela DO MARCÃO, o que não cabe nas máquinas da fase
    - { cmd: 'kubectl get pod quebrado', no: notebook, saida: '...', nota: 'a legenda dele' }
```

**A demonstração.** Toda página tem uma: o botão "▶ Ver o Marcão fazer" abre
a call (estilo Teams), ele compartilha a tela, o mouse vai até o terminal e
ele digita os `snippets` e depois os `demo` da página, com a `nota` como
legenda e o mini viewport reagindo (tabela vira cartões, servidor acende
porta, `curl` manda pacote, `kubectl` vai até a API do cluster). É o mesmo
roteiro que os testes jogam (`web/src/apps/demo/roteiro.ts`).

- `snippets` rodam nas máquinas da fase (`no` precisa existir nela).
- `demo` roda no **notebook do Marcão** (`no: notebook`, conectado ao
  cluster da firma) ou numa máquina igual à da fase. Use para mostrar o
  conceito onde ele importa (o Pod, o cluster de produção) antes do jogador
  chegar lá: é o gancho da campanha. No Livro aparece como "🎥 Na tela do
  Marcão", sem botão de colar. Nunca é objetivo.
- **Toda `nota` é obrigatória**: é a fala dele. Diz o que olhar, na voz dele.
- Saída de `demo` com `kubectl` é de verdade também: suba um k3s de rascunho
  (`docker run -d --privileged --hostname cluster-1 rancher/k3s:v1.31.4-k3s1
  server --disable traefik`), importe a imagem do jogo (`docker save
  sre-journey/node:0.1 | docker exec -i <k3s> ctr images import -`), crie os
  objetos e capture. Contextos do notebook: `firma-prod` (ns `loja`) e
  `firma-teste`.

- Ordem do texto: **o conceito → por que importa em produção → o comando**.
- `saida` é a de verdade: rode na imagem do jogo antes de escrever
  (`docker run --rm --init --memory 256m --memory-swap 256m --hostname node-1
  sre-journey/node:0.1 bash -c '...'`, igual ao nó do jogo: sem swap).
  Saída que começa com espaço (tabela do `free`, do `lsns`) pede `saida: |2`.
- A última página fecha ligando a fase à plataforma, com `anotar` próprio e
  uma `demo` no cluster da firma: no Ato 0 se chama **Na nuvem** (onde o
  conceito aparece: Pod, VPC, `limits`, `securityContext`, ConfigMap/Secret,
  CrashLoopBackOff); do Ato 1 em diante, **Em produção** (o mesmo conceito
  num cluster de empresa: vários times, histórico, filtros do plantão).
- `nota` diz **o que olhar** na saída, não repete o comando.
- `anotar`: 2–4 itens do tamanho de uma linha de caderno; é o que o jogador
  precisa ter na mão para fazer o desafio sem o Livro. Releia os objetivos e
  confira: cada um é resolvível só com os `anotar` das páginas.
- Se a fase entrega código com buracos (`TODO`), o capítulo explica cada peça,
  inclusive o erro que o esqueleto dá antes de completar.
- Sem `marcao`, o Marcão lê o título e o primeiro item de `anotar`; escreva
  `marcao` quando a página tem uma pegadinha que merece ser dita.

### 5.1 Páginas de método

Conceito diz **o que é**; método diz **como você descobre sozinho** o que
ninguém te ensinou. Um sênior não sabe tudo: sabe procurar. Toda vez que a
fase usa uma ferramenta grande demais para caber no capítulo (uma linguagem,
uma API, uma ferramenta open source), escreva uma página de método:

- **Ler a documentação de um pacote**: `go doc net/http.ListenAndServe`
  (fase 0.9). Ler a assinatura (o que recebe, o que devolve) e o caso comum.
- **Perguntar para a ferramenta**: `--help`, `man`, `kubectl explain
  service.spec.ports` (fase 1.3). Não decorar YAML.
- **Achar e trazer uma ferramenta open source** (quando os projetos subirem
  Gitea, Jenkins, OpenBao): achar a imagem oficial, ler o README/a doc da
  imagem (portas, volumes, variáveis), rodar local, e só então configurar.
  O jogo não tem internet: a "loja" é o registry local da cooperativa, e o
  método é o mesmo.
- **Ler o erro antes de chutar**: o método da fase "Quando cai" (ler, mudar
  uma coisa, repetir).

Página de método tem snippet que o jogador roda, `anotar` com o método (não
só o comando) e, quando der, um objetivo que pede usar o método antes de
fazer (`go doc` antes de escrever o servidor). Tudo funciona offline:
confira na imagem do jogo antes.

## 6. A cola

`cola:` com 6–9 linhas `{ cmd, faz }`, o resumo de bolso comprado com estrelas
depois da fase. Comando completo quando dá para colar; padrão genérico
(`kubectl logs deploy/X`) quando é referência.

## 7. Verificar (antes de entregar)

```bash
cd sre-journey/engine && export PATH=$HOME/.local/go/bin:$PATH
go vet ./... && go test ./...      # carrega todas as fases e confere: capítulo, anotar,
                                    # cola, nós dos snippets, regex do Livro × objetivos
cd ../web && npm run typecheck && npx vitest run
cd .. && make web engine
```

Depois **jogue a fase de verdade** pelo e2e (`sre-journey/e2e/campanha.cjs`):
acrescente o roteiro dela na lista `FASES` (comandos que uma pessoa digitaria,
incluindo um erro previsível para ver a armadilha disparar) e rode numa engine
de teste com HOME e porta separados, como explica o cabeçalho do script. A fase
só está pronta quando conclui no e2e e as falas do Marcão impressas no fim
fazem sentido.

Abra a Faculdade/PDI de cada página nova e assista a demonstração inteira:
a legenda faz sentido sem o texto do Livro? O mini viewport mostrou o
conceito (o cluster, o pacote, a porta)?

Por fim: tabela da campanha em `docs/jogo/livro.md`, `make desktop`, copiar
`bin/sre-journey-desktop` para `~/SRE-Journey` (é o que o atalho abre) e
commit (sem o binário `engine/engine`).
