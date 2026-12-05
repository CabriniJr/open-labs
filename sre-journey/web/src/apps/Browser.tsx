import { useEffect, useState } from 'react';
import { abrirLink, useWorld } from '../world';
import { useShell } from '../desktop/Desktop';

const SITE = 'https://cabrinijr.github.io/open-labs/';
const INICIO = 'openlabs://inicio';

// Um navegador de verdade (iframe) apontado para as máquinas do jogo, pela
// engine: http://node-1:8080/ vira http://node-1-8080.localhost:7777/. E a
// documentação oficial que os Livros citam (https), pelo proxy da engine em
// docs.localhost (ver engine/docs.go): dá para fixar ao lado do terminal.
export function Browser({ initial }: { initial?: string }) {
  const snap = useWorld();
  const shell = useShell();
  const [addr, setAddr] = useState(initial ?? INICIO);
  const [hist, setHist] = useState<string[]>([]);
  const [i, setI] = useState(-1);
  const [nonce, setNonce] = useState(0);
  const cur = i >= 0 ? hist[i] : null;
  const fixo = shell.fixado('navegador');
  // o Livro manda outra página com o navegador já aberto
  useEffect(() => { if (initial && initial !== cur) go(initial); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps

  function resolve(u: string): { src?: string; err?: string; doc?: boolean } {
    let url: URL;
    try { url = new URL(/^\w+:\/\//.test(u) ? u : `http://${u}`); } catch { return { err: 'Endereço inválido.' }; }
    if (url.protocol === 'https:') return { src: `${location.protocol}//docs.localhost:${location.port}/docs?url=${encodeURIComponent(url.href)}`, doc: true };
    if (url.protocol !== 'http:') return { err: 'O navegador do jogo fala http (as suas máquinas) e https (a documentação dos Livros).' };
    // a sandbox não é da fase, mas também tem servidor: http://sandbox:8080
    const n = url.hostname === 'sandbox' ? { name: 'sandbox' } : snap.nodes.find((x) => x.name === url.hostname || x.ip === url.hostname);
    if (!n) return { err: `Não existe uma máquina chamada "${url.hostname}" nesta fase.` };
    const port = url.port || '80';
    return { src: `${location.protocol}//${n.name}-${port}.localhost:${location.port}${url.pathname}${url.search}` };
  }
  function go(u = addr) {
    if (u.trim() === INICIO || u.trim() === '') { setHist([]); setI(-1); setAddr(INICIO); return; }
    const nh = [...hist.slice(0, i + 1), u];
    setHist(nh); setI(nh.length - 1); setAddr(u); setNonce((x) => x + 1);
  }
  const r = cur ? resolve(cur) : null;
  const shortcuts = snap.nodes.flatMap((n) => n.listen.filter((p) => p !== 22).map((p) => `http://${n.name}:${p}/`));

  return (
    <div className="browser">
      <div className="br-menu"><span><u>A</u>rquivo</span><span><u>E</u>ditar</span><span><u>E</u>xibir</span><span><u>F</u>avoritos</span><span>Aj<u>u</u>da</span></div>
      <div className="br-bar">
        <button className="xpbtn" disabled={i <= 0} onClick={() => { setI(i - 1); setAddr(hist[i - 1]); }}>◀ Voltar</button>
        <button className="xpbtn" disabled={i >= hist.length - 1} onClick={() => { setI(i + 1); setAddr(hist[i + 1]); }}>▶</button>
        <button className="xpbtn" disabled={!cur} onClick={() => setNonce((x) => x + 1)}>⟳</button>
        <button className="xpbtn" title="Início: OpenLabs" onClick={() => go(INICIO)}>⌂</button>
        <span className="br-lbl">Endereço</span>
        <input className="br-addr" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} spellCheck={false} />
        <button className="xpbtn go" onClick={() => go()}>Ir ➜</button>
        <button className={`xpbtn${fixo ? ' on' : ''}`} title={fixo ? 'Desafixar' : 'Fixar por cima das outras janelas (ao lado do terminal)'} onClick={() => shell.fixar('navegador', !fixo)}>📌{fixo ? ' Fixado' : ' Fixar'}</button>
        {cur && r?.doc && <button className="xpbtn" title="Abrir no seu navegador, fora do jogo" onClick={() => abrirLink(cur)}>↗</button>}
      </div>
      <div className="br-page">
        {!cur && (
          <div className="br-home ol-home">
            <header className="ol-topo">
              <div className="ol-logo">◆ Open<b>Labs</b></div>
              <p>handbooks que rodam: você aprende fazendo, em máquina de verdade</p>
            </header>
            <section className="ol-card ol-maquinas">
              <h3>🖥️ Nas suas máquinas, ouvindo agora</h3>
              {shortcuts.length ? shortcuts.map((s) => <a key={s} onClick={() => go(s)}>{s}</a>) : <p className="dim">Nenhuma porta HTTP aberta ainda. Suba um servidor no terminal e ele aparece aqui.</p>}
            </section>
            <div className="ol-grade">
              <section className="ol-card"><h3>📖 Estudar</h3>
                <a onClick={() => shell.open('livro')}>O Livro (capítulos já abertos)</a>
                <a onClick={() => shell.open('kit')}>🧰 O Kit (o que você construiu)</a>
              </section>
              <section className="ol-card"><h3>🧪 Outros handbooks do OpenLabs</h3>
                <a onClick={() => abrirLink(SITE)}>O site do OpenLabs ↗</a>
                <a onClick={() => abrirLink(SITE + 'labs/')}>Todos os labs ↗</a>
              </section>
            </div>
            <p className="dim ol-dica">Digite um endereço como <code>http://node-1:8080</code>. <code>{INICIO}</code> volta para cá.</p>
          </div>
        )}
        {cur && r?.err && <div className="br-home"><h2>Não foi possível exibir a página</h2><p>{r.err}</p></div>}
        {cur && r?.src && <iframe key={nonce} src={r.src} title="página" />}
      </div>
      <div className="br-status">{cur && r?.doc ? `${cur}  ·  documentação pela engine, só leitura (sem scripts)` : cur && r?.src ? `${cur}  ·  via engine → ${r.src}` : 'Pronto'}</div>
    </div>
  );
}
