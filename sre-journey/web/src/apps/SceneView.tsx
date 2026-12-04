import { useEffect, useRef, useState } from 'react';
import { Viewport3D } from '../cena/Viewport3D';
import { LENTES, type Lente } from '../cena/modelo';
import { lente, useLente } from '../cena/lente';
import { useWorld, world } from '../world';
import { ClusterView } from '../dimensoes/ClusterView';
import { PlanosView } from '../dimensoes/PlanosView';
import { lenteLivre } from '../dimensoes/planos';
import { dimensao, useDimensao } from '../dimensoes/dimensao';
import { comandoPara, dimensaoDaApi, type Dimensao } from '../dimensoes/modelo';
import { ICONES_K8S, type IconeK8s } from '../dimensoes/icones';
import '../dimensoes/dimensoes.css';
import { useEco } from '../game/useEco';

function Ic({ n }: { n: IconeK8s }) {
  const g = ICONES_K8S[n] as { paths: readonly string[]; fill?: readonly string[] };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{g.paths.map((d, i) => <path key={i} d={d} />)}{g.fill?.map((d, i) => <path key={'f' + i} className="cheio" d={d} />)}</svg>;
}

const LEGENDA_K8S = '♥ Healthy   ◌ Progressing   ✕ Degraded   ? Missing   ·   roda: zoom   arraste: mover   clique: inspecionar';
const LEGENDA_PLANOS = 'em cima Services   ·   no meio Pods   ·   embaixo Nodes   ·   cada ficha é uma linha de log de acesso   ·   clique: inspecionar';

// as lentes de dentro do namespace, cada uma com o seu motor
const LENTES_NS = [
  { id: 'arvore', nome: 'Árvore', icone: 'arvore', dica: 'Quem é dono de quem (estilo Argo CD)' },
  { id: 'planos', nome: 'Planos', icone: 'planos', dica: 'Services, Pods e Nodes em andares, com o tráfego de verdade' },
] as const;
type LenteNs = (typeof LENTES_NS)[number]['id'];

const LEGENDA: Record<Lente, string> = {
  fisico: 'rack com servidores   ·   switch no topo   ·   ● processo (LED)   ▭ porta em LISTEN (RJ45)   • conexão TCP',
  rede: 'L2 a bridge   ·   L3 um IP por máquina   ·   L4 as portas e quem ouve nelas   ·   • conexão TCP',
  k8s: 'Node = máquina   ·   Pod = programa rodando   ·   ◯ containerPort   ·   - - - control plane (Ato 2)',
};

// preferências do viewport, guardadas entre sessões
type Qualidade = 'auto' | 'alta' | 'leve';
type Prefs = { pixel: boolean; plano: boolean; girar: boolean; rotulos: boolean; brilho: boolean; qualidade: Qualidade };
const PREFS = 'sj-vp2';
const PADRAO: Prefs = { pixel: false, plano: false, girar: false, rotulos: true, brilho: true, qualidade: 'auto' };
const lerPrefs = (): Prefs => {
  try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') }; } catch { return PADRAO; }
};
const QUAL_PROX: Record<Qualidade, Qualidade> = { auto: 'alta', alta: 'leve', leve: 'auto' };
const QUAL_NOME: Record<Qualidade, string> = { auto: 'Auto', alta: 'Alta', leve: 'Leve' };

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
  // lentes do namespace: liberadas pelos objetivos da fase (lentes: no YAML)
  const feitos = new Set((snap.level?.objetivos ?? []).filter((o) => o.done).map((o) => o.id));
  const livre = (id: string) => lenteLivre(id, snap.level?.lentes, feitos);
  const [lenteNs, setLenteNs] = useState<LenteNs>('arvore');
  const [vistas, setVistas] = useState<Set<string>>(() => new Set(['arvore']));
  const escolher = (id: LenteNs) => { setLenteNs(id); setVistas((v) => new Set(v).add(id)); };
  const lenteAtiva: LenteNs = livre(lenteNs) ? lenteNs : 'arvore';
  const naPlanos = dim.nivel === 'namespace' && lenteAtiva === 'planos';
  const [leveAuto, setLeveAuto] = useState(false);
  const mudar = (p: Partial<Prefs>) => setPrefs((x) => { const n = { ...x, ...p }; localStorage.setItem(PREFS, JSON.stringify(n)); return n; });

  // efeitos por cima do viewport inteiro: prod pegando fogo, o dia virando
  const eco = useEco();
  const [alerta, setAlerta] = useState(0);
  const [noite, setNoite] = useState<{ k: number; dia: number } | null>(null);
  const diaVisto = useRef<number | null>(null);
  useEffect(() => world.onEvent((e) => {
    if (e.kind === 'grana' && /^(ALERTA|Cliente reclamou)/.test(e.text)) setAlerta((x) => x + 1);
  }), []);
  const diaAgora = eco ? Math.floor(eco.dia) : null;
  useEffect(() => {
    if (diaAgora === null) return;
    if (diaVisto.current !== null && diaAgora > diaVisto.current) setNoite({ k: Date.now(), dia: diaAgora + 1 });
    diaVisto.current = diaAgora;
  }, [diaAgora]);
  useEffect(() => { if (!noite) return; const t = setTimeout(() => setNoite(null), 2700); return () => clearTimeout(t); }, [noite]);

  useEffect(() => {
    const s = new Viewport3D(host.current!);
    vp.current = s;
    s.setLente(lente.get());
    s.onLeve = (on) => setLeveAuto(on);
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
  useEffect(() => { vp.current?.setGirar(prefs.girar); }, [prefs.girar]);
  useEffect(() => { vp.current?.setRotulos(prefs.rotulos); }, [prefs.rotulos]);
  useEffect(() => { vp.current?.setBrilho(prefs.brilho); }, [prefs.brilho]);
  useEffect(() => {
    const v = vp.current; if (!v) return;
    v.setAutoLeve(prefs.qualidade === 'auto');
    v.setLeve(prefs.qualidade === 'leve');
    setLeveAuto(false);
  }, [prefs.qualidade]);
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
    else if (e.key === 'r') mudar({ girar: !prefs.girar });
    else if (e.key === 'c') vp.current?.centralizar();
    else if (e.key === 'l') mudar({ rotulos: !prefs.rotulos });
    else if (e.key === 'b') mudar({ brilho: !prefs.brilho });
  };

  const pronto = kube?.fase === 'pronto' && kube.up;
  return (
    <div className={`scene3d${prefs.pixel ? ' retro' : ''}`} tabIndex={0} onKeyDown={onKey}>
      <div className="scene-host" ref={host} />
      {kube && (
        <div className={`dim-k8s${naK8s ? ' on' : ''}`} aria-hidden={!naK8s}>
          <ClusterView kube={kube} dim={dim} onEntrar={(ns) => dimensao.ir({ nivel: 'namespace', ns })} />
          {dim.nivel === 'namespace' && livre('planos') && (
            <div className={`dim-planos${naPlanos ? ' on' : ''}`} aria-hidden={!naPlanos}>
              <PlanosView kube={kube} ns={dim.ns} ativo={naK8s && naPlanos} />
            </div>
          )}
        </div>
      )}
      <div key={portal} className={`dim-portal${portal ? ' vai' : ''}`} />
      {alerta > 0 && <div key={`a${alerta}`} className="fx-alerta" aria-hidden="true" />}
      {noite && <div key={noite.k} className="fx-noite" aria-hidden="true"><span>🌙 virou o dia · dia {noite.dia}</span></div>}
      {kube && (
        <nav className="dim-trilha" aria-label="Dimensão do viewport">
          <button className={dim.nivel === 'datacenter' ? 'on' : ''} onClick={() => dimensao.ir({ nivel: 'datacenter' })} title="As máquinas, em 3D"><Ic n="datacenter" />datacenter</button>
          <span className="sep">›</span>
          <button className={dim.nivel === 'cluster' ? 'on' : ''} disabled={!pronto} onClick={() => dimensao.ir({ nivel: 'cluster' })} title={pronto ? 'O que a API do Kubernetes sabe' : 'o cluster ainda está subindo'}><Ic n="cluster" />{kube.cluster}</button>
          {dim.nivel === 'namespace' && <><span className="sep">›</span><button className="on"><Ic n="namespace" />{dim.ns}</button></>}
        </nav>
      )}
      {naK8s && dim.nivel === 'namespace' && (
        <div className="dim-lentes" role="tablist" aria-label="Lente do namespace">
          {LENTES_NS.map((x) => {
            const ok = livre(x.id), quando = snap.level?.lentes?.[x.id];
            const trava = quando ? snap.level?.objetivos.find((o) => o.id === quando)?.texto : undefined;
            return (
              <button key={x.id} role="tab" aria-selected={lenteAtiva === x.id} className={lenteAtiva === x.id ? 'on' : ''} disabled={!ok}
                title={ok ? x.dica : trava ? `Desbloqueia em: ${trava}` : 'Desbloqueia mais adiante no Ato 1'} onClick={() => escolher(x.id)}>
                <Ic n={x.icone} />{x.nome}{!ok && ' 🔒'}
                {ok && !vistas.has(x.id) && <span className="novo">NOVO</span>}
              </button>
            );
          })}
        </div>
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
          <span className="vp-sep" />
          <button className={prefs.girar ? 'on' : ''} aria-pressed={prefs.girar} disabled={prefs.plano} title="Girar a câmera devagar em volta da cena (tecla R)" onClick={() => mudar({ girar: !prefs.girar })}>⟳</button>
          <button title="Centralizar a câmera (tecla C)" onClick={() => vp.current?.centralizar()}>⌖</button>
          <button className={prefs.rotulos ? 'on' : ''} aria-pressed={prefs.rotulos} title="Mostrar nomes, IPs e portas (tecla L)" onClick={() => mudar({ rotulos: !prefs.rotulos })}>Aa</button>
          <button className={prefs.brilho ? 'on' : ''} aria-pressed={prefs.brilho} title="Brilho neon, o efeito mais caro (tecla B)" onClick={() => mudar({ brilho: !prefs.brilho })}>✦</button>
          <button className={`vp-qual q-${prefs.qualidade}${leveAuto ? ' caiu' : ''}`}
            title={prefs.qualidade === 'auto' ? (leveAuto ? 'Auto: a máquina estava sofrendo, troquei para o modo leve (clique: Alta)' : 'Auto: troca para o modo leve se os quadros ficarem lentos (clique: Alta)') : prefs.qualidade === 'alta' ? 'Alta: sempre com brilho e resolução cheia (clique: Leve)' : 'Leve: sem brilho e com menos pixels (clique: Auto)'}
            onClick={() => mudar({ qualidade: QUAL_PROX[prefs.qualidade] })}>{QUAL_NOME[prefs.qualidade]}{leveAuto && ' ↓'}</button>
        </div>
      )}
      <div className="vp-legend">{naK8s ? (naPlanos ? LEGENDA_PLANOS : LEGENDA_K8S) : LEGENDA[l]}</div>
    </div>
  );
}
