// O motor da lente Planos. Outro motor, de propósito: a árvore do Argo
// explica quem é dono de quem; os planos explicam por onde o pedido passa.
// Três andares em perspectiva oblíqua (Services, Pods, Nodes), arestas
// verticais entre eles e, por cima, o tráfego de verdade: cada linha de log
// de acesso que a API devolveu vira uma ficha que desce a stack (o pedido) e
// volta subindo na cor da resposta (verde, amarelo se lenta, vermelho se 5xx).
//
// Desempenho (medido em bench/planos.html, tools/bench-planos.cjs):
//  - as fichas são desenhadas num <canvas> por cima do SVG, não viram nó no DOM;
//  - cada rota é medida uma vez (PONTOS_ROTA pontos) e a ficha só interpola;
//  - há um orçamento de fichas: com tráfego demais, desenha uma amostra;
//  - o laço de rAF para quando nada se mexe (sem ficha e câmera parada);
//  - o layout só refaz quando muda o que ele desenha (chaveDosPlanos), não a
//    cada snapshot; o pisca do chip é Web Animations, sem forçar layout.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KubeHop, KubeObj, KubeState } from '../world';
import { saudeDe, type Saude } from './modelo';
import { ICONES_K8S, type IconeK8s } from './icones';
import {
  PONTOS_ROTA, amostraDe, appDoPod, chaveDosPlanos, medidas, nomeCurto, pedidosDe, planosDe, pontoNa, rotaDe, tomDa,
  type Andar, type Aresta, type Medida, type P, type Planos, type Tom,
} from './planos';

const ANDAR: Record<Andar, { nome: string; sub: string; icone: IconeK8s }> = {
  servicos: { nome: 'Services', sub: 'nome e IP que não mudam', icone: 'service' },
  pods: { nome: 'Pods', sub: 'onde o código roda', icone: 'pod' },
  nos: { nome: 'Nodes', sub: 'as máquinas', icone: 'node' },
};
// as mesmas cores do CSS (.pl-ficha.t-*), para o canvas
const COR: Record<Tom, string> = { pedido: '#cfe3ff', ok: '#3ef0c0', lento: '#ffc65c', erro: '#ff5c7a', cliente: '#ff9d5c' };
const PISCA: Partial<Record<Tom, string>> = { erro: '#ff5c7a', lento: '#ffc65c' };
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
      <polygon className="pl-brilho" points={pts(quad)} />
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

const Chip = memo(function Chip({ x, y, w, h, icone, titulo, sub, saude, cls, dado, uid, onSel }: {
  x: number; y: number; w: number; h: number; icone: IconeK8s; titulo: string; sub: string; saude?: Saude; cls: string; dado?: string;
  uid?: string; onSel?: (uid: string) => void;
}) {
  return (
    <g className={`pl-chip ${cls} s-${saude ?? 'healthy'}`} transform={`translate(${x} ${y})`} data-pod={dado} onClick={uid && onSel ? () => onSel(uid) : undefined}>
      <rect className="pl-halo" x={-w / 2 - 5} y={-h / 2 - 5} width={w + 10} height={h + 10} rx={12} />
      <rect className="pl-corpo" x={-w / 2} y={-h / 2} width={w} height={h} rx={8} />
      <rect className="pl-barra" x={-w / 2} y={-h / 2 + 6} width={3} height={h - 12} rx={1.5} />
      <Glifo nome={icone} x={-w / 2 + 19} y={0} s={18} />
      <text className="pl-titulo" x={-w / 2 + 34} y={-2}>{titulo}</text>
      <text className="pl-linha" x={-w / 2 + 34} y={11}>{sub}</text>
    </g>
  );
});

function rotuloRED(m?: Medida) {
  if (!m) return 'sem tráfego';
  const ms = m.ms >= 1000 ? `${(m.ms / 1000).toFixed(1)} s` : `${Math.round(m.ms)} ms`;
  const rps = m.rps >= 10 ? Math.round(m.rps) : m.rps.toFixed(1);
  return `${rps} req/s · ${Math.round(m.erros * 100)}% erro · ${ms}`;
}

type Ficha = { rota: Float32Array; t0: number; dur: number; tom: Tom; alvo?: string; volta: boolean };

export function PlanosView({ kube, ns, ativo }: { kube: KubeState; ns: string; ativo: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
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

  // só refaz o desenho quando muda o que ele mostra (não a cada snapshot)
  const chave = useMemo(() => chaveDosPlanos(kube.objetos, ns), [kube.objetos, ns]);
  const objs = useRef(kube.objetos);
  objs.current = kube.objetos;
  const m: Planos = useMemo(() => planosDe(objs.current, ns, arestas), [chave, ns, arestas]); // eslint-disable-line react-hooks/exhaustive-deps
  const saudes = useMemo(() => new Map(m.pods.map((p) => [p.obj.uid, saudeDe(p.obj)])), [m]);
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
  const tela = useRef<HTMLCanvasElement>(null);
  const fichas = useRef<Ficha[]>([]);
  const vistos = useRef(new Set<string>());
  const rotas = useRef(new Map<string, Float32Array>());
  const [passoAmostra, setPassoAmostra] = useState(1);
  useEffect(() => { rotas.current.clear(); }, [m]);
  /** mede a rota uma vez (o SVG sabe medir curva) e guarda os pontos */
  const rotaMedida = (d: string) => {
    let a = rotas.current.get(d);
    if (!a) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', d);
      medidor.current!.appendChild(el);
      const len = el.getTotalLength();
      a = new Float32Array(PONTOS_ROTA * 2);
      for (let i = 0; i < PONTOS_ROTA; i++) { const q = el.getPointAtLength((i / (PONTOS_ROTA - 1)) * len); a[i * 2] = q.x; a[i * 2 + 1] = q.y; }
      el.remove();
      rotas.current.set(d, a);
    }
    return a;
  };

  // o chip de cada Pod, para o pisca de chegada (sem procurar no DOM a cada ficha)
  const halos = useRef(new Map<string, { halo: SVGElement; ultimo: number }>());
  useLayoutEffect(() => {
    const mp = new Map<string, { halo: SVGElement; ultimo: number }>();
    svg.current?.querySelectorAll<SVGGElement>('[data-pod]').forEach((g) => {
      const halo = g.querySelector<SVGElement>('.pl-halo');
      if (halo) mp.set(g.dataset.pod!, { halo, ultimo: 0 });
    });
    halos.current = mp;
  }, [m]);
  const piscar = (pod: string | undefined, tom: Tom, volta: boolean, agora: number) => {
    const h = pod ? halos.current.get(pod) : undefined;
    if (!h || agora - h.ultimo < 180) return; // muita chegada junta: um pisca basta
    h.ultimo = agora;
    const cor = volta ? PISCA[tom] : undefined;
    // os dois quadros explícitos: com um quadro implícito sobre color-mix, o Chrome deixava a cor presa
    const fim = tom === 'erro' && volta ? { fill: '#ff5c7a00' } : {};
    h.halo.animate([{ opacity: 0.9, ...(cor ? { stroke: cor } : {}), ...(tom === 'erro' && volta ? { fill: '#ff5c7a40' } : {}) },
      { opacity: 0, ...(cor ? { stroke: cor } : {}), ...fim }], { duration: cor ? 800 : 500, easing: 'ease-out' });
  };

  // ---------- câmera e laço ----------
  const caixa = useRef<HTMLDivElement>(null);
  const tam = useRef({ w: 0, h: 0, dpr: 1 });
  const cam = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const alvo = useRef(m.caixa);
  alvo.current = m.caixa;
  const raf = useRef(0);
  const ativoRef = useRef(ativo);
  ativoRef.current = ativo;

  const passo = useCallback((agora: number) => {
    raf.current = 0;
    if (!ativoRef.current) return;
    const dt = Math.min(64, agora - (ultimo.current || agora)); ultimo.current = agora;
    let mexeu = false;
    // câmera: persegue o enquadramento, no aspecto da janela
    const { w: W, h: H, dpr } = tam.current;
    if (W > 0 && H > 0) {
      const a = alvo.current, asp = W / H;
      let w = a.w, h = a.h;
      if (w / h > asp) h = w / asp; else w = h * asp;
      const t = { x: a.x + a.w / 2 - w / 2, y: a.y + a.h / 2 - h / 2, w, h };
      const c = cam.current ?? t, k = 1 - Math.exp(-dt / 160);
      const n = { x: c.x + (t.x - c.x) * k, y: c.y + (t.y - c.y) * k, w: c.w + (t.w - c.w) * k, h: c.h + (t.h - c.h) * k };
      const parou = Math.abs(n.x - t.x) + Math.abs(n.y - t.y) + Math.abs(n.w - t.w) + Math.abs(n.h - t.h) < 0.5;
      const novo = parou ? t : n;
      if (!cam.current || novo.x !== cam.current.x || novo.y !== cam.current.y || novo.w !== cam.current.w || novo.h !== cam.current.h) {
        cam.current = novo;
        svg.current?.setAttribute('viewBox', `${novo.x} ${novo.y} ${novo.w} ${novo.h}`);
        mexeu = !parou;
      }
    }
    // fichas, no canvas
    const ctx = tela.current?.getContext('2d');
    const cm = cam.current;
    if (ctx && cm) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      const s = (W / cm.w) * dpr;
      ctx.setTransform(s, 0, 0, s, -cm.x * s, -cm.y * s);
      const vivas: Ficha[] = [];
      for (const f of fichas.current) {
        const u = (agora - f.t0) / f.dur;
        if (u < 0) { vivas.push(f); continue; }
        if (u >= 1) { piscar(f.alvo, f.tom, f.volta, agora); continue; }
        const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; // ease in-out
        const [x, y] = pontoNa(f.rota, f.volta ? 1 - e : e);
        const op = Math.min(1, u * 8, (1 - u) * 8);
        ctx.fillStyle = COR[f.tom];
        ctx.globalAlpha = op * (f.tom === 'erro' ? 0.35 : 0.22);
        ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = op;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
        vivas.push(f);
      }
      ctx.globalAlpha = 1;
      fichas.current = vivas;
    }
    // sem ficha e com a câmera parada, o laço dorme até a próxima novidade
    if (mexeu || fichas.current.length) raf.current = requestAnimationFrame(passo);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ultimo = useRef(0);
  const acordar = useCallback(() => {
    if (!raf.current && ativoRef.current) { ultimo.current = 0; raf.current = requestAnimationFrame(passo); }
  }, [passo]);

  // tamanho: medido só quando muda (nada de getBoundingClientRect por quadro)
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect, dpr = Math.min(devicePixelRatio, 2);
      tam.current = { w: width, h: height, dpr };
      if (tela.current) { tela.current.width = Math.round(width * dpr); tela.current.height = Math.round(height * dpr); }
      acordar();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [acordar]);
  useEffect(() => { acordar(); }, [m.caixa, ativo, acordar]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useEffect(() => {
    if (!ativo || !medidor.current) return;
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
    const pedidos = pedidosDe(novos, appDe, ordem).map((pedido) => ({
      pedido, saltos: pedido.map((h) => ({ h, d: rotaDe(m, h), dur: PASSO_MS + Math.min(2400, (h.ms ?? 0) * 0.8) }))
        .filter((x): x is { h: KubeHop; d: string; dur: number } => !!x.d),
    }));
    const { mostrar, passo: pa } = amostraDe(fichas.current.length, pedidos.map((p) => ({ saltos: p.saltos.length, erro: p.pedido.some((h) => h.status >= 500) })));
    setPassoAmostra(pa);
    pedidos.forEach(({ pedido, saltos }, i) => {
      if (!mostrar[i]) return;
      let t = agora + Math.min(1500, pedido[0].t - base);
      for (const x of saltos) { fichas.current.push({ rota: rotaMedida(x.d), t0: t, dur: PASSO_MS, tom: 'pedido', volta: false, alvo: x.h.para }); t += PASSO_MS * 0.92; }
      // a resposta volta de baixo para cima, na cor de cada salto
      for (const x of [...saltos].reverse()) { fichas.current.push({ rota: rotaMedida(x.d), t0: t, dur: x.dur, tom: tomDa(x.h), volta: true, alvo: x.h.de }); t += x.dur * 0.92; }
    });
    acordar();
  }, [hops, ativo]);
  if (import.meta.env.DEV) (window as unknown as { __planos?: object }).__planos = { fichas: () => fichas.current.length, laco: () => raf.current }; // eslint-disable-line react-hooks/exhaustive-deps
  // ao sair da lente, nada fica no meio do caminho
  useEffect(() => {
    if (ativo) return;
    fichas.current = [];
    const c = tela.current; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  }, [ativo]);

  const [sel, setSel] = useState<string | null>(null);
  const onSel = useCallback((uid: string) => setSel(uid), []);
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
          <Chip key={n.obj.uid} x={n.p[0]} y={n.p[1]} w={176} h={42} icone="node" titulo={n.obj.name} sub={`${n.obj.status}${n.obj.ip ? ' · ' + n.obj.ip : ''}`}
            saude={n.obj.status === 'Ready' ? 'healthy' : 'degraded'} cls="pl-no" uid={n.obj.uid} onSel={onSel} />
        ))}
        {m.pods.map((p) => (
          <Chip key={p.obj.uid} x={p.p[0]} y={p.p[1]} w={136} h={34} icone="pod" titulo={p.app} sub={`${nomeCurto(p.obj.name, p.app)} · ${p.obj.status}`}
            saude={saudes.get(p.obj.uid)} cls="pl-pod" dado={p.obj.name} uid={p.obj.uid} onSel={onSel} />
        ))}
        {m.servicos.map((s) => (
          <g key={s.obj.uid}>
            <Chip x={s.p[0]} y={s.p[1]} w={156} h={38} icone="service" titulo={s.obj.name} sub={`${s.obj.ip ?? ''}${s.obj.ports?.length ? ':' + s.obj.ports.join(',') : ''} · ${s.pods.length} Pod${s.pods.length === 1 ? '' : 's'}`}
              saude={s.pods.length ? 'healthy' : 'missing'} cls="pl-svc" uid={s.obj.uid} onSel={onSel} />
            <text className={`pl-red${(red.get(s.app ?? '')?.erros ?? 0) > 0 ? ' ruim' : ''}`} x={s.p[0]} y={s.p[1] - 28} textAnchor="middle">{rotuloRED(s.app ? red.get(s.app) : undefined)}</text>
          </g>
        ))}
        {temFora && (
          <Chip x={m.fora[0]} y={m.fora[1]} w={132} h={34} icone="datacenter" titulo="fora do cluster" sub="sem Pod com esse IP" cls="pl-fora" />
        )}
        {vazio && <text className="pl-vazio" x={m.caixa.x + m.caixa.w / 2} y={m.caixa.y + m.caixa.h / 2} textAnchor="middle">nada rodando em {ns}: aplique um manifesto</text>}
      </svg>
      <canvas ref={tela} className="pl-tela" aria-hidden="true" />
      <div className="pl-legenda">
        <span><i className="t-pedido" />pedido descendo</span>
        <span><i className="t-ok" />resposta ok</span>
        <span><i className="t-lento" />lenta (&gt;300 ms)</span>
        <span><i className="t-erro" />5xx</span>
        {passoAmostra > 1 && <span className="pl-amostra" title="Tráfego demais para desenhar tudo: as fichas são uma amostra. Os números de cada Service contam todos os pedidos; os erros têm prioridade.">amostra: 1 em {passoAmostra} pedidos</span>}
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
