# Validação dos simuladores do B&BLab

**Data:** 2026-12-03 · **Objeto:** os 10 simuladores de
[fabiocabrini/bblab](https://github.com/fabiocabrini/bblab) (Prof. Dr. Fábio
Henrique Cabrini, CC BY-NC-ND 4.0), lidos no código-fonte e conferidos contra as
RFCs e contra contas feitas à mão. **Por quê:** antes de levar qualquer um deles
para um lab do OpenLabs, é preciso saber se o modelo está certo.

**Licença.** CC BY-NC-ND não permite distribuir versões modificadas, e o
OpenLabs é Apache-2.0 + CC BY-SA. Por isso nenhum código nem texto do B&BLab
entra aqui. O que foi portado (`labs/congestion-window`) é uma reimplementação
feita a partir das RFCs, com crédito ao B&BLab pela ideia. Para reaproveitar
algo literalmente, é preciso autorização do autor ou uma mudança de licença.

## Resumo

| simulador | veredito | achados |
|---|---|---|
| TCP · Controle de congestionamento | correto | caso de borda no HyStart com fila rasa |
| Switch Ethernet · Tabela CAM | correto | — |
| IP · Fragmentação e PMTUD | **bug** | o pacote descartado segue adiante no IPv4 com DF=1; enlace de 576 B no modo IPv6 |
| TCP · Janela deslizante | correto | — |
| OSPF · Estado de enlace e Dijkstra | correto (simplificado) | Hello e LSA são narração |
| Dijkstra · Aula interativa | correto | link de documentação quebrado no README |
| Daemon × Container na nuvem | correto | — |
| Intel 4004 | correto | — |
| C · Operadores bit a bit | correto para a faixa pedida | entrada negativa não é barrada |
| Série de Fourier · Onda quadrada | impreciso | RMS do erro com N alto; painel preso ao preset |

## Achados

### 1. Fragmentação e PMTUD: o pacote descartado continua andando (bug)

`fragmentacao-pmtud-simulator.html`, no ramo "IPv4 PMTUD com DF=1" (por volta da
linha 527).

**O que acontece.** Quando `pktSize > lk.mtu`, o simulador registra o descarte
com ICMP 3/4, mas **não interrompe o laço**. O mesmo pacote então:

- aparece "encaminhado" nos enlaces seguintes;
- gera um segundo ICMP no próximo enlace menor. No cenário `basic`, um pacote de
  1500 B gera ICMP em 1492 e de novo em 576.

A retentativa usa `min()` de todos os MTUs vistos nessa passada. Isso esconde
que o PMTUD real (RFC 1191) leva **uma rodada por gargalo**: primeiro a fonte
aprende 1492, reenvia, e só então aprende 576.

**Correção.** Interromper o laço (`break`) depois do ICMP. Depois, repetir a
descoberta com o novo tamanho até o pacote chegar ao destino, uma rodada por
gargalo.

### 2. Fragmentação e PMTUD: enlace de 576 B no modo IPv6 (erro conceitual)

Os cenários `basic` e `df` têm um enlace com MTU 576, e o modo IPv6 roda sobre
eles. A RFC 8200, seção 5, exige que todo enlace IPv6 tenha MTU de **pelo menos
1280 B**. Um enlace de 576 não pode carregar IPv6 sem uma camada de adaptação.

**Correção.** No modo IPv6, usar 1280 como mínimo ou avisar que o cenário é
inválido.

### 3. TCP congestionamento: HyStart com fila rasa (caso de borda)

O HyStart só pode sair do slow start se o RTT subir o limiar de
clamp(RTT/8, 4, 16) ms **antes** de a fila transbordar. Com fila rasa, o ponto
de detecção fica além da capacidade BDP + fila. O simulador não verifica isso e
pode mostrar o HyStart "acertando" num caminho em que a perda viria primeiro.

O modelo do OpenLabs (`pontoDeDeteccao ≤ capacidade`) trata esse caso, que
virou o exercício 4 do "Break it". O resto confere: as constantes da RFC 9438
(C = 0,4, β = 0,7) e da RFC 9406.

### 4. Fourier: RMS do erro e painel (imprecisão)

- Com N = 50 harmônicos, o simulador mostra RMS de 0,0758, quando o valor
  analítico é cerca de 0,0637. A causa são 400 pontos de amostragem, poucos para
  a 99ª harmônica. Amostrar com pelo menos ~10 pontos por período da maior
  harmônica, ou calcular o erro analiticamente, resolve.
- O painel de explicação trava no preset mais próximo de N em vez de descrever
  o N escolhido.

### 5. Bit a bit: entrada negativa

O campo `a` declara `min="1"`, mas o valor digitado não é validado em `init()`.
Com `a` negativo, `a >>= 1` é deslocamento aritmético: −1 >> 1 = −1, e
`while (a)` nunca termina. Em C isso depende da implementação, então vale como
exercício, mas o simulador deveria barrar a entrada ou explicar o que acontece.

### 6. Dijkstra: link quebrado no README

A tabela do README aponta a documentação do Dijkstra para
`redes/dijkstra/None`.

### 7. OSPF: simplificações (não são bugs)

Dijkstra está correto, com relaxamento passo a passo e reconstrução de caminho.
As fases "Hello" e "LSA" são narrativas: o grafo já é global desde o início, e
não há DR/BDR, número de sequência nem idade de LSA, nem áreas. Para uma aula
introdutória isso basta. Um lab que quiser ensinar inundação de LSA precisa
modelar o banco de cada roteador.

## O que está bom

- **Switch/CAM:** aprendizado pelo MAC de origem, flush da tabela quando o
  enlace cai, MAC localmente administrado no flooding; o ARP segue a RFC 826,
  com merge flag.
- **Janela deslizante:** simulador de eventos discretos cuidadoso. Segue a
  RFC 6298 na ordem certa, com o algoritmo de Karn, persist timer com backoff, e
  Nagle e Clark conforme a RFC 9293, seção 3.8.6.
- **4004 e daemon × container:** sem divergências nas instruções e nos fluxos
  conferidos.

## O que foi portado

`labs/congestion-window` (fase 4 do handbook de redes): modelo próprio, filme 2D
e 3D, e simulação. Ver `docs/roteiros/networks.md`. Os demais entraram no roadmap
como `coming`, com as correções acima anotadas no roteiro.
