# O tycoon do SRE Journey: viver de engenharia de plataforma

A história: você está liso e quer viver de engenharia de plataforma. O que
você aprende **roda de verdade** (as fases continuam sendo containers e um
k3s reais na sua máquina). Mas o dinheiro, a carreira e "prod" são o jogo
por cima disso. **Prod não é UI em cima de coisa real**: é um negócio
simulado, numa nuvem de mentira, que dá ou queima dinheiro.

Vídeo: [`demo/tycoon.mp4`](demo/tycoon.mp4).

![Entrega paga e produto indo para prod](demo/tycoon-entrega.png)

## O laço

1. **Fase = entrega (freela).** Paga `base × qualidade × prazo`:
   - **base**: `entrega.valor` no YAML (padrão `900 + 350 × ato`);
   - **qualidade**: as estrelas (1★ 60%, 2★ 85%, 3★ 100%);
   - **prazo**: em dias de jogo (`entrega.prazo_dias`; padrão: o tempo das três
     estrelas com 30% de folga). Na metade do prazo paga **+15%**; atrasado
     perde 8% por dia, até o piso de 40%.
   - Refazer a fase só paga a diferença para a melhor entrega: o cliente não
     paga duas vezes pelo mesmo serviço.
2. **O relógio.** 1 dia de jogo = 20 s reais. Ele só anda com alguém olhando,
   com uma fase em andamento ou com máquinas ligadas em prod. Todo dia sai o
   custo de vida (R$ 25). Fazer rápido é dinheiro.
3. **Entrevista = promoção.** As estrelas só deixam **tentar**
   (Estagiário 2★, Júnior I 3★, … Staff 48★). A entrevista tem 5 perguntas do
   que as fases ensinam (`engine/entrevistas.yaml`, opções embaralhadas) e
   passa com 4. Ela custa um dia, e quem reprova espera 3 dias até o RH ligar.
   O salário cai a cada 30 dias.
4. **Prod na Nuvenzinha.** Algumas entregas viram produto (`produto:` na fase):
   a página da cooperativa (Ato 0) e a loja (Ato 3). No console:
   - **demanda** com pico à noite, crescendo com a reputação até o tamanho do
     mercado (logística) e encolhendo se a reputação cai;
   - **eventos**: influencer, Black Friday, newsletter (×1,8 a ×3 por horas);
   - **máquinas**: micro, média, grande e **spot** (70% mais barata, pode
     sumir a qualquer hora);
   - **reserva** de 30 dias: 35% mais barata, mas paga as reservadas mesmo
     desligadas;
   - **receita** por pedido atendido, **fatura** diária, **pedido perdido**
     derruba a reputação;
   - uma dica por produto, da mais urgente ao elogio: fora do ar,
     perdendo pedidos, não aguenta o pico, utilização baixa (right-sizing),
     micros demais (máquina maior sai mais barata por pedido), hora de reservar.
5. **Bad ending.** Saldo abaixo de −R$ 2.000 (o cheque especial, com 1% de juros
   ao dia): "pobre e burro '97", e você vira motorista de aplicativo (há
   outros finais). Recomeçar zera o dinheiro e o cargo, mas as estrelas
   ficam: o que você aprendeu ninguém tira.

![Prod perdendo pedidos](demo/tycoon-sobrecarga.png)
![Contratado](demo/tycoon-entrevista.png)
![Bad ending](demo/tycoon-bad-ending.png)

## Onde mora

| peça | arquivo |
|---|---|
| regras (puras, testadas) | `engine/economia.go`, `engine/economia_test.go` |
| relógio, persistência (`~/.sre-journey/economia.json`), API `/api/eco/*` | `engine/eco_game.go` |
| perguntas das entrevistas | `engine/entrevistas.yaml` |
| tipos, dicas de FinOps, formato | `web/src/game/eco.ts` (+ teste) |
| Carreira & Grana (Banco Bão), entrevista, bad ending | `web/src/apps/Grana.tsx` |
| console da Nuvenzinha | `web/src/apps/Nuvem.tsx` |

O estado vai no snapshot (`eco`), serializado com o lock: o relógio e o
retrato não correm juntos. Avisos de dinheiro viram balões na bandeja.

## Próximos

- **Incidentes de prod como prova**: um alerta às 3h da manhã que abre uma
  fase curta, com máquinas reais (o "plantão"), e paga ou multa conforme o
  tempo de resposta (MTTR).
- **Autoscaling** (HPA) desbloqueado no Ato 3: a Nuvenzinha liga e desliga
  sozinha, mas cobra pela regra mal feita.
- **SLO e multa contratual**: o cliente da loja exige 99,5%; abaixo disso, crédito.
- **Propostas de emprego concorrentes** (salário × stack × plantão) e
  entrevistas de sistema (desenhar no viewport).
- O Marcão comentando o extrato.
- Good ending: a sua própria plataforma, com clientes.
