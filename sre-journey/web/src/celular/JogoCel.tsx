// A fase no celular: o monitor de fósforo verde do tutorial do PC, uma aba
// por máquina (e o navegador do jogo), a folha do caderno com o que a fase
// pede e o teclado que o Android não tem. As teclas estalam como no monitor
// retrô do PC (o alto-falante desliga).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useWorld, type Colas, type LevelInfo } from '../world';
import { Term } from '../apps/Terminals';
import { inline } from '../apps/Livro';
import { cliqueRetro, setSomRetro, somRetroLigado, tecla as somTecla, tuboLigando } from '../som/som';
import { alternar, aplicar, atalhosDe, comCtrl, depois, enviar, SETA, type Mods } from './teclado';
import { LivroCel } from './LivroCel';

function relogio(seg: number) {
  const s = Math.max(0, Math.floor(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const NAV = '🌐';

export function JogoCel({ lv, onSair }: { lv: LevelInfo; onSair: () => void }) {
  const snap = useWorld();
  const st = snap.level?.id === lv.id ? snap.level : null;
  const nos = st?.nos.map((n) => n.nome) ?? ['node-1'];
  const temNav = !!st?.objetivos.some((o) => /navegador/i.test(o.texto)) || nos.length > 1;
  const [aba, setAba] = useState(nos[0]);
  const no = nos.includes(aba) ? aba : nos[0];
  const [mods, setMods] = useState<Mods>({ ctrl: 'solto', alt: 'solto' });
  const modsRef = useRef(mods);
  modsRef.current = mods;
  const [fonte, setFonte] = useState(() => Number(localStorage.getItem('sj-cel-fonte')) || 13);
  const [aberto, setAberto] = useState(false);
  const [livro, setLivro] = useState(false);
  const [som, setSom] = useState(somRetroLigado);
  const [dica, setDica] = useState('');
  const [colas, setColas] = useState<Colas | null>(null);
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => { tuboLigando(); }, []);
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { api.colas().then(setColas).catch(() => {}); }, [lv.id]);
  useEffect(() => { localStorage.setItem('sj-cel-fonte', String(fonte)); }, [fonte]);

  // o teclado do sistema passa por aqui: Ctrl/Alt presos mudam a tecla, e ela estala
  const filtro = useCallback((d: string) => {
    somTecla(d === '\r');
    const { saida, gastou } = aplicar(d, modsRef.current);
    if (gastou) setMods((m) => depois(m));
    return saida;
  }, []);
  const tecla = (d: string) => { somTecla(); const { saida, gastou } = aplicar(d, mods); enviar(saida, no); if (gastou) setMods(depois(mods)); };
  const combo = (c: string) => { somTecla(); enviar(comCtrl(c), no); };
  const colar = (cmd: string, alvo?: string) => {
    const destino = alvo && nos.includes(alvo) ? alvo : no;
    if (destino !== aba) setAba(destino);
    setTimeout(() => window.dispatchEvent(new CustomEvent('sj-digitar', { detail: { cmd, no: destino } })), 30);
  };

  const par = st?.modo === 'par';
  const objetivos = st?.objetivos ?? [];
  const atual = objetivos.find((o) => !o.done);
  const feitos = objetivos.filter((o) => o.done).length;
  // atalhos: na aula, o que ela mandou anotar; no desafio, só as colas compradas; na prova, nada
  const atalhos = useMemo(() => {
    if (lv.prova) return [];
    if (par) return atalhosDe((lv.manual ?? []).flatMap((p) => p.anotar ?? []));
    return (colas?.tem?.[lv.id] ?? []).map((c) => c.cmd);
  }, [lv, par, colas]);
  const passou = st && st.startedAt ? (agora - st.startedAt) / 1000 : 0;
  const pedirDica = async () => { cliqueRetro(); try { setDica(await api.hint()); } catch (e) { setDica(String((e as Error).message || e)); } };
  const segura = (e: React.PointerEvent) => e.preventDefault(); // não tira o foco do terminal (o teclado não some)
  const rodando = !!st && snap.status === 'running';
  const livroAberto = par || !!st?.completed;

  return (
    <div className="cel-jogo">
      <header className="cel-topo cel-topo-jogo">
        <button className="cel-voltar" onClick={onSair} aria-label="Voltar aos níveis">‹</button>
        <b>{lv.titulo}</b>
        {!par && st?.tempoMax ? <span className={`cel-relogio${passou > st.tempoMax ? ' estourou' : ''}`}>{relogio(passou)}</span> : null}
        <button className="cel-mini" onPointerDown={segura} onClick={() => { cliqueRetro(); setLivro(true); }} aria-label="Livro">📖</button>
        <button className="cel-mini" onPointerDown={segura} onClick={() => { const n = !som; setSomRetro(n); setSom(n); if (n) cliqueRetro(); }} aria-label="Som das teclas">{som ? '🔊' : '🔇'}</button>
      </header>

      <div className={`cel-papel${aberto ? ' aberto' : ''}`} onClick={() => setAberto((a) => !a)}>
        {snap.status === 'starting' ? <span>ligando a máquina…</span> : snap.status === 'error' ? <span className="cel-erro">{snap.error}</span> : (
          <div className="cel-papel-linha">
            <span className="cel-conta">{feitos}/{objetivos.length}</span>
            <span className="cel-obj-texto">{atual ? inline(par && atual.fala ? atual.fala : atual.texto, 'a') : '✓ tudo feito'}</span>
            <span className="cel-seta">{aberto ? '▴' : '▾'}</span>
          </div>
        )}
        {aberto && (
          <div className="cel-gaveta" onClick={(e) => e.stopPropagation()}>
            {par ? (
              <>
                {atual && <p className="cel-pede">{inline(atual.texto, 't')}</p>}
                {atual?.dica && <p className="cel-dica"><b>Se travar:</b> {inline(atual.dica, 'd')}</p>}
              </>
            ) : (
              <ol className="cel-lista">{objetivos.map((o) => <li key={o.id} className={o.done ? 'feito' : o === atual ? 'vez' : ''}>{inline(o.texto, o.id)}</li>)}</ol>
            )}
            {!par && !lv.prova && <button className="cel-dica-bt" onClick={pedirDica}>💡 Dica ({st?.dicas.length ?? 0}/{st?.dicasTotal ?? 0}, custa estrela)</button>}
            {dica && !st?.dicas.includes(dica) && <p className="cel-dica">{dica}</p>}
            {st?.dicas.map((d, i) => <p key={i} className="cel-dica">{inline(d, `h${i}`)}</p>)}
          </div>
        )}
      </div>

      <div className="cel-monitor">
        {(nos.length > 1 || temNav) && (
          <div className="cel-abas" onPointerDown={segura}>
            {nos.map((n) => {
              const ns = snap.nodes.find((x) => x.name === n);
              return <button key={n} className={n === aba ? 'on' : ''} onClick={() => { cliqueRetro(); setAba(n); }}><i className={`cel-led${ns?.up ? ' up' : ''}`} />{n}</button>;
            })}
            {temNav && <button className={aba === NAV ? 'on' : ''} onClick={() => { cliqueRetro(); setAba(NAV); }}>{NAV} navegador</button>}
          </div>
        )}
        <div className="cel-tela">
          <div className="cel-vidro" style={{ display: aba === NAV ? 'none' : undefined }}>
            {rodando ? nos.map((n) => (
              <Term key={`${st!.id}:${st!.startedAt}:${n}`} node={n} visible={n === no && aba !== NAV} retro fonte={fonte} filtro={filtro} />
            )) : (
              <pre className="cel-boot">{snap.status === 'error'
                ? `ERRO AO LIGAR A MÁQUINA\n\n${snap.error ?? ''}`
                : `SRE-JOURNEY BIOS v0.2\nMEMÓRIA ............ OK\nUBUNTU 24.04 ........ OK\n\nSUBINDO ${nos.join(', ')}`}<span className="cel-cursor">█</span></pre>
            )}
          </div>
          {aba === NAV && <Navegador nos={nos} />}
          <div className="cel-scan" />
        </div>
        <div className="cel-queixo" onPointerDown={segura}>
          <span className="cel-marca">SRE·JOURNEY</span>
          <span className={`cel-led${rodando ? ' up' : ''}`} />
          <button onClick={() => { cliqueRetro(); setFonte((f) => Math.max(9, f - 1)); }}>A-</button>
          <button onClick={() => { cliqueRetro(); setFonte((f) => Math.min(20, f + 1)); }}>A+</button>
          <button onClick={() => { cliqueRetro(); void api.start(lv.id).catch(() => {}); }} aria-label="Recomeçar a fase">⟲</button>
        </div>
      </div>

      {!!atalhos.length && (
        <div className="cel-atalhos" onPointerDown={segura}>
          {atalhos.map((a) => <button key={a} onClick={() => { cliqueRetro(); colar(a); }}>{a}</button>)}
        </div>
      )}

      <div className="cel-teclado" onPointerDown={segura}>
        <div className="cel-linha">
          <button onClick={() => tecla('\x1b')}>Esc</button>
          <button onClick={() => tecla('\t')}>Tab</button>
          <button className={`mod ${mods.ctrl}`} onClick={() => { somTecla(); setMods((m) => ({ ...m, ctrl: alternar(m.ctrl) })); }}>Ctrl</button>
          <button className={`mod ${mods.alt}`} onClick={() => { somTecla(); setMods((m) => ({ ...m, alt: alternar(m.alt) })); }}>Alt</button>
          <button onClick={() => tecla(SETA.esq)}>←</button>
          <button onClick={() => tecla(SETA.baixo)}>↓</button>
          <button onClick={() => tecla(SETA.cima)}>↑</button>
          <button onClick={() => tecla(SETA.dir)}>→</button>
        </div>
        <div className="cel-linha">
          {['|', '~', '/', '-', '>', '&', '$', '*', '"', "'", '{', '}'].map((c) => <button key={c} onClick={() => tecla(c)}>{c}</button>)}
        </div>
        <div className="cel-linha cel-combos">
          <button onClick={() => combo('c')}>^C<small>para</small></button>
          <button onClick={() => combo('d')}>^D<small>fim</small></button>
          <button onClick={() => combo('r')}>^R<small>busca</small></button>
          <button onClick={() => combo('l')}>^L<small>limpa</small></button>
          <button onClick={() => combo('o')}>^O<small>salva</small></button>
          <button onClick={() => combo('x')}>^X<small>sai</small></button>
          <button onClick={() => combo('w')}>^W<small>acha</small></button>
          <button onClick={() => combo('k')}>^K<small>corta</small></button>
        </div>
      </div>

      {livro && (livroAberto
        ? <LivroCel cap={lv} onFechar={() => setLivro(false)} colar={rodando ? (c, n) => { setLivro(false); colar(c, n); } : undefined} />
        : (
          <div className="cel-feito" onClick={() => setLivro(false)}>
            <div className="cel-feito-caixa cel-trancado">
              <div className="cel-estrelas grande">📕</div>
              <h2>Livro fechado</h2>
              <p>{lv.prova ? 'Na prova, só o seu caderno.' : 'Durante o desafio o Livro fecha: consulte o seu caderno, o de papel. Termine a fase e ele abre de novo.'}</p>
              <button className="cel-comecar" onClick={() => setLivro(false)}>Voltar ao terminal</button>
            </div>
          </div>
        ))}

      {st?.completed && <Concluida lv={lv} stars={st.stars} conclusao={st.conclusao} desbloqueia={st.desbloqueia} onSair={onSair} />}
    </div>
  );
}

/** O navegador do jogo: abre a porta de uma máquina pelo proxy do motor (node-1-8080.localhost). */
function Navegador({ nos }: { nos: string[] }) {
  const [end, setEnd] = useState(`${nos[0]}:8080`);
  const [src, setSrc] = useState('');
  const [n, setN] = useState(0);
  const abrir = () => {
    cliqueRetro();
    const m = end.trim().replace(/^https?:\/\//, '').match(/^([a-z0-9-]+):(\d{1,5})(\/.*)?$/i);
    if (!m) { setSrc(''); return; }
    setSrc(`http://${m[1].toLowerCase()}-${m[2]}.localhost:${location.port || 80}${m[3] ?? '/'}`);
    setN((x) => x + 1);
  };
  return (
    <div className="cel-nav">
      <form className="cel-nav-barra" onSubmit={(e) => { e.preventDefault(); abrir(); }}>
        <span>http://</span>
        <input value={end} onChange={(e) => setEnd(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        <button type="submit">Ir</button>
      </form>
      {src ? <iframe key={n} src={src} title="página" /> : <p className="cel-nav-vazio">Digite a máquina e a porta (ex.: <code>{nos[0]}:8080</code>) e toque em Ir.</p>}
    </div>
  );
}

function Concluida({ lv, stars, conclusao, desbloqueia, onSair }: { lv: LevelInfo; stars: number; conclusao: string; desbloqueia: string; onSair: () => void }) {
  const [fechou, setFechou] = useState(false);
  if (fechou) return <button className="cel-feito-mini" onClick={() => setFechou(false)}>✓ concluída</button>;
  return (
    <div className="cel-feito">
      <div className="cel-feito-caixa">
        <h2>{lv.prova ? (stars === 3 ? 'Aprovado' : 'Prova fora do tempo') : 'Fase concluída'}</h2>
        {lv.modo !== 'par' && <div className="cel-estrelas grande">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</div>}
        <p>{conclusao}</p>
        {desbloqueia && <p className="cel-dim">🔓 {desbloqueia}</p>}
        <button className="cel-comecar" onClick={onSair}>Voltar aos níveis</button>
        <button className="cel-link" onClick={() => setFechou(true)}>ficar no terminal</button>
      </div>
    </div>
  );
}
