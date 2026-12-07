# Prod vivo: a Nuvenzinha de verdade (Gitea + Argo CD + observabilidade)

Data: 2026-12-06. Decisão do usuário: **cluster vivo entre as fases**. O que você commitou no Gitea continua lá na fase seguinte.

## Para que serve

Níveis de júnior em empresa média ou grande (a escada de escala: média = k8s + gateway). O aluno opera uma plataforma pronta, como no primeiro emprego, em vez de montá-la:

- a loja da Nuvenzinha (nginx na frente, uma API atrás) rodando no cluster;
- observabilidade mínima: Prometheus, Alertmanager e Grafana, com alertas reais;
- release mínima: o Gitea com o repositório `plataforma`, e o Argo CD sincronizando esse repositório no cluster.

Antes disso, na carreira normal, vem Docker e o próprio PC. Estes níveis são o topo, e servem também para testar a interoperabilidade das peças.

## O prod persistente

- Um nó k3s chamado **`prod`**, com nome e rótulo próprios (`sre-journey.prod`). Ele **não** é destruído quando a fase termina, sobrevive ao reinício do engine e é reencontrado pelo rótulo.
- Fases com `prod: true` usam esse nó, e a estação do aluno ganha o contexto `nuvenzinha`. As outras máquinas da fase continuam sendo criadas e destruídas como hoje.
- **Bootstrap único.** Na primeira vez, o engine aplica a plataforma base a partir de manifests embutidos (`engine/prod/`):
  - namespaces `gitea`, `argocd`, `monitoring` e `loja`;
  - Gitea com o repositório `plataforma` semeado, contendo apps/loja, monitoring/grafana (provisioning de datasource, dashboards e regras de alerta) e monitoring/prometheus;
  - Argo CD com uma `Application` apontando para o Gitea, com auto-sync e selfHeal.
- **Recriar prod.** Um botão (e um comando da API) apaga o nó e o volume e faz o bootstrap de novo, para quando o estado quebrar de vez. Ele pede confirmação.
- **Imagens.** As fases declaram `imagens:`. O engine leva essas imagens do Docker do host para o containerd do nó uma vez só, e elas ficam no volume persistente do prod.

## O evento da Nuvenzinha

O incidente do tycoon passa a poder ser real:

1. O roteiro dispara um evento com `falha:`, um script que o engine aplica no prod (por exemplo, trocar o upstream do nginx ou derrubar réplicas da API).
2. O alerta dispara de verdade no Alertmanager e no Grafana.
3. O Tims recebe a mensagem `ALERTA` com o botão **Atender**, que abre a fase. O Marcão volta mesmo escondido, como já faz com o que é sério.
4. A fase só fecha quando os alertas **resolvem** (o juiz consulta a API do Alertmanager) **e** a correção está **commitada no Gitea e sincronizada pelo Argo**.

A lição central é o **drift**. Um hotfix com `kubectl edit` resolve na hora, mas o selfHeal do Argo desfaz o que não está no git. A correção de verdade é o commit.

## Primeira fatia (ordem de construção)

1. **Motor**: o nó persistente, o bootstrap, a importação de `imagens:` e o comando "recriar prod". Teste: subir, reiniciar o engine e reencontrar o nó com o estado intacto.
2. **Aula: logs no cluster com grep**. `kubectl logs` com `-l`, `--since`, `--tail` e `-c`, com o pipeline grep/awk/sort da LEP-1 em cima dos logs do nginx (o pedido explícito: uma lição de grep antes).
3. **Aula: conhecendo o prod**. Grafana, Alertmanager, o repositório no Gitea, um commit pequeno e o Argo sincronizando. E o drift na prática: um `kubectl edit` que o Argo desfaz.
4. **Caso: Black Friday na Nuvenzinha**. Um evento derruba o checkout e o alerta dispara. O aluno vai ao Grafana (o painel aponta para um datasource que mudou de endereço: a conf do Grafana), procura nos logs do nginx o upstream que responde 502, corrige e espera os alertas baixarem. Depois commita a conf do Grafana e a correção no `plataforma`, e o Argo aplica.

## Juiz

Tudo pela API, sem ler o terminal:

- `api` no Alertmanager (`/api/v2/alerts`) para saber se o alerta está ativo ou resolvido;
- `comando` no nó prod para o git do Gitea (o commit tem a mudança) e para o status de sync e de saúde da `Application` do Argo;
- `kube` para réplicas e configmaps.

## Restrições medidas

- RAM: 15 GB no total e cerca de 8 GB disponíveis. O nó prod com toda a stack precisa de algo entre 3 e 4 GB. Vou medir na fatia 1.
- **Disco: só 7,3 GB livres (98%).** Antes de baixar Argo CD e Gitea, é preciso liberar espaço. Encontrei 30 GB em 174 volumes Docker órfãos, deixados por um vazamento do próprio engine: os containers eram removidos sem `v=1`. O vazamento está corrigido. A limpeza dos volumes antigos fica com o usuário.
