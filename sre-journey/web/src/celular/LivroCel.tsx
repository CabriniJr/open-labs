// O Livro no celular: o mesmo capítulo do PC, em formato de livro (capa de
// couro, papel, uma página por vez, com as figuras e os marca-textos). Vira a
// página arrastando para o lado ou nos botões de baixo. Antes da fase, a
// última página é "Agora é com você" e começa a fase; durante a aula em par
// ele abre por cima do terminal; no desafio fica fechado (só o caderno).
import { useEffect, useRef, useState } from 'react';
import { Destaque } from '../apps/Destaque';
import { inline, rico } from '../apps/Livro';
import { cliqueRetro } from '../som/som';
import type { LevelInfo, Pagina, Snippet } from '../world';

function Snip({ s, colar }: { s: Snippet; colar?: (cmd: string, no?: string) => void }) {
  const [ok, setOk] = useState(false);
  return (
    <figure className="lc-snip">
      <div className="lc-cmd">
        {s.no && <span className="lc-no">{s.no}</span>}
        <code><span className="lc-ps">$ </span>{s.cmd}</code>
        {colar && <button onClick={() => { colar(s.cmd, s.no); setOk(true); setTimeout(() => setOk(false), 1200); }}>{ok ? '✓' : '▶'}</button>}
      </div>
      {s.saida && <pre>{s.saida.replace(/\n$/, '')}</pre>}
      {s.nota && <figcaption>{rico(s.nota)}</figcaption>}
    </figure>
  );
}

function PaginaLivro({ cap, p, colar }: { cap: LevelInfo; p: Pagina; colar?: (cmd: string, no?: string) => void }) {
  return (
    <>
      <header className="lc-cab"><small>Capítulo {cap.ordem} · {cap.titulo}</small><h2>{p.titulo}</h2></header>
      {p.figura && (
        <figure className="lc-figura">
          <img src={`figuras/${p.figura}.svg`} alt={p.legenda ?? ''} />
          {p.legenda && <figcaption>{p.legenda}</figcaption>}
        </figure>
      )}
      {!!p.anotar?.length && (
        <div className="lc-anotar"><b>📝 Anota no seu caderno</b><ul>{p.anotar.map((a, i) => <li key={i}>{inline(a, `${i}`)}</li>)}</ul></div>
      )}
      <div className="lc-texto">{rico(p.texto)}</div>
      {p.destaques?.map((d, i) => <Destaque key={i} d={d} rico={rico} />)}
      {p.snippets?.map((s, i) => <Snip key={i} s={s} colar={colar} />)}
      {!!p.demo?.length && (
        <section className="lc-demo">
          <div className="lc-demo-topo">🎥 Na tela do Marcão <small>ele faz, você assiste</small></div>
          {p.demo.map((s, i) => <Snip key={i} s={s} />)}
        </section>
      )}
    </>
  );
}

/** Um capítulo, página por página. `onComecar`: antes da fase (a última página começa). */
export function LivroCel({ cap, onFechar, onComecar, colar, comecando, erro }: {
  cap: LevelInfo; onFechar: () => void; onComecar?: () => void; colar?: (cmd: string, no?: string) => void; comecando?: boolean; erro?: string;
}) {
  const paginas: (Pagina | 'fim')[] = [...(cap.prova ? [] : cap.manual ?? []), 'fim'];
  const [pag, setPag] = useState(0);
  const [lado, setLado] = useState<'frente' | 'tras'>('frente');
  const papel = useRef<HTMLDivElement>(null);
  const toque = useRef<{ x: number; y: number } | null>(null);
  const p = paginas[Math.min(pag, paginas.length - 1)];
  const ir = (n: number) => {
    const alvo = Math.max(0, Math.min(paginas.length - 1, n));
    if (alvo === pag) return;
    cliqueRetro();
    setLado(alvo > pag ? 'frente' : 'tras');
    setPag(alvo);
  };
  useEffect(() => { papel.current?.scrollTo(0, 0); }, [pag]);

  return (
    <div className="lc">
      <div className="lc-livro">
        <button className="lc-fita" onClick={() => { cliqueRetro(); onFechar(); }} aria-label="Fechar o livro">✕</button>
        <div className={`lc-papel vira-${lado}`} key={pag} ref={papel}
          onTouchStart={(e) => { toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const t = toque.current; toque.current = null;
            if (!t) return;
            const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
            if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) ir(pag + (dx < 0 ? 1 : -1));
          }}>
          {p !== 'fim' ? <PaginaLivro cap={cap} p={p} colar={colar} /> : (
            <>
              <header className="lc-cab"><small>Capítulo {cap.ordem} · {cap.titulo}</small><h2>{cap.prova ? 'Prova: o Livro fica fechado' : 'Agora é com você'}</h2></header>
              {cap.pedido && <div className="lc-pedido"><b>📨 {cap.pedido.de}:</b> “{cap.pedido.texto}”</div>}
              <div className="lc-texto">
                {cap.briefing && <p>{cap.briefing}</p>}
                {!!cap.objetivos?.length && <ol className="lc-objs">{cap.objetivos.map((o, i) => <li key={i}>{inline(o, `o${i}`)}</li>)}</ol>}
                <p className="lc-dim">{cap.modo === 'par'
                  ? 'Aula em par: o Marcão vai pedindo um passo de cada vez, e o Livro continua aberto.'
                  : cap.prova ? 'Sem dica e sem Livro: passa quem fecha tudo dentro do tempo. Só o seu caderno.'
                    : 'No desafio o Livro fecha: o que vale é o que você anotou no caderno.'}</p>
              </div>
              {onComecar && (
                <div className="lc-acoes">
                  {erro && <p className="cel-erro">{erro}</p>}
                  <button className="cel-comecar" disabled={comecando} onClick={onComecar}>
                    {comecando ? 'ligando a máquina…' : cap.modo === 'par' ? 'Começar a aula ▶' : cap.prova ? 'Começar a prova ▶' : 'Começar o desafio ▶'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        <footer className="lc-rodape">
          <button disabled={pag === 0} onClick={() => ir(pag - 1)}>◀</button>
          <span className="lc-pontos">{paginas.map((_, i) => <i key={i} className={i === pag ? 'on' : ''} onClick={() => ir(i)} />)}</span>
          <button disabled={pag >= paginas.length - 1} onClick={() => ir(pag + 1)}>▶</button>
        </footer>
      </div>
    </div>
  );
}

/** O sumário: os capítulos que você já destrancou. */
export function SumarioCel({ levels, onAbrir, onFechar }: { levels: LevelInfo[]; onAbrir: (id: string) => void; onFechar: () => void }) {
  const caps = levels.filter((l) => l.unlocked && l.manual?.length && !l.prova);
  return (
    <div className="lc">
      <div className="lc-livro">
        <button className="lc-fita" onClick={() => { cliqueRetro(); onFechar(); }} aria-label="Fechar o livro">✕</button>
        <div className="lc-papel">
          <header className="lc-cab lc-capa"><small>{caps.length} de {levels.length} capítulos</small><h2>📖 Livro do SRE</h2></header>
          <ol className="lc-sumario">
            {levels.filter((l) => !l.prova).map((l) => {
              const tem = caps.includes(l);
              return (
                <li key={l.id}>
                  <button disabled={!tem} onClick={() => { cliqueRetro(); onAbrir(l.id); }}>
                    <span>{tem ? l.titulo : '🔒 ainda não'}</span>{l.stars > 0 && <b>✓</b>}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
