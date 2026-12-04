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

Tutorial × desafios: as 6 fases com `tutorial:` abrem em ordem e terminam na
entrevista de Estagiário; o resto é **desafio do trabalho**, que só abre com o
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
tutorial: 3                # só nas 6 do tutorial (1..6, em ordem); as outras são desafios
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
viewport: rede             # opcional: fisico (padrão) | rede | k8s
mentor: { intro, objetivos, eventos, perguntas, armadilhas }   # §4
coletaveis: [...]          # opcional: easter egg lido com cat (vira item do Marcão)
produto / habilita / entrega   # opcional: o que vira produto no tycoon
manual: [...]              # o capítulo (§5)
cola: [...]                # o resumo de bolso (§6)
```

Imagem das máquinas: `sre-journey/node:0.1` (Ubuntu com bash, python3, go,
curl, iproute2, ping, procps, kubectl). O k3s **não tem internet**: só essa
imagem existe no nó (`docker.io/sre-journey/node:0.1`).

## 3. Objetivos e verificações

| tipo | confere | campos |
|---|---|---|
| `historico` | um comando digitado no nó | `no`, `regex` |
| `arquivo` | conteúdo de um arquivo; ou que sumiu; ou a permissão exata | `no`, `caminho`, `regex`, `ausente: true`, `modo: '600'` |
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

- O `http` só vê requisições que passam pela rede da máquina: `curl localhost`
  não aparece. Para "prove que responde" no próprio nó, use `historico` do curl
  (com `depois:`) e confira o efeito por log ou arquivo.

- **A regex aceita tudo o que o Livro ensina.** Se o capítulo mostra
  `kubectl describe pod -l app=api`, o objetivo não pode exigir o nome do Pod
  logo depois de `pod`. Acrescente os comandos do Livro em
  `TestOLivroEnsinaOQueAFasePede` (`engine/levels_test.go`).
- Aceite as variações razoáveis (`ps aux | ps -ef | top`, `-c 3` em qualquer
  posição), mas não aceite o comando errado do conceito.
- Objetivo é observável e um verbo: "Mate o sleep com kill", não "Entenda sinais".
- Cada fase k3s começa do zero (cluster novo): o primeiro objetivo refaz
  contexto/namespace, que o jogador já sabe — rápido, mas presente.

## 4. O Marcão (mentor)

Voz: dev sênior brasileiro, sarcástico e carinhoso, frases curtas, nunca
humilha. Ele **explica o que acabou de acontecer**, não o que fazer a seguir.

- `intro` (2–3 falas): situa e diz por onde começar, sem comando.
- `objetivos.<id>`: ao completar, o porquê daquilo (o que o jogador viu).
- `eventos`: `listen`, `aceita`, `recusada`, `processo` (com `{no}`, `{porta}`, `{de}`).
- `perguntas`: 2–3 que o jogador pode clicar; respostas em 2 falas.
- `armadilhas`: **os erros previsíveis do conceito**, cada um com a dica certa,
  ditos na hora do erro. Gatilho `cmd` (regex no comando) ou `saida` (regex na
  saída do terminal). A dica aponta o caminho sem entregar a resposta inteira.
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
  snippets:
    - { cmd: 'kill %1', no: node-1, saida: '[1]+  Terminated  sleep 300', nota: 'o que olhar na saída' }
```

- Ordem do texto: **o conceito → por que importa em produção → o comando**.
- `saida` é a de verdade: rode na imagem do jogo antes de escrever
  (`docker run --rm --init --memory 256m --memory-swap 256m --hostname node-1
  sre-journey/node:0.1 bash -c '...'`, igual ao nó do jogo: sem swap).
  Saída que começa com espaço (tabela do `free`, do `lsns`) pede `saida: |2`.
- A última página é **Na nuvem**: onde o conceito aparece em plataforma (Pod,
  VPC, `limits`, `securityContext`, ConfigMap/Secret, CrashLoopBackOff), com
  `anotar` próprio.
- `nota` diz **o que olhar** na saída, não repete o comando.
- `anotar`: 2–4 itens do tamanho de uma linha de caderno; é o que o jogador
  precisa ter na mão para fazer o desafio sem o Livro. Releia os objetivos e
  confira: cada um é resolvível só com os `anotar` das páginas.
- Se a fase entrega código com buracos (`TODO`), o capítulo explica cada peça,
  inclusive o erro que o esqueleto dá antes de completar.
- Sem `marcao`, o Marcão lê o título e o primeiro item de `anotar`; escreva
  `marcao` quando a página tem uma pegadinha que merece ser dita.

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

Por fim: tabela da campanha em `docs/jogo/livro.md`, `make desktop` e commit
(sem o binário `engine/engine`).
