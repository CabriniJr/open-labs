// O motor das dimensões do cluster. Não é o three.js do datacenter: aqui o
// mundo é a API do Kubernetes, e a forma que ensina é a do Argo CD — cartões
// por objeto, dono → filho da esquerda para a direita, saúde em cada um.
//
// Uma câmera só: o cluster inteiro é um mapa de namespaces, e cada tile
// carrega a árvore do namespace em miniatura. Entrar no namespace é a câmera
// mergulhar no tile até a miniatura virar a árvore em tamanho de leitura (a
// descida de nível dos labs do OpenLabs). Cada evento da API vira uma ficha
// que sai de quem agiu (scheduler, controller-manager) e chega em quem mudou.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { world, type KubeEvent, type KubeObj, type KubeState } from '../world';
import { pedidosDe, type Pedido } from './pedido';
import { CARD, VISTA, cameraPara, encaixar, deLonge, duracaoDoVoo, mundoDe, subidaDoVoo, vooEntre, type Arvore, type Cartao, type Dimensao, type Mundo, type Retangulo, type Tile } from './modelo';
import { ICONES_K8S, ICONE_DO_TIPO, type IconeK8s } from './icones';
import { SAUDE_ICONE, SAUDE_NOME, curto, linhaDe } from './texto';
import { respostaDe } from './consulta';
import { Carrossel, ConsultaFaixa, ConsultaLista, DocaNamespaces, IconeK8sSvg, consultaAtual, useConsulta } from './Consulta';
export { curto } from './texto';


function Glifo({ nome, x = 0, y = 0, s = 18 }: { nome: IconeK8s; x?: number; y?: number; s?: number }) {
  const g = ICONES_K8S[nome] as { paths: readonly string[]; fill?: readonly string[] };
  return (
    <g className="glifo" transform={`translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})`}>
      {g.paths.map((d, i) => <path key={i} d={d} />)}
      {g.fill?.map((d, i) => <path key={`f${i}`} d={d} className="cheio" />)}
    </g>
  );
}

function caminhoDe(a: Cartao, b: Cartao) {
  const x1 = a.x + CARD.w, y1 = a.y + CARD.h / 2, x2 = b.x, y2 = b.y + CARD.h / 2;
  const m = (x1 + x2) / 2;
  return `M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
}

const CartaoK8s = memo(function CartaoK8s({ c, sel, flash, fora, onPick }: { c: Cartao; sel: boolean; flash: number; fora?: boolean; onPick?: (o: KubeObj) => void }) {
  const o = c.obj;
  const icone = ICONE_DO_TIPO[o.kind] ?? 'pod';
  const pips = o.kind === 'Deployment' || o.kind === 'ReplicaSet' ? Math.min(8, o.desired) : 0;
  return (
    <g className={`k8s-card s-${c.saude}${sel ? ' sel' : ''}${fora ? ' fora' : ''}`} transform={`translate(${c.x} ${c.y})`} data-kind={o.kind}
      onClick={(e) => { e.stopPropagation(); onPick?.(o); }}>
      <g className="corpo">
        <rect className="halo" x={-5} y={-5} width={CARD.w + 10} height={CARD.h + 10} rx={14} />
        <rect className="fundo" width={CARD.w} height={CARD.h} rx={10} />
        <rect className="brilho" x={10} y={0.5} width={CARD.w - 20} height={1} />
        <rect className="faixa" width={4} height={CARD.h - 16} x={0} y={8} rx={2} />
        <circle className="selo" cx={26} cy={CARD.h / 2} r={15} />
        <Glifo nome={icone} x={26} y={CARD.h / 2} s={17} />
        <text className="tipo" x={48} y={19}>{o.kind}</text>
        <text className="nome" x={48} y={36}>{curto(o.name, o.kind === 'Pod' ? 19 : 18)}</text>
        <text className="sub" x={48} y={51}>{curto(linhaDe(o), 26)}</text>
        <g className="saude" transform={`translate(${CARD.w - 22} 8) scale(0.62)`}>
          <title>{SAUDE_NOME[c.saude]}</title>
          <path d={SAUDE_ICONE[c.saude]} />
        </g>
        {pips > 0 && Array.from({ length: pips }, (_, i) => (
          <circle key={i} className={i < o.ready ? 'pip on' : 'pip'} cx={CARD.w - 12 - (pips - 1 - i) * 9} cy={CARD.h - 10} r={3} />
        ))}
        {flash > 0 && <circle key={flash} className="ping" cx={26} cy={CARD.h / 2} r={15} />}
      </g>
    </g>
  );
});

const ArvoreSVG = memo(function ArvoreSVG({ a, sel, flashes, destaque, onPick }: { a: Arvore; sel: string | null; flashes: Map<string, number>; destaque?: Set<string> | null; onPick?: (o: KubeObj) => void }) {
  const porId = useMemo(() => new Map(a.cartoes.map((c) => [c.id, c])), [a]);
  return (
    <g className="arvore">
      {a.arestas.map((e) => {
        const de = porId.get(e.de), para = porId.get(e.para);
        if (!de || !para) return null;
        const d = caminhoDe(de, para);
        const viva = para.saude === 'progressing';
        return (
          <g key={e.id} className={`aresta ${e.tipo}${viva ? ' viva' : ''} s-${para.saude}${destaque && !(destaque.has(de.obj.uid) && destaque.has(para.obj.uid)) ? ' fora' : ''}`}>
            <path className="leito" d={d} />
            <path className="trilho" d={d} />
          </g>
        );
      })}
      {a.cartoes.map((c) => <CartaoK8s key={c.id} c={c} sel={sel === c.id} flash={flashes.get(c.obj.kind + '/' + c.obj.name) ?? 0} fora={!!destaque && !destaque.has(c.obj.uid)} onPick={onPick} />)}
    </g>
  );
});

function contagemTexto(c: Record<string, number>) {
  const p = (n: number | undefined, s: string, pl: string) => (n ? `${n} ${n > 1 ? pl : s}` : '');
  return [p(c.Deployment, 'deploy', 'deploys'), p(c.Pod, 'pod', 'pods'), p(c.Service, 'svc', 'svcs')].filter(Boolean).join(' · ') || 'vazio';
}

const TileSVG = memo(function TileSVG({ t, foco, sel, flashes, pulso, destaque, onPick, onEntrar }: {
  t: Tile; foco: boolean; sel: string | null; flashes: Map<string, number>; pulso: number; destaque?: Set<string> | null; onPick: (o: KubeObj) => void; onEntrar: (ns: string) => void;
}) {
  // de longe a árvore vira miniatura: um ponto por Pod, na cor da saúde, diz mais
  const pods = t.arvore.cartoes.filter((c) => c.obj.kind === 'Pod').slice(0, Math.max(1, Math.floor((t.w - 40) / 15)));
  return (
    <g className={`k8s-tile s-${t.saude}${t.sistema ? ' sistema' : ''}${foco ? ' foco' : ''}`} onClick={() => onEntrar(t.ns)}>
      <rect className="tile-fundo" x={t.x} y={t.y} width={t.w} height={t.h} rx={14} />
      {pulso > 0 && <rect key={pulso} className="tile-pulso" x={t.x} y={t.y} width={t.w} height={t.h} rx={14} />}
      <g className="tile-pods">
        {pods.map((c, i) => <circle key={c.id} className={`pod-pip s-${c.saude}`} cx={t.x + 22 + i * 15} cy={t.y + t.h - 15} r={5}><title>{c.obj.name}: {c.obj.status}</title></circle>)}
      </g>
      <g className="tile-cab">
        <Glifo nome="namespace" x={t.x + 20} y={t.y + 16} s={15} />
        <text className="tile-nome" x={t.x + 34} y={t.y + 20}>{t.ns}</text>
        <text className="tile-conta" x={t.x + t.w - 30} y={t.y + 20} textAnchor="end">{contagemTexto(t.contagem)}</text>
        <g className="saude" transform={`translate(${t.x + t.w - 24} ${t.y + 9}) scale(0.58)`}><path d={SAUDE_ICONE[t.saude]} /></g>
      </g>
      <g className="tile-interior" transform={`translate(${t.interior.x} ${t.interior.y}) scale(${t.k})`}>
        <ArvoreSVG a={t.arvore} sel={foco ? sel : null} flashes={flashes} destaque={foco ? destaque : null} onPick={foco ? onPick : undefined} />
      </g>
    </g>
  );
});

const PLANO: { id: string; nome: string; icone: IconeK8s; sub: string }[] = [
  { id: 'apiserver', nome: 'kube-apiserver', icone: 'apiserver', sub: 'a porta de tudo' },
  { id: 'scheduler', nome: 'kube-scheduler', icone: 'scheduler', sub: 'escolhe o nó' },
  { id: 'controller', nome: 'controller-manager', icone: 'controller', sub: 'fecha a diferença' },
  { id: 'etcd', nome: 'kine (etcd)', icone: 'etcd', sub: 'o estado guardado' },
];

function chips(m: Mundo) {
  const w = (m.plano.w - 3 * 16) / 4;
  return PLANO.map((p, i) => ({ ...p, x: i * (w + 16), y: 0, w, h: m.plano.h }));
}

type Ficha = { id: number; d: string; cor: string };

/** Para onde cada evento da API leva a ficha: quem agiu → quem mudou. */
function fichaDe(e: KubeEvent, m: Mundo): { de: string; para: [number, number] } | null {
  const t = m.tiles.find((x) => x.ns === e.ns);
  const c = t?.arvore.cartoes.find((x) => x.obj.kind === e.kind && x.obj.name === e.name);
  const centro = (): [number, number] | null => (t && c ? [t.interior.x + (c.x + 26) * t.k, t.interior.y + (c.y + CARD.h / 2) * t.k] : t ? [t.x + t.w / 2, t.y + 20] : null);
  if (e.reason === 'Scheduled') {
    const pod = t?.arvore.cartoes.find((x) => x.obj.name === e.name)?.obj;
    const no = m.nos.find((n) => n.obj.name === pod?.node) ?? m.nos[0];
    return no ? { de: 'scheduler', para: [no.x + no.w / 2, no.y + 20] } : null;
  }
  const p = centro();
  if (!p) return null;
  if (e.reason === 'SuccessfulCreate' || e.reason === 'ScalingReplicaSet' || e.reason === 'SuccessfulDelete') return { de: 'controller', para: p };
  if (e.kind === 'Pod' && (e.reason === 'Pulled' || e.reason === 'Created' || e.reason === 'Started' || e.reason === 'Killing')) return { de: 'kubelet', para: p };
  return null;
}

export function ClusterView({ kube, dim, onEntrar, carrossel = false }: { kube: KubeState; dim: Dimensao; onEntrar: (ns: string) => void; carrossel?: boolean }) {
  const consulta = useConsulta();
  const svg = useRef<SVGSVGElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const mundo = useMemo(() => mundoDe(kube.objetos), [kube.objetos]);
  const [aspecto, setAspecto] = useState(VISTA);
  const [sel, setSel] = useState<KubeObj | null>(null);
  const [fichas, setFichas] = useState<Ficha[]>([]);
  const [flashes, setFlashes] = useState(new Map<string, number>());
  const [eventos, setEventos] = useState<KubeEvent[]>([]);
  const [pulsos, setPulsos] = useState(new Map<string, number>());   // o namespace onde a API mexeu acende
  // o kubectl que você digitou, viajando até a API (e até o etcd, se escreve)
  const [pedido, setPedido] = useState<(Pedido & { id: number; de: string }) | null>(null);
  const nsAtual = useRef(kube.namespace);
  nsAtual.current = kube.namespace;
  useEffect(() => world.onEvent((e) => {
    if (e.kind !== 'cmd' || !e.text.includes('kubectl')) return;
    const ps = pedidosDe(e.text, nsAtual.current || 'default');
    ps.forEach((p, i) => setTimeout(() => setPedido({ ...p, id: ++seq.current, de: e.node ?? 'você' }), i * 1800));
  }), []);
  useEffect(() => { if (!pedido) return; const t = setTimeout(() => setPedido(null), pedido.observa ? 6000 : 4200); return () => clearTimeout(t); }, [pedido]);
  // a última consulta do kubectl: lista vira painel, um recurso vira família
  const resposta = useMemo(() => (consulta ? respostaDe(consulta, kube.objetos, kube.namespace) : null), [consulta, kube.objetos, kube.namespace]);
  const familia = resposta?.modo === 'familia' ? resposta : null;
  const famNoFoco = !!familia && dim.nivel === 'namespace' && dim.ns === familia.ns;
  // a família está em outro namespace: o viewport vai até lá
  useEffect(() => { if (familia && !famNoFoco) onEntrar(familia.ns); }, [familia?.raiz.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const famRect = useMemo((): Retangulo | null => {
    if (!famNoFoco) return null;
    const t = mundo.tiles.find((x) => x.ns === familia!.ns);
    const cs = t?.arvore.cartoes.filter((c) => familia!.uids.has(c.obj.uid)) ?? [];
    if (!t || !cs.length) return null;
    const x0 = Math.min(...cs.map((c) => c.x)), y0 = Math.min(...cs.map((c) => c.y));
    const x1 = Math.max(...cs.map((c) => c.x + CARD.w)), y1 = Math.max(...cs.map((c) => c.y + CARD.h));
    const m = 30;
    return { x: t.interior.x + (x0 - m) * t.k, y: t.interior.y + (y0 - m) * t.k, w: (x1 - x0 + 2 * m) * t.k, h: (y1 - y0 + 2 * m) * t.k };
  }, [famNoFoco, familia, mundo]);
  const famChave = famRect ? `${familia!.raiz.uid}:${familia!.uids.size}` : '';
  const cam = useRef<Retangulo>(cameraPara(mundo, dim, aspecto));
  const ajuste = useRef({ z: 1, dx: 0, dy: 0 });
  const vistos = useRef<Set<string> | null>(null);
  const seq = useRef(0);

  useLayoutEffect(() => {
    const el = caixa.current!;
    const ro = new ResizeObserver(() => { if (el.clientHeight) setAspecto(el.clientWidth / el.clientHeight); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pintar = (r: Retangulo) => {
    const { z, dx, dy } = ajuste.current;
    const w = r.w / z, h = r.h / z;
    svg.current?.setAttribute('viewBox', `${r.x + (r.w - w) / 2 + dx} ${r.y + (r.h - h) / 2 + dy} ${w} ${h}`);
  };

  // a câmera vai até a dimensão (mergulha no tile ou sobe para o mapa)
  const chave = dim.nivel === 'namespace' ? 'ns:' + dim.ns : dim.nivel;
  useEffect(() => { ajuste.current = { z: 1, dx: 0, dy: 0 }; setSel(null); }, [chave]);
  // a câmera voa até o alvo: mergulha no namespace, sobe e desce para trocar
  // de namespace, e desce de longe ao entrar no cluster vindo do datacenter.
  // Se a API mudar no meio do voo, ela sai de onde está, sem solavanco.
  const voo = useRef<{ de: Retangulo; para: Retangulo; t0: number; dur: number } | null>(null);
  const raf = useRef(0);
  const chaveAntes = useRef(chave + '|');
  const [chegada, setChegada] = useState<{ k: number; chave: string } | null>(null);
  // entre um namespace e outro a câmera sobe: no caminho, o mapa acende e inclina
  const [voando, setVoando] = useState(false);
  const fimDoVoo = useRef(0);
  useEffect(() => {
    // dentro do namespace a doca mora na esquerda: a câmera abre espaço para ela
    const folga = (r: Retangulo) => (dim.nivel === 'namespace' ? encaixar({ x: r.x - r.w * 0.09, y: r.y, w: r.w * 1.09, h: r.h }, aspecto) : r);
    const para = folga(famRect ? encaixar(famRect, aspecto) : cameraPara(mundo, dim, aspecto));
    const alvo = chave + '|' + famChave;
    const trocouDim = !chaveAntes.current.startsWith(chave + '|');
    const trocou = chaveAntes.current !== alvo;
    const doDatacenter = trocou && chaveAntes.current.startsWith('datacenter');
    chaveAntes.current = alvo;
    if (trocou && famChave) ajuste.current = { z: 1, dx: 0, dy: 0 };
    // a API mudou objetos no meio do voo (o tráfego faz isso o tempo todo): só
    // corrige o destino; recomeçar o voo zeraria a velocidade e a câmera se arrastaria
    const emVoo = voo.current && performance.now() < voo.current.t0 + voo.current.dur;
    if (!trocou && emVoo) { voo.current!.para = para; return; }
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const de = doDatacenter ? deLonge(para) : cam.current;
    const dur = quieto ? 0 : doDatacenter ? 1700 : trocou ? duracaoDoVoo(de, para) : 450;
    voo.current = { de, para, t0: performance.now() + (doDatacenter ? 350 : 0), dur };
    if (trocouDim && dim.nivel !== 'datacenter') setChegada({ k: performance.now(), chave });
    if (trocou && dur && subidaDoVoo(de, para) > 0) {
      setVoando(true);
      clearTimeout(fimDoVoo.current);
      fimDoVoo.current = window.setTimeout(() => setVoando(false), dur * 0.55);
    }
    if (raf.current) return;
    const passo = () => {
      const v = voo.current!;
      const t = v.dur ? Math.max(0, Math.min(1, (performance.now() - v.t0) / v.dur)) : 1;
      cam.current = vooEntre(v.de, v.para, t);
      pintar(cam.current);
      raf.current = t < 1 ? requestAnimationFrame(passo) : 0;
    };
    raf.current = requestAnimationFrame(passo);
  }, [chave, mundo, aspecto, famChave]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!chegada) return; const t = setTimeout(() => setChegada(null), 2600); return () => clearTimeout(t); }, [chegada]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); clearTimeout(fimDoVoo.current); }, []);

  // eventos novos da API: ficha voando, cartão piscando, linha no letreiro
  useEffect(() => {
    const k = (e: KubeEvent) => `${e.t}|${e.reason}|${e.kind}|${e.name}`;
    if (!vistos.current) { vistos.current = new Set(kube.eventos.map(k)); setEventos(kube.eventos.slice(0, 4)); return; }
    const novos = kube.eventos.filter((e) => !vistos.current!.has(k(e))).reverse();
    if (!novos.length) return;
    novos.forEach((e) => vistos.current!.add(k(e)));
    setEventos(kube.eventos.slice(0, 4));
    setPulsos((m) => { const n = new Map(m); novos.forEach((e) => e.ns && n.set(e.ns, (n.get(e.ns) ?? 0) + 1)); return n; });
    const pos = new Map(chips(mundo).map((c) => [c.id, [c.x + c.w / 2, c.y + c.h] as [number, number]]));
    const nf: Ficha[] = [];
    const fl = new Map(flashes);
    novos.slice(-8).forEach((e, i) => {
      fl.set(e.kind + '/' + e.name, ++seq.current);
      const f = fichaDe(e, mundo);
      if (!f) return;
      const no = mundo.nos.find((n) => n.obj.name === kube.objetos.find((o) => o.name === e.name)?.node) ?? mundo.nos[0];
      const a = f.de === 'kubelet' ? (no ? [no.x + no.w / 2, no.y] as [number, number] : null) : pos.get(f.de)!;
      if (!a) return;
      const [x1, y1] = a, [x2, y2] = f.para;
      const cy = Math.min(y1, y2) - 40;
      nf.push({ id: ++seq.current + i * 0, d: `M${x1} ${y1} Q${(x1 + x2) / 2} ${cy} ${x2} ${y2}`, cor: e.type === 'Warning' ? 'quente' : f.de === 'scheduler' ? 'agenda' : 'cria' });
    });
    setFlashes(fl);
    if (nf.length) {
      setFichas((x) => [...x, ...nf]);
      const ids = new Set(nf.map((f) => f.id));
      setTimeout(() => setFichas((x) => x.filter((f) => !ids.has(f.id))), 1300);
    }
  }, [kube.eventos]); // eslint-disable-line react-hooks/exhaustive-deps

  // zoom na roda e arrasto: explorar sem mudar de dimensão
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  const onWheel = (e: React.WheelEvent) => {
    const a = ajuste.current;
    a.z = Math.min(4, Math.max(0.6, a.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    pintar(cam.current);
  };
  const onDown = (e: React.PointerEvent) => { arrasto.current = { x: e.clientX, y: e.clientY }; };
  const onMove = (e: React.PointerEvent) => {
    if (!arrasto.current || !caixa.current) return;
    const s = cam.current.w / ajuste.current.z / caixa.current.clientWidth;
    ajuste.current.dx -= (e.clientX - arrasto.current.x) * s;
    ajuste.current.dy -= (e.clientY - arrasto.current.y) * s;
    arrasto.current = { x: e.clientX, y: e.clientY };
    pintar(cam.current);
  };

  const cs = chips(mundo);
  const noNs = dim.nivel === 'namespace';
  return (
    <div className={`k8s-vista nivel-${dim.nivel}${voando ? ' voando' : ''}${carrossel ? ' modo-carrossel' : ''}${famNoFoco ? ' com-familia' : ''}`} ref={caixa}>
      <svg ref={svg} className="k8s-svg" preserveAspectRatio="xMidYMid meet" onWheel={onWheel}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (arrasto.current = null)} onPointerLeave={() => (arrasto.current = null)}
        onClick={() => setSel(null)} role="img" aria-label={noNs ? `Namespace ${dim.ns}: objetos e donos` : `Cluster ${kube.cluster}: namespaces`}>
        <defs>
          <pattern id="k8s-pontos" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" className="ponto" /></pattern>
          <radialGradient id="k8s-luz" cx="50%" cy="40%" r="70%"><stop offset="0" className="luz0" /><stop offset="1" className="luz1" /></radialGradient>
        </defs>
        <rect className="k8s-chao" x={-4000} y={-4000} width={8000} height={8000} fill="url(#k8s-pontos)" />
        <g className="k8s-plano">
          <text className="banda" x={mundo.plano.w} y={-12} textAnchor="end">control plane · {kube.maquina}</text>
          {cs.map((c) => (
            <g key={c.id + (pedido && (c.id === 'apiserver' || (c.id === 'etcd' && pedido.escreve)) ? ':' + pedido.id : '')}
              className={`chip chip-${c.id}${pedido && c.id === 'apiserver' ? ' recebe' : ''}${pedido?.escreve && c.id === 'etcd' ? ' grava' : ''}`}>
              <rect x={c.x} y={c.y} width={c.w} height={c.h} rx={12} />
              <Glifo nome={c.icone} x={c.x + 24} y={c.y + c.h / 2} s={18} />
              <text className="chip-nome" x={c.x + 44} y={c.y + c.h / 2 - 3}>{c.nome}</text>
              <text className="chip-sub" x={c.x + 44} y={c.y + c.h / 2 + 13}>{c.sub}</text>
            </g>
          ))}
        </g>
        {mundo.ySistema >= 0 && <text className="banda banda-sistema" x={0} y={mundo.ySistema - 7}>sistema e default</text>}
        {mundo.tiles.map((t) => (
          <TileSVG key={t.ns} t={t} foco={noNs && dim.ns === t.ns} sel={sel?.uid ?? null} flashes={flashes} pulso={pulsos.get(t.ns) ?? 0} destaque={famNoFoco ? familia!.uids : null} onPick={setSel} onEntrar={onEntrar} />
        ))}
        <g className="k8s-nos">
          {mundo.nos.map((n) => (
            <g key={n.obj.uid} className={`no-k8s ${n.obj.status === 'Ready' ? 's-healthy' : 's-degraded'}`}>
              <rect x={n.x} y={n.y} width={n.w} height={40} rx={10} />
              <Glifo nome="node" x={n.x + 22} y={n.y + 20} s={17} />
              <text className="chip-nome" x={n.x + 42} y={n.y + 17}>{n.obj.name}</text>
              <text className="chip-sub" x={n.x + 42} y={n.y + 31}>Node · {n.obj.status} · {n.pods} pods · kubelet</text>
            </g>
          ))}
        </g>
        <g className="k8s-fichas">
          {fichas.map((f) => (
            <g key={f.id} className={`ficha ${f.cor}`}>
              <path className="rastro" d={f.d} pathLength={1} />
              <circle r={5}><animateMotion dur="1.1s" path={f.d} fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" /></circle>
            </g>
          ))}
        </g>
      </svg>
      {chegada && (() => {
        const t = chegada.chave === 'cluster' ? null : mundo.tiles.find((x) => 'ns:' + x.ns === chegada.chave);
        if (chegada.chave !== 'cluster' && !t) return null;
        return (
          <div key={chegada.k} className="k8s-chegada" aria-live="polite">
            <small>{t ? 'namespace' : 'cluster'}</small>
            <b>{t ? t.ns : kube.cluster}</b>
            <span>{t ? contagemTexto(t.contagem) : `${mundo.tiles.length} namespaces · ${mundo.nos.length} ${mundo.nos.length === 1 ? 'nó' : 'nós'}`}</span>
          </div>
        );
      })()}
      {carrossel && dim.nivel !== 'datacenter' && (
        <Carrossel tiles={mundo.tiles} foco={dim.nivel === 'namespace' ? dim.ns : kube.namespace || null} saindo={dim.nivel === 'namespace'} onEntrar={onEntrar} />
      )}
      {dim.nivel === 'namespace' && <DocaNamespaces tiles={mundo.tiles} foco={dim.ns} onEntrar={onEntrar} />}
      {consulta && resposta?.modo === 'lista' && dim.nivel !== 'datacenter' && (
        <ConsultaLista c={consulta} r={resposta} todos={kube.objetos} onPick={setSel} onFechar={() => consultaAtual.set(null)} />
      )}
      {consulta && resposta && resposta.modo !== 'lista' && dim.nivel !== 'datacenter' && (
        <ConsultaFaixa c={consulta} r={resposta} onFechar={() => consultaAtual.set(null)} />
      )}
      {pedido && <TrilhaPedido key={pedido.id} p={pedido} />}
      <div key={eventos[0] ? `${eventos[0].t}${eventos[0].reason}${eventos[0].name}` : 'nada'} className="k8s-letreiro" aria-live="polite">
        {eventos.map((e) => (
          <div key={`${e.t}${e.reason}${e.name}`} className={e.type === 'Warning' ? 'quente' : ''}>
            <b>{e.reason}</b> {e.kind.toLowerCase()}/{curto(e.name, 22)}
          </div>
        ))}
      </div>
      {sel && (
        <div className="k8s-inspetor" onClick={(e) => e.stopPropagation()}>
          <div className="ki-cab"><b>{sel.kind}</b> {sel.name}<button aria-label="Fechar" onClick={() => setSel(null)}>×</button></div>
          <dl>
            <dt>status</dt><dd>{sel.status}{sel.desired ? ` · ${sel.ready}/${sel.desired}` : ''}</dd>
            {sel.image && <><dt>imagem</dt><dd>{sel.image}</dd></>}
            {sel.node && <><dt>nó</dt><dd>{sel.node}</dd></>}
            {sel.ip && <><dt>IP</dt><dd>{sel.ip}{sel.ports?.length ? ` · ${sel.ports.join(', ')}` : ''}</dd></>}
            {sel.labels && <><dt>rótulos</dt><dd>{Object.entries(sel.labels).map(([k, v]) => `${k}=${v}`).join(' ')}</dd></>}
            {sel.selector && <><dt>seletor</dt><dd>{Object.entries(sel.selector).map(([k, v]) => `${k}=${v}`).join(' ')}</dd></>}
          </dl>
          <code>kubectl describe {sel.kind.toLowerCase()} {sel.name}{sel.ns ? ` -n ${sel.ns}` : ''}</code>
        </div>
      )}
    </div>
  );
}

/** A viagem do kubectl: sua máquina → kube-apiserver → etcd (escrita) ou de
 *  volta com a resposta (leitura). Fica no canto, em qualquer dimensão. */
function TrilhaPedido({ p }: { p: Pedido & { de: string } }) {
  return (
    <div className={`k8s-pedido ${p.escreve ? 'escreve' : 'le'}${p.observa ? ' observa' : ''}`} aria-live="polite">
      <div className="kp-linha">
        <span className={`kp-metodo m-${p.metodo.toLowerCase()}`}>{p.metodo}</span>
        <code title={p.caminho}>{p.caminho}</code>
      </div>
      <div className="kp-trilha">
        <span className="kp-no">⌨ {p.de}<small>kubectl {p.verbo}</small></span>
        <span className="kp-fio"><i /></span>
        <span className="kp-no api"><IconeK8sSvg n="apiserver" className="kp-ico" />kube-apiserver<small>{p.escreve ? 'valida e grava' : 'responde'}</small></span>
        {p.escreve && <><span className="kp-fio f2"><i /></span><span className="kp-no etcd">etcd<small>o estado novo</small></span></>}
      </div>
      <div className="kp-nota">{p.escreve
        ? 'gravou o estado desejado: agora o controller e o scheduler correm atrás'
        : p.observa ? 'conexão aberta (watch): cada mudança chega sozinha' : 'só leitura: nada muda no cluster'}</div>
    </div>
  );
}
