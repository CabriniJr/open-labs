# O tycoon do SRE Journey: viver de engenharia de plataforma

A história: você está liso e quer viver de engenharia de plataforma. O que
você aprende **roda de verdade** (as fases continuam sendo containers e um
k3s reais na sua máquina). Mas o dinheiro, a carreira e "prod" são o jogo
por cima disso. **Prod não é UI em cima de coisa real**: é um negócio
simulado, numa nuvem de mentira, que dá ou queima dinheiro.

Vídeo: [`demo/tycoon.mp4`](demo/tycoon.mp4). Para onde vai: [`plataforma.md`](plataforma.md).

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
3. **Emprego.** As estrelas só deixam **tentar**
   (Estagiário 2★, Júnior I 3★, … Sênior 34★). Desempregado, a entrevista tem
   5 perguntas do que as fases ensinam (`engine/entrevistas.yaml`, opções
   embaralhadas) e passa com 4; custa um dia, e quem reprova espera 3 dias até
   o RH ligar. O salário cai a cada 30 dias. Empregado, há dois jeitos de subir
   (veja *Carreira*).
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

## Carreira: PDI, avaliação, demissão e a bifurcação

- **Ciclo de avaliação** (a cada 30 dias, se o ciclo tiver pelo menos 10):
  nota base 70; +8 por entrega no prazo (até 3), −12 por atrasada; por produto,
  **SLO** do ciclo (pedidos atendidos ÷ pedidos feitos; a loja promete 99,5%,
  a página 99%): −20 se furou, +5 se cumpriu; incidente resolvido em mais de
  6 h de jogo (MTTR) −10, rápido +3; incidente aberto há mais de 6 h −15.
  A Carreira mostra a nota "se fosse hoje", com os motivos.
  - ≥ 80: destaque, tira uma advertência. 50–79: ok.
  - < 50: **advertência**. Duas: **demitido**.
- **📋 PDI com o Marcão**: 3 perguntas, passa com 2, não falta. Só uma vez por
  ciclo, depois de uma avaliação com nota ≥ 70. Seguro, mas devagar.
- **💼 Entrevista em outro lugar**: 5 perguntas, passa com 4, custa um dia,
  paga **10% a mais** e não depende do Marcão. Se reprovar empregado, **40% de
  chance** dele ver o seu "open to work": demissão.
- **Sênior: a bifurcação**, sem volta:
  - **👥 Gestão** (Coordenador 2 bots, Gerente 4): bots plantonistas para
    escalar nos produtos; eles resolvem em ~2 h o que o alerta pegar.
  - **🧠 Especialista** (Staff, Principal): "fodasse custo", a empresa paga a
    fatura da Nuvenzinha; o plantão segura os incidentes pequenos e você só
    entra nos grandes (SEV1).

## Incidentes e observabilidade

Prod quebra sozinha: 12% de chance por dia por produto ligado, e um em cada
quatro é **grande** (efeito dobrado). Três tipos, cada um com sintoma e a ação
que resolve, e o jogador escolhe pelo sintoma:

| incidente | sintoma | ação |
|---|---|---|
| deploy com bug | parte dos pedidos voltando 500 | ⏪ rollback |
| vazamento de memória | a capacidade derrete com as horas | 🔄 reiniciar |
| gateway de pagamento lento | metade das vendas não fecha, reputação escorre | 🔌 circuit breaker |

Ação errada não resolve e conta uma hora a mais no MTTR.

**Observabilidade** é um interruptor por produto (R$ 6/dia), que só destrava
depois de aprender na fase real (`habilita: [observabilidade]` no YAML; hoje
*Sua primeira stack*). Com ela, o incidente chega como **🚨 ALERTA** na hora,
e o console mostra demanda, erro, utilização e o gráfico. Sem ela, o console
fica cego (só fatura e receita) e você só fica sabendo quando o **cliente
reclama no Twitter**, ~10 h depois: MTTR ruim, nota ruim.

O que roda na máquina é de verdade (as fases); o que vai para prod é o sim. A
regra para destravar coisas em prod é sempre a mesma: aprender na fase real
primeiro.

![Carreira: ciclo, PDI e entrevista fora](demo/carreira-1-grana.png)
![Cliente reclamou: incidente sem observabilidade](demo/carreira-4-acao-errada.png)
![Sênior: gestão ou especialista](demo/carreira-10-trilha.png)
![Prod perdendo pedidos](demo/tycoon-sobrecarga.png)
![Contratado](demo/tycoon-entrevista.png)
![Bad ending](demo/tycoon-bad-ending.png)

## Onde mora

| peça | arquivo |
|---|---|
| regras (puras, testadas) | `engine/economia.go`, `engine/economia_test.go` |
| carreira: cargos, trilha, avaliação, PDI, entrevistas | `engine/carreira.go`, `engine/carreira_test.go` |
| incidentes, observabilidade, bots | `engine/incidentes.go` |
| relógio, persistência (`~/.sre-journey/economia.json`), API `/api/eco/*` | `engine/eco_game.go` |
| perguntas das entrevistas | `engine/entrevistas.yaml` |
| tipos, dicas de FinOps, formato | `web/src/game/eco.ts` (+ teste) |
| Carreira & Grana (Banco Bão), entrevista, bad ending | `web/src/apps/Grana.tsx` |
| console da Nuvenzinha | `web/src/apps/Nuvem.tsx` |

O estado vai no snapshot (`eco`), serializado com o lock: o relógio e o
retrato não correm juntos. Avisos de dinheiro viram balões na bandeja.

Vídeo da carreira (PDI, cliente reclamando, ação errada, observabilidade):
[`demo/carreira.mp4`](demo/carreira.mp4).

## Próximos

- **Uma fase de observabilidade de verdade** (OpenTelemetry Collector,
  Prometheus e alerta rodando nas máquinas), que vira a capacidade
  `observabilidade` em prod no lugar de *Sua primeira stack*.
- **Incidente grande como prova** para o especialista: um SEV1 abre uma fase
  curta com máquinas reais, e paga ou multa conforme o MTTR.
- **Gestão de verdade**: agenda dos bots (plantão por turno, férias, burnout),
  1:1s e contratação.
- **Autoscaling** (HPA) desbloqueado no Ato 3: a Nuvenzinha liga e desliga
  sozinha, mas cobra pela regra mal feita.
- **Multa contratual** no SLO furado (hoje só pesa na avaliação).
- **Propostas de emprego concorrentes** (salário × stack × plantão) e
  entrevistas de sistema (desenhar no viewport).
- O Marcão comentando o extrato.
- Good ending: a sua própria plataforma, com clientes.
