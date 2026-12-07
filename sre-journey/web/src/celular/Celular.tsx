// O SRE Journey no celular, em pé: as fases que rodam numa máquina só (o
// tutorial do terminal e a LEP-1), cada uma com a aula, o terminal de
// verdade e um teclado que o Android não tem (Esc, Tab, Ctrl preso, setas,
// os símbolos do shell e os comandos que a aula mandou anotar).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useOnline, useWorld, type Colas, type LevelInfo, type Pagina } from '../world';
import { Term } from '../apps/Terminals';
import { inline, rico } from '../apps/Livro';
import { alternar, aplicar, atalhosDe, comCtrl, depois, enviar, SETA, type Mods } from './teclado';
import './celular.css';

type Usuario = { id: string; nome: string; avatar?: string };
type Tela = { t: 'entrar' } | { t: 'fases' } | { t: 'aula'; id: string } | { t: 'jogo'; id: string };

export function Celular() {
  const [tela, setTela] = useState<Tela>({ t: 'entrar' });
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const online = useOnline();
  const recarregar = useCallback(() => api.levels().then(setLevels).catch(() => {}), []);
  useEffect(() => { if (tela.t === 'fases') void recarregar(); }, [tela.t, recarregar]);
  const lv = 'id' in tela ? levels.find((l) => l.id === tela.id) : undefined;

  return (
    <div className="cel">
      {!online && <div className="cel-off">ligando o motor…</div>}
      {tela.t === 'entrar' && <Entrar onOk={() => setTela({ t: 'fases' })} />}
      {tela.t === 'fases' && <Fases levels={levels} onAbrir={(id) => setTela({ t: 'aula', id })} />}
      {tela.t === 'aula' && lv && <Aula lv={lv} onVoltar={() => setTela({ t: 'fases' })} onComecar={() => setTela({ t: 'jogo', id: lv.id })} />}
      {tela.t === 'jogo' && lv && <Jogo lv={lv} onSair={() => { setTela({ t: 'fases' }); }} />}
    </div>
  );
}

function Entrar({ onOk }: { onOk: () => void }) {
  const [us, setUs] = useState<Usuario[] | null>(null);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => { fetch('/api/usuarios').then((r) => r.json()).then((d) => setUs(d.usuarios ?? [])).catch(() => setUs([])); }, []);
  const entrar = async (id: string) => {
    const r = await fetch(`/api/usuarios/${id}/entrar`, { method: 'POST' }).catch(() => null);
    if (r?.ok) onOk(); else setErro('não deu para entrar: o motor está ligado?');
  };
  const criar = async () => {
    if (!nome.trim()) return;
    const r = await fetch('/api/usuarios', { method: 'POST', body: JSON.stringify({ nome: nome.trim() }) }).catch(() => null);
    if (!r?.ok) { setErro((await r?.text()) || 'não deu para criar'); return; }
    const d = await fetch('/api/usuarios').then((x) => x.json());
    const u = (d.usuarios as Usuario[]).find((x) => x.nome === nome.trim());
    if (u) await entrar(u.id);
  };
  return (
    <div className="cel-entrar">
      <h1>SRE Journey</h1>
      <p className="cel-sub">Um Ubuntu de verdade, no bolso.</p>
      {us?.map((u) => <button key={u.id} className="cel-usuario" onClick={() => entrar(u.id)}>{u.avatar ?? '🙂'} {u.nome}</button>)}
      <div className="cel-novo">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="seu nome" maxLength={24} />
        <button onClick={criar}>Criar</button>
      </div>
      {erro && <p className="cel-erro">{erro}</p>}
    </div>
  );
}

function Fases({ levels, onAbrir }: { levels: LevelInfo[]; onAbrir: (id: string) => void }) {
  const grupos = useMemo(() => {
    const g = new Map<string, LevelInfo[]>();
    for (const l of levels) {
      const k = l.certificacao ? l.atoTitulo : 'Tutorial · o terminal';
      g.set(k, [...(g.get(k) ?? []), l]);
    }
    return [...g];
  }, [levels]);
  return (
    <div className="cel-fases">
      <header className="cel-topo"><b>Fases</b><small>as que cabem no celular</small></header>
      {grupos.map(([titulo, ls]) => (
        <section key={titulo}>
          <h2>{titulo}</h2>
          {ls.map((l) => (
            <button key={l.id} className={`cel-fase${l.unlocked ? '' : ' tranca'}`} disabled={!l.unlocked} onClick={() => onAbrir(l.id)}>
              <span className="cel-fase-papel">{l.modo === 'par' ? 'aula' : l.prova ? 'prova' : 'desafio'}</span>
              <span className="cel-fase-titulo">{l.titulo}</span>
              <span className="cel-estrelas">{l.unlocked ? '★'.repeat(l.stars) + '☆'.repeat(3 - l.stars) : '🔒'}</span>
            </button>
          ))}
        </section>
      ))}
      {!levels.length && <p className="cel-dim">carregando…</p>}
    </div>
  );
}

function PaginaCel({ p }: { p: Pagina }) {
  return (
    <article className="cel-pagina">
      <h3>{p.titulo}</h3>
      {!!p.anotar?.length && (
        <div className="cel-anotar"><b>📝 Anota no caderno</b><ul>{p.anotar.map((a, i) => <li key={i}>{inline(a, `${i}`)}</li>)}</ul></div>
      )}
      <div className="cel-texto">{rico(p.texto)}</div>
      {[...(p.snippets ?? []), ...(p.demo ?? [])].map((s, i) => (
        <figure key={i} className="cel-snip">
          <code>$ {s.cmd}</code>
          {s.saida && <pre>{s.saida.replace(/\n$/, '')}</pre>}
          {s.nota && <figcaption>{inline(s.nota, `n${i}`)}</figcaption>}
        </figure>
      ))}
    </article>
  );
}

function Aula({ lv, onVoltar, onComecar }: { lv: LevelInfo; onVoltar: () => void; onComecar: () => void }) {
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const fechada = lv.prova; // na prova o Livro fica fechado
  useEffect(() => { void api.faculdade(lv.id); return () => { void api.faculdade(''); }; }, [lv.id]);
  const comecar = async () => {
    setIndo(true); setErro('');
    try { await api.faculdade(''); await api.start(lv.id); onComecar(); } catch (e) { setErro(String((e as Error).message || e)); setIndo(false); }
  };
  return (
    <div className="cel-aula">
      <header className="cel-topo"><button className="cel-voltar" onClick={onVoltar}>‹</button><b>{lv.titulo}</b></header>
      <div className="cel-rolagem">
        {lv.pedido && <div className="cel-pedido"><b>{lv.pedido.de}:</b> {lv.pedido.texto}</div>}
        {lv.briefing && <p className="cel-briefing">{lv.briefing}</p>}
        {fechada ? <p className="cel-dim">Prova: o Livro fica fechado. Só o seu caderno.</p> : lv.manual?.map((p, i) => <PaginaCel key={i} p={p} />)}
      </div>
      <footer className="cel-rodape">
        {erro && <p className="cel-erro">{erro}</p>}
        <button className="cel-comecar" disabled={indo} onClick={comecar}>{indo ? 'ligando a máquina…' : lv.modo === 'par' ? 'Começar a aula em par' : lv.prova ? 'Começar a prova' : 'Começar o desafio'}</button>
      </footer>
    </div>
  );
}

function relogio(seg: number) {
  const s = Math.max(0, Math.floor(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function Jogo({ lv, onSair }: { lv: LevelInfo; onSair: () => void }) {
  const snap = useWorld();
  const st = snap.level?.id === lv.id ? snap.level : null;
  const no = st?.nos[0]?.nome ?? 'node-1';
  const [mods, setMods] = useState<Mods>({ ctrl: 'solto', alt: 'solto' });
  const modsRef = useRef(mods);
  modsRef.current = mods;
  const [fonte, setFonte] = useState(() => Number(localStorage.getItem('sj-cel-fonte')) || 13);
  const [aberto, setAberto] = useState(false);
  const [dica, setDica] = useState('');
  const [colas, setColas] = useState<Colas | null>(null);
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { api.colas().then(setColas).catch(() => {}); }, [lv.id]);
  useEffect(() => { localStorage.setItem('sj-cel-fonte', String(fonte)); }, [fonte]);

  // o teclado do sistema passa por aqui: Ctrl/Alt presos mudam a tecla
  const filtro = useCallback((d: string) => {
    const { saida, gastou } = aplicar(d, modsRef.current);
    if (gastou) setMods((m) => depois(m));
    return saida;
  }, []);
  const tecla = (d: string) => { const { saida, gastou } = aplicar(d, mods); enviar(saida, no); if (gastou) setMods(depois(mods)); };
  const colar = (cmd: string) => window.dispatchEvent(new CustomEvent('sj-digitar', { detail: { cmd, no } }));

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

  const pedirDica = async () => {
    try { setDica(await api.hint()); } catch (e) { setDica(String((e as Error).message || e)); }
  };
  const segura = (e: React.PointerEvent) => e.preventDefault(); // não tira o foco do terminal (o teclado não some)

  return (
    <div className="cel-jogo">
      <header className="cel-topo cel-topo-jogo">
        <button className="cel-voltar" onClick={onSair}>‹</button>
        <b>{lv.titulo}</b>
        {!par && st?.tempoMax ? <span className={`cel-relogio${passou > st.tempoMax ? ' estourou' : ''}`}>{relogio(passou)}</span> : null}
        <button className="cel-mini" onPointerDown={segura} onClick={() => setFonte((f) => Math.max(9, f - 1))}>A-</button>
        <button className="cel-mini" onPointerDown={segura} onClick={() => setFonte((f) => Math.min(20, f + 1))}>A+</button>
      </header>

      <button className={`cel-objetivo${aberto ? ' aberto' : ''}`} onClick={() => setAberto((a) => !a)}>
        {snap.status === 'starting' ? <span>ligando a máquina…</span> : snap.status === 'error' ? <span className="cel-erro">{snap.error}</span> : (
          <>
            <span className="cel-conta">{feitos}/{objetivos.length}</span>
            <span className="cel-obj-texto">{par && atual?.fala ? atual.fala : atual?.texto ?? 'tudo feito'}</span>
            <span className="cel-seta">{aberto ? '▴' : '▾'}</span>
          </>
        )}
      </button>
      {aberto && (
        <div className="cel-gaveta">
          {par ? (atual?.dica && <p className="cel-dica-par"><b>Se travar:</b> {inline(atual.dica, 'd')}</p>) : (
            <ul className="cel-lista">{objetivos.map((o) => <li key={o.id} className={o.done ? 'feito' : ''}>{o.done ? '✓' : '○'} {o.texto}</li>)}</ul>
          )}
          {!par && !lv.prova && <button className="cel-dica-bt" onClick={pedirDica}>💡 Dica ({st?.dicas.length ?? 0}/{st?.dicasTotal ?? 0}, custa estrela)</button>}
          {dica && <p className="cel-dica">{dica}</p>}
          {st?.dicas.map((d, i) => <p key={i} className="cel-dica">{d}</p>)}
        </div>
      )}

      <div className="cel-term">
        {st && snap.status === 'running' && <Term key={st.id + st.startedAt} node={no} visible fonte={fonte} filtro={filtro} />}
      </div>

      {!!atalhos.length && (
        <div className="cel-atalhos">
          {atalhos.map((a) => <button key={a} onPointerDown={segura} onClick={() => colar(a)}>{a}</button>)}
        </div>
      )}

      <div className="cel-teclado" onPointerDown={segura}>
        <div className="cel-linha">
          <button onClick={() => tecla('\x1b')}>Esc</button>
          <button onClick={() => tecla('\t')}>Tab</button>
          <button className={`mod ${mods.ctrl}`} onClick={() => setMods((m) => ({ ...m, ctrl: alternar(m.ctrl) }))}>Ctrl</button>
          <button className={`mod ${mods.alt}`} onClick={() => setMods((m) => ({ ...m, alt: alternar(m.alt) }))}>Alt</button>
          <button onClick={() => tecla(SETA.esq)}>←</button>
          <button onClick={() => tecla(SETA.baixo)}>↓</button>
          <button onClick={() => tecla(SETA.cima)}>↑</button>
          <button onClick={() => tecla(SETA.dir)}>→</button>
        </div>
        <div className="cel-linha">
          {['|', '~', '/', '-', '>', '&', '$', '*', '"', "'"].map((c) => <button key={c} onClick={() => tecla(c)}>{c}</button>)}
        </div>
        <div className="cel-linha cel-combos">
          <button onClick={() => enviar(comCtrl('c'), no)}>^C<small>para</small></button>
          <button onClick={() => enviar(comCtrl('d'), no)}>^D<small>fim</small></button>
          <button onClick={() => enviar(comCtrl('r'), no)}>^R<small>busca</small></button>
          <button onClick={() => enviar(comCtrl('l'), no)}>^L<small>limpa</small></button>
          <button onClick={() => enviar(comCtrl('o'), no)}>^O<small>salva</small></button>
          <button onClick={() => enviar(comCtrl('x'), no)}>^X<small>sai</small></button>
        </div>
      </div>

      {st?.completed && <Concluida lv={lv} stars={st.stars} conclusao={st.conclusao} onSair={onSair} />}
    </div>
  );
}

function Concluida({ lv, stars, conclusao, onSair }: { lv: LevelInfo; stars: number; conclusao: string; onSair: () => void }) {
  const [fechou, setFechou] = useState(false);
  if (fechou) return <button className="cel-feito-mini" onClick={() => setFechou(false)}>✓ concluída</button>;
  return (
    <div className="cel-feito">
      <div className="cel-feito-caixa">
        <h2>{lv.prova ? (stars === 3 ? 'Aprovado' : 'Prova fora do tempo') : 'Fase concluída'}</h2>
        {lv.modo !== 'par' && <div className="cel-estrelas grande">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</div>}
        <p>{conclusao}</p>
        <button className="cel-comecar" onClick={onSair}>Voltar às fases</button>
        <button className="cel-link" onClick={() => setFechou(true)}>ficar no terminal</button>
      </div>
    </div>
  );
}
