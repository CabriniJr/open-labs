/**
 * O controle de congestionamento do TCP, uma rodada (um RTT) por vez.
 *
 * Modelo próprio, escrito das RFCs: Slow Start, Congestion Avoidance e Fast
 * Recovery (RFC 5681), janela inicial de 10 segmentos (RFC 6928), CUBIC
 * (RFC 9438), HyStart do Linux (`tcp_cubic.c`) e HyStart++ (RFC 9406). A ideia
 * de comparar os perfis "RFC / Linux / Windows / livro-texto" vem do simulador
 * do B&BLab (Prof. Fábio H. Cabrini); o código e o texto daqui são outros.
 *
 * O gargalo é um enlace com BDP segmentos "no fio" e uma fila de `buffer`
 * segmentos antes dele. O que passa de BDP espera na fila e soma atraso ao RTT;
 * o que passa de BDP + buffer é descartado — a perda que o TCP enxerga como
 * três ACKs duplicados. Tudo é determinístico: a mesma configuração e as mesmas
 * injeções dão as mesmas rodadas.
 *
 * Granularidade: uma rodada é um RTT. Dentro do RTT o kernel cresce a janela a
 * cada ACK; aqui o efeito acumulado do RTT é aplicado de uma vez, como nos
 * livros e nos gráficos de cwnd × RTT.
 */

export type Fase = "slow-start" | "conservative" | "avoidance" | "recovery";
export type SaidaDoSlowStart = "perda" | "hystart" | "hystart++";
export type Evitacao = "reno" | "cubic";

/** O que fez a rodada mudar de rumo. */
export type Evento =
  | "perda-no-gargalo"
  | "tres-dupacks"
  | "timeout"
  | "hystart"
  | "hystart++"
  | "ssthresh"
  | "fim-da-css"
  | "fim-da-recuperacao";

export type Injecao = "tres-dupacks" | "timeout";

export interface Caminho {
  /** Produto banda × atraso, em segmentos: quanto cabe "no fio". */
  readonly bdp: number;
  /** A fila do roteador antes do gargalo, em segmentos. */
  readonly buffer: number;
  /** O RTT sem fila, em ms. */
  readonly rttBase: number;
}

export interface ConfigTcp {
  /** Janela inicial, em segmentos. */
  readonly iw: number;
  /** ssthresh da conexão nova; `Infinity` é o padrão real (RFC 5681 §3.1). */
  readonly ssthreshInicial: number;
  readonly saida: SaidaDoSlowStart;
  readonly evitacao: Evitacao;
  /** `null`: sem gargalo modelado — só há perda quando alguém injeta. */
  readonly caminho: Caminho | null;
  /** Tamanho do segmento, em bytes (só muda as contas em bytes e Mbps). */
  readonly mss: number;
  /** A janela anunciada pelo receptor: a cwnd nunca passa dela. */
  readonly rwnd: number;
}

export interface Rodada {
  /** 0 é o estado da conexão recém-aberta; 1, 2… são RTTs. */
  readonly n: number;
  readonly cwnd: number;
  readonly ssthresh: number;
  readonly fase: Fase;
  readonly evento: Evento | null;
  /** RTT medido nesta rodada, em ms (base + o atraso da fila). */
  readonly rtt: number;
  /** Segmentos esperando na fila do gargalo. */
  readonly fila: number;
  /** Vazão útil, em Mbps. */
  readonly vazao: number;
  /** CUBIC: a janela no último evento de congestionamento. */
  readonly wmax: number | null;
  /** Segundos desde a abertura. */
  readonly tempo: number;
  /** O que aconteceu, numa frase curta. */
  readonly nota: string;
}

// RFC 9438 §5: C = 0,4 e β = 0,7. α = 3(1−β)/(1+β) é a região amigável ao Reno.
export const CUBIC_C = 0.4;
export const CUBIC_BETA = 0.7;
export const CUBIC_ALPHA = (3 * (1 - CUBIC_BETA)) / (1 + CUBIC_BETA);
export const RENO_BETA = 0.5;
// Linux: o HyStart só atua a partir de 16 segmentos (`hystart_low_window`).
export const HYSTART_JANELA_MINIMA = 16;
// RFC 9406 §4.2: limiar de atraso = clamp(RTT/8, 4 ms, 16 ms); N_RTT_SAMPLE = 8;
// Conservative Slow Start cresce 1/4 por RTT durante 5 rodadas.
export const HSPP_AMOSTRAS = 8;
export const CSS_DIVISOR = 4;
export const CSS_RODADAS = 5;

export type PerfilId = "rfc" | "linux" | "windows" | "livro";

export interface Perfil {
  readonly id: PerfilId;
  readonly nome: string;
  readonly resumo: string;
  readonly config: ConfigTcp;
}

export const CAMINHO_PADRAO: Caminho = { bdp: 40, buffer: 40, rttBase: 40 };

const base = { mss: 1460, rwnd: 1024, caminho: CAMINHO_PADRAO } as const;

export const PERFIS: Readonly<Record<PerfilId, Perfil>> = {
  rfc: {
    id: "rfc",
    nome: "RFC 5681 (Reno)",
    resumo: "IW = 10, ssthresh = ∞. Slow Start until the first loss, then +1 segment per RTT and half the window on each loss.",
    config: { ...base, iw: 10, ssthreshInicial: Infinity, saida: "perda", evitacao: "reno" },
  },
  linux: {
    id: "linux",
    nome: "Linux (CUBIC + HyStart)",
    resumo: "HyStart leaves Slow Start when the RTT starts to rise — before the queue overflows. CUBIC then grows along a cubic curve back to the last loss point.",
    config: { ...base, iw: 10, ssthreshInicial: Infinity, saida: "hystart", evitacao: "cubic" },
  },
  windows: {
    id: "windows",
    nome: "Windows (CUBIC + HyStart++)",
    resumo: "HyStart++ (RFC 9406) slows down instead of stopping: 5 RTTs of Conservative Slow Start (×1.25 per RTT), then CUBIC.",
    config: { ...base, iw: 10, ssthreshInicial: Infinity, saida: "hystart++", evitacao: "cubic" },
  },
  livro: {
    id: "livro",
    nome: "Textbook (IW 1, ssthresh 64)",
    resumo: "The 1990s textbook picture: one segment, a fixed threshold of 64 and no bottleneck. Losses only happen when you inject them.",
    config: { ...base, caminho: null, iw: 1, ssthreshInicial: 64, saida: "perda", evitacao: "reno" },
  },
};

export const capacidade = (c: Caminho): number => c.bdp + c.buffer;
export const filaDe = (c: Caminho, cwnd: number): number => Math.max(0, Math.min(cwnd, capacidade(c)) - c.bdp);
export const rttDe = (c: Caminho | null, cwnd: number, rttSemCaminho = 40): number => (c === null ? rttSemCaminho : c.rttBase * (1 + filaDe(c, cwnd) / c.bdp));
/** RFC 9406 §4.2 (e o Linux): o atraso extra que conta como "a fila começou a crescer". */
export const limiarDeAtraso = (c: Caminho): number => Math.min(Math.max(c.rttBase / 8, 4), 16);
/** A cwnd em que a fila soma o limiar ao RTT: onde o HyStart percebe. */
export const pontoDeDeteccao = (c: Caminho): number => c.bdp + Math.ceil((limiarDeAtraso(c) / c.rttBase) * c.bdp);
const mbps = (cfg: ConfigTcp, cwnd: number): number => {
  const rtt = cfg.caminho?.rttBase ?? 40;
  const janela = cfg.caminho === null ? cwnd : Math.min(cwnd, cfg.caminho.bdp);
  return (janela * cfg.mss * 8) / (rtt / 1000) / 1e6;
};

const r = (v: number) => Math.round(v);

interface Estado {
  cwnd: number;
  ssthresh: number;
  fase: Fase;
  wmax: number | null;
  cwndPrior: number;
  epoca: { t0: number; k: number; origem: number; west: number } | null;
  tempo: number;
  css: number;
  /** HyStart++ só vale no Slow Start inicial (RFC 9406 §4). */
  inicial: boolean;
}

/**
 * Simula `rodadas` RTTs. `injecoes` mapeia o número da rodada para um evento
 * forçado pelo leitor (três ACKs duplicados ou um timeout) naquela rodada.
 */
export function simular(cfg: ConfigTcp, rodadas: number, injecoes: ReadonlyMap<number, Injecao> = new Map()): Rodada[] {
  const c = cfg.caminho;
  const beta = cfg.evitacao === "cubic" ? CUBIC_BETA : RENO_BETA;
  const s: Estado = {
    cwnd: cfg.iw,
    ssthresh: cfg.ssthreshInicial,
    fase: cfg.iw >= cfg.ssthreshInicial ? "avoidance" : "slow-start",
    wmax: null,
    cwndPrior: 0,
    epoca: null,
    tempo: 0,
    css: 0,
    inicial: true,
  };
  const foto = (n: number, rtt: number, evento: Evento | null, nota: string): Rodada => ({
    n,
    cwnd: s.cwnd,
    ssthresh: s.ssthresh,
    fase: s.fase,
    evento,
    rtt,
    fila: c === null ? 0 : filaDe(c, s.cwnd),
    vazao: mbps(cfg, s.cwnd),
    wmax: s.wmax,
    tempo: s.tempo,
    nota,
  });
  const saida: Rodada[] = [
    foto(0, rttDe(c, s.cwnd), null, `Connection open: cwnd = ${cfg.iw}, ssthresh = ${Number.isFinite(cfg.ssthreshInicial) ? cfg.ssthreshInicial : "∞"}.`),
  ];

  /** Um evento de congestionamento: o ssthresh cai por β; no CUBIC, W_max é lembrado. */
  const congestionar = (): number => {
    const emVoo = s.cwnd;
    if (cfg.evitacao === "cubic") {
      // RFC 9438 §4.7, convergência rápida: perder antes do W_max anterior cede banda.
      s.wmax = s.wmax !== null && emVoo < s.wmax ? (emVoo * (1 + CUBIC_BETA)) / 2 : emVoo;
      s.cwndPrior = emVoo;
    }
    s.ssthresh = Math.max(Math.floor(emVoo * beta), 2);
    s.epoca = null;
    s.inicial = false;
    return emVoo;
  };

  const perda = (evento: "tres-dupacks" | "perda-no-gargalo"): string => {
    const emVoo = congestionar();
    // Reno infla a janela com os 3 dupACKs (RFC 5681 §3.2, passo 2); o CUBIC dos
    // kernels usa PRR e já trabalha com a janela reduzida.
    s.cwnd = cfg.evitacao === "cubic" ? s.ssthresh : s.ssthresh + 3;
    s.fase = "recovery";
    const porque = evento === "perda-no-gargalo" ? `${r(emVoo)} in flight > ${capacidade(c!)} the path holds: the queue overflows, 3 duplicate ACKs` : "3 duplicate ACKs (injected)";
    return `${porque} → fast retransmit, ssthresh = ${cfg.evitacao === "cubic" ? "0.7" : "½"} × ${r(emVoo)} = ${s.ssthresh}.`;
  };

  const rodadaCubic = (rttS: number): string => {
    if (s.epoca === null) {
      const wmax = s.wmax ?? s.cwnd;
      // Abaixo de W_max, K é o tempo para voltar a ele; acima (saída do HyStart
      // sem perda), a curva começa já convexa, com origem na própria cwnd.
      const k = s.cwnd < wmax ? Math.cbrt((wmax - s.cwnd) / CUBIC_C) : 0;
      s.epoca = { t0: s.tempo, k, origem: Math.max(wmax, s.cwnd), west: s.cwnd };
    }
    const e = s.epoca;
    // RFC 9438 §4.2: o alvo é W_cubic(t + RTT).
    const t = s.tempo - e.t0 + rttS;
    const alvo = CUBIC_C * (t - e.k) ** 3 + e.origem;
    e.west += e.west >= s.cwndPrior ? 1 : CUBIC_ALPHA;
    if (alvo < e.west) {
      s.cwnd = Math.max(s.cwnd, e.west);
      return `CUBIC (Reno-friendly region): cwnd → ${r(s.cwnd)}.`;
    }
    s.cwnd = Math.min(Math.max(alvo, s.cwnd), 1.5 * s.cwnd);
    const onde = Math.abs(s.cwnd - e.origem) < 1 ? "plateau at W_max" : s.cwnd < e.origem ? "concave, approaching W_max" : "convex, probing above W_max";
    return `CUBIC (${onde}): cwnd → ${r(s.cwnd)}, t = ${t.toFixed(2)} s, K = ${e.k.toFixed(2)} s.`;
  };

  const rodadaSlowStart = (): { evento: Evento | null; nota: string } => {
    const alvo = Math.min(s.cwnd * 2, cfg.rwnd);
    if (c !== null && cfg.saida !== "perda" && (cfg.saida === "hystart" || s.inicial)) {
      const minimo = cfg.saida === "hystart" ? HYSTART_JANELA_MINIMA : HSPP_AMOSTRAS;
      const ponto = Math.max(s.cwnd, pontoDeDeteccao(c), minimo);
      // A fila só soma o limiar ao RTT se o buffer comportar tantos segmentos;
      // com fila rasa, a perda chega antes do sinal de atraso.
      const detectavel = pontoDeDeteccao(c) <= capacidade(c);
      if (detectavel && ponto <= alvo && ponto < s.ssthresh) {
        s.cwnd = ponto;
        const ms = limiarDeAtraso(c).toFixed(1);
        if (cfg.saida === "hystart") {
          s.ssthresh = ponto;
          s.fase = "avoidance";
          s.epoca = null;
          s.inicial = false;
          return { evento: "hystart", nota: `HyStart: the RTT rose by ${ms} ms (a queue of ${r(filaDe(c, ponto))}) → ssthresh = cwnd = ${ponto}, before any loss.` };
        }
        s.fase = "conservative";
        s.css = 0;
        return { evento: "hystart++", nota: `HyStart++: the RTT rose by ${ms} ms → Conservative Slow Start at cwnd = ${ponto}; ssthresh stays ∞.` };
      }
    }
    if (alvo >= s.ssthresh) {
      s.cwnd = s.ssthresh;
      s.fase = "avoidance";
      s.epoca = null;
      return { evento: "ssthresh", nota: `cwnd reached ssthresh = ${r(s.ssthresh)} → Congestion Avoidance.` };
    }
    s.cwnd = alvo;
    return { evento: null, nota: `Slow Start: cwnd doubles → ${r(s.cwnd)}.` };
  };

  for (let n = 1; n <= rodadas; n++) {
    const rtt = rttDe(c, s.cwnd);
    const injetado = injecoes.get(n);
    let evento: Evento | null = null;
    let nota: string;

    if (injetado === "timeout") {
      congestionar();
      s.cwnd = 1;
      s.fase = "slow-start";
      evento = "timeout";
      nota = `Retransmission timeout (injected): ssthresh = ${s.ssthresh}, cwnd → 1. Slow Start again.`;
    } else if (injetado === "tres-dupacks") {
      evento = "tres-dupacks";
      nota = perda(evento);
    } else if (c !== null && s.fase !== "recovery" && s.cwnd > capacidade(c)) {
      evento = "perda-no-gargalo";
      nota = perda(evento);
    } else if (s.fase === "slow-start") {
      ({ evento, nota } = rodadaSlowStart());
    } else if (s.fase === "conservative") {
      s.cwnd = Math.min(s.cwnd + Math.max(1, Math.floor(s.cwnd / CSS_DIVISOR)), cfg.rwnd);
      s.css += 1;
      if (s.css >= CSS_RODADAS) {
        s.ssthresh = s.cwnd;
        s.fase = "avoidance";
        s.epoca = null;
        s.inicial = false;
        evento = "fim-da-css";
        nota = `${CSS_RODADAS} rounds of Conservative Slow Start with a high RTT → ssthresh = cwnd = ${r(s.cwnd)}.`;
      } else {
        nota = `Conservative Slow Start ${s.css}/${CSS_RODADAS}: +¼ → cwnd ${r(s.cwnd)}.`;
      }
    } else if (s.fase === "avoidance") {
      if (cfg.evitacao === "cubic") nota = rodadaCubic(rtt / 1000);
      else {
        s.cwnd += 1;
        nota = `Reno: +1 segment per RTT → cwnd ${r(s.cwnd)}.`;
      }
      s.cwnd = Math.min(s.cwnd, cfg.rwnd);
    } else {
      s.cwnd = s.ssthresh;
      s.fase = "avoidance";
      evento = "fim-da-recuperacao";
      nota = `Recovery done: cwnd = ssthresh = ${r(s.ssthresh)}.`;
    }

    s.tempo += rtt / 1000;
    saida.push(foto(n, rtt, evento, nota));
  }
  return saida;
}

/** A primeira rodada em que algo aconteceu, para o filme saber onde cortar. */
export const primeira = (rs: readonly Rodada[], ...eventos: Evento[]): number => rs.findIndex((x) => x.evento !== null && eventos.includes(x.evento));
