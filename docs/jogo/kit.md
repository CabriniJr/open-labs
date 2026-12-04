# O kit: construir na mão, reusar depois

A ideia de jogo de montar (construir uma peça pequena na mão e depois usar ela
dentro de algo maior) aplicada a plataforma: o que você constrói numa fase
vira **peça do seu kit** e volta pronto nas próximas, e na próxima empresa.
Configurou o repo de release uma vez? No projeto seguinte ele já vem
configurado, do jeito que você deixou, e o desafio é o que se monta em cima.

## Regras da casa

- **Só open source, tudo local.** As ferramentas sobem nas máquinas do jogo
  (Gitea, Jenkins, OpenBao, Distribution, Argo CD…), sem nuvem de ninguém e
  sem conta em serviço externo.
- **TUI primeiro.** Quando a ferramenta tem interface de terminal (lazygit,
  k9s, htop), é ela que o jogador usa; o viewport mostra o que acontece por
  baixo. Interface web só quando a ferramenta não tem outra (o Jenkins, por
  exemplo), e aí no Navegador do jogo.

## Como funciona

- Uma fase com `produz:` captura, quando é concluída, a pasta indicada da
  máquina (texto, até 120 arquivos e 256 KB) e grava no save do jogador:
  `~/.sre-journey/usuarios/<você>/kit/<id>.json`.
- Uma fase com `usa: [id]` sobe a máquina com a **sua** versão por cima dos
  arquivos que ela traria. Sem a peça (save novo, `-tudo-liberado`), fica a da
  fase: nada tranca por causa do kit.
- O kit é do jogador, não do emprego: troca de empresa e ele vai junto.
- O app **🧰 Kit** lista as peças, de onde vieram, onde voltam e os arquivos.
  Os Níveis mostram em cada fase o que ela deixa e o que ela usa; os projetos
  mostram ferramentas, peças que reusam e peças que deixam.
- O Marcão comenta a peça nova ("você não refaz: você reusa").

```yaml
produz:
  id: servidor-coop            # a-z, 0-9, -
  titulo: O servidor da cooperativa
  descricao: O main.go que você terminou…
  no: node-1                   # de onde sai (e para onde volta, se a fase tiver essa máquina)
  caminho: site                # relativo a /root
usa: [servidor-coop]
```

Hoje: **O primeiro servidor** produz o servidor da cooperativa, e **Cliente e
servidor** sobe o seu `main.go`.

## A corrente dos projetos

Cada projeto (`engine/projetos.yaml`) declara `ferramentas`, `pecas` (o que
deixa no kit) e `usa` (peças de antes). Um teste garante que a corrente fecha:
nenhum projeto usa peça que nada antes produz.

servidor da cooperativa → **O deploy de sexta** (Gitea, lazygit, registry:
repo de release, manifesto versionado) → **A esteira** (Jenkins: Jenkinsfile
padrão, shared library, agente) → **O cofre** (OpenBao: cofre configurado,
esteira com cofre) → **Do zero ao deploy em 10 minutos** (junta tudo num
template de serviço) → **Git manda no cluster** (Argo CD em cima do template).

## Imagens que faltam

As máquinas não têm internet. Para os projetos novos as imagens precisam
trazer: git, lazygit, k9s e htop na `sre-journey/node`; e imagens próprias
para Gitea, Jenkins (com os plugins de pipeline já instalados), OpenBao e o
registry, importadas no k3s como a `node` já é.
