// A resposta de um kubectl get, desenhada: os objetos chegam voando do centro
// (zoom in) e se organizam em grade, um atrás do outro. Ao vivo: Pod que nasce
// entra voando, Pod que muda de STATUS muda de cor na hora.
//
// E o carrossel do cluster: os namespaces num tambor, como um talão de
// números girando. A frente é onde o kubectl aponta.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useSyncExternalStore } from 'react';
import type { KubeObj } from '../world';
import { saudeDe, type Tile } from './modelo';
import { tituloDa, type Consulta, type Resposta } from './consulta';
import { ICONES_K8S, ICONE_DO_TIPO, type IconeK8s } from './icones';
import { SAUDE_ICONE, SAUDE_NOME, curto, linhaDe } from './texto';

// ---------- a consulta atual (fora do React: quem ouve o terminal escreve) ----------
let atual: Consulta | null = null;
let seq = 0;
const subs = new Set<() => void>();
export const consultaAtual = {
  get: () => atual,
  set(c: Consulta | null) { atual = c ? { ...c } : null; seq++; subs.forEach((f) => f()); },
  seq: () => seq,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
export function useConsulta() {
  return useSyncExternalStore(consultaAtual.subscribe, consultaAtual.get);
}

export function IconeK8sSvg({ n, className }: { n: IconeK8s; className?: string }) {
  const g = ICONES_K8S[n] as { paths: readonly string[]; fill?: readonly string[] };
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>{g.paths.map((d, i) => <path key={i} d={d} />)}{g.fill?.map((d, i) => <path key={'f' + i} className="cheio" d={d} />)}</svg>;
}

function CartaoHtml({ o, todos, i, onPick }: { o: KubeObj; todos: KubeObj[]; i: number; onPick: (o: KubeObj) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const s = saudeDe(o, todos);
  // FLIP às avessas: mede onde o cartão vai morar e começa no centro do painel
  useLayoutEffect(() => {
    const el = ref.current, painel = el?.closest('.cs-painel') as HTMLElement | null;
    if (!el || !painel) return;
    const a = el.getBoundingClientRect(), p = painel.getBoundingClientRect();
    el.style.setProperty('--dx', `${p.left + p.width / 2 - (a.left + a.width / 2)}px`);
    el.style.setProperty('--dy', `${p.top + p.height / 2 - (a.top + a.height / 2)}px`);
    el.classList.add('chega');
  }, []);
  const pips = o.kind === 'Deployment' || o.kind === 'ReplicaSet' ? Math.min(10, o.desired) : 0;
  return (
    <button ref={ref} className={`cs-card s-${s}`} style={{ '--i': i } as CSSProperties} onClick={() => onPick(o)} title={`${o.kind} ${o.name} · ${SAUDE_NOME[s]}`}>
      <span className="cs-selo"><IconeK8sSvg n={ICONE_DO_TIPO[o.kind] ?? 'pod'} /></span>
      <span className="cs-txt">
        <small>{o.kind}</small>
        <b>{curto(o.name, 24)}</b>
        <span>{curto(linhaDe(o), 30)}{o.kind === 'Pod' && o.node ? ` · ${o.node}` : ''}</span>
      </span>
      <svg className="cs-saude" viewBox="0 0 24 24"><path d={SAUDE_ICONE[s]} /></svg>
      {pips > 0 && <span className="cs-pips">{Array.from({ length: pips }, (_, k) => <i key={k} className={k < o.ready ? 'on' : ''} />)}</span>}
    </button>
  );
}

/** O painel da lista: o título é o comando, os cartões são a resposta. */
export function ConsultaLista({ c, r, todos, onPick, onFechar }: { c: Consulta; r: Resposta & { modo: 'lista' }; todos: KubeObj[]; onPick: (o: KubeObj) => void; onFechar: () => void }) {
  let i = 0;
  return (
    <div className="cs-painel" key={consultaAtual.seq()} onClick={(e) => e.stopPropagation()}>
      <div className="cs-cab">
        <span className="cs-prompt">$</span><code>{c.cmd}</code>
        <span className="cs-conta">{tituloDa(r, c)}</span>
        <button className="cs-x" title="fechar (Esc)" onClick={onFechar}>✕</button>
      </div>
      <div className="cs-corpo">
        {r.grupos.map((g) => (
          <section key={g.ns || '·'}>
            {(r.grupos.length > 1 || c.todos) && <h4><IconeK8sSvg n="namespace" />{g.ns || 'cluster'}</h4>}
            <div className="cs-grade">
              {g.objs.map((o) => <CartaoHtml key={o.uid} o={o} todos={todos} i={i++} onPick={onPick} />)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** A família: uma faixa no alto dizendo o que a câmera está mostrando. */
export function ConsultaFaixa({ c, r, onFechar }: { c: Consulta; r: Resposta; onFechar: () => void }) {
  return (
    <div className={`cs-faixa${r.modo === 'nada' ? ' nada' : ''}`} key={consultaAtual.seq()} onClick={(e) => e.stopPropagation()}>
      <span className="cs-prompt">$</span><code>{c.cmd}</code>
      <span className="cs-conta">{tituloDa(r, c)}</span>
      <button className="cs-x" title="fechar (Esc)" onClick={onFechar}>✕</button>
    </div>
  );
}

// ---------- o carrossel dos namespaces ----------
const PASSO = 30;   // graus entre um namespace e o próximo no tambor
const RAIO = 210;

export function Carrossel({ tiles, foco, saindo, onEntrar }: { tiles: Tile[]; foco: string | null; saindo: boolean; onEntrar: (ns: string) => void }) {
  const [idx, setIdx] = useState(() => Math.max(0, tiles.findIndex((t) => t.ns === foco)));
  // a API escolheu um namespace: o tambor gira até ele
  useLayoutEffect(() => { const k = tiles.findIndex((t) => t.ns === foco); if (k >= 0) setIdx(k); }, [foco]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = tiles.length;
  const ir = (k: number) => setIdx(Math.max(0, Math.min(n - 1, k)));
  const roda = useRef(0);
  return (
    <div className={`k8s-carrossel${saindo ? ' saindo' : ''}`} tabIndex={-1}
      onWheel={(e) => { const t = performance.now(); if (t - roda.current < 160) return; roda.current = t; ir(idx + (e.deltaY > 0 ? 1 : -1)); }}
      onKeyDown={(e) => { if (e.key === 'ArrowDown') ir(idx + 1); else if (e.key === 'ArrowUp') ir(idx - 1); else if (e.key === 'Enter' && tiles[idx]) onEntrar(tiles[idx].ns); }}
      onClick={(e) => e.stopPropagation()}>
      <div className="cr-tambor" style={{ transform: `translateZ(${-RAIO}px) rotateX(${idx * PASSO}deg)` }}>
        {tiles.map((t, k) => {
          const d = Math.abs(k - idx);
          const pods = t.arvore.cartoes.filter((c) => c.obj.kind === 'Pod');
          return (
            <button key={t.ns} className={`cr-face s-${t.saude}${k === idx ? ' frente' : ''}${t.sistema ? ' sistema' : ''}`}
              style={{ transform: `rotateX(${-k * PASSO}deg) translateZ(${RAIO}px)`, opacity: d > 3 ? 0 : 1 - d * 0.22 } as CSSProperties}
              onClick={() => (k === idx ? onEntrar(t.ns) : ir(k))} tabIndex={k === idx ? 0 : -1}>
              <span className="cr-num">{String(k + 1).padStart(2, '0')}</span>
              <IconeK8sSvg n="namespace" className="cr-ico" />
              <span className="cr-txt">
                <b>{t.ns}</b>
                <small>{[t.contagem.Deployment && `${t.contagem.Deployment} deploy`, t.contagem.Pod && `${t.contagem.Pod} pods`, t.contagem.Service && `${t.contagem.Service} svc`].filter(Boolean).join(' · ') || 'vazio'}</small>
              </span>
              <span className="cr-pods">{pods.slice(0, 12).map((c) => <i key={c.id} className={`s-${c.saude}`} />)}</span>
              <svg className="cr-saude" viewBox="0 0 24 24"><path d={SAUDE_ICONE[t.saude]} /></svg>
            </button>
          );
        })}
      </div>
      <div className="cr-dica">roda ou ↑↓ gira · clique na frente entra · <code>kubectl config set-context --current --namespace=…</code></div>
    </div>
  );
}

/** Com um namespace aberto, os outros viram ícones numa doca. */
export function DocaNamespaces({ tiles, foco, onEntrar }: { tiles: Tile[]; foco: string; onEntrar: (ns: string) => void }) {
  return (
    <nav className="k8s-doca" aria-label="Outros namespaces" onClick={(e) => e.stopPropagation()}>
      {tiles.map((t) => (
        <button key={t.ns} className={`dc-ns s-${t.saude}${t.ns === foco ? ' on' : ''}`} title={`${t.ns}${t.ns === foco ? ' (aberto)' : ': entrar'}`} onClick={() => onEntrar(t.ns)}>
          <IconeK8sSvg n="namespace" />
          <span>{curto(t.ns, 12)}</span>
          <i />
        </button>
      ))}
    </nav>
  );
}
