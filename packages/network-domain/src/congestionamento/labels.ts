import type { MalEntendidoDeRede } from "../telecentro/labels.js";

/**
 * O que as pessoas costumam acreditar sobre o controle de congestionamento, e o
 * que a especificação diz. Cada linha é um erro que o lab foi feito para desmontar.
 */
export const MAL_ENTENDIDOS_DO_CONGESTIONAMENTO: readonly MalEntendidoDeRede[] = [
  {
    crenca: "Slow start is slow: the window grows a little at a time.",
    spec: "In slow start cwnd grows by up to one segment per ACK, so it roughly doubles every round trip — exponential growth until ssthresh or a loss (RFC 5681, section 3.1).",
    fonte: "https://www.rfc-editor.org/rfc/rfc5681#section-3.1",
  },
  {
    crenca: "A new connection starts with a small, fixed ssthresh like 64 segments.",
    spec: "The initial ssthresh SHOULD be set arbitrarily high, so the path itself sets it on the first loss; modern stacks also start with 10 segments, not 1 (RFC 5681 section 3.1; RFC 6928).",
    fonte: "https://www.rfc-editor.org/rfc/rfc6928",
  },
  {
    crenca: "TCP only slows down after it loses a packet.",
    spec: "HyStart (Linux) and HyStart++ (Windows, RFC 9406) watch the round-trip time: when it rises by more than clamp(RTT/8, 4 ms, 16 ms), the queue is filling and slow start ends before anything is dropped.",
    fonte: "https://www.rfc-editor.org/rfc/rfc9406#section-4.2",
  },
  {
    crenca: "Every TCP halves its window on a loss.",
    spec: "Reno halves it (β = 0.5); CUBIC, the default in Linux and Windows, reduces it to 70% (β = 0.7) and grows back along a cubic curve centred on the window where the loss happened (RFC 9438, section 4.6).",
    fonte: "https://www.rfc-editor.org/rfc/rfc9438#section-4.6",
  },
  {
    crenca: "A bigger router buffer means fewer problems.",
    spec: "Past the bandwidth–delay product a buffer adds only queueing delay: the link is already full, so a fuller queue raises the RTT without raising throughput (RFC 7567, section 2).",
    fonte: "https://www.rfc-editor.org/rfc/rfc7567#section-2",
  },
];
