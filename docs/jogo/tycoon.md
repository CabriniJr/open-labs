# O tycoon do SRE Journey: viver de engenharia de plataforma

A história: você está liso e quer viver de engenharia de plataforma. O que
você aprende **roda de verdade** (as fases continuam sendo containers e um
k3s reais na sua máquina). Mas o dinheiro, a carreira e "prod" são o jogo
por cima disso. **Prod não é UI em cima de coisa real**: é um negócio
simulado, numa nuvem de mentira, que dá ou queima dinheiro.

Vídeo: [`demo/tycoon.mp4`](demo/tycoon.mp4). Para onde vai: [`plataforma.md`](plataforma.md).

![Entrega paga e produto indo para prod](demo/tycoon-entrega.png)

## A plataforma da empresa (desde a iFomi)

A partir de Júnior I chega uma proposta pelo 💬 **Tims** (o chat da firma).
Na empresa você não escreve as apps: roda as apps dos times de dev e monta
a plataforma onde eles vivem. O app 🏢 **Empresa** mostra o escritório em
pixel art com o calendário andando, o placar de cada time (SLA, toil,
deploys) e a sala de servidores.

- Cada vaga da sala (`engine/empresas.yaml`) é uma capacidade, como a
  Observabilidade. Ela só entra em prod depois do desafio dela feito.
- Peça em prod melhora os placares de quem adotou: SLA visível, menos toil,
  mais deploys. Um problema num time sem observabilidade vira 🔥 (ninguém
  sabe o que é); com ela vira 🔔 (o alerta chega ao time e ele age).
- Peça em prod também quebra: os eventos do roteiro
  (`engine/roteiros/ifomi.yaml`) têm escolhas no Tims, cada uma com o custo
  explicado (retenção × disco × cardinalidade).
- O custo mensal sai do orçamento de plataforma; o que estoura sai do seu
  bônus. Tudo puro e testado em `engine/plataforma.go` e `engine/roteiro.go`.
- O Marcão sempre vai junto para a empresa nova, cada vez mais inconformado.

## O laço

1. **Fase = entrega (freela).** Paga `base × qualidade × prazo`:
   - **base**: `entrega.valor` no YAML (padrão `900 + 350 × ato`);
   - **qualidade**: as estrelas (1★ 60%, 2★ 85%, 3★ 100%);
   - **prazo**: em dias de jogo (`entrega.prazo_dias`; padrão: um dia a cada
     4 min do tempo das três estrelas, mais um de folga). Na metade do prazo paga **+15%**; atrasado
     perde 8% por dia, até o piso de 40%.
   - Refazer a fase só paga a diferença para a melhor entrega: o cliente não
     paga duas vezes pelo mesmo serviço.
2. **O tempo anda com as ações.** 1 dia de jogo = **8 horas de trabalho**
   (das 9h às 17h). Cada comando digitado nas máquinas da fase custa horas,
   conforme o que faz (a engine lê o histórico do bash; `engine/tempo.go`):

   | ação | custa |
   |---|---|
   | olhar (`ls`, `cat`, `kubectl get`/`logs`/`describe`, o resto) | 5 min |
   | editar arquivo (`vim`, `> arquivo`, `sed -i`) | 10 min |
   | testar (`curl`, `wget`, `nc`, `kubectl port-forward`) | 15 min |
   | mexer em serviço (`systemctl restart`…) | 15 min |
   | instalar pacote, `docker run/push/pull` | 30 min |
   | rollback (`kubectl rollout undo`) | 30 min |
   | build de imagem, mudança no cluster (`kubectl apply/scale/set/…`, `helm install`) | 1h |
   | `sj deploy` (prod, em breve) | 2h |

   Gastou as 8 horas, vira o dia: custo de vida (R$ 25), fatura, salário no
   fim do mês, e prod simula em passos de 24 min (um deploy de 2 h não pula o
   pico). Parado com a fase aberta (ou com prod ligado), o relógio anda
   devagar: 1 hora a cada 45 s. A bandeja mostra `dia 3 · ⏱ 5h30` e a etiqueta
   do que o último comando custou. Testar é caro; não testar é mais.
3. **Emprego.** As estrelas só deixam **tentar**
   (Estagiário 2★, Júnior I 3★, … Sênior 34★). Desempregado, a entrevista tem
   5 perguntas do que as fases ensinam (`engine/entrevistas.yaml`, opções
   embaralhadas) e passa com 4; custa um dia, e quem reprova espera 3 dias até
   o RH ligar. O salário cai a cada 30 dias. Empregado, há dois jeitos de subir
   (veja *Carreira*).
4. **Prod na Nuvenzinha.** Algumas entregas viram produto (`produto:` na fase):
   a página da cooperativa (Ato 0) e a loja (Ato 3). No console:
   - **demanda** com pico à noite, crescendo com a **aura** (a reputação) até o tamanho do
     mercado (logística) e encolhendo se a aura cai;
   - **eventos**: influencer, Black Friday, newsletter (×1,8 a ×3 por horas);
   - **máquinas**: micro, média, grande e **spot** (70% mais barata, pode
     sumir a qualquer hora);
   - **reserva** de 30 dias: 35% mais barata, mas paga as reservadas mesmo
     desligadas;
   - **receita** por pedido atendido, **fatura** diária, **pedido perdido**
     derruba a aura;
   - uma dica por produto, da mais urgente ao elogio: fora do ar,
     perdendo pedidos, não aguenta o pico, utilização baixa (right-sizing),
     micros demais (máquina maior sai mais barata por pedido), hora de reservar.
5. **Bad ending.** Saldo abaixo de −R$ 2.000 (o cheque especial, com 1% de juros
   ao dia): "pobre e burro '97", e você vira motorista de aplicativo (há
   outros finais). Recomeçar zera o dinheiro e o cargo, mas as estrelas
   ficam: o que você aprendeu ninguém tira.

## Curva: começa barato, depois as contas chegam

No tutorial você mora com a família: custo de vida de R$ 5/dia e nenhuma
conta fixa. Entregou duas fases, **acabou a moleza**: você sai de casa, o
custo de vida vai a R$ 15/dia e todo dia 30 chegam aluguel (R$ 600), internet
(R$ 100) e celular (R$ 50). O Banco Bão mostra as contas do mês.

## O Marcão no tycoon

Ele não some quando a fase acaba (`web/src/buddy/tycoon.ts`): comenta alerta
de prod, cliente reclamando, ação errada no incidente (e explica o sintoma),
avaliação do ciclo, promoção, contratação, "open to work", contas chegando,
salário, cheque especial, spot sumindo, pico de tráfego, o dia acabando e o
primeiro build/apply/rollback (quanto custa e por quê). Nas coisas sérias ele
volta sozinho mesmo escondido ("eu sei que você me escondeu, mas isso aqui é
sério"), com botão para abrir a Nuvenzinha ou o Banco Bão. No painel do
incidente há **🧔 Pergunta pro Marcão**: ele explica o raciocínio do sintoma
(`buddy/licoes.ts`), e fica um pouco mais impaciente.

![O Marcão explicando o sintoma do incidente](demo/marcao-licao-incidente.png)

## Carreira: PDI, avaliação, demissão e a bifurcação

- **Ciclo de avaliação** (a cada 30 dias, se o ciclo tiver pelo menos 10):
  nota base 70; +8 por entrega no prazo (até 3), −12 por atrasada; por produto,
  **SLO** do ciclo (pedidos atendidos ÷ pedidos feitos; a loja promete 99,5%,
  a página 99%): −20 se furou, +5 se cumpriu; incidente resolvido em mais de
  2 h de trabalho (MTTR) −10, rápido +3; incidente aberto há mais de 2 h −15.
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
| gateway de pagamento lento | metade das vendas não fecha, aura escorre | 🔌 circuit breaker |

Ação errada não resolve e conta uma hora a mais no MTTR.

**Observabilidade** é um interruptor por produto (R$ 6/dia), que só destrava
depois de aprender na fase real (`habilita: [observabilidade]` no YAML; hoje
*Sua primeira stack*). Com ela, o incidente chega como **🚨 ALERTA** na hora,
e o console mostra demanda, erro, utilização e o gráfico. Sem ela, o console
fica cego (só fatura e receita) e você só fica sabendo quando o **cliente
reclama no Twitter**, umas 3 h de trabalho depois: MTTR ruim, nota ruim. Ação de
incidente também gasta tempo: a certa meia hora, a errada uma hora.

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
| tempo por ação (custo de cada comando) | `engine/tempo.go`, `engine/tempo_test.go` |
| relógio, persistência (`~/.sre-journey/economia.json`), API `/api/eco/*` | `engine/eco_game.go` |
| perguntas das entrevistas | `engine/entrevistas.yaml` |
| tipos, dicas de FinOps, formato | `web/src/game/eco.ts` (+ teste) |
| Carreira & Grana (Banco Bão), entrevista, bad ending | `web/src/apps/Grana.tsx` |
| console da Nuvenzinha | `web/src/apps/Nuvem.tsx` |

O estado vai no snapshot (`eco`), serializado com o lock: o relógio e o
retrato não correm juntos. Avisos de dinheiro viram balões na bandeja.

Vídeo da carreira (PDI, cliente reclamando, ação errada, observabilidade):
[`demo/carreira.mp4`](demo/carreira.mp4). Vídeo do tempo por ação:
[`demo/tempo-por-acao.mp4`](demo/tempo-por-acao.mp4).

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


## A Aura

A reputação do produto aparece como **✨ aura** (o meme): por dentro é a mesma
reputação de 0 a 100 da engine, por fora vale ×10 (0 a 1000). Mudança que se
nota sobe flutuando no console (**+30 aura** verde, **-200 aura** vermelha,
tremendo); acima de 900 a barra vira arco-íris (aura infinita). Quedas grandes
fazem o Marcão comentar, e na primeira vez ele explica o meme e a métrica.
Regras em `web/src/game/aura.ts` (testado).
