# Certificações: o mesmo fluxo de ensino, mais fundo e fora do tycoon

Pedido do usuário em 2026-12-04. São trilhas desconectadas do tycoon: o PDI
ensina e os desafios cobram mais fundo que a campanha. Quem passa ganha a
certificação, que aumenta a aura e o conhecimento do jogador. A trilha
também é o lugar para amadurecer as ferramentas, o ecossistema de estudo, o
viewport e a demonstração do Marcão; depois isso vai para a campanha.

## O que é uma certificação

`engine/certificacoes.yaml`: `id`, `sigla`, `titulo`, `emissor` (uma
instituição inventada), `descricao`, `aura` (quanto rende), `habilita`
(conhecimento: vira capacidade, igual ao `habilita` das fases) e `fases`, em
ordem. A última fase da lista é a prova.

As fases moram em `engine/niveis/c-<sigla>-<ordem>-<slug>.yaml`, com
`certificacao: <id>`:

| papel | YAML | como joga |
|---|---|---|
| aula (PDI) | `modo: par` | passo a passo com o Marcão, sem relógio, todo passo com `fala` e `dica` |
| desafio | normal | relógio, dicas e estrelas, como na campanha, mas sem pagamento |
| prova | `prova: true` | sem dica, sem cola e com o Livro fechado. Passa quem conclui dentro do `tempo_max` |

## Regras

- **Fora do tycoon:** a fase de certificação não paga, não gasta horas do
  relógio da empresa e não é trancada por cargo, empresa ou entrevista. O
  que tranca é o tutorial (o básico) e a fase anterior da trilha.
- **Passar na prova** (concluir sem dica e dentro do tempo) grava
  `Eco.Certificados[id] = dia`, soma as capacidades e gera "+N de aura".
  Prova fora do tempo pode ser refeita.
- **A aura do jogador** é a soma das certificações. Ela aparece no app 🎓
  Certificações e no diploma.
- **Demonstração coerente:** toda página tem a demo do Marcão (já cobrado),
  e um teste novo exige que a demo use pelo menos um comando que a página
  manda anotar. A demo mostra o conceito que a página ensina, não outro.

## UI

- Novo app 🎓 **Certificações**:
  - a lista das trilhas, cada uma com os passos (aula · desafio · prova), o
    estado de cada um e "Jogar";
  - o diploma de quem passou.
- As fases de certificação saem da lista de Níveis da campanha.
- Na prova, a Faculdade abre direto o desafio (sem aula), sem botão de dica
  e sem Colas.

## A primeira: LPP-1 · Linux de Plantão: processos por dentro

Emissor inventado: Instituto Pinguim de Plantão. Roda na imagem atual, sem
nada novo.

1. **Aula** `/proc`, o processo por dentro:
   - `echo $$` e `/proc/<pid>/status` (State: R, S, T, Z);
   - `/proc/<pid>/fd`, o arquivo `(deleted)` e esvaziar pelo fd;
   - parar e continuar um processo (`kill -STOP` / `-CONT`).
2. **Desafio** "Disco cheio, e o du não acha":
   - um serviço segura um log apagado de 30 MB;
   - a tarefa é achá-lo pelo `/proc/*/fd` e esvaziar o arquivo **sem
     reiniciar o serviço**.
3. **Prova:** um serviço congelado (State T) e outro segurando um log apagado,
   com relógio, sem dica e com o Livro fechado.

   Antes da prova entra um segundo desafio, "A porta ocupada por um
   fantasma": um processo disfarçado de `[kworker]` segura a 8080 e um pai
   disfarçado o ressuscita (`ss -ltnp`, `/proc/<pid>/exe`, PPid, matar o pai
   antes do filho). A prova passa a juntar os três casos, em 15 min.

## A segunda: OTP-1 · Observabilidade de Plantão: o Collector por dentro

Pedido de 2026-12-04: casos mais enrolados, no estilo das provas de
certificação, com foco em duas trilhas (Linux e OpenTelemetry). Emissor
inventado: Academia do Sinal Aberto. Duas máquinas: `coletor` (o Collector
oficial, `otelcol-contrib` v0.166.0) e `loja` (um emissor OTLP/HTTP em
Python que manda traces, métricas e logs, com CPF e token de propósito).

1. **Aula:** conferir o download pelo `.sha256` publicado (que só traz o
   hash), instalar, `validate`, abrir o receiver para a rede (o padrão é
   localhost), pôr o exporter no pipeline, teste de fumaça com curl, apontar
   a loja para o Collector.
2. **Desafio "Tá tudo verde":** quatro defeitos em fila (porta gRPC na loja,
   receiver em localhost, exporter fora do pipeline, serviço sem nome).
3. **Desafio "O e-mail do jurídico":** LGPD e custo no Collector:
   `attributes` (apaga cliente.cpf), `transform` com OTTL (mascara token e
   CPF), `filter` (/saude e DEBUG), `memory_limiter` primeiro da fila.
4. **Prova:** o Collector não sobe (o exporter prometheus na 8888, a porta
   da telemetria interna dele), receiver em 127.0.0.1, logs sem pipeline e
   a loja sem mandar logs, mais a política de privacidade. 15 min.

## O que a engine ganhou para isso

- `baixar:` numa fase: um arquivo oficial (https) com sha256, baixado uma
  vez para o volume `sj-cache` (montado em `/var/cache/sj` em toda máquina)
  e conferido antes de usar. Download pela metade nunca vira cache.
- `anexos:` arquivos compartilhados entre fases, em `engine/anexos/`
  (o emissor da loja, os "systemctl de bolso" `coletor` e `loja`).
- O check `arquivo` aceita `ultimas: N` (só as N últimas linhas, o que chegou
  depois da correção) e `sem:` (uma regex que não pode aparecer).
- Estrela de certificação não conta para cargo; na prova o Marcão só fala as
  armadilhas da própria fase (as genéricas ensinam o caminho).

Próximas trilhas: rede por dentro (`ss`, `tcpdump`, `dig`) e Kubernetes a
fundo.
