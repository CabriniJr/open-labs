import { useState } from 'react';
import { useWorld } from '../world';

// Um navegador de verdade (iframe) apontado para as máquinas do jogo, pela
// engine: http://node-1:8080/ vira http://node-1-8080.localhost:7777/.
export function Browser({ initial }: { initial?: string }) {
  const snap = useWorld();
  const [addr, setAddr] = useState(initial ?? 'http://node-1:8080/');
  const [hist, setHist] = useState<string[]>([]);
  const [i, setI] = useState(-1);
  const [nonce, setNonce] = useState(0);
  const cur = i >= 0 ? hist[i] : null;

  function resolve(u: string): { src?: string; err?: string } {
    let url: URL;
    try { url = new URL(/^\w+:\/\//.test(u) ? u : `http://${u}`); } catch { return { err: 'Endereço inválido.' }; }
    if (url.protocol !== 'http:') return { err: 'Por enquanto o navegador do jogo só fala http.' };
    const n = snap.nodes.find((x) => x.name === url.hostname || x.ip === url.hostname);
    if (!n) return { err: `Não existe uma máquina chamada "${url.hostname}" nesta fase.` };
    const port = url.port || '80';
    return { src: `${location.protocol}//${n.name}-${port}.localhost:${location.port}${url.pathname}${url.search}` };
  }
  function go(u = addr) {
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
        <span className="br-lbl">Endereço</span>
        <input className="br-addr" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} spellCheck={false} />
        <button className="xpbtn go" onClick={() => go()}>Ir ➜</button>
      </div>
      <div className="br-page">
        {!cur && (
          <div className="br-home">
            <h2>🌐 Navegador do Cluster Zero</h2>
            <p>Abre as páginas e UIs que rodam nas suas máquinas. Digite um endereço como <code>http://node-1:8080</code>.</p>
            <h3>Ouvindo agora</h3>
            {shortcuts.length ? shortcuts.map((s) => <div key={s}><a onClick={() => go(s)}>{s}</a></div>) : <p className="dim">Nenhuma porta HTTP aberta ainda. Suba um servidor no terminal.</p>}
          </div>
        )}
        {cur && r?.err && <div className="br-home"><h2>Não foi possível exibir a página</h2><p>{r.err}</p></div>}
        {cur && r?.src && <iframe key={nonce} src={r.src} title="página" />}
      </div>
      <div className="br-status">{cur && r?.src ? `${cur}  ·  via engine → ${r.src}` : 'Pronto'}</div>
    </div>
  );
}
