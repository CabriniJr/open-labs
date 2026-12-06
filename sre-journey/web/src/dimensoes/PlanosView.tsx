// O motor da lente Planos. Outro motor, de propósito: a árvore do Argo
// explica quem é dono de quem; os planos explicam por onde o pedido passa.
// Três andares em perspectiva oblíqua (Services, Pods, Nodes), arestas
// verticais entre eles e, por cima, o tráfego de verdade: cada linha de log
// de acesso que a API devolveu vira uma ficha que desce a stack (o pedido) e
// volta subindo na cor da resposta (verde, amarelo se lenta, vermelho se 5xx).
// As fichas andam fora do React: um laço de rAF move os círculos direto no SVG.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { KubeHop, KubeObj, KubeState } from '../world';
import { saudeDe, type Saude } from './modelo';
import { ICONES_K8S, type IconeK8s } from './icones';
import {
  appDoPod, medidas, nomeCurto, pedidosDe, planosDe, rotaDe, tomDa,
  type Andar, type Aresta, type Medida, type P, type Planos, type Tom,
} from './planos';

const ANDAR: Record<Andar, { nome: string; sub: string; icone: IconeK8s }> = {
  servicos: { nome: 'Services', sub: 'nome e IP que não mudam', icone: 'service' },
  pods: { nome: 'Pods', sub: 'onde o código roda', icone: 'pod' },
  nos: { nome: 'Nodes', sub: 'as máquinas', icone: 'node' },
};
const PASSO_MS = 560; // um salto do pedido, sem latência
const JANELA_S = 8;    // a janela de tráfego que o engine manda

function Glifo({ nome, x = 0, y = 0, s = 18 }: { nome: IconeK8s; x?: number; y?: number; s?: number }) {
  const g = ICONES_K8S[nome] as { paths: readonly string[]; fill?: readonly string[] };
  return (
    <g className="glifo" transform={`translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})`}>
      {g.paths.map((d, i) => <path key={i} d={d} />)}
      {g.fill?.map((d, i) => <path key={`f${i}`} d={d} className="cheio" />)}
    </g>
  );
}

const pts = (q: P[]) => q.map((p) => p.join(',')).join(' ');
const mistura = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** um andar: o losango, uma grade fina para dar chão e o nome na quina da frente */
const AndarSVG = memo(function AndarSVG({ andar, quad, i }: { andar: Andar; quad: P[]; i: number }) {
  const [a, b, c, d] = quad; // fundo-esq, fundo-dir, frente-dir, frente-esq
  const grade: [P, P][] = [];
  for (let k = 1; k < 4; k++) grade.push([mistura(a, d, k / 4), mistura(b, c, k / 4)]);
  for (let k = 1; k < 8; k++) grade.push([mistura(a, b, k / 8), mistura(d, c, k / 8)]);
  const info = ANDAR[andar];
  return (
    <g className={`pl-andar pl-${andar}`} style={{ animationDelay: `${i * 140}ms` }}>
      <polygon className="pl-chao" points={pts(quad)} />
      {grade.map(([p, q], k) => <line key={k} className="pl-grade" x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />)}
      <polygon className="pl-borda" points={pts(quad)} />
      {/* o nome fica fora do andar, à esquerda da borda: não briga com os chips */}
      <g transform={`translate(${(a[0] + d[0]) / 2 - 16} ${(a[1] + d[1]) / 2})`} className="pl-rotulo">
        <Glifo nome={info.icone} x={-8} y={-5} s={15} />
        <text x={-22} y={0} textAnchor="end" className="pl-nome">{info.nome}</text>
        <text x={-22} y={13} textAnchor="end" className="pl-sub">{info.sub}</text>
      </g>
    </g>
  );
});

function Chip({ p, w, h, icone, titulo, sub, saude, cls, dado, onClick }: {
  p: P; w: number; h: number; icone: IconeK8s; titulo: string; sub: string; saude?: Saude; cls: string; dado?: string; onClick?: () => void;
}) {
  return (
    <g className={`pl-chip ${cls} s-${saude ?? 'healthy'}`} transform={`translate(${p[0]} ${p[1]})`} data-pod={dado} onClick={onClick}>
      <rect className="pl-halo" x={-w / 2 - 5} y={-h / 2 - 5} width={w + 10} height={h + 10} rx={12} />
      <rect className="pl-corpo" x={-w / 2} y={-h / 2} width={w} height={h} rx={8} />
      <rect className="pl-barra" x={-w / 2} y={-h / 2 + 6} width={3} height={h - 12} rx={1.5} />
      <Glifo nome={icone} x={-w / 2 + 19} y={0} s={18} />
      <text className="pl-titulo" x={-w / 2 + 34} y={-2}>{titulo}</text>
      <text className="pl-linha" x={-w / 2 + 34} y={11}>{sub}</text>
    </g>
  );
}

function rotuloRED(m?: Medida) {
  if (!m) return 'sem tráfego';
  const ms = m.ms >= 1000 ? `${(m.ms / 1000).toFixed(1)} s` : `${m.ms} ms`;
  return `${m.rps.toFixed(1)} req/s · ${Math.round(m.erros * 100)}% erro · ${ms}`;
}

type Ficha = { d: string; t0: number; dur: number; el: SVGGElement; alvo?: string; tomAlvo?: Tom; volta: boolean };

export function PlanosView({ kube, ns, ativo }: { kube: KubeState; ns: string; ativo: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const camada = useRef<SVGGElement>(null);
  const medidor = useRef<SVGGElement>(null);
  const hops = useMemo(() => (kube.trafego ?? []).filter((h) => h.ns === ns), [kube.trafego, ns]);

  // quem chama quem (por app), acumulado: decide a ordem das colunas e não
  // pisca quando a janela de tráfego esvazia
  const appDe = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of kube.objetos) if (o.kind === 'Pod' && o.ns === ns) m.set(o.name, appDoPod(o, kube.objetos));
    return (pod?: string) => (pod ? m.get(pod) : undefined);
  }, [kube.objetos, ns]);
  const [arestas, setArestas] = useState<Aresta[]>([]);
  useEffect(() => { setArestas([]); }, [ns]);
  useEffect(() => {
    setArestas((atual) => {
      const tem = new Set(atual.map((e) => e.de + '>' + e.para));
      const novas = hops.map((h) => ({ de: appDe(h.de) ?? '', para: appDe(h.para) ?? '' }))
        .filter((e) => e.de && e.para && !tem.has(e.de + '>' + e.para) && (tem.add(e.de + '>' + e.para), true));
      return novas.length ? [...atual, ...novas] : atual;
    });
  }, [hops, appDe]);

  const m: Planos = useMemo(() => planosDe(kube.objetos, ns, arestas), [kube.objetos, ns, arestas]);
  const ordem = useMemo(() => [...new Set(m.pods.map((p) => p.app))], [m]);
  const red = useMemo(() => medidas(hops, appDe, JANELA_S), [hops, appDe]);
  const temFora = hops.some((h) => !m.pods.some((p) => p.obj.name === h.de));

  // trilhos: as rotas que tiveram tráfego na janela, na cor do pior salto
  const trilhos = useMemo(() => {
    const por = new Map<string, { d: string; tom: Tom }>();
    const peso: Record<Tom, number> = { pedido: 0, ok: 1, lento: 2, cliente: 3, erro: 4 };
    for (const h of hops) {
      const d = rotaDe(m, h);
      if (!d) continue;
      const t = tomDa(h), x = por.get(d);
      if (!x || peso[t] > peso[x.tom]) por.set(d, { d, tom: t });
    }
    return [...por.values()];
  }, [hops, m]);

  // ---------- fichas ----------
  const fichas = useRef<Ficha[]>([]);
  const vistos = useRef(new Set<string>());
  const rotas = useRef(new Map<string, SVGPathElement>());
  useEffect(() => {
    rotas.current.forEach((el) => el.remove());
    rotas.current.clear();
  }, [m]);
  const caminho = (d: string) => {
    let el = rotas.current.get(d);
    if (!el) {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', d);
      medidor.current!.appendChild(el);
      rotas.current.set(d, el);
    }
    return el;
  };
  const lancar = (d: string, t0: number, dur: number, tom: Tom, volta: boolean, alvo?: string) => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', `pl-ficha t-${tom}`);
    g.innerHTML = '<circle class="aura" r="10"/><circle class="miolo" r="4"/>';
    g.style.opacity = '0';
    camada.current!.appendChild(g);
    fichas.current.push({ d, t0, dur, el: g, alvo, tomAlvo: tom, volta });
  };

  useEffect(() => {
    if (!ativo || !camada.current) return;
    const novos = hops.filter((h) => {
      const k = `${h.t}|${h.de ?? h.deIP}|${h.para}|${h.status}`;
      if (vistos.current.has(k)) return false;
      vistos.current.add(k);
      return true;
    });
    if (vistos.current.size > 4000) vistos.current = new Set([...vistos.current].slice(-1500));
    if (!novos.length) return;
    // o lote cobre ~1 s de log: toca na mesma cadência, com o mesmo espaçamento
    const agora = performance.now(), base = Math.min(...novos.map((h) => h.t));
    for (const pedido of pedidosDe(novos, appDe, ordem)) {
      let t = agora + Math.min(1500, pedido[0].t - base);
      const saltos = pedido.map((h) => ({ h, d: rotaDe(m, h), dur: PASSO_MS + Math.min(2400, (h.ms ?? 0) * 0.8) }))
        .filter((x): x is { h: KubeHop; d: string; dur: number } => !!x.d);
      for (const s of saltos) { lancar(s.d, t, PASSO_MS, 'pedido', false, s.h.para); t += PASSO_MS * 0.92; }
      // a resposta volta de baixo para cima, na cor de cada salto
      for (const s of [...saltos].reverse()) { lancar(s.d, t, s.dur, tomDa(s.h), true, s.h.de); t += s.dur * 0.92; }
    }
  }, [hops, ativo]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- câmera e laço ----------
  const caixa = useRef<HTMLDivElement>(null);
  const cam = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const alvo = useRef(m.caixa);
  alvo.current = m.caixa;
  useEffect(() => {
    if (!ativo) return;
    let raf = 0, ultimo = performance.now();
    const piscar = (pod: string | undefined, cls: string) => {
      if (!pod) return;
      const el = svg.current?.querySelector(`[data-pod="${CSS.escape(pod)}"]`);
      if (!el) return;
      el.classList.remove('chega', 'chega-erro', 'chega-lento');
      void (el as SVGGraphicsElement).getBBox();
      el.classList.add(cls);
    };
    const passo = (agora: number) => {
      raf = requestAnimationFrame(passo);
      const dt = Math.min(64, agora - ultimo); ultimo = agora;
      // câmera: persegue o enquadramento, no aspecto da janela
      const r = caixa.current?.getBoundingClientRect();
      if (r && r.width > 0) {
        const a = alvo.current, asp = r.width / r.height;
        let w = a.w, h = a.h;
        if (w / h > asp) h = w / asp; else w = h * asp;
        const t = { x: a.x + a.w / 2 - w / 2, y: a.y + a.h / 2 - h / 2, w, h };
        const c = cam.current ?? t, k = 1 - Math.exp(-dt / 160);
        cam.current = { x: c.x + (t.x - c.x) * k, y: c.y + (t.y - c.y) * k, w: c.w + (t.w - c.w) * k, h: c.h + (t.h - c.h) * k };
        svg.current?.setAttribute('viewBox', `${cam.current.x} ${cam.current.y} ${cam.current.w} ${cam.current.h}`);
      }
      // fichas
      const vivas: Ficha[] = [];
      for (const f of fichas.current) {
        const u = (agora - f.t0) / f.dur;
        if (u < 0) { vivas.push(f); continue; }
        if (u >= 1) {
          f.el.remove();
          if (!f.volta) piscar(f.alvo, 'chega');
          else if (f.tomAlvo === 'erro') piscar(f.alvo, 'chega-erro');
          else if (f.tomAlvo === 'lento') piscar(f.alvo, 'chega-lento');
          continue;
        }
        const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; // ease in-out
        const el = caminho(f.d), len = el.getTotalLength();
        const pt = el.getPointAtLength((f.volta ? 1 - e : e) * len);
        f.el.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
        f.el.style.opacity = String(Math.min(1, u * 8, (1 - u) * 8));
        vivas.push(f);
      }
      fichas.current = vivas;
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [ativo]);
  // ao sair da lente, nada fica no meio do caminho
  useEffect(() => { if (!ativo) { fichas.current.forEach((f) => f.el.remove()); fichas.current = []; } }, [ativo]);

  const [sel, setSel] = useState<string | null>(null);
  const objSel: KubeObj | undefined = kube.objetos.find((o) => o.uid === sel);
  const vazio = !m.pods.length && !m.servicos.length;

  return (
    <div className="planos" ref={caixa}>
      <svg ref={svg} className="planos-svg" preserveAspectRatio="xMidYMid meet" onClick={(e) => { if (e.target === svg.current) setSel(null); }}>
        <g ref={medidor} className="pl-medidor" />
        {m.andares.map((a, i) => <AndarSVG key={a.andar} andar={a.andar} quad={a.quad} i={i} />)}
        {/* verticais: Pod no seu Node, Service nos Pods que ele seleciona */}
        <g className="pl-verticais">
          {m.pods.map((p) => p.no && <line key={p.obj.uid} className="pl-vert-no" x1={p.p[0]} y1={p.p[1] + 17} x2={p.no.p[0]} y2={p.no.p[1] - 21} />)}
          {m.servicos.flatMap((s) => s.pods.map((nome) => {
            const p = m.pods.find((x) => x.obj.name === nome);
            return p && <path key={s.obj.uid + nome} className="pl-vert-svc" d={`M${s.p[0]} ${s.p[1] + 19} L${p.p[0]} ${p.p[1] - 17}`} />;
          }))}
        </g>
        <g className="pl-trilhos">{trilhos.map((t) => <path key={t.d} d={t.d} className={`pl-trilho t-${t.tom}`} />)}</g>
        {m.nos.map((n) => (
          <Chip key={n.obj.uid} p={n.p} w={176} h={42} icone="node" titulo={n.obj.name} sub={`${n.obj.status}${n.obj.ip ? ' · ' + n.obj.ip : ''}`}
            saude={n.obj.status === 'Ready' ? 'healthy' : 'degraded'} cls="pl-no" onClick={() => setSel(n.obj.uid)} />
        ))}
        {m.pods.map((p) => (
          <Chip key={p.obj.uid} p={p.p} w={136} h={34} icone="pod" titulo={p.app} sub={`${nomeCurto(p.obj.name, p.app)} · ${p.obj.status}`}
            saude={saudeDe(p.obj, kube.objetos)} cls="pl-pod" dado={p.obj.name} onClick={() => setSel(p.obj.uid)} />
        ))}
        {m.servicos.map((s) => (
          <g key={s.obj.uid}>
            <Chip p={s.p} w={156} h={38} icone="service" titulo={s.obj.name} sub={`${s.obj.ip ?? ''}${s.obj.ports?.length ? ':' + s.obj.ports.join(',') : ''} · ${s.pods.length} Pod${s.pods.length === 1 ? '' : 's'}`}
              saude={s.pods.length ? 'healthy' : 'missing'} cls="pl-svc" onClick={() => setSel(s.obj.uid)} />
            <text className={`pl-red${(red.get(s.app ?? '')?.erros ?? 0) > 0 ? ' ruim' : ''}`} x={s.p[0]} y={s.p[1] - 28} textAnchor="middle">{rotuloRED(s.app ? red.get(s.app) : undefined)}</text>
          </g>
        ))}
        {temFora && (
          <Chip p={m.fora} w={132} h={34} icone="datacenter" titulo="fora do cluster" sub="sem Pod com esse IP" cls="pl-fora" />
        )}
        <g ref={camada} className="pl-fichas" />
        {vazio && <text className="pl-vazio" x={m.caixa.x + m.caixa.w / 2} y={m.caixa.y + m.caixa.h / 2} textAnchor="middle">nada rodando em {ns}: aplique um manifesto</text>}
      </svg>
      <div className="pl-legenda">
        <span><i className="t-pedido" />pedido descendo</span>
        <span><i className="t-ok" />resposta ok</span>
        <span><i className="t-lento" />lenta (&gt;300 ms)</span>
        <span><i className="t-erro" />5xx</span>
        <span className="pl-fonte">fonte: o log de acesso de cada Pod, pela API</span>
      </div>
      {objSel && (
        <div className="k8s-inspetor">
          <div className="ki-cab"><b>{objSel.kind}</b> {objSel.name}<button aria-label="Fechar" onClick={() => setSel(null)}>×</button></div>
          <dl>
            <dt>status</dt><dd>{objSel.status}</dd>
            {objSel.ip && <><dt>IP</dt><dd>{objSel.ip}{objSel.ports?.length ? ` · ${objSel.ports.join(', ')}` : ''}</dd></>}
            {objSel.kind === 'Pod' && <><dt>pedidos</dt><dd>{hops.filter((h) => h.para === objSel.name).length} em {JANELA_S} s · {hops.filter((h) => h.para === objSel.name && h.status >= 500).length} com erro</dd></>}
            {objSel.kind === 'Pod' && objSel.node && <><dt>nó</dt><dd>{objSel.node}</dd></>}
            {objSel.selector && <><dt>seletor</dt><dd>{Object.entries(objSel.selector).map(([k, v]) => `${k}=${v}`).join(' ')}</dd></>}
            {objSel.kind === 'Node' && <><dt>Pods</dt><dd>{m.pods.filter((p) => p.obj.node === objSel.name).length} deste namespace</dd></>}
          </dl>
          <code>{objSel.kind === 'Pod' ? `kubectl logs ${objSel.name} -n ${objSel.ns} -f` : `kubectl describe ${objSel.kind.toLowerCase()} ${objSel.name}${objSel.ns ? ` -n ${objSel.ns}` : ''}`}</code>
        </div>
      )}
    </div>
  );
}
