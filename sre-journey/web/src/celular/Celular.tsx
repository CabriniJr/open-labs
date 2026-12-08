// O SRE Journey no celular, em pé: o Ato 0 (Linux e Go) e a LEP-1, as fases
// que rodam em proot. Mesmo caminho do PC, mais simples: os níveis, o Livro
// (em formato de livro, com as figuras) e o monitor de fósforo verde, com um
// teclado que o Android não tem (Esc, Tab, Ctrl preso, setas, os símbolos do
// shell e os comandos que a aula mandou anotar). Editar é no terminal (nano).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, useOnline, type LevelInfo, type ProjetoInfo } from '../world';
import { cliqueRetro } from '../som/som';
import { JogoCel } from './JogoCel';
import { LivroCel, SumarioCel } from './LivroCel';
// a letra de caderno vem junto: o Android não tem fonte manuscrita (o `cursive`
// dele é fininho e some no papel pautado)
import '@fontsource/patrick-hand/latin-400.css';
import './celular.css';

type Usuario = { id: string; nome: string; avatar?: string };
type Tela = { t: 'entrar' } | { t: 'niveis' } | { t: 'sumario' } | { t: 'livro'; id: string; antes: boolean } | { t: 'jogo'; id: string; plantao?: string };

export function Celular() {
  const [tela, setTela] = useState<Tela>({ t: 'entrar' });
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const [projetos, setProjetos] = useState<ProjetoInfo[]>([]);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  const online = useOnline();
  const [vencidas, setVencidas] = useState<number | null>(null);
  const recarregar = useCallback(() => {
    api.levels().then(setLevels).catch(() => {});
    api.plantao().then((i) => setVencidas(i.sugerido ? i.vencidas : null)).catch(() => {});
    api.projetos().then(setProjetos).catch(() => {});
  }, []);
  useEffect(() => { if (tela.t !== 'entrar' && tela.t !== 'jogo') recarregar(); }, [tela.t, recarregar]);
  // o plantão é gerado na hora: não está na lista de níveis
  const lv = tela.t === 'jogo' && tela.plantao !== undefined
    ? ({ id: tela.id, ato: 99, atoTitulo: 'Plantão', ordem: 0, titulo: '🚨 Plantão relâmpago', stars: 0, unlocked: true, current: true, briefing: tela.plantao, modo: 'plantao' } as LevelInfo)
    : 'id' in tela ? levels.find((l) => l.id === tela.id) : undefined;
  const plantao = async () => {
    cliqueRetro(); setIndo(true); setErro('');
    try { await api.faculdade(''); const p = await api.comecarPlantao(); setTela({ t: 'jogo', id: p.id, plantao: p.alerta }); }
    catch (e) { setErro(String((e as Error).message || e)); }
    finally { setIndo(false); }
  };

  // abrir um nível = o Livro dele (a aula antes, sem relógio); a última página começa a fase
  const abrir = (id: string) => { setErro(''); setTela({ t: 'livro', id, antes: true }); };
  useEffect(() => {
    if (tela.t === 'livro' && tela.antes) { void api.faculdade(tela.id); return () => { void api.faculdade(''); }; }
  }, [tela]);
  const comecar = async (id: string) => {
    setIndo(true); setErro('');
    try { await api.faculdade(''); await api.start(id); setTela({ t: 'jogo', id }); }
    catch (e) { setErro(String((e as Error).message || e)); }
    finally { setIndo(false); }
  };

  return (
    <div className="cel">
      {!online && <div className="cel-off">ligando o motor…</div>}
      {tela.t === 'entrar' && <Entrar onOk={() => setTela({ t: 'niveis' })} />}
      {tela.t === 'niveis' && vencidas !== null && (
        <button className="cel-plantao" onClick={plantao} disabled={indo}>🚨 Plantão{vencidas ? ` (${vencidas})` : ''}</button>
      )}
      {tela.t === 'niveis' && erro && <p className="cel-erro">{erro}</p>}
      {tela.t === 'niveis' && <Niveis levels={levels} projetos={projetos} onAbrir={abrir} onLivro={() => setTela({ t: 'sumario' })} />}
      {tela.t === 'sumario' && <SumarioCel levels={levels} onAbrir={(id) => setTela({ t: 'livro', id, antes: false })} onFechar={() => setTela({ t: 'niveis' })} />}
      {tela.t === 'livro' && lv && (
        <LivroCel key={lv.id} cap={lv} onFechar={() => setTela(tela.antes ? { t: 'niveis' } : { t: 'sumario' })}
          onComecar={() => comecar(lv.id)} comecando={indo} erro={erro} />
      )}
      {tela.t === 'jogo' && lv && <JogoCel lv={lv} onSair={() => setTela({ t: 'niveis' })} />}
    </div>
  );
}

function Entrar({ onOk }: { onOk: () => void }) {
  const [us, setUs] = useState<Usuario[] | null>(null);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => { fetch('/api/usuarios').then((r) => r.json()).then((d) => setUs(d.usuarios ?? [])).catch(() => setUs([])); }, []);
  const entrar = async (id: string) => {
    cliqueRetro();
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
      <div className="cel-entrar-tela">
        <h1>SRE <b>JOURNEY</b></h1>
        <p className="cel-sub">Um Ubuntu de verdade, no bolso. Linux e Go, offline.</p>
        <pre className="cel-boot">{'> quem está jogando?'}<span className="cel-cursor">█</span></pre>
        <div className="cel-scan" />
      </div>
      {us?.map((u) => <button key={u.id} className="cel-usuario" onClick={() => entrar(u.id)}>{u.avatar ?? '🙂'} {u.nome}</button>)}
      <div className="cel-novo">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="seu nome" maxLength={24} />
        <button onClick={criar}>Criar</button>
      </div>
      {erro && <p className="cel-erro">{erro}</p>}
    </div>
  );
}

/** a primeira frase, para o cartão */
const frase = (s?: string) => (s ?? '').split(/(?<=[.!?])\s/)[0];
const TRAVA: Record<string, string> = {
  tutorial: 'Abre depois do tutorial.',
  anterior: 'Conclua a fase anterior para abrir.',
};

function Niveis({ levels, projetos, onAbrir, onLivro }: { levels: LevelInfo[]; projetos: ProjetoInfo[]; onAbrir: (id: string) => void; onLivro: () => void }) {
  const secoes = useMemo(() => {
    const tut = levels.filter((l) => (l.tutorial ?? 0) > 0).sort((a, b) => (a.tutorial ?? 0) - (b.tutorial ?? 0));
    const out: { ico: string; titulo: string; sub?: string; fases: LevelInfo[] }[] = [];
    if (tut.length) out.push({ ico: '🎓', titulo: 'Tutorial · Linux e Go', sub: 'o terminal, o nano e os primeiros programas', fases: tut });
    const desafios = levels.filter((l) => !l.tutorial && !l.certificacao);
    for (const pj of projetos) {
      const fs = desafios.filter((l) => l.projeto === pj.id);
      if (fs.length) out.push({ ico: '🧯', titulo: pj.titulo, sub: pj.case, fases: fs });
    }
    const soltos = desafios.filter((l) => !projetos.some((p) => p.id === l.projeto));
    if (soltos.length) out.push({ ico: '◆', titulo: 'Desafios', fases: soltos });
    const certs = new Map<string, LevelInfo[]>();
    for (const l of levels.filter((x) => x.certificacao)) certs.set(l.atoTitulo, [...(certs.get(l.atoTitulo) ?? []), l]);
    for (const [t, fs] of certs) out.push({ ico: '📜', titulo: t, sub: 'aula, desafio e prova: o certificado fica', fases: fs });
    return out;
  }, [levels, projetos]);
  const proxima = levels.find((l) => l.unlocked && !l.stars)?.id;

  return (
    <div className="cel-niveis">
      <header className="cel-hero">
        <div className="cel-logo">SRE <b>JOURNEY</b></div>
        <button className="cel-livro-bt" onClick={() => { cliqueRetro(); onLivro(); }}>📖 Livro</button>
      </header>
      {secoes.map((s) => {
        const feitas = s.fases.filter((l) => l.stars > 0).length;
        return (
          <section key={s.titulo} className="cel-secao">
            <h2><span>{s.ico}</span>{s.titulo}<small>{feitas}/{s.fases.length}</small></h2>
            {s.sub && <p className="cel-case">{s.sub}</p>}
            <div className="cel-barra"><i style={{ width: `${(feitas / s.fases.length) * 100}%` }} /></div>
            {s.fases.map((l, k) => {
              const estado = !l.unlocked ? 'tranca' : l.stars ? 'feita' : l.id === proxima ? 'proxima' : 'aberta';
              const papel = l.modo === 'par' ? 'aula' : l.prova ? 'prova' : l.tutorial ? 'tutorial' : 'desafio';
              return (
                <button key={l.id} className={`cel-card ${estado}`} disabled={!l.unlocked} onClick={() => { cliqueRetro(); onAbrir(l.id); }}>
                  <span className="cel-card-n">{l.tutorial ?? k + 1}</span>
                  <span className="cel-card-corpo">
                    <span className="cel-card-topo">
                      <span className={`cel-papel-tag ${papel}`}>{papel}</span>
                      {estado === 'proxima' && <span className="cel-papel-tag proxima">próxima</span>}
                    </span>
                    <b>{l.titulo}</b>
                    <small>{!l.unlocked ? TRAVA[l.trava ?? 'anterior'] ?? TRAVA.anterior : l.pedido ? `📨 ${l.pedido.de}: “${frase(l.pedido.texto)}”` : frase(l.briefing)}</small>
                  </span>
                  <span className="cel-estrelas">{l.unlocked ? <>{'★'.repeat(l.stars)}<i>{'★'.repeat(3 - l.stars)}</i></> : '🔒'}</span>
                </button>
              );
            })}
          </section>
        );
      })}
      {!levels.length && <p className="cel-dim">carregando…</p>}
      <p className="cel-rodape-pc">Kubernetes, várias máquinas de verdade e o prod da Nuvenzinha ficam no PC.</p>
    </div>
  );
}
