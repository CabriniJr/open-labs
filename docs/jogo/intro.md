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
