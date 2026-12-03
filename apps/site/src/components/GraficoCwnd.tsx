import { capacidade, type Caminho, type Rodada } from "@ovh/network-domain";
import { memo } from "react";

/**
 * O gráfico de todo livro de redes — cwnd por RTT — desenhado das rodadas do
 * modelo. Cada ponto tem a cor da fase; vermelho é perda; o ssthresh é a
 * escada tracejada; BDP e capacidade (BDP + fila) são as duas linhas de
 * referência. Serve ao painel do filme (compacto) e à simulação.
 */
const PERDAS = new Set(["perda-no-gargalo", "tres-dupacks", "timeout"]);

const fmt = (v: number) => (Number.isFinite(v) ? String(Math.round(v)) : "∞");

export const GraficoCwnd = memo(function GraficoCwnd({ rodadas, eixo, caminho, compacto = false, cubic = false }: { rodadas: readonly Rodada[]; /** Quantos RTTs o eixo x comporta. */ eixo: number; caminho: Caminho | null; compacto?: boolean; cubic?: boolean }) {
  const W = compacto ? 340 : 760;
  const H = compacto ? 170 : 300;
  const m = { l: compacto ? 30 : 44, r: 10, t: 12, b: compacto ? 20 : 30 };
  const cap = caminho === null ? 0 : capacidade(caminho);
  const maior = Math.max(20, cap * 1.12, ...rodadas.map((x) => x.cwnd * 1.08), ...rodadas.filter((x) => Number.isFinite(x.ssthresh)).map((x) => x.ssthresh * 1.05));
  const n = Math.max(eixo, rodadas.at(-1)?.n ?? 0);
  const x = (i: number) => m.l + (i / Math.max(1, n)) * (W - m.l - m.r);
  const y = (v: number) => H - m.b - (Math.min(v, maior) / maior) * (H - m.t - m.b);
  const atual = rodadas.at(-1);

  const linha = rodadas.map((r, i) => `${i === 0 ? "M" : "L"}${x(r.n).toFixed(1)} ${y(r.cwnd).toFixed(1)}`).join(" ");
  // O ssthresh é uma escada: ele só muda em eventos.
  let escada = "";
  let aberto = false;
  for (const r of rodadas) {
    if (!Number.isFinite(r.ssthresh)) {
      aberto = false;
      continue;
    }
    escada += `${aberto ? "H" : "M"}${x(r.n).toFixed(1)}${aberto ? "" : ` ${y(r.ssthresh).toFixed(1)}`} `;
    if (aberto) escada += `V${y(r.ssthresh).toFixed(1)} `;
    aberto = true;
  }
  let wmax = "";
  if (cubic) {
    let a = false;
    for (const r of rodadas) {
      if (r.wmax === null) continue;
      wmax += `${a ? "H" : "M"}${x(r.n).toFixed(1)}${a ? "" : ` ${y(r.wmax).toFixed(1)}`} `;
      if (a) wmax += `V${y(r.wmax).toFixed(1)} `;
      a = true;
    }
  }
  const marcas = Array.from({ length: 5 }, (_, i) => Math.round((maior * i) / 4 / 5) * 5);
  const passoX = n <= 40 ? 5 : n <= 100 ? 10 : 25;

  return (
    <svg
      className="conglab-grafico"
      data-compacto={compacto ? "" : undefined}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={atual === undefined ? "cwnd per RTT" : `cwnd per RTT: ${rodadas.length} rounds, now ${fmt(atual.cwnd)} segments, ssthresh ${fmt(atual.ssthresh)}${caminho === null ? "" : `, capacity ${cap}`}`}
    >
      <g className="conglab-grafico__eixos">
        {marcas.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} />
            <text x={m.l - 6} y={y(v)} textAnchor="end" dominantBaseline="central">
              {v}
            </text>
          </g>
        ))}
        {Array.from({ length: Math.floor(n / passoX) + 1 }, (_, i) => i * passoX).map((i) => (
          <text key={i} x={x(i)} y={H - m.b + (compacto ? 13 : 18)} textAnchor="middle">
            {i}
          </text>
        ))}
        {compacto ? null : (
          <text x={W - m.r} y={H - 4} textAnchor="end" className="conglab-grafico__titulo">
            RTT
          </text>
        )}
      </g>
      {caminho !== null ? (
        <g className="conglab-grafico__ref">
          <line data-ref="cap" x1={m.l} x2={W - m.r} y1={y(cap)} y2={y(cap)} />
          <line data-ref="bdp" x1={m.l} x2={W - m.r} y1={y(caminho.bdp)} y2={y(caminho.bdp)} />
          {compacto ? null : (
            <>
              <text data-ref="cap" x={W - m.r - 4} y={y(cap) - 5} textAnchor="end">
                capacity {cap}
              </text>
              <text data-ref="bdp" x={W - m.r - 4} y={y(caminho.bdp) - 5} textAnchor="end">
                BDP {caminho.bdp}
              </text>
            </>
          )}
        </g>
      ) : null}
      {wmax !== "" ? <path className="conglab-grafico__wmax" d={wmax} /> : null}
      {escada !== "" ? <path className="conglab-grafico__ss" d={escada} /> : null}
      <path className="conglab-grafico__cwnd" d={linha} />
      {rodadas.map((r) => {
        const perda = r.evento !== null && PERDAS.has(r.evento);
        const delay = r.evento === "hystart" || r.evento === "hystart++";
        return <circle key={r.n} cx={x(r.n)} cy={y(r.cwnd)} r={perda || delay ? (compacto ? 3.6 : 5) : compacto ? 1.8 : 2.6} data-fase={perda ? "perda" : delay ? "atraso" : r.fase} />;
      })}
      {atual !== undefined ? <circle className="conglab-grafico__agora" cx={x(atual.n)} cy={y(atual.cwnd)} r={compacto ? 6 : 8} /> : null}
    </svg>
  );
});
