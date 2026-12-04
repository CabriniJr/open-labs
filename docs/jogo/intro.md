# A intro, os usuários, o som e a chamada do Marcão

## Ligar

1. **Botão de ligar.** O navegador só deixa tocar som depois de um clique, então
   a intro começa nele. "intro curta" pula direto para a escolha de usuário.
2. **BIOS** (com dados reais: teto de RAM, Docker), **logo** com a barra
   correndo, **créditos** rapidinho. Clique ou Esc pula.
3. **Escolha de usuário.** Cada usuário é um save (`~/.sre-journey/usuarios/<id>/`:
   progresso, conquistas, economia, colas, `perfil.json`). O save de antes dos
   usuários vira o "Jogador" na primeira vez (copiado; o original fica).
4. **Bem-vindo**, com o acorde de ligar, enquanto a engine troca de save.
5. O **desktop monta** embaixo: ícones entrando um a um, a barra de tarefas subindo.
6. **O Marcão liga.** Atender põe ele na videochamada; recusar, ele liga de novo
   em 25 s, mais impaciente; na terceira recusa desiste e fica o botão de ligar na
   bandeja.

| peça | arquivo |
|---|---|
| intro e usuários | `web/src/desktop/Boot.tsx`, `boot.css`; `engine/usuarios.go` |
| ordem boot → login → desktop | `web/src/main.tsx` |
| chamada chegando | `web/src/desktop/Chamada.tsx` |
| a janelinha de vídeo | `web/src/buddy/Buddy.tsx` (`.bd-call`), `buddy.css` |

API: `GET /api/usuarios`, `POST /api/usuarios` (`{nome, avatar}`),
`POST /api/usuarios/<id>/entrar`.

## Som

Tudo sintetizado com WebAudio (`web/src/som/som.ts`), sem arquivo de áudio nem
nada de terceiros: o acorde de ligar (original), o toque da chamada, os bipes, e
a **trilha**, um lo-fi gerado na hora (piano elétrico, baixo, bateria macia) que
nunca repete igual. Volumes geral, trilha e efeitos no player da bandeja.

## O player da máquina

O ícone 🎵/🎧 da bandeja abre o player. Se o Spotify (ou outro player) estiver
tocando no computador, ele aparece lá: capa num vinil girando, fundo com a cor da
capa, barra ondulada que pula para onde você clica, anterior/tocar/próxima.

- A engine lê pelo **MPRIS** no D-Bus da sessão (`busctl --user --json`), o mesmo
  que o applet de mídia do GNOME usa (`engine/player.go`). Nada sai da máquina e
  não tem login. Capa só https (a do Spotify).
- Enquanto o player da máquina toca, a trilha do jogo sai de cena sozinha.
- Com o Spotify tocando e nada para fazer, o **Marcão curte o som**: põe o headset
  (se estiver sem chapéu), balança no tempo e solta notinhas.

API: `GET /api/player`, `POST /api/player/{play-pause,next,previous}`,
`POST /api/player/seek?s=<segundos>`.

## Executável

`make desktop` gera `bin/sre-journey-desktop` (janela própria, UI e fases
embutidas). Copiado para `~/SRE-Journey`, com atalho em
`~/.local/share/applications/sre-journey.desktop`.

## Desempenho da janela nativa

A janela é WebKitGTK. Medido com `-diag auto:<usuario>` (a página pula a intro
sozinha, abre o Workspace e escreve os quadros por segundo no log da engine),
na fase Cliente e servidor, Intel Iris Xe, Wayland, 1366×820:

| renderização | qps | pior quadro |
|---|---|---|
| DMA-BUF desligado (`WEBKIT_DISABLE_DMABUF_RENDERER=1`) | 6–30 | 320 ms |
| DMA-BUF ligado (padrão agora) | 54–104 | 20–90 ms |
| DMA-BUF + `GDK_BACKEND=x11` | 67–102 | ~50 ms |
| DMA-BUF + `WEBKIT_DMABUF_RENDERER_DISABLE_GBM=1` | 67–98 | ~22 ms |

Os 90–100 qps são a taxa do monitor (165 Hz): o viewport 3D acompanha a tela,
sem teto, e desenha só quando algo muda. Se o 3D piscar numa GPU, as alternativas estão
na tabela, por variável de ambiente.

## Desempenho (dezembro): o teto de 60 e o 3D parado

- **Teto de 60 qps do WebKit:** a opção interna `PreferPageRenderingUpdatesNear60FPS`
  segura a página perto de 60 qps mesmo em monitor de 90/144/165 Hz. A janela
  desliga essa opção ao abrir (`engine/window_webkit.go`); `SJ_60QPS=1` mantém o teto.
- **O 3D desenhava a cada atualização do mundo** (~2 por segundo), em
  resolução cheia com bloom, só porque a RAM no rótulo mudava. Agora ele só
  redesenha quando muda o que aparece no 3D (máquina, processos, portas, Pods, fios);
  os rótulos HTML só são reescritos quando o texto muda, e a resolução do 3D tem
  teto de 2,4 Mpx. O MSAA (inútil com o EffectComposer) saiu.
- **Animações que refaziam layout a cada quadro:** a transição de `width` da
  barra de progresso (o relógio da fase atualiza todo segundo) saiu; o ícone do
  player pulsa em degraus.

Custo da página parada no Workspace (Chrome, 2560×1371 @2, CDP `TaskDuration`):

| | ms de CPU por segundo |
|---|---|
| antes | 739 |
| depois | 41 |

Para medir: `-diag auto:<usuario>` (o log da engine recebe qps, pior quadro e
`quadros3d`); `&sem=anim,3d,buddy,sombra,term,fundo` na flag desliga partes da tela
para achar o que pesa. Com a tela bloqueada o compositor não entrega quadros
reais: meça com a tela ligada.

## A fala do Marcão

Enquanto o balão escreve, o Marcão "fala" no jeito dele: uma sílaba sintetizada
a cada ~6 letras (dente-de-serra grave por dois filtros nos formantes da vogal
que está saindo), sem som em espaço e pontuação, subindo no fim de pergunta e
mais forte na exclamação (`silabaDoTexto` em `web/src/som/som.ts`). Usa o volume
de efeitos. O botão de som da chamada alterna: 🔊 fala → 🤖 voz robótica → 🔇 mudo.
