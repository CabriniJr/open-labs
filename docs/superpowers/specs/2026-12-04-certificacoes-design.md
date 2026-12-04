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

Próximas trilhas (fora desta fatia): rede por dentro (`ss`, `tcpdump`, `dig`)
e Kubernetes a fundo.
