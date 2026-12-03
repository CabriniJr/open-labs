import { center, connect, film, line, pt, through, type Box, type Director, type Film, type Tone } from "@ovh/motion";
import { ICONES_REDE as I } from "../icones/icones.js";
import { capacidade, PERFIS, simular, type Caminho, type ConfigTcp, type Evento, type Fase, type PerfilId, type Rodada } from "./modelo.js";

/**
 * O filme do controle de congestionamento, derivado de `simular()`.
 *
 * Em cima, o caminho: o emissor, o roteador com a fila dentro dele e o
 * receptor do outro lado do gargalo. A cada RTT a janela inteira viaja
 * (uma ficha com o tamanho dela), a fila enche ou esvazia, e os ACKs voltam.
 * Embaixo, o gráfico que todo livro mostra — cwnd por RTT — crescendo uma
 * coluna por rodada, na cor da fase em que o TCP estava.
 *
 * Os capítulos não são escritos: saem dos eventos do modelo (sair do Slow
 * Start, perder, recuperar). Trocar o perfil refaz o filme.
 *
 * Duas plantas do mesmo filme, com os mesmos verbos e as mesmas durações:
 * `plano` para o palco e `iso` para o 3D. No 3D a altura de cada coluna É a
 * janela, em segmentos; a capacidade do caminho é uma parede de vidro atrás
 * delas — a coluna que fura a parede é a que perdeu pacote. O roteador fica um
 * andar acima dos hosts, como em todo lab deste handbook (camada 3 decide).
 */

export type Planta = "plano" | "iso";

export interface OpcoesDoCongestionamento {
  readonly perfil: PerfilId;
}

export interface DetalheDoCongestionamento {
  readonly perfil: PerfilId;
  readonly caminho: Caminho;
  readonly rodada: Rodada;
  /** As rodadas até esta, para o painel desenhar o gráfico no mesmo instante do palco. */
  readonly historico: readonly Rodada[];
}

export const LARGURA_DO_CONGESTIONAMENTO = 1280;
export const ALTURA_DO_CONGESTIONAMENTO = 720;

/**
 * O caminho do filme: RTT longo e buffer raso, onde os perfis se separam.
 * Com 120 ms de RTT o relógio do CUBIC anda o bastante para a curva aparecer;
 * com fila de 20 segmentos, o HyStart percebe a fila (limiar de 15 ms) logo
 * antes de ela transbordar.
 */
export const CAMINHO_DO_FILME: Caminho = { bdp: 100, buffer: 20, rttBase: 120 };
export const RODADAS_DO_FILME = 30;

/** A cor da coluna diz a fase; vermelho é a rodada em que houve perda. */
export const TOM_DA_FASE = { "slow-start": "kind-1", conservative: "kind-3", avoidance: "conduit", recovery: "live" } as const satisfies Record<Fase, Tone>;

export const NOME_DA_FASE: Readonly<Record<Fase, string>> = {
  "slow-start": "Slow Start",
  conservative: "Conservative Slow Start",
  avoidance: "Congestion Avoidance",
  recovery: "Fast Recovery",
};

export const configDoFilme = (perfil: PerfilId): ConfigTcp => ({ ...PERFIS[perfil].config, caminho: CAMINHO_DO_FILME });
export const rodadasDoFilme = (perfil: PerfilId): Rodada[] => simular(configDoFilme(perfil), RODADAS_DO_FILME);

const B = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

const CAIXA = {
  emissor: B(60, 150, 230, 104),
  roteador: B(520, 120, 260, 164),
  receptor: B(1010, 150, 210, 104),
} as const;

/**
 * A fila mora dentro do roteador: uma barra que enche até a fração do buffer
 * ocupada (no 3D, uma laje no telhado do roteador). A moldura é o buffer vazio.
 */
const FILA = B(CAIXA.roteador.x + 22, CAIXA.roteador.y + CAIXA.roteador.h - 48, CAIXA.roteador.w - 44, 24);
const FILA_ISO = B(CAIXA.roteador.x + 22, CAIXA.roteador.y + CAIXA.roteador.h / 2 - 12, CAIXA.roteador.w - 44, 24);

const GRAFICO = B(60, 326, 1160, 306);
const BASE_Y = GRAFICO.y + GRAFICO.h - 22;
const TOPO_Y = GRAFICO.y + 40;
/** A calha da esquerda guarda os rótulos das linhas de referência; o chip do capítulo fica abaixo dela. */
const X0 = GRAFICO.x + 230;
const X1 = GRAFICO.x + GRAFICO.w - 24;
/** A linha das colunas no 3D (o chão do palco é o plano x–y do filme). */
const FILA_ISO_Y = GRAFICO.y + 170;
const ALTURA_MAX_ISO = 130;

const ANDAR_DO_ROTEADOR = 32;
const ALTURA_DO_ROTEADOR = 14;

const r = (v: number) => Math.round(v);
const ss = (v: number) => (Number.isFinite(v) ? String(r(v)) : "∞");

interface Capitulo {
  readonly id: string;
  readonly titulo: string;
  readonly corpo: string;
  readonly de: number;
  readonly ate: number;
}

const PERDA: readonly Evento[] = ["perda-no-gargalo", "tres-dupacks", "timeout"];

/** Os capítulos saem dos eventos: cada evento abre um capítulo, a rodada seguinte de recuperação fica nele. */
export function capitulosDe(rs: readonly Rodada[], cfg: ConfigTcp): Capitulo[] {
  const c = cfg.caminho!;
  const caps: Capitulo[] = [
    {
      id: "path",
      titulo: "The path: a pipe and a queue",
      corpo: `${c.bdp} segments fit in flight (the bandwidth–delay product). ${c.buffer} more can wait in the router's queue. Send more than ${capacidade(c)} per RTT and the router drops the excess. The sender knows none of these numbers.`,
      de: 0,
      ate: 0,
    },
  ];
  const cortes: number[] = [];
  for (let i = 1; i < rs.length; i++) {
    const e = rs[i]!.evento;
    if (e === null || e === "fim-da-recuperacao") continue;
    cortes.push(i);
  }
  const titulo = (i: number): [string, string] => {
    const x = rs[i]!;
    switch (x.evento) {
      case "hystart":
        return ["hystart", "HyStart: the RTT rises, slow start stops"];
      case "hystart++":
        return ["hystart-plus", "HyStart++: slow down instead of stopping"];
      case "fim-da-css":
        return [`css-end-${i}`, cfg.evitacao === "cubic" ? "CUBIC takes over" : "Congestion avoidance"];
      case "ssthresh":
        return [`ssthresh-${i}`, "cwnd reaches ssthresh"];
      case "timeout":
        return [`timeout-${i}`, "Timeout: back to one segment"];
      default: {
        const primeiraPerda = !rs.slice(1, i).some((y) => y.evento !== null && PERDA.includes(y.evento));
        const antes = rs[i - 1]!;
        if (primeiraPerda && antes.fase === "slow-start") return [`overshoot-${i}`, "Overshoot: the queue overflows"];
        return [`loss-${i}`, cfg.evitacao === "cubic" ? "Loss: CUBIC cuts to 70%" : "Loss: Reno cuts the window in half"];
      }
    }
  };
  const comeco = cortes[0] ?? rs.length;
  caps.push({
    id: "slow-start",
    titulo: "Slow start: double every RTT",
    corpo: `It starts with ${cfg.iw} segments and doubles every round trip — exponential, not slow. The queue stays empty while the window is below ${c.bdp}.`,
    de: 1,
    ate: comeco - 1,
  });
  cortes.forEach((i, k) => {
    const [id, t] = titulo(i);
    const ate = (cortes[k + 1] ?? rs.length) - 1;
    // O evento fica com a rodada de recuperação que vem colada nele; o
    // crescimento que segue é outro assunto e ganha capítulo próprio.
    const colado = Math.min(ate, rs[i + 1]?.evento === "fim-da-recuperacao" ? i + 1 : i);
    // Uma cauda de uma rodada só não vira capítulo: fica com o evento.
    const fimDoEvento = ate - colado >= 2 ? colado : ate;
    caps.push({ id, titulo: t, corpo: rs[i]!.nota, de: i, ate: fimDoEvento });
    if (ate - fimDoEvento >= 2) {
      const x = rs[fimDoEvento + 1]!;
      const cubic = cfg.evitacao === "cubic";
      const voltando = cubic && x.wmax !== null && x.cwnd < x.wmax;
      caps.push({
        id: `avoidance-${fimDoEvento + 1}`,
        titulo: !cubic ? "Congestion avoidance: +1 segment per RTT" : voltando ? "CUBIC: back towards W_max, fast then slow" : "CUBIC: probing for more",
        corpo: !cubic
          ? `Reno adds one segment per round trip: ${ate - fimDoEvento} rounds to go from ${r(x.cwnd - 1)} to ${r(rs[ate]!.cwnd)}. On a ${c.rttBase} ms path that is ${((ate - fimDoEvento) * c.rttBase / 1000).toFixed(1)} s of patience.`
          : voltando
            ? `The window grows along a cubic curve centred on W_max = ${r(x.wmax!)}: big steps while far below it, small steps near it. CUBIC counts real time, not round trips.`
            : "With no loss to remember, the curve starts at the current window and bends upward: slowly at first, then faster.",
        de: fimDoEvento + 1,
        ate,
      });
    }
  });
  return caps.filter((x) => x.ate >= x.de);
}

export function filmeDoCongestionamento(opcoes: OpcoesDoCongestionamento, planta: Planta = "plano"): Film<DetalheDoCongestionamento> {
  const cfg = configDoFilme(opcoes.perfil);
  const c = cfg.caminho!;
  const rs = simular(cfg, RODADAS_DO_FILME);
  const f = film<DetalheDoCongestionamento>({ width: LARGURA_DO_CONGESTIONAMENTO, height: ALTURA_DO_CONGESTIONAMENTO, gap: 300, maxZoom: 1.5 });
  const iso = planta === "iso";

  const topo = Math.max(capacidade(c), ...rs.map((x) => x.cwnd)) * 1.08;
  const yDe = (v: number) => BASE_Y - (Math.min(v, topo) / topo) * (BASE_Y - TOPO_Y);
  const hIso = (v: number) => Math.max(1, (Math.min(v, topo) / topo) * ALTURA_MAX_ISO);
  const passo = (X1 - X0) / RODADAS_DO_FILME;
  const xDe = (n: number) => X0 + (n - 0.5) * passo;

  // ------------------------------------------------------------ o caminho
  f.add({ type: "region", id: "grafico", box: GRAFICO, label: "cwnd per RTT (segments)", tone: "muted" });
  f.add({ type: "node", id: "emissor", box: CAIXA.emissor, label: "Sender (TCP)", sublabel: `cwnd ${cfg.iw} · ssthresh ∞`, tone: "processor", icon: I.laptop, elevation: 0, height: 14 });
  f.add({ type: "node", id: "roteador", box: CAIXA.roteador, label: "Router", sublabel: `queue 0 / ${c.buffer}`, tone: "controller", shape: "stack", icon: I.router, elevation: ANDAR_DO_ROTEADOR, height: ALTURA_DO_ROTEADOR });
  f.add({ type: "node", id: "receptor", box: CAIXA.receptor, label: "Receiver", sublabel: "0 Mbps", tone: "container", shape: "stack", icon: I.server, elevation: 0, height: 14 });
  f.add({ type: "link", id: "fio:lan", path: connect(CAIXA.emissor, CAIXA.roteador, 6), label: "fast LAN", tone: "muted" });
  f.add({ type: "link", id: "fio:gargalo", path: connect(CAIXA.roteador, CAIXA.receptor, 6), label: `bottleneck · ${c.bdp} in flight`, tone: "conduit" });
  const telhado = ANDAR_DO_ROTEADOR + ALTURA_DO_ROTEADOR;
  f.add({ type: "node", id: "fila:moldura", box: iso ? FILA_ISO : FILA, label: "", tone: "muted", layer: 2, elevation: iso ? telhado : 0, height: 2 });
  f.add({ type: "bar", id: "fila", box: iso ? FILA_ISO : FILA, grow: "right", label: "", tone: "kind-1", layer: 3, elevation: iso ? telhado + 2 : 0 });
  // Fichas reaproveitadas a cada rodada: a janela que vai, os ACKs que voltam, o que se perde.
  const ida = through([center(CAIXA.emissor), pt(CAIXA.roteador.x + CAIXA.roteador.w / 2, CAIXA.roteador.y + 30), center(CAIXA.receptor)]);
  const volta = through([pt(CAIXA.receptor.x + 40, CAIXA.receptor.y + CAIXA.receptor.h), pt(650, 318), pt(CAIXA.emissor.x + CAIXA.emissor.w - 40, CAIXA.emissor.y + CAIXA.emissor.h)]);
  f.add({ type: "token", id: "janela", path: ida, label: "", tone: "kind-1", hidden: true, size: 6, trail: 3, elevation: 44 });
  f.add({ type: "token", id: "acks", path: volta, label: "ACKs", tone: "muted", hidden: true, size: 4, elevation: 8 });
  f.add({ type: "token", id: "perda", path: line(pt(CAIXA.roteador.x + CAIXA.roteador.w - 30, CAIXA.roteador.y + CAIXA.roteador.h), pt(CAIXA.roteador.x + CAIXA.roteador.w + 40, 330)), label: "dropped", tone: "live", hidden: true, size: 5, elevation: ANDAR_DO_ROTEADOR });

  // ------------------------------------------------------------ o gráfico
  if (iso) {
    // Duas vigas flutuando na altura delas: a coluna que passa da vermelha perdeu.
    f.add({ type: "bar", id: "capacidade", box: B(X0 - 16, FILA_ISO_Y - 30, X1 - X0 + 32, 5), grow: "right", label: `capacity ${capacidade(c)}`, tone: "live", elevation: hIso(capacidade(c)), hidden: true });
    f.add({ type: "bar", id: "bdp", box: B(X0 - 16, FILA_ISO_Y - 66, X1 - X0 + 32, 5), grow: "right", label: `BDP ${c.bdp}`, tone: "conduit", elevation: hIso(c.bdp), hidden: true });
  } else {
    f.add({ type: "link", id: "capacidade", path: line(pt(X0 - 10, yDe(capacidade(c))), pt(X1, yDe(capacidade(c)))), label: "", dashed: true, tone: "live", hidden: true });
    f.add({ type: "link", id: "bdp", path: line(pt(X0 - 10, yDe(c.bdp)), pt(X1, yDe(c.bdp))), label: "", dashed: true, tone: "conduit", hidden: true });
  }
  // Os rótulos das linhas, na calha à esquerda das colunas (no 3D as vigas
  // trazem o rótulo na ponta; as notas existem vazias para os verbos baterem).
  f.add({ type: "note", id: "nota:capacidade", at: pt(X0 - 22, yDe(capacidade(c)) - 4), label: iso ? "" : `capacity ${capacidade(c)}`, sublabel: iso ? "" : "BDP + queue: above it, drops", tone: "live", align: "end", width: 200, hidden: true });
  f.add({ type: "note", id: "nota:bdp", at: pt(X0 - 22, yDe(c.bdp) + 12), label: iso ? "" : `BDP ${c.bdp}`, sublabel: iso ? "" : "the pipe is full", tone: "conduit", align: "end", width: 200, hidden: true });
  for (const x of rs.slice(1)) {
    const tom = x.evento !== null && PERDA.includes(x.evento) ? "live" : TOM_DA_FASE[x.fase];
    const w = passo * (iso ? 0.6 : 0.72);
    if (iso) {
      f.add({ type: "node", id: `col:${x.n}`, box: B(xDe(x.n) - w / 2, FILA_ISO_Y - w / 2, w, w), label: "", tone: tom, height: hIso(x.cwnd), material: "pcb", hidden: true });
    } else {
      const y = yDe(x.cwnd);
      f.add({ type: "bar", id: `col:${x.n}`, box: B(xDe(x.n) - w / 2, y, w, Math.max(2, BASE_Y - y)), label: "", tone: tom, hidden: true });
    }
    if (Number.isFinite(x.ssthresh)) {
      // O ssthresh da rodada: um traço na coluna (no 3D, uma placa na altura dele).
      if (iso) f.add({ type: "node", id: `ss:${x.n}`, box: B(xDe(x.n) - w / 2 - 2, FILA_ISO_Y - w / 2 - 2, w + 4, w + 4), label: "", tone: "high", height: 1.5, elevation: hIso(x.ssthresh), material: "pcb", hidden: true });
      else f.add({ type: "link", id: `ss:${x.n}`, path: line(pt(xDe(x.n) - passo / 2, yDe(x.ssthresh)), pt(xDe(x.n) + passo / 2, yDe(x.ssthresh))), label: "", tone: "high", hidden: true });
    }
  }
  f.add({ type: "note", id: "nota:eixo", at: pt(X1, BASE_Y + 16), label: `RTT 1 → ${RODADAS_DO_FILME}`, tone: "muted", align: "end", width: 160 });

  // ------------------------------------------------------------ os capítulos
  const detalhe = (x: Rodada): DetalheDoCongestionamento => ({ perfil: opcoes.perfil, caminho: c, rodada: x, historico: rs.slice(0, x.n + 1) });

  const rodada = (d: Director<DetalheDoCongestionamento>, x: Rodada) => {
    const perdeu = x.evento !== null && PERDA.includes(x.evento) && x.evento !== "timeout";
    const anterior = rs[x.n - 1]!;
    const emVoo = anterior.cwnd;
    d.beat({ title: `RTT ${x.n} · ${NOME_DA_FASE[x.fase]}`, body: x.nota, detail: detalhe(x) });
    d.set("janela", { label: `${r(emVoo)} segments`, tone: perdeu ? "live" : TOM_DA_FASE[anterior.fase] });
    d.together(
      (t) => t.send("janela", { dur: 640 }),
      (t) => {
        t.wait(260);
        // A fila enche até o que o modelo diz que espera no roteador.
        t.set("fila", { tone: perdeu ? "live" : "kind-1" });
        t.to("fila", { progress: perdeu ? 1 : x.fila / c.buffer }, { dur: 220, wait: false });
        t.set("roteador", { sublabel: perdeu ? `queue full · ${r(emVoo - capacidade(c))} dropped` : `queue ${r(x.fila)} / ${c.buffer}` });
        if (perdeu) t.send("perda", { dur: 380, wait: false }).ping("roteador");
      },
      (t) => {
        t.wait(380);
        t.show(`col:${x.n}`, { dur: 260 });
        if (f.has(`ss:${x.n}`)) t.show(`ss:${x.n}`, { dur: 200, wait: false });
      },
    );
    // Depois da perda a fila escoa até o que sobra com a janela nova.
    if (perdeu) d.set("fila", { tone: "kind-1" }).to("fila", { progress: x.fila / c.buffer }, { dur: 160, wait: false });
    d.set("emissor", { sublabel: `cwnd ${r(x.cwnd)} · ssthresh ${ss(x.ssthresh)}` });
    d.set("receptor", { sublabel: `${x.vazao.toFixed(0)} Mbps` });
    d.send("acks", { dur: 360 });
    if (x.evento !== null && x.evento !== "fim-da-recuperacao") d.ping(["emissor", `col:${x.n}`]);
  };

  const caps = capitulosDe(rs, cfg);
  for (const cap of caps) {
    const primeira = rs[cap.de]!;
    f.chapter({ id: cap.id, title: cap.titulo, body: cap.corpo, detail: detalhe(primeira) }, (d) => {
      if (cap.id === "path") {
        // A fila nasce vazia, no instante zero (a barra começaria cheia).
        d.set("fila", { progress: 0 });
        d.camera({ at: { cx: LARGURA_DO_CONGESTIONAMENTO / 2, cy: ALTURA_DO_CONGESTIONAMENTO / 2, zoom: 1 } }, { dur: 500 });
        d.glow("fio:gargalo").ping("roteador");
        // As colunas do plano são barras que crescem para baixo: já nascem cheias,
        // e o `show` só as revela — a coluna aparece de pé, não escorrendo.
        for (const x of rs.slice(1)) d.set(`col:${x.n}`, { progress: 1 });
        d.wait(500);
        d.show(["bdp", "nota:bdp"], { dur: 400 }).show(["capacidade", "nota:capacidade"], { dur: 400 });
        d.wait(900);
        d.glow("fio:gargalo", 0, { wait: false });
        return;
      }
      for (let n = cap.de; n <= cap.ate; n++) rodada(d, rs[n]!);
      d.wait(300);
    });
  }
  return f.build();
}
