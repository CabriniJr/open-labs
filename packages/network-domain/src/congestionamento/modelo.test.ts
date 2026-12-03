import { describe, expect, it } from "vitest";
import {
  CAMINHO_PADRAO,
  capacidade,
  CSS_RODADAS,
  CUBIC_BETA,
  CUBIC_C,
  limiarDeAtraso,
  PERFIS,
  pontoDeDeteccao,
  primeira,
  rttDe,
  simular,
  type ConfigTcp,
} from "./modelo.js";

const semGargalo: ConfigTcp = { ...PERFIS.rfc.config, caminho: null };

describe("Slow Start and Congestion Avoidance (RFC 5681)", () => {
  it("slow start doubles the window every RTT from IW = 10 (RFC 6928)", () => {
    const rs = simular(semGargalo, 4);
    expect(rs.map((x) => x.cwnd)).toEqual([10, 20, 40, 80, 160]);
    expect(rs.every((x) => x.fase === "slow-start")).toBe(true);
  });

  it("with a fixed ssthresh, slow start stops exactly there and grows by one segment per RTT", () => {
    const rs = simular(PERFIS.livro.config, 9);
    expect(rs.map((x) => x.cwnd)).toEqual([1, 2, 4, 8, 16, 32, 64, 65, 66, 67]);
    expect(rs[7]!.fase).toBe("avoidance");
    expect(rs[7 - 1]!.evento).toBe("ssthresh");
  });

  it("three duplicate ACKs halve the window, inflate by 3, then deflate to ssthresh", () => {
    const rs = simular(PERFIS.livro.config, 9, new Map([[8, "tres-dupacks"]]));
    // rodada 7: 64 → 65; rodada 8: perda com 65 em voo.
    expect(rs[8]!.evento).toBe("tres-dupacks");
    expect(rs[8]!.ssthresh).toBe(32);
    expect(rs[8]!.cwnd).toBe(35);
    expect(rs[9]!.cwnd).toBe(32);
    expect(rs[9]!.evento).toBe("fim-da-recuperacao");
  });

  it("a timeout sends the window back to one segment and slow start runs again", () => {
    const rs = simular(PERFIS.livro.config, 10, new Map([[8, "timeout"]]));
    expect(rs[8]!.cwnd).toBe(1);
    expect(rs[8]!.fase).toBe("slow-start");
    expect(rs[8]!.ssthresh).toBe(32);
    expect(rs.slice(9).map((x) => x.cwnd)).toEqual([2, 4]);
  });

  it("ssthresh never drops below 2 segments", () => {
    const rs = simular(PERFIS.livro.config, 3, new Map([[1, "timeout"], [2, "timeout"], [3, "timeout"]]));
    expect(rs.slice(1).every((x) => x.ssthresh >= 2)).toBe(true);
  });
});

describe("the bottleneck", () => {
  it("the queue adds delay in proportion: RTT = base × (1 + queue / BDP)", () => {
    expect(rttDe(CAMINHO_PADRAO, 40)).toBe(40);
    expect(rttDe(CAMINHO_PADRAO, 60)).toBe(60);
    expect(rttDe(CAMINHO_PADRAO, 80)).toBe(80);
    // Acima da capacidade a fila não cresce mais: o excesso é descartado.
    expect(rttDe(CAMINHO_PADRAO, 200)).toBe(80);
  });

  it("Reno saws between half the capacity and the capacity, forever", () => {
    const rs = simular(PERFIS.rfc.config, 120);
    const perdas = rs.filter((x) => x.evento === "perda-no-gargalo");
    expect(perdas.length).toBeGreaterThan(2);
    // Depois da primeira perda, cada perda acontece logo acima da capacidade.
    for (const p of perdas.slice(1)) expect(p.ssthresh).toBe(Math.floor((capacidade(CAMINHO_PADRAO) + 1) / 2));
  });

  it("slow start overshoots: the first loss is detected with up to twice the capacity in flight", () => {
    const rs = simular(PERFIS.rfc.config, 6);
    const i = primeira(rs, "perda-no-gargalo");
    expect(rs[i - 1]!.cwnd).toBeGreaterThan(capacidade(CAMINHO_PADRAO));
    expect(rs[i]!.ssthresh).toBe(rs[i - 1]!.cwnd / 2);
  });

  it("throughput saturates at the bottleneck once cwnd ≥ BDP", () => {
    const [cheio] = simular({ ...PERFIS.rfc.config, iw: 40 }, 0);
    const [mais] = simular({ ...PERFIS.rfc.config, iw: 60 }, 0);
    expect(cheio!.vazao).toBeCloseTo((40 * 1460 * 8) / 0.04 / 1e6, 6);
    expect(mais!.vazao).toBe(cheio!.vazao);
  });
});

describe("HyStart and HyStart++ leave slow start on a delay signal", () => {
  it("the delay threshold is clamp(RTT/8, 4 ms, 16 ms)", () => {
    expect(limiarDeAtraso({ ...CAMINHO_PADRAO, rttBase: 10 })).toBe(4);
    expect(limiarDeAtraso({ ...CAMINHO_PADRAO, rttBase: 40 })).toBe(5);
    expect(limiarDeAtraso({ ...CAMINHO_PADRAO, rttBase: 300 })).toBe(16);
  });

  it("Linux leaves slow start at the detection point, with no loss, and sets ssthresh = cwnd", () => {
    const rs = simular(PERFIS.linux.config, 8);
    const i = primeira(rs, "hystart");
    expect(i).toBeGreaterThan(0);
    expect(rs[i]!.cwnd).toBe(pontoDeDeteccao(CAMINHO_PADRAO));
    expect(rs[i]!.ssthresh).toBe(rs[i]!.cwnd);
    expect(rs.slice(0, i + 1).some((x) => x.evento === "perda-no-gargalo")).toBe(false);
  });

  it("with a queue too shallow to raise the RTT by the threshold, the loss comes first", () => {
    const raso = { ...PERFIS.linux.config, caminho: { bdp: 40, buffer: 2, rttBase: 40 } };
    const rs = simular(raso, 10);
    expect(primeira(rs, "hystart")).toBe(-1);
    expect(primeira(rs, "perda-no-gargalo")).toBeGreaterThan(0);
  });

  it("Windows enters Conservative Slow Start for 5 rounds of +¼, then avoidance with ssthresh = cwnd", () => {
    // Com a fila padrão a perda interrompe o CSS (87 > 80); numa fila funda, ele vai até o fim.
    const rs = simular({ ...PERFIS.windows.config, caminho: { bdp: 40, buffer: 200, rttBase: 40 } }, 12);
    const i = primeira(rs, "hystart++");
    expect(rs[i]!.fase).toBe("conservative");
    expect(rs[i]!.ssthresh).toBe(Infinity);
    for (let k = 1; k <= CSS_RODADAS; k++) {
      const antes = rs[i + k - 1]!.cwnd;
      expect(rs[i + k]!.cwnd).toBe(antes + Math.max(1, Math.floor(antes / 4)));
    }
    const fim = rs[i + CSS_RODADAS]!;
    expect(fim.evento).toBe("fim-da-css");
    expect(fim.ssthresh).toBe(fim.cwnd);
  });
});

describe("CUBIC (RFC 9438)", () => {
  it("a loss sets ssthresh = 0.7 × cwnd and remembers W_max", () => {
    const rs = simular({ ...PERFIS.linux.config, saida: "perda" }, 6);
    const i = primeira(rs, "perda-no-gargalo");
    const emVoo = rs[i - 1]!.cwnd;
    expect(rs[i]!.ssthresh).toBe(Math.floor(emVoo * CUBIC_BETA));
    expect(rs[i]!.wmax).toBe(emVoo);
  });

  it("after a loss the window climbs back towards W_max in a concave curve: big steps first, small near the top", () => {
    const cfg: ConfigTcp = { ...PERFIS.linux.config, saida: "perda", caminho: { bdp: 100, buffer: 100, rttBase: 100 } };
    const rs = simular(cfg, 40);
    // O overshoot do Slow Start dá duas perdas seguidas (0,7 × 320 = 224 ainda passa
    // de 200); a subida começa depois da última recuperação.
    const i = rs.map((x) => x.evento).lastIndexOf("fim-da-recuperacao");
    const wmax = rs[i]!.wmax!;
    const subida = rs.slice(i).filter((x) => x.cwnd < wmax - 1).map((x) => x.cwnd);
    expect(subida.length).toBeGreaterThan(3);
    const passos = subida.slice(1).map((v, k) => v - subida[k]!);
    expect(passos[0]!).toBeGreaterThan(passos.at(-1)!);
  });

  it("K is the time it takes the cubic to return to W_max: cbrt(W_max·(1−β)/C)", () => {
    const wmax = 200;
    const k = Math.cbrt((wmax * (1 - CUBIC_BETA)) / CUBIC_C);
    // W(K) = W_max por construção; W(0) = β·W_max.
    expect(CUBIC_C * (0 - k) ** 3 + wmax).toBeCloseTo(wmax * CUBIC_BETA, 9);
  });

  it("a second loss below the previous W_max releases bandwidth (fast convergence)", () => {
    const rs = simular({ ...PERFIS.linux.config, saida: "perda" }, 12, new Map([[7, "tres-dupacks"]]));
    const perdas = rs.filter((x) => x.evento !== null && ["perda-no-gargalo", "tres-dupacks"].includes(x.evento));
    expect(perdas.length).toBeGreaterThanOrEqual(2);
    const [a, b] = perdas as [typeof perdas[0], typeof perdas[0]];
    const emVooB = rs[b.n - 1]!.cwnd;
    if (emVooB < a.wmax!) expect(b.wmax).toBeCloseTo((emVooB * (1 + CUBIC_BETA)) / 2, 9);
  });
});

describe("the model is a function", () => {
  it("the same configuration and the same injections give the same rounds", () => {
    const inj = new Map([[5, "timeout" as const], [20, "tres-dupacks" as const]]);
    for (const p of Object.values(PERFIS)) expect(simular(p.config, 60, inj)).toEqual(simular(p.config, 60, inj));
  });

  it("cwnd never exceeds the receiver window", () => {
    const rs = simular({ ...semGargalo, rwnd: 100 }, 20);
    expect(Math.max(...rs.map((x) => x.cwnd))).toBe(100);
  });
});
