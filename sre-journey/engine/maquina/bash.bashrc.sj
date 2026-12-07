
# SRE Journey: cada comando digitado vai para /var/lib/sj/historico, de
# qualquer usuário, porque o juiz das fases lê o que você fez de verdade.
sj_log() {
  local n=$HISTCMD
  if [ -n "${SJ_N:-}" ] && [ "$n" != "$SJ_N" ]; then
    HISTTIMEFORMAT= builtin history 1 | sed -E 's/^ *[0-9]+\*? *//' >> /var/lib/sj/historico 2>/dev/null
  fi
  SJ_N=$n
}
PROMPT_COMMAND="history -a; sj_log"
# O dpkg e o systemctl abrem o less até para três linhas, e o terminal fica
# preso esperando um q. Com -F o less sai sozinho quando a saída cabe na tela.
export LESS=-FRX
export SYSTEMD_LESS=FRXMK
