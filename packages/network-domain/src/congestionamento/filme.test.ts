import { frameAt } from "@ovh/motion";
import { describe, expect, it } from "vitest";
import { capitulosDe, configDoFilme, filmeDoCongestionamento, RODADAS_DO_FILME, rodadasDoFilme, TOM_DA_FASE } from "./filme.js";
import { capacidade } from "./modelo.js";

const PERFIS_DO_FILME = ["rfc", "linux", "windows"] as const;
const estado = (f: ReturnType<typeof filmeDoCongestionamento>, t: number, id: string) => frameAt(f, t).entities.find((e) => e.spec.id === id)!.state;

describe("the congestion film is read from the model", () => {
  it("has one column per RTT, and its colour is the phase the model reports", () => {
    for (const p of PERFIS_DO_FILME) {
      const f = filmeDoCongestionamento({ perfil: p });
      const rs = rodadasDoFilme(p);
      const cols = f.entities.filter((e) => e.id.startsWith("col:"));
      expect(cols.length, p).toBe(RODADAS_DO_FILME);
      for (const x of rs.slice(1)) {
        const col = cols.find((e) => e.id === `col:${x.n}`)!;
        const perdeu = x.evento === "perda-no-gargalo" || x.evento === "tres-dupacks" || x.evento === "timeout";
        expect(col.tone, `${p} RTT ${x.n}`).toBe(perdeu ? "live" : TOM_DA_FASE[x.fase]);
      }
    }
  });

  it("Reno overshoots and loses in slow start; Linux leaves on HyStart with no loss", () => {
    const reno = filmeDoCongestionamento({ perfil: "rfc" }).chapters.map((c) => c.id);
    const linux = filmeDoCongestionamento({ perfil: "linux" }).chapters.map((c) => c.id);
    expect(reno[2]).toMatch(/^overshoot-/);
    expect(linux[2]).toBe("hystart");
    expect(linux.some((id) => id.startsWith("overshoot-"))).toBe(false);
  });

  it("Windows goes through Conservative Slow Start", () => {
    expect(filmeDoCongestionamento({ perfil: "windows" }).chapters.map((c) => c.id)).toContain("hystart-plus");
  });

  it("the chapters cover every round once, in order", () => {
    for (const p of PERFIS_DO_FILME) {
      const caps = capitulosDe(rodadasDoFilme(p), configDoFilme(p));
      const rodadas = caps.flatMap((c) => Array.from({ length: c.ate - c.de + 1 }, (_, i) => c.de + i));
      expect(rodadas, p).toEqual(Array.from({ length: RODADAS_DO_FILME + 1 }, (_, i) => i));
    }
  });

  it("each round is a step whose detail shows the same round the stage is drawing", () => {
    const f = filmeDoCongestionamento({ perfil: "linux" });
    const passos = f.chapters.flatMap((c) => c.steps).filter((s) => s.title?.startsWith("RTT "));
    expect(passos.length).toBe(RODADAS_DO_FILME);
    for (const s of passos) {
      const n = s.detail!.rodada.n;
      expect(s.title).toBe(`RTT ${n} · ${s.title!.split(" · ")[1]}`);
      expect(s.detail!.historico.at(-1)!.n).toBe(n);
    }
  });

  it("the router's queue reads full and dropping on the overshoot round", () => {
    const f = filmeDoCongestionamento({ perfil: "rfc" });
    const cap = f.chapters.find((c) => c.id.startsWith("overshoot-"))!;
    const passo = cap.steps.find((x) => x.detail?.rodada.evento === "perda-no-gargalo")!;
    const s = estado(f, passo.t + 700, "roteador");
    expect(s.sublabel).toMatch(/queue full · \d+ dropped/);
  });

  it("plane and 3D are the same film: same chapters, same steps, to the millisecond", () => {
    for (const p of PERFIS_DO_FILME) {
      const a = filmeDoCongestionamento({ perfil: p }, "plano");
      const b = filmeDoCongestionamento({ perfil: p }, "iso");
      expect(b.chapters.map((c) => [c.id, c.start, c.end, c.steps.map((s) => s.t)])).toEqual(a.chapters.map((c) => [c.id, c.start, c.end, c.steps.map((s) => s.t)]));
    }
  });

  it("in 3D a column's height is the window, and the red beam floats at the capacity: the columns that pass it are the losses", () => {
    const f = filmeDoCongestionamento({ perfil: "rfc" }, "iso");
    const rs = rodadasDoFilme("rfc");
    const altura = (id: string) => f.entities.find((e) => e.id === id)!.height!;
    const [a, b] = [rs[1]!, rs[3]!];
    expect(altura(`col:${b.n}`) / altura(`col:${a.n}`)).toBeCloseTo(b.cwnd / a.cwnd, 6);
    const c = configDoFilme("rfc").caminho!;
    const viga = f.entities.find((e) => e.id === "capacidade")!;
    expect(viga.type).toBe("bar");
    const furam = rs.slice(1).filter((x) => altura(`col:${x.n}`) > viga.elevation!);
    expect(furam.length).toBeGreaterThan(0);
    expect(furam.map((x) => x.n)).toEqual(rs.slice(1).filter((x) => x.cwnd > capacidade(c)).map((x) => x.n));
    // O roteador fica um andar acima dos hosts, como em todo lab do handbook.
    const el = (id: string) => f.entities.find((e) => e.id === id)!.elevation ?? 0;
    expect([el("emissor"), el("roteador"), el("receptor")]).toEqual([0, 32, 0]);
  });
});
