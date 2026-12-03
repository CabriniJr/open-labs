import { filmeDoCongestionamento, NOME_DA_FASE, PERFIS, RODADAS_DO_FILME, TOM_DA_FASE, type DetalheDoCongestionamento, type Fase, type PerfilId } from "@ovh/network-domain";
import { MotionPlayer, type MotionView } from "@ovh/motion/react";
import { lazy, Suspense, useMemo, useState } from "react";
import { CongestaoLab } from "./CongestaoLab";
import { GraficoCwnd } from "./GraficoCwnd";
import { ModosDoLab } from "./ModosDoLab";

const IsoStage = lazy(() => import("@ovh/stage3d").then((m) => ({ default: m.IsoStage })));

const FASES: readonly Fase[] = ["slow-start", "conservative", "avoidance", "recovery"];
const PERFIS_DO_FILME: readonly PerfilId[] = ["rfc", "linux", "windows"];
const fmt = (v: number) => (Number.isFinite(v) ? String(Math.round(v)) : "∞");

/**
 * O showcase: o mesmo caminho para três pilhas TCP. O perfil refaz o filme; a
 * vista 3D toca a planta isométrica do mesmo filme no mesmo relógio (os
 * capítulos e os passos batem ao milissegundo, como o teste do domínio cobra).
 * O gráfico do painel é desenhado das rodadas do modelo até o instante do palco.
 */
function Vitrine() {
  const [perfil, setPerfil] = useState<PerfilId>("linux");
  const filme = useMemo(() => filmeDoCongestionamento({ perfil }), [perfil]);
  const vistas = useMemo((): readonly MotionView<DetalheDoCongestionamento>[] => {
    const iso = filmeDoCongestionamento({ perfil }, "iso");
    return [
      {
        id: "iso",
        label: "3D",
        render: ({ t, label }) => (
          <Suspense fallback={<div className="iso-stage" aria-busy="true" />}>
            <IsoStage film={iso} t={t} label={`${label} — in 3D, each column's height is the window in segments; the red beam floats at the path's capacity`} />
          </Suspense>
        ),
      },
    ];
  }, [perfil]);
  return (
    <div className="cpuvit conglab" data-testid="congestion-showcase">
      <MotionPlayer
        film={filme}
        views={vistas}
        flatLabel="Path"
        label="A TCP sender pushes its whole window through a router queue and a bottleneck link every round trip. Below, the congestion window per round trip grows one column at a time, coloured by phase; a red column is a round with loss."
        controls={
          <div className="deplab-modes" role="radiogroup" aria-label="TCP stack">
            {PERFIS_DO_FILME.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={perfil === p} onClick={() => setPerfil(p)}>
                {PERFIS[p].nome}
              </button>
            ))}
          </div>
        }
        renderDetail={(frame) => {
          const d = frame.detail;
          if (d === undefined) return null;
          const x = d.rodada;
          return (
            <div className="cpuvit-detail">
              <ol className="cpuvit-niveis mono" aria-label="Phase">
                {FASES.filter((f) => f !== "conservative" || perfil === "windows").map((f) => (
                  <li key={f} data-on={f === x.fase ? "" : undefined} data-tone={TOM_DA_FASE[f]}>
                    {NOME_DA_FASE[f]}
                  </li>
                ))}
              </ol>
              <dl className="cpuvit-linhas mono">
                <div>
                  <dt>RTT #</dt>
                  <dd>{x.n}</dd>
                </div>
                <div>
                  <dt>cwnd</dt>
                  <dd>{fmt(x.cwnd)} segments</dd>
                </div>
                <div>
                  <dt>ssthresh</dt>
                  <dd>{fmt(x.ssthresh)}</dd>
                </div>
                <div>
                  <dt>router queue</dt>
                  <dd>
                    {fmt(x.fila)} / {d.caminho.buffer}
                  </dd>
                </div>
                <div>
                  <dt>measured RTT</dt>
                  <dd>{x.rtt.toFixed(0)} ms</dd>
                </div>
                <div>
                  <dt>throughput</dt>
                  <dd>{x.vazao.toFixed(0)} Mbps</dd>
                </div>
              </dl>
              <GraficoCwnd rodadas={d.historico} eixo={RODADAS_DO_FILME} caminho={d.caminho} compacto cubic={PERFIS[perfil].config.evitacao === "cubic"} />
            </div>
          );
        }}
      />
    </div>
  );
}

export function CongestaoModos() {
  return <ModosDoLab showcase={() => <Vitrine />} simulation={() => <CongestaoLab />} inicial="showcase" />;
}
