// O Livro: um capítulo por fase, que abre antes dela e fica para sempre.
// Cresce com você (só as fases destrancadas aparecem) e cada snippet vai
// para o terminal com um clique, sem apertar Enter: você lê antes de rodar.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Destaque } from './Destaque';
import { abrirLink, api, useWorld, type LevelInfo, type Pagina, type Snippet } from '../world';
import { useShell } from '../desktop/Desktop';
import { buddy } from '../buddy/store';

/** Manda um comando para o terminal (o da máquina dele, se a fase tiver). */
export function digitar(cmd: string, no?: string) {
  window.dispatchEvent(new CustomEvent('sj-digitar', { detail: { cmd, no } }));
}

/** Só o negrito e o código, numa linha (sem parágrafo em volta). */
export const inline = (t: string, k = '') => t.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((p, i) =>
    p.startsWith('**') ? <b key={k + i}>{p.slice(2, -2)}</b> : p.startsWith('`') ? <code key={k + i}>{p.slice(1, -1)}</code> : <Fragment key={k + i}>{p}</Fragment>);

/** O texto do Livro: parágrafos, listas com "- ", **negrito** e `código`. */
export function rico(texto: string): ReactNode[] {
  return texto.trim().split(/\n\s*\n/).map((bloco, i) => {
    const linhas = bloco.split('\n').map((l) => l.trim()).filter(Boolean);
    if (linhas.every((l) => l.startsWith('- '))) return <ul key={i}>{linhas.map((l, j) => <li key={j}>{inline(l.slice(2), `${i}-${j}-`)}</li>)}</ul>;
    return <p key={i}>{inline(linhas.join(' '), `${i}-`)}</p>;
  });
}

function SnippetBox({ s, podeColar, dele = false }: { s: Snippet; podeColar: boolean; dele?: boolean }) {
  const [ok, setOk] = useState(false);
  return (
    <figure className="lb-snip">
      <div className="lb-cmd">
        {s.no && <span className="lb-no">{s.no}</span>}
        <span className="lb-ps">$</span><code>{s.cmd}</code>
        {!dele && <button className="lb-colar" disabled={!podeColar} title={podeColar ? 'Cola no terminal, sem apertar Enter: leia e rode você' : 'Abra a fase para colar no terminal'}
          onClick={() => { digitar(s.cmd, s.no); setOk(true); setTimeout(() => setOk(false), 1400); }}>{ok ? '✓ colado' : '▶ terminal'}</button>}
      </div>
      {s.saida && <pre className="lb-saida">{s.saida.replace(/\n$/, '')}</pre>}
      {s.nota && <figcaption>{rico(s.nota)}</figcaption>}
    </figure>
  );
}

/** Uma página do capítulo: o Livro e a Faculdade desenham igual. */
export function PaginaConteudo({ cap, p, podeColar }: { cap: LevelInfo; p: Pagina; podeColar: boolean }) {
  const shell = useShell();
  return (
    <>
      <header><small>Capítulo {cap.ordem} · {cap.titulo}</small><h2>{p.titulo}</h2></header>
      {p.figura && (
        <figure className="lb-figura">
          <img src={`figuras/${p.figura}.svg`} alt={p.legenda ?? ''} />
          {p.legenda && <figcaption>{p.legenda}</figcaption>}
        </figure>
      )}
      <div className="lb-texto">{rico(p.texto)}</div>
      {p.destaques?.map((d, i) => <Destaque key={i} d={d} rico={rico} />)}
      {p.snippets?.map((s, i) => <SnippetBox key={i} s={s} podeColar={podeColar} />)}
      {!!p.demo?.length && (
        <section className="lb-demo">
          <div className="lb-demo-topo">🎥 Na tela do Marcão <small>{p.demo.some((s) => /^\s*kubectl\b/.test(s.cmd)) ? 'o cluster da firma: ele faz, você assiste' : 'a máquina dele: ele faz, você assiste'}</small></div>
          {p.demo.map((s, i) => <SnippetBox key={i} s={s} podeColar={false} dele />)}
        </section>
      )}
      {!!p.links?.length && (
        <details className="lb-links">
          <summary>📚 Apêndice: documentação oficial ({p.links.length})</summary>
          {p.links.map((k) => (
            <span key={k.url} className="lb-link">
              <a href={k.url} onClick={(e) => { e.preventDefault(); shell.open('navegador', k.url); }} title={`${k.url}\nAbre no navegador do jogo (dá para fixar ao lado do terminal)`}>
                {k.titulo} <small>{new URL(k.url).host}</small>
              </a>
              <button className="lb-fora" title="Abrir no seu navegador, fora do jogo" onClick={() => abrirLink(k.url)}>↗</button>
            </span>
          ))}
        </details>
      )}
    </>
  );
}

export function Livro({ inicial }: { inicial?: string }) {
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const snap = useWorld();
  const shell = useShell();
  const [cap, setCap] = useState<string | undefined>(inicial);
  const [pag, setPag] = useState(0);
  const chave = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';
  useEffect(() => { api.levels().then(setLevels).catch(() => {}); }, [chave]);
  useEffect(() => { if (inicial) { setCap(inicial); setPag(0); } }, [inicial]);

  const capitulos = levels.filter((l) => l.unlocked && l.manual?.length);
  const atual = capitulos.find((l) => l.id === cap) ?? capitulos.find((l) => l.current) ?? capitulos[capitulos.length - 1];
  const paginas: (Pagina | 'fim')[] = useMemo(() => (atual?.manual ? [...atual.manual, 'fim'] : []), [atual]);
  const p = paginas[Math.min(pag, paginas.length - 1)];
  const naFase = !!snap.level && snap.level.id === atual?.id;
  const ir = (id: string) => { setCap(id); setPag(0); };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLButtonElement) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') setPag((x) => Math.min(paginas.length - 1, x + 1));
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') setPag((x) => Math.max(0, x - 1));
  };

  const atos = [...new Set(levels.map((l) => l.ato))];
  // durante o desafio, o Livro fica trancado: só o caderno
  if (snap.level && !snap.level.completed && snap.status !== 'idle' && snap.level.modo !== 'par') {
    return (
      <div className="lb-trancado">
        <b>📕</b>
        <p><strong>Livro fechado durante o desafio.</strong></p>
        <p>Consulte o seu caderno, o de papel, com o que você anotou na Faculdade ou no PDI. Termine a fase e o Livro abre de novo.</p>
      </div>
    );
  }
  return (
    <div className="livro" tabIndex={0} onKeyDown={onKey}>
      <nav className="lb-indice" aria-label="Capítulos">
        <div className="lb-capa">📖 <b>Livro do SRE</b><small>{capitulos.length} de {levels.length} capítulos</small></div>
        {atos.map((a) => (
          <section key={a}>
            <h4>Ato {a} · {levels.find((l) => l.ato === a)?.atoTitulo}</h4>
            {levels.filter((l) => l.ato === a).map((l) => {
              const tem = l.unlocked && !!l.manual?.length;
              return (
                <button key={l.id} className={`${atual?.id === l.id ? 'on' : ''}${tem ? '' : ' fechado'}`} disabled={!tem} onClick={() => ir(l.id)}>
                  <span className="lb-n">{l.ordem}</span>{tem ? l.titulo : '🔒 ainda não'}{l.stars > 0 && <span className="lb-ok">✓</span>}
                </button>
              );
            })}
          </section>
        ))}
      </nav>
      <article className="lb-pagina" key={`${atual?.id}-${pag}`}>
        {!atual && <p className="lb-vazio">O Livro está vazio. Destranque uma fase e o capítulo dela aparece aqui.</p>}
        {atual && p && p !== 'fim' && <PaginaConteudo cap={atual} p={p} podeColar={naFase} />}
        {atual && p === 'fim' && (
          <>
            <header><small>Capítulo {atual.ordem} · {atual.titulo}</small><h2>Agora é com você</h2></header>
            <div className="lb-texto">
              <p>{snap.level && naFase ? snap.level.briefing : 'Isso é tudo que a fase pede. Nada nela usa algo que este capítulo não mostrou.'}</p>
              {naFase && snap.level && (
                <ol className="lb-objs">{snap.level.objetivos.map((o) => <li key={o.id} className={o.done ? 'feito' : ''}>{o.texto}</li>)}</ol>
              )}
              <p className="lb-dim">Travou? Volte as páginas (← →), peça uma dica na barra do Workspace ou pergunte ao Marcão. O Livro fica aqui na área de trabalho.</p>
            </div>
            <div className="lb-acoes">
              {naFase
                ? <button className="xpbtn lb-vai" onClick={() => { shell.open('workspace'); shell.close('livro'); buddy.say('Leu? Ótimo. Agora digita. Ler não sobe servidor nenhum.'); }}>Começar a fase ▶</button>
                : atual.unlocked && <button className="xpbtn lb-vai" onClick={() => { shell.close('livro'); shell.open('faculdade', atual.id); }}>{atual.tutorial ? 'Ir para a aula ▶' : 'Ir para o PDI ▶'}</button>}
            </div>
          </>
        )}
        {atual && (
          <footer className="lb-rodape">
            <button className="xpbtn" disabled={pag === 0} onClick={() => setPag((x) => x - 1)}>◀ Anterior</button>
            <span className="lb-pontos">{paginas.map((_, i) => <i key={i} className={i === pag ? 'on' : ''} onClick={() => setPag(i)} />)}</span>
            <button className="xpbtn" disabled={pag >= paginas.length - 1} onClick={() => setPag((x) => x + 1)}>Próxima ▶</button>
          </footer>
        )}
      </article>
    </div>
  );
}
