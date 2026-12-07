# Roteiro das certificações LEP (Linux Essencial de Plantão)

Trilha de Linux que continua depois do tutorial. Segue os objetivos do exame LPI Linux Essentials (010), com texto e casos originais. São duas certificações; a LEP-2 só abre com a prova da LEP-1 feita com 3 estrelas ou mais.

Cada módulo tem duas fases:

- **Aula, em par.** O Marcão conduz passo a passo, sem relógio. O Livro traz figura, destaques, snippets com saída real e uma página "Em produção".
- **Desafio.** Um caso de trabalho, com relógio, estrelas e dicas que custam estrela.

O juiz confere o **resultado** (arquivo, pasta, estado da máquina), não a receita: `touch` ou `>`, `cd` antes ou caminho completo, tudo vale.

## LEP-1: o terminal de trabalho

| # | Fase | Tipo | O que se aprende / o caso | Status |
|---|---|---|---|---|
| 1 | A máquina e o que roda nela | aula | kernel × espaço do usuário, distros e LTS, pacotes (`dpkg`), licenças | pronta |
| 2 | A ficha da auditoria | desafio | A Segurança pede a ficha do servidor. O banner diz Debian 9, o inventário é de 2019 e um `openssl` falso no PATH mente a versão. Tudo sai da máquina: `os-release`, `uname`, `dpkg`, `type -a`. | pronta |
| 3 | A linha de comando e a ajuda | aula | como o shell lê uma linha, aspas, variáveis e `export`, `--help`, `man`, `help` | pronta |
| 4 | O backup que ninguém consegue rodar | desafio | O runbook do estagiário esquece o `export`, o script parte o "relatório final.csv" no espaço e perde a data. É preciso consertar o script, não só copiar à mão. | pronta |
| 5 | Arquivos, caminhos e curingas | aula | caminho absoluto e relativo, ocultos, `mkdir -p`, `cp -a`, `mv`, curingas, `find`, link simbólico e o `-n` do `ln` | pronta |
| 6 | O deploy das releases | desafio | A loja caiu no deploy: faltou o `.env` oculto. O aluno faz o rollback trocando a seta do `current`, corrige a release, publica de novo, deixa só 3 releases e apaga os core dumps. Um vigia mostra se a loja está no ar. | pronta |
| 7 | Dados: redirecionar, filtrar e empacotar | aula | stdin/stdout/stderr, `>` `2>` `2>&1` `\|`, pipeline grep → awk → sort → uniq, regex, `zcat`, `tar` | pronta |
| 8 | O relatório do incidente das 3h | desafio | O aluno conta os 500 da madrugada, a rota e o IP que mais tomaram erro. A pegadinha: metade da noite está no log girado `.gz`. Pelo `access.log` dá 30; a resposta certa é 69. | pronta |
| 9 | Scripts: o terminal que trabalha sozinho | aula | shebang, `chmod +x` e `./`, `$1` `$#` `"$@"`, `$?` e `exit`, `if` com `test`, `for`. O aluno escreve os scripts no nano. | pronta |
| 10 | O healthcheck que sempre diz ok | desafio | O painel está verde com o cache fora do ar. O healthcheck não confere o próprio teste, não tem permissão de rodar e trava no host que não responde. O jogo roda o script do aluno contra serviços no ar, fora do ar e mudos. | pronta |
| 11 | O plantão de sexta | prova | Seis chamados, um de cada canto: link para uma release que não existe; log de 40 MB aberto por um serviço que não pode parar (apagar não libera o disco); versão do pacote; contagem na madrugada com o log girado; um script com o contrato do monitoramento (o `grep -c` sai com 1 quando conta zero); pacote com o `.env` oculto. | pronta |

## LEP-2: o servidor (máquinas com systemd de verdade)

| Módulo | Aula | Caso |
|---|---|---|
| Hardware e recursos | memória, CPU, disco, cgroup | Um serviço morre por OOM: limite de memória e CPU |
| Serviços | `systemctl`, `journalctl`, unit files | Um serviço caiu por três motivos ao mesmo tempo: erro de config, porta ocupada e não habilitado no boot |
| Rede | IP, rota, DNS, portas, `ss`, `curl` | Dois nós: é DNS, rota, porta ou o serviço? |
| Usuários e acesso | usuários, grupos, `sudo`, SSH | A chave SSH é recusada por permissão errada na home |
| Permissões | `chmod`, `chown`, setgid, umask | Pasta de log com dono errado, chave 600 e um script 777 |
| Prova | | O servidor herdado |

Depois das duas certificações vem o tycoon, como incentivo para continuar entre os níveis. Ele será desenhado junto com você antes de ser feito.
