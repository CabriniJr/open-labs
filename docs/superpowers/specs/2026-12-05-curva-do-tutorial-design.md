# A curva do tutorial: primeiro o terminal, depois o Workspace

Pedido do usuário em 2026-12-05. Partimos do pressuposto de que o jogador já
sabe lógica de programação. Mesmo assim, ele precisa passar pelo básico **no
jogo**, e o jogo dá as ferramentas. O servidor em Go chegava rápido demais:
saía de "processos" direto para a sintaxe de Go, `go doc`, handler,
`ListenAndServe`, `ss` e `curl`, tudo numa fase só.

## O tutorial em duas partes

| parte | interface | fases |
|---|---|---|
| **1. Linux e terminal** | **só o terminal**, em tela cheia; o Livro abre **por cima da tela**, como um livro | Olá, máquina → Arquivos e pastas → **Editar no terminal (nano)** (nova) → Processos |
| **2. Go** | o **Workspace** inteiro (editor com gopls, viewport, painéis); o Marcão "entrega" o Workspace ao fim da parte 1 | Tour por Go 1 (o programa) → Tour 2 (o programa que não termina) → **Tour 3 (responder de verdade)** (nova) → O primeiro servidor → (Kubernetes, como hoje) |

- Na parte 1, o terminal é **retrô**: efeito de tela de tubo (scanlines,
  curvatura leve, brilho verde-âmbar, cintilar) e som de tecla e de clique,
  com um botão para desligar o som.
- Os tours são `modo: par`: um passo pequeno de cada vez, com fala e dica,
  sem relógio.
- No tour, programa que fica no fundo roda como **binário** (`go build` e
  depois `./web &`). O `kill PID` no `go run` deixa o programa compilado
  órfão, segurando a porta; o `kill %1` não, porque manda para o grupo do job
  (os dois reproduzidos em 2026-12-05). O Livro ensina essa pegadinha.
- O Tour 3 lê o pedido (`r.URL.Path`, `r.URL.Query()`), monta duas rotas e
  devolve status (`w.WriteHeader(404)`, `http.Error`). Depois dele, o
  servidor da cooperativa só junta peças conhecidas.
- O campo `interface: terminal` numa fase pede a tela só de terminal. O
  Workspace é destravado quando a parte 1 termina, com celebração.

## O Livro com mais elementos

- Mais **destaques** (bordas nas partes de um comando), sobretudo nas páginas
  de terminal da parte 1 e nas linhas de Go dos tours.
- Mais **figuras e diagramas** (SVG em `web/public/figuras`), no Livro e na
  demonstração do Marcão (a demo pode trazer uma figura ao lado da saída).
- A documentação oficial abre **no navegador do jogo**, que pode ser fixado.
  Como muitos sites bloqueiam iframe, a engine faz um **proxy só da lista**: os
  domínios https que os Livros citam (lista fechada, gerada dos links), sem os
  cabeçalhos que impedem o iframe.

## Sandbox

O 🧪 **Sandbox** é uma máquina livre no desktop, sem objetivo, relógio ou
estrela, com a mesma imagem (Go, gopls, nano). O `/root` mora num volume por
usuário (`sj-sandbox-<usuário>`) e sobrevive entre partidas. Tem um botão
"zerar a sandbox".

## Saves antigos

Quem já terminou o tutorial antigo continua com ele feito: as fases novas do
tutorial entram abertas, marcadas como **novas**, e nada da campanha tranca.
Regra: o tutorial conta como feito se todas as fases dele estão feitas **ou**
se todas as fases do tutorial antigo (as seis de antes) estão feitas.

## Ordem de entrega

Tudo entregue em 2026-12-05:

1. Tours 1 e 2, editor (gopls na imagem 0.2, Go colorido, modo escuro) e saves
   antigos.
2. Parte 1 só de terminal: `interface: terminal`, monitor retrô (fósforo
   verde, scanlines, tubo ligando, som de tecla e de botão), Livro e aula
   abertos como livro de couro, fase do nano (com F6 no lugar do Ctrl+W, que o
   navegador toma) e o "🎁 Você ganhou o Workspace" no fim da parte 1.
3. Tour 3 (rotas, 404, status, parâmetros) e figuras novas (árvore de pastas,
   redirecionamento, a tela do nano, processo no fundo, o órfão do `go run`,
   pedido e resposta, rotas). A figura da página também aparece na
   demonstração do Marcão, como um quadro que ele aponta antes de digitar.
4. Docs no navegador do jogo: proxy em `docs.localhost` (engine/docs.go) e o
   botão 📌 Fixar.
5. Sandbox (engine/sandbox.go, app 🧪).
