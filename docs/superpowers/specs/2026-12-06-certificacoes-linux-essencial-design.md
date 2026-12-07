# Certificações LEP-1 e LEP-2: o Linux Essencial de Plantão

Pedido do usuário em 2026-12-06: uma certificação que continue a trilha de
Linux depois do tutorial, cobrindo a apostila **Linux Essentials 2.0
(exame 010)** do LPI, para os alunos do pai dele. A dificuldade de ensinar
esse conteúdo é a prática, então:

- a **teoria** de cada objetivo da apostila (o capítulo no Livro, com figura,
  destaques, snippets de verdade e cola);
- **casos reais e bons** para fazer, com contexto profissional (editar a
  configuração de um serviço, diagnosticar se o problema é a porta, o
  serviço, o DNS ou a rota), tudo enrolado como prova de certificação;
- muitos níveis, cada um um passo, com o espírito de "passar de nível".

Decisões do usuário: **duas certificações** (a 2 requer a 1) e **systemd de
verdade** nas fases de serviço.

O texto é nosso. A apostila é CC BY-NC-ND (sem derivadas): seguimos os
objetivos do exame, que são públicos, e não traduzimos nem adaptamos o texto
dela.

## As trilhas

Cada módulo é uma **aula em par** (o Marcão, sem relógio) e um **desafio**
(caso real, relógio, dicas e estrelas). A prova junta a trilha num caso só.

### LEP-1, Linux Essencial de Plantão: o terminal de trabalho (011, 012, 013)

| módulo | aula | desafio (o caso) |
|---|---|---|
| 1. Que máquina é essa | kernel × espaço do usuário, distros e LTS, pacotes (`dpkg`), licenças | **A ficha da auditoria**: o banner diz Debian 9, um `openssl` falso no PATH diz 1.0.2, o inventário antigo mente o kernel. A resposta vem do `os-release`, do `uname` e do `dpkg`. |
| 2. Linha de comando e ajuda | estrutura do comando, `type`, aspas, variáveis e `export`, `history`, `--help`, `man`, `help` | **O backup que ninguém consegue rodar**: variável sem `export`, arquivo com espaço no nome quebrando o `for` sem aspas, e a opção que o auditor quer achada no `man`. |
| 3. Arquivos, caminhos e curingas | caminhos, ocultos, `ls -l`, `mkdir -p`, `cp -a`, `mv`, `rm -r`, curingas, `find`, links | **O deploy das releases**: o link `current` aponta para a release quebrada, falta o `.env` oculto na nova, as velhas enchem o disco. |
| 4. Dados: redirecionar, filtrar, empacotar | `>`, `>>`, `2>`, `2>&1`, `|`, `tee`, `grep -E`, regex, `cut`, `sort`, `uniq -c`, `tar`, `gzip`, `xz`, `zip` | **O relatório do incidente das 3h**: quantos 500, de que rota, de que IP, os erros num arquivo e os logs da noite num `tar.gz` para o fornecedor. |
| 5. Scripts de shell | shebang, `chmod +x`, variáveis, `read`, `$1 $# $0`, `if`/`test`, `$?` e `exit`, `for` | **O healthcheck do plantão**: um script com argumentos e código de saída que o próprio jogo executa para conferir. |
| prova | | **O plantão de sexta** |

### LEP-2, Linux Essencial de Plantão: o servidor (014, 015)

Requer a LEP-1.

| módulo | aula | desafio (o caso) |
|---|---|---|
| 1. Hardware e kernel | `lscpu`, `free`, `lsblk`, `df`, `/proc`, `/sys`, `/dev`, módulos, o cgroup | **A máquina que diz ter 15 GB**: o container mostra o hardware do host; o limite de verdade está no cgroup (`memory.max`, `cpu.max`). |
| 2. Processos, logs e serviços | `systemctl` (status, restart, enable), `journalctl -u`, unit file, `/etc`, `/var/log` | **O serviço caiu de madrugada** (systemd): a configuração com erro, a porta tomada por um teste esquecido e o serviço que não volta depois do reboot. |
| 3. Rede | `ip addr`, `ip route`, `/etc/hosts`, `resolv.conf`, `getent`, `dig`, `ping`, `ss -ltn`, `curl -v` | **O site não abre: é DNS, rota, porta ou serviço?** Duas máquinas, três defeitos em fila. |
| 4. Usuários, grupos, sudo e SSH | `/etc/passwd`, `/etc/group`, `useradd`, `usermod -aG`, `passwd`, `su -`, `sudo` e `sudoers.d`, chaves SSH | **A dev nova começa segunda**: a conta, o grupo, o sudo só para reiniciar o serviço e o SSH recusado porque a pasta veio de backup com permissão errada. |
| 5. Permissões e propriedade | `ls -l`, `chmod` (octal e símbolos), `chown`, `umask`, setgid, sticky, links | **Permission denied no deploy**: o serviço como `loja` sem acesso ao log, a pasta do time sem setgid, a chave 644, o script 777. |
| prova | | **O servidor herdado** |

## O que o motor ganhou

- **Máquina `tipo: systemd`** (engine/systemd.go): o systemd como processo
  1, sem `--privileged`: só `CAP_SYS_ADMIN` para remontar o cgroup. O `/dev`
  continua o de sempre, então o aluno, root no container, não alcança os
  discos do computador. A fase espera o `systemctl is-system-running`
  antes do preparo.
- **Imagem 0.3**: Ubuntu não minimizado (man com as páginas,
  `/usr/share/doc` com o copyright de cada pacote), ssh, sudo, zip, xz,
  file, tree, systemd instalado. O histórico do juiz é o da máquina inteira
  (`/var/lib/sj/historico`), então os comandos depois de um `su - ana` contam.
- **`requer`** na lista de certificações: a primeira fase da LEP-2 só abre
  com a prova da LEP-1 em 3 estrelas.
- **`chave` + `comando`** no check `arquivo`: a linha `kernel=…` da ficha tem
  que valer o mesmo que o `uname -r` daquela máquina (que muda de aluno para
  aluno).
- O juiz confere o **resultado**, não a receita (spec do juiz no commit
  7e1365c): os desafios cobram estado (arquivo, permissão, processo, porta,
  serviço), e o histórico só nos passos de observar.

## O Livro de cada aula

3 a 5 páginas, cada uma com: o conceito, uma **figura** (SVG em
`web/public/figuras`), **destaques** nas partes de um comando ou de uma saída,
snippets com a saída real (capturada na imagem 0.3) e a demonstração do
Marcão. A última página liga ao trabalho ("Em produção"). A cola tem 6 a 9
linhas. Os casos são reproduzidos num container antes de virarem fase.
