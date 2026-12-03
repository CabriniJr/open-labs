import { capacidade, CAMINHO_PADRAO, limiarDeAtraso, NOME_DA_FASE, PERFIS, pontoDeDeteccao, simular, type Caminho, type ConfigTcp, type Evitacao, type Injecao, type PerfilId, type SaidaDoSlowStart } from "@ovh/network-domain";
import { useEffect, useMemo, useState } from "react";
import { GraficoCwnd } from "./GraficoCwnd";

/**
 * A simulação: o mesmo `simular()` do filme, com o leitor no comando. Cada
 * clique em "next RTT" pede uma rodada a mais; perda e timeout injetados entram
 * num mapa rodada → evento, e o modelo é recalculado do começo — então voltar,
 * trocar um parâmetro e refazer dá sempre o mesmo gráfico.
 */
const MAX_RODADAS = 150;
const MSS = [536, 1220, 1460, 9000] as const;
const fmt = (v: number) => (Number.isFinite(v) ? String(Math.round(v)) : "∞");
const bytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${Math.round(n)} B`);

type Escolha = PerfilId | "custom";

export function CongestaoLab() {
  const [escolha, setEscolha] = useState<Escolha>("rfc");
  const [cfg, setCfg] = useState<ConfigTcp>(PERFIS.rfc.config);
  const [n, setN] = useState(0);
  const [injecoes, setInjecoes] = useState<ReadonlyMap<number, Injecao>>(new Map());
  const [tocando, setTocando] = useState(false);
  // Numa tela estreita o gráfico largo encolhe até o texto sumir: usa a planta compacta.
  const [estreito, setEstreito] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 40rem)");
    const ver = () => setEstreito(mq.matches);
    ver();
    mq.addEventListener("change", ver);
    return () => mq.removeEventListener("change", ver);
  }, []);

  const rodadas = useMemo(() => simular(cfg, n, injecoes), [cfg, n, injecoes]);
  const atual = rodadas.at(-1)!;
  const c = cfg.caminho;

  useEffect(() => {
    if (!tocando) return;
    if (n >= MAX_RODADAS) {
      setTocando(false);
      return;
    }
    const id = window.setTimeout(() => setN((x) => x + 1), 380);
    return () => window.clearTimeout(id);
  }, [tocando, n]);

  const recomecar = (novo: ConfigTcp, e: Escolha) => {
    setCfg(novo);
    setEscolha(e);
    setN(0);
    setInjecoes(new Map());
    setTocando(false);
  };
  const ajustar = (parcial: Partial<ConfigTcp>) => recomecar({ ...cfg, ...parcial }, "custom");
  const ajustarCaminho = (parcial: Partial<Caminho>) => ajustar({ caminho: { ...(c ?? CAMINHO_PADRAO), ...parcial } });
  const injetar = (tipo: Injecao) => {
    if (n >= MAX_RODADAS) return;
    setInjecoes((m) => new Map(m).set(n + 1, tipo));
    setN((x) => x + 1);
  };
  const recentes = rodadas.slice(-12).reverse();

  return (
    <div className="metlab conglab-sim" data-testid="congestion-simulation">
      <div className="metlab__barra">
        <div className="deplab-modes" role="radiogroup" aria-label="Profile">
          {(Object.keys(PERFIS) as PerfilId[]).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={escolha === p} onClick={() => recomecar(PERFIS[p].config, p)}>
              {PERFIS[p].nome}
            </button>
          ))}
          <button type="button" role="radio" aria-checked={escolha === "custom"} onClick={() => setEscolha("custom")}>
            Custom
          </button>
        </div>
        <span className="metlab__relogio mono">
          RTT {atual.n} · t = {atual.tempo.toFixed(2)} s
        </span>
      </div>
      <p className="conglab-sim__perfil">{escolha === "custom" ? "Your own mix: any change below restarts the connection with it." : PERFIS[escolha].resumo}</p>

      <div className="metlab__gestos">
        <button type="button" className="metlab__gesto" disabled={n >= MAX_RODADAS} onClick={() => setN((x) => Math.min(MAX_RODADAS, x + 1))}>
          Next RTT
        </button>
        <button type="button" className="metlab__gesto" aria-pressed={tocando} onClick={() => setTocando((x) => !x)}>
          {tocando ? "Pause" : "Run"}
        </button>
        <button type="button" className="metlab__gesto metlab__gesto--coleta" disabled={n >= MAX_RODADAS} onClick={() => injetar("tres-dupacks")}>
          Lose a packet (3 dup ACKs)
        </button>
        <button type="button" className="metlab__gesto metlab__gesto--coleta" disabled={n >= MAX_RODADAS} onClick={() => injetar("timeout")}>
          Timeout
        </button>
        <button type="button" className="metlab__gesto metlab__gesto--limpar" onClick={() => recomecar(cfg, escolha)}>
          Reset
        </button>
      </div>

      <div className="conglab-sim__metricas mono" role="status" aria-live="polite">
        <div>
          <span>cwnd</span>
          <b data-testid="cwnd">{fmt(atual.cwnd)}</b>
          <small>{bytes(atual.cwnd * cfg.mss)}</small>
        </div>
        <div>
          <span>ssthresh</span>
          <b data-testid="ssthresh">{fmt(atual.ssthresh)}</b>
          <small>{Number.isFinite(atual.ssthresh) ? bytes(atual.ssthresh * cfg.mss) : "not learned yet"}</small>
        </div>
        <div>
          <span>phase</span>
          <b data-fase={atual.fase}>{NOME_DA_FASE[atual.fase]}</b>
          <small>{cfg.evitacao === "cubic" ? "CUBIC" : "Reno"} in avoidance</small>
        </div>
        <div>
          <span>queue</span>
          <b>{c === null ? "—" : fmt(atual.fila)}</b>
          <small>{c === null ? "no bottleneck" : `RTT ${atual.rtt.toFixed(0)} ms`}</small>
        </div>
        <div>
          <span>throughput</span>
          <b>{atual.vazao.toFixed(atual.vazao >= 100 ? 0 : 1)}</b>
          <small>Mbps{c === null ? "" : ` · link ${((c.bdp * cfg.mss * 8) / (c.rttBase / 1000) / 1e6).toFixed(0)}`}</small>
        </div>
      </div>

      <div className="metlab__corpo conglab-sim__corpo">
        <section className="metlab__cartao" aria-label="Congestion window per round trip">
          <h3 className="mono">cwnd per RTT</h3>
          <GraficoCwnd rodadas={rodadas} eixo={Math.max(40, Math.ceil((n + 1) / 10) * 10)} caminho={c} compacto={estreito} cubic={cfg.evitacao === "cubic"} />
          <ul className="conglab-legenda mono" aria-label="Legend">
            <li data-fase="slow-start">slow start</li>
            <li data-fase="conservative">conservative SS</li>
            <li data-fase="avoidance">avoidance</li>
            <li data-fase="perda">loss</li>
            <li data-fase="atraso">delay signal</li>
            <li data-ref="ss">ssthresh</li>
            {cfg.evitacao === "cubic" ? <li data-ref="wmax">W_max</li> : null}
          </ul>
        </section>
        <section className="metlab__cartao" aria-label="What happened each round">
          <h3 className="mono">Event log</h3>
          <ol className="conglab-log mono">
            {recentes.map((x) => (
              <li key={x.n} data-evento={x.evento ?? undefined}>
                <span>RTT {x.n}</span> {x.nota}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <details className="conglab-params">
        <summary>Parameters</summary>
        <div className="conglab-params__grade">
          <label>
            <span>Initial window (IW): {cfg.iw} segments</span>
            <input type="range" min={1} max={20} value={cfg.iw} onChange={(e) => ajustar({ iw: Number(e.target.value) })} />
          </label>
          <label>
            <span>Initial ssthresh: {fmt(cfg.ssthreshInicial)}</span>
            <input type="range" min={2} max={130} value={Number.isFinite(cfg.ssthreshInicial) ? cfg.ssthreshInicial : 130} onChange={(e) => ajustar({ ssthreshInicial: Number(e.target.value) >= 130 ? Infinity : Number(e.target.value) })} />
          </label>
          <label>
            <span>Leaving slow start</span>
            <select value={cfg.saida} onChange={(e) => ajustar({ saida: e.target.value as SaidaDoSlowStart })}>
              <option value="perda">only on loss</option>
              <option value="hystart">HyStart (Linux)</option>
              <option value="hystart++">HyStart++ (RFC 9406)</option>
            </select>
          </label>
          <label>
            <span>Congestion avoidance</span>
            <select value={cfg.evitacao} onChange={(e) => ajustar({ evitacao: e.target.value as Evitacao })}>
              <option value="reno">Reno (RFC 5681)</option>
              <option value="cubic">CUBIC (RFC 9438)</option>
            </select>
          </label>
          <label>
            <span>Segment size (MSS)</span>
            <select value={cfg.mss} onChange={(e) => ajustar({ mss: Number(e.target.value) })}>
              {MSS.map((m) => (
                <option key={m} value={m}>
                  {m} B
                </option>
              ))}
            </select>
          </label>
          <label className="ctxlab-switch" htmlFor="cong-gargalo">
            <input id="cong-gargalo" type="checkbox" role="switch" checked={c !== null} onChange={(e) => ajustar({ caminho: e.target.checked ? CAMINHO_PADRAO : null })} />
            <span className="ctxlab-switch__track" aria-hidden="true">
              <span />
            </span>
            <span>Model the bottleneck</span>
          </label>
          {c !== null ? (
            <>
              <label>
                <span>BDP: {c.bdp} segments in flight</span>
                <input type="range" min={8} max={200} value={c.bdp} onChange={(e) => ajustarCaminho({ bdp: Number(e.target.value) })} />
              </label>
              <label>
                <span>Router queue: {c.buffer} segments</span>
                <input type="range" min={0} max={200} value={c.buffer} onChange={(e) => ajustarCaminho({ buffer: Number(e.target.value) })} />
              </label>
              <label>
                <span>Base RTT: {c.rttBase} ms</span>
                <input type="range" min={5} max={300} step={5} value={c.rttBase} onChange={(e) => ajustarCaminho({ rttBase: Number(e.target.value) })} />
              </label>
              <p className="conglab-params__nota">
                Capacity = {capacidade(c)} segments. The delay signal is {limiarDeAtraso(c).toFixed(1)} ms, reached at cwnd ≈ {pontoDeDeteccao(c)}
                {pontoDeDeteccao(c) > capacidade(c) ? " — beyond the capacity: this queue is too shallow for HyStart to see it, the loss comes first." : "."}
              </p>
            </>
          ) : null}
        </div>
      </details>
    </div>
  );
}
