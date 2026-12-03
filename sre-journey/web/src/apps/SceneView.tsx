import { useEffect, useRef, useState } from 'react';
import { Viewport3D } from '../cena/Viewport3D';
import { LENTES, type Lente } from '../cena/modelo';
import { lente, useLente } from '../cena/lente';
import { useWorld, world } from '../world';
import { ClusterView } from '../dimensoes/ClusterView';
import { dimensao, useDimensao } from '../dimensoes/dimensao';
import { comandoPara, dimensaoDaApi, type Dimensao } from '../dimensoes/modelo';
import { ICONES_K8S, type IconeK8s } from '../dimensoes/icones';
import '../dimensoes/dimensoes.css';

function Ic({ n }: { n: IconeK8s }) {
  const g = ICONES_K8S[n] as { paths: readonly string[]; fill?: readonly string[] };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{g.paths.map((d, i) => <path key={i} d={d} />)}{g.fill?.map((d, i) => <path key={'f' + i} className="cheio" d={d} />)}</svg>;
}

const LEGENDA_K8S = '♥ Healthy   ◌ Progressing   ✕ Degraded   ? Missing   ·   roda: zoom   arraste: mover   clique: inspecionar';

const LEGENDA: Record<Lente, string> = {
  fisico: 'rack com servidores   ·   switch no topo   ·   ● processo (LED)   ▭ porta em LISTEN (RJ45)   • conexão TCP',
  rede: 'L2 a bridge   ·   L3 um IP por máquina   ·   L4 as portas e quem ouve nelas   ·   • conexão TCP',
  k8s: 'Node = máquina   ·   Pod = programa rodando   ·   ◯ containerPort   ·   - - - control plane (Ato 3)',
};

// preferências do viewport, guardadas entre sessões
type Prefs = { pixel: boolean; plano: boolean };
const PREFS = 'sj-vp2';
const lerPrefs = (): Prefs => {
  try { return { pixel: false, plano: false, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') }; } catch { return { pixel: false, plano: false }; }
};

// O viewport: moderno por dentro, sem nada por cima além da barra de lentes.
// Objetivos e eventos ficam no painel de tarefas e na aba Eventos.
export function SceneView({ selected, onSelect }: { selected: string | null; onSelect: (n: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const vp = useRef<Viewport3D | null>(null);
  const snap = useWorld();
  const l = useLente();
  const fase = snap.level?.id;
  const [prefs, setPrefs] = useState(lerPrefs);
  const kube = snap.kube;
  const dim = useDimensao();
  const naK8s = dim.nivel !== 'datacenter' && !!kube;
  const [portal, setPortal] = useState(0);
  const antes = useRef<Dimensao['nivel']>('datacenter');
  const mudar = (p: Partial<Prefs>) => setPrefs((x) => { const n = { ...x, ...p }; localStorage.setItem(PREFS, JSON.stringify(n)); return n; });

  useEffect(() => {
    const s = new Viewport3D(host.current!);
    vp.current = s;
    s.setLente(lente.get());
    const off = world.onEvent((e) => s.onEvent(e));
    return () => { off(); s.dispose(); };
  }, []);
  // cada fase abre na lente que ensina melhor (viewport: no YAML)
  useEffect(() => {
    const v = snap.level?.viewport;
    if (fase) lente.set(LENTES.some((x) => x.id === v) ? (v as Lente) : 'fisico');
  }, [fase]);
  // a dimensão segue o kubectl do jogador (contexto e namespace)
  useEffect(() => { dimensao.daApi(dimensaoDaApi(kube)); }, [kube?.context, kube?.namespace, fase]); // eslint-disable-line react-hooks/exhaustive-deps
  // entrar no cluster: a câmera mergulha na máquina e o cluster abre por cima
  useEffect(() => {
    const de = antes.current, para = naK8s ? dim.nivel : 'datacenter';
    antes.current = para;
    if (de === 'datacenter' && para !== 'datacenter') { vp.current?.mergulhar(kube!.maquina); setPortal((x) => x + 1); }
    if (de !== 'datacenter' && para === 'datacenter') vp.current?.mergulhar(null);
  }, [naK8s, dim.nivel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { vp.current?.setPixel(prefs.pixel); }, [prefs.pixel]);
  useEffect(() => { vp.current?.setPlano(prefs.plano); }, [prefs.plano]);
  useEffect(() => { vp.current?.setLente(l); }, [l]);
  useEffect(() => { if (vp.current) vp.current.onSelect = onSelect; }, [onSelect]);
  useEffect(() => { vp.current?.setNodes(snap.nodes, snap.gateway); }, [snap.nodes, snap.gateway]);
  useEffect(() => { vp.current?.setSelected(selected); }, [selected]);

  const onKey = (e: React.KeyboardEvent) => {
    if (naK8s) { if (e.key === 'Escape' || e.key === 'Backspace') dimensao.ir(dim.nivel === 'namespace' ? { nivel: 'cluster' } : { nivel: 'datacenter' }); return; }
    const x = LENTES.find((y) => y.tecla === e.key);
    if (x) lente.set(x.id);
    else if (e.key === 'p') mudar({ pixel: !prefs.pixel });
    else if (e.key === 'v') mudar({ plano: !prefs.plano });
  };

  const pronto = kube?.fase === 'pronto' && kube.up;
  return (
    <div className="scene3d" tabIndex={0} onKeyDown={onKey}>
      <div className="scene-host" ref={host} />
      {kube && (
        <div className={`dim-k8s${naK8s ? ' on' : ''}`} aria-hidden={!naK8s}>
          <ClusterView kube={kube} dim={dim} onEntrar={(ns) => dimensao.ir({ nivel: 'namespace', ns })} />
        </div>
      )}
      <div key={portal} className={`dim-portal${portal ? ' vai' : ''}`} />
      {kube && (
        <nav className="dim-trilha" aria-label="Dimensão do viewport">
          <button className={dim.nivel === 'datacenter' ? 'on' : ''} onClick={() => dimensao.ir({ nivel: 'datacenter' })} title="As máquinas, em 3D"><Ic n="datacenter" />datacenter</button>
          <span className="sep">›</span>
          <button className={dim.nivel === 'cluster' ? 'on' : ''} disabled={!pronto} onClick={() => dimensao.ir({ nivel: 'cluster' })} title={pronto ? 'O que a API do Kubernetes sabe' : 'o cluster ainda está subindo'}><Ic n="cluster" />{kube.cluster}</button>
          {dim.nivel === 'namespace' && <><span className="sep">›</span><button className="on"><Ic n="namespace" />{dim.ns}</button></>}
        </nav>
      )}
      {kube && dimensao.manual() && <div className="dim-comando">pro kubectl ir junto: <b>{comandoPara(dim)}</b></div>}
      {kube && !pronto && <div className="dim-subindo">{kube.fase === 'erro' ? `cluster com erro: ${kube.erro}` : 'cluster subindo…'}</div>}
      {!naK8s && (
        <div className={`vp-lentes${kube ? ' abaixo' : ''}`} role="tablist" aria-label="Lente do viewport">
          {LENTES.map((x) => (
            <button key={x.id} role="tab" aria-selected={l === x.id} className={l === x.id ? 'on' : ''} title={`Lente ${x.nome} (tecla ${x.tecla})`}
              onClick={() => lente.set(x.id)}>
              <u>{x.tecla}</u> {x.nome}
            </button>
          ))}
        </div>
      )}
      {!naK8s && (
        <div className="vp-lentes vp-opcoes" aria-label="Vista">
          <button className={prefs.plano ? 'on' : ''} aria-pressed={prefs.plano} title="Vista chapada, de frente (tecla V)" onClick={() => mudar({ plano: !prefs.plano })}>2D</button>
          <button className={prefs.pixel ? 'on' : ''} aria-pressed={prefs.pixel} title="Estilo retrô, pixel sutil (tecla P)" onClick={() => mudar({ pixel: !prefs.pixel })}>Retrô</button>
        </div>
      )}
      <div className="vp-legend">{naK8s ? LEGENDA_K8S : LEGENDA[l]}</div>
    </div>
  );
}
