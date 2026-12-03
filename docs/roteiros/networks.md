# Roteiro do handbook de redes

O contrato de conteúdo do *Networks Visual Handbook*: um roteiro por lab — a
pergunta, o mal-entendido, a mídia, o showcase, a simulação, o que a altura
significa no 3D, os ícones, as correlações e o critério de pronto. O de forma
está em `.claude/skills/openlabs-lab/SKILL.md`. Atualize este arquivo no mesmo
PR que cria ou muda um lab.

## Por que existe

Nasceu da Global Solution 2026.2 da FIAP (CitizenTech): **acesso gratuito à
educação tecnológica**. O cenário é a rede de um telecentro comunitário — um
lugar gratuito do bairro onde quem não tem computador nem internet aprende
tecnologia. O lugar é o pretexto; o assunto é **como os protocolos funcionam**.

## As regras que valem para todo lab deste handbook

1. **Uma pergunta, um mal-entendido**, como no handbook de OTel.
2. **O dado vem do modelo.** Endereços, etiquetas 802.1Q, TTL, a linha da ACL
   e a tradução do NAT saem de `packages/network-domain`. O filme, a
   simulação e os comandos do Packet Tracer são três leituras do mesmo modelo.
3. **Todo capítulo traz o mesmo passo no Cisco Packet Tracer**: os comandos,
   a saída esperada e o print da equipe quando existir. A saída é a forma
   esperada, não uma captura; o print é a prova.
4. **A altura no 3D é o andar em que o aparelho decide**: hosts no chão (0),
   switch — camada 2 — acima (16), roteador — camada 3 — mais acima (32),
   provedor e internet no topo (48).
5. **A cor do pacote é o protocolo** (`TOM_DO_PROTOCOLO`); vermelho é o que
   foi barrado ou se perdeu. As VLANs são regiões neutras com o número no rótulo.

## Ícones (`ICONES_REDE`)

| ícone | papel |
|---|---|
| `router` | R1 e o ISP |
| `switch` | SW1 |
| `ap` | o ponto de acesso Wi-Fi |
| `laptop`, `pc` | hosts |
| `server` | o servidor do OpenLabs |
| `isp`, `web` | o provedor e o servidor na internet |

## Fase 1 — uma rede que se atravessa

#### telecentro-network — *What happens when a learner joins the telecentre Wi-Fi* · disponível (filme + 3D + livre)
- **Pergunta.** O que acontece, protocolo por protocolo, entre o notebook entrar no Wi-Fi e abrir uma página?
- **Mal-entendido.** "VLAN é só um rótulo" / "o notebook já sabe o próprio IP" / "um 192.168 navega sem NAT" / "a ACL escolhe a melhor regra" / "bloquear um lado deixa o outro passar".
- **Modelo.** `network-domain/telecentro/`: `vlsm` calcula as sub-redes por necessidade; `percorrer(origem, alvo, serviço, {acl, nat})` devolve os saltos com o quadro (MACs, etiqueta 802.1Q, IPs, TTL, portas), o veredito e a linha da ACL que decidiu; `dora` são as quatro mensagens do DHCP; `ios.ts` gera a configuração de R1, SW1 e ISP e as saídas esperadas.
- **Showcase.** `filmeDaRede`: sete capítulos — a rede (VLANs e trunk), DHCP, DNS, HTTP, NAT, ACL e SSH. O painel mostra a camada em foco, o quadro decodificado no salto em curso e o passo no Packet Tracer. **Interativo:** "ACL on the Wi-Fi" e "NAT to the ISP" refazem o filme.
- **Simulação (livre).** `RedeLab`: de quem, para quem, qual serviço; a tabela salto a salto, o veredito, a saída do Command Prompt; e as abas do material (plano de endereçamento e configurações).
- **Contraparte real.** `labs/telecentro-network/README.md`: montagem no Packet Tracer e a lista de prints. A rede montada (vistas lógica e física) está em `labs/telecentro-network/entrega/telecentro-equipe-10.pkt` (Packet Tracer 9.0.1), com as running-configs lidas dos aparelhos ao lado; os prints em `apps/site/public/network/packet-tracer/` alimentam o lab (`PRINTS`) e o PDF de entrega.
- **Pronto quando.** Testes do modelo e do filme verdes, `qa:labs` passando nos dois modos, e os prints da equipe registrados em `PRINTS`. Feito em 13/11/2026: os sete capítulos têm print real.

#### how-a-switch-learns · a fazer (do B&BLab: Switch Ethernet · Tabela CAM)
Um switch começa sem saber nada: inunda, aprende pelo MAC de origem, esquece com o tempo e quando o enlace cai. **Mídia:** modelo de estado (`interactive-core`), a tabela protagoniza. **Altura:** hosts no chão, o switch em 16; a tabela CAM vira prateleira no teto do switch.

#### subnetting-by-need · a fazer
Dividir uma /24 pelo número de pessoas de cada setor, e ver o que quebra quando um setor cresce.

## Fase 2 — sair do prédio

#### too-big-for-the-next-link · a fazer (do B&BLab: IP · Fragmentação e PMTUD)
O mesmo pacote num caminho com MTUs diferentes: IPv4 fragmenta no roteador ou, com DF=1, recebe ICMP 3/4; IPv6 só fragmenta na origem, depois do ICMPv6 Packet Too Big; o black hole quando o ICMP é filtrado. **Mídia:** filme com o pacote protagonista (o papelzinho que se parte). **Cuidado ao portar** (ver `docs/qa/2026-12-03-bblab-validacao.md`): o pacote descartado não segue adiante, a descoberta leva uma rodada por gargalo, e IPv6 não admite enlace abaixo de 1280 B.

#### every-router-draws-the-same-map · a fazer (do B&BLab: OSPF e Dijkstra)
Hello, LSA inundado, todos com o mesmo grafo, cada um roda Dijkstra a partir de si. **Mídia:** especializado; o que é novo aqui é a inundação, não o Dijkstra. Correlação com `shortest-path` (algoritmos): o mesmo Dijkstra, agora distribuído.

#### daemon-or-container · a fazer (do B&BLab: Daemon × Container na nuvem)
Um serviço no host e outro num contêiner atrás do mesmo IP público: portas, NAT do Docker e o que o firewall do host enxerga. **Mídia:** filme + 3D.

#### nat-table · a fazer
Várias conversas ao mesmo tempo atrás de um endereço público: a tabela de PAT com portas diferentes.

## Fase 3 — quem fala com quem

#### acl-order · a fazer
Mover uma linha da ACL e ver o que passa a vazar ou a quebrar.

## Fase 4 — dividir o cano

#### congestion-window — *Why TCP slows down on purpose* · disponível (filme + 3D + simulação)
- **Pergunta.** Como o TCP descobre a velocidade de um caminho que ele não enxerga, e por que três pilhas reais fazem isso de jeitos diferentes?
- **Mal-entendido.** "Slow start é lento" / "o ssthresh inicial é 64" / "o TCP só desacelera depois de perder" / "todo TCP corta pela metade" / "buffer maior é menos problema" (`MAL_ENTENDIDOS_DO_CONGESTIONAMENTO`, cada um com a RFC).
- **Modelo.** `network-domain/congestionamento/modelo.ts`, escrito das RFCs: Slow Start, Congestion Avoidance e Fast Recovery (RFC 5681), IW 10 (RFC 6928), CUBIC com região amigável ao Reno e convergência rápida (RFC 9438), HyStart do Linux e HyStart++ (RFC 9406). Um RTT por rodada; o gargalo tem BDP no fio e uma fila antes dele (capacidade = BDP + fila, RTT = base·(1 + fila/BDP)). Perfis: RFC (Reno), Linux (CUBIC + HyStart), Windows (CUBIC + HyStart++) e o livro dos anos 90 (IW 1, ssthresh 64, sem gargalo). `simular(cfg, n, injeções)` é puro: perda e timeout injetados entram num mapa rodada → evento.
- **Showcase.** `filmeDoCongestionamento`: o caminho (emissor, roteador com a fila, receptor), a janela viajando a cada RTT e o gráfico cwnd × RTT crescendo uma coluna por rodada, na cor da fase. Os capítulos saem dos eventos do modelo (slow start, HyStart, overshoot, perda, recuperação, avoidance). **Interativo:** trocar a pilha (RFC / Linux / Windows) refaz o filme.
- **3D.** A altura de cada coluna **é** a cwnd, em segmentos; a viga vermelha flutua na capacidade do caminho (a coluna que passa dela perdeu pacote) e a viga de conduto no BDP. O roteador fica no andar 32, como em todo o handbook; a fila mora no teto dele.
- **Simulação (livre).** `CongestaoLab`: Next RTT / Run, perder um pacote (3 ACKs duplicados), timeout, os perfis e um Custom com IW, ssthresh inicial, saída do slow start, Reno/CUBIC, MSS, BDP, fila e RTT base. O gráfico (`GraficoCwnd`) mostra ssthresh e W_max em escada e as linhas de BDP e capacidade; a nota avisa quando a fila é rasa demais para o HyStart enxergar.
- **Ícones.** `laptop` (emissor), `server` (receptor), `router`.
- **Crédito.** A ideia de comparar RFC / Linux / Windows / livro vem do simulador TCP do B&BLab (Prof. Dr. Fábio Henrique Cabrini, CC BY-NC-ND 4.0). Nada do código ou do texto foi copiado; o modelo é outro.
- **Pronto quando.** 19 testes do modelo e 8 do filme verdes (plano e iso com os mesmos tempos; alturas proporcionais à cwnd), e2e `congestion-window.spec.ts`, `qa:labs` sem falha nem alerta. Feito em 03/12/2026.

#### the-receivers-window · a fazer (do B&BLab: TCP · Janela deslizante)
A outra metade: rwnd, janela zero, persist timer, Nagle e Clark, RTO pela RFC 6298 com Karn. Completa o `congestion-window` — a janela efetiva é min(cwnd, rwnd). **Mídia:** filme com os segmentos protagonistas + simulação de eventos.

## Correlações

- ← `host-and-kubernetes-signals` (OTel): o IP de origem que muda entre agent e gateway é o mesmo fenômeno do NAT.
- ← `reading-an-otlp-payload` (OTel): o que viaja dentro do TCP depois que a rede faz a sua parte.
- `congestion-window` ↔ `backpressure-and-drops` (OTel): a fila que enche e descarta é a mesma ideia, no Collector em vez do roteador.
- `every-router-draws-the-same-map` ↔ `shortest-path` (algoritmos): o mesmo Dijkstra.
