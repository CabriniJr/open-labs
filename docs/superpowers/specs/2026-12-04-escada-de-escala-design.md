# Escada de escala: o porte da empresa decide o que se ensina

Pedido do usuário em 2026-12-04. Cada porte de empresa é uma escala de carga,
e cada escala traz o seu conteúdo, sempre em cima do anterior. O tycoon é a
moldura; o ensino segue a escada.

## A escada

| porte | onde você está | a escala | o que se ensina |
|---|---|---|---|
| 🏚️ garagem | freela, sozinho, PC + rack improvisado | uma máquina | Linux, processo, rede; **rodar na máquina**; **systemd** (o serviço que sobe sozinho) |
| 🏢 empresa pequena (um andar) | iFomi | um node, poucos serviços | **container** (`docker run`, imagem, registry); **docker compose num node**; a primeira observabilidade em **compose** (ou systemd) |
| 🏬 empresa média (um prédio) | a próxima empresa | vários nodes, muitos times | **Kubernetes**; uma stack de observabilidade que escala; **gateway/ingress**; Helm |
| 🌎 multinacional (vários núcleos) | a última | várias regiões | arquitetura para **grandes cargas**: filas, cache, sharding, multi-região, escalabilidade |

A ordem técnica é máquina → container → compose num node → Kubernetes.
Quando o pedido diz "pod" aqui, leio container (`docker run`); Kubernetes de
verdade fica no degrau da empresa média.

## O que muda na campanha de hoje

Hoje, depois do Linux, o tutorial já vai direto para Kubernetes (ato 1, no
cargo de Estagiário), e as fases da iFomi rodam em k3s. Pela escada:

1. **Garagem (tutorial + plantão da cooperativa):** fica o ato 0 (Linux).
   Entra uma fase de **systemd** depois de "Quando o serviço não sobe": o
   servidor em Go vira uma unit que sobe no boot e volta sozinha quando cai.
2. **Novo ato "Containers":** `docker run`, imagem e tag, `Dockerfile`, volume,
   rede entre containers, `docker compose` com a loja (web + api + estoque) num
   node. Ele substitui o Kubernetes como fim do tutorial e é a base da iFomi.
3. **iFomi (empresa pequena):** as duas fases de observabilidade são refeitas
   em **compose**: Prometheus e Grafana num `compose.yaml` no node da iFomi,
   achando a imagem no Docker Hub do mesmo jeito (o método não muda). O alerta
   continua igual, só que o reload passa a ser `docker compose restart`. A
   vaga da sala de servidores fica igual.
4. **O ato Kubernetes (1.1–1.8)** vai para a **empresa média**, com o case
   "a iFomi cresceu e não cabe num node". O conteúdo não se perde, só muda de
   lugar e de motivo. Ali entram depois a observabilidade que escala e o
   gateway.
5. **Multinacional:** só roteiro por enquanto (`em_breve`).

## Custo e riscos

- Fases a escrever: systemd (1), o ato Containers (~5), as duas da iFomi em
  compose. O ato k8s só muda de projeto e de cargo.
- As máquinas do jogo já são containers. Docker dentro do nó pede um nó com
  daemon próprio (DinD) ou podman; precisa de um spike antes, como foi feito
  com o k3s.
- Saves de quem já fez fases k8s continuam valendo (o id das fases não muda).
