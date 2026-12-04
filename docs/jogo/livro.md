# O Livro do SRE

Toda fase tem um capítulo. A ideia vem dos jogos de puzzle de engenharia, em que
um livrinho ensina o tema antes do nível e vai acumulando o que você aprendeu:
a fase nunca pede algo que o capítulo não mostrou.

## Como funciona

- **Antes da fase:** clicar em "Jogar" sobe as máquinas e abre o capítulo por
  cima. A espera (o k3s leva minutos para subir) vira tempo de leitura.
- **Durante a fase:** o botão **Livro** da barra do Workspace reabre o capítulo.
- **Depois:** o Livro fica na área de trabalho e no menu Iniciar, com os
  capítulos de todas as fases destrancadas. Fase trancada não mostra capítulo:
  o Livro cresce com você.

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
| a janela | `web/src/apps/Livro.tsx` |
| colar no terminal | evento `sj-digitar` (`Livro.tsx` → `Terminals.tsx`) |

## Escrevendo um capítulo

1. Primeiro o conceito, depois o porquê (onde isso aparece em produção), depois o comando.
2. A saída de exemplo é a de verdade (rode na imagem do jogo antes).
3. A nota diz **o que olhar** na saída, não repete o comando.
4. Se a fase pede um código, o capítulo explica cada peça dele, inclusive os erros
   que o esqueleto vai dar (ex.: o `"fmt" imported and not used` da fase 2).
