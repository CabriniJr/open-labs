// A parte 1 do tutorial: só você e o terminal, num monitor de fósforo verde.
// Sem editor, sem mapa, sem painéis: o Workspace vem quando a parte 1 termina.
// O monitor liga com o tubo esquentando, as teclas estalam e os botões de
// plástico fazem clique (o som desliga no botão do alto-falante).
import { Foguinho } from './Foguinho';
import { useEffect, useState } from 'react';
import { api, useWorld } from '../world';
import { useShell } from '../desktop/Desktop';
import { Term } from './Terminals';
import { inline } from './Livro';
import { cliqueRetro, setSomRetro, somRetroLigado, tuboLigando } from '../som/som';
import './retro.css';

export function Retro() {
  const snap = useWorld();
  const shell = useShell();
  const [som, setSom] = useState(somRetroLigado);
  const [verDica, setVerDica] = useState('');
  const [now, setNow] = useState(Date.now());
  const l = snap.level;
  useEffect(() => { tuboLigando(); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!l) return null;

  const node = snap.nodes[0]?.name ?? l.nos[0]?.nome;
  const running = snap.status === 'running';
  const par = l.modo === 'par';
  const atual = l.objetivos.find((o) => !o.done);
  const feitos = l.objetivos.filter((o) => o.done).length;
  const secs = l.startedAt ? Math.max(0, Math.floor((now - l.startedAt) / 1000)) : 0;
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const botao = (f: () => void) => () => { cliqueRetro(); f(); };
  const dica = () => api.hint().catch(() => {});
  const podeDica = !par && !l.completed && l.dicas.length < l.dicasTotal;

  return (
    <div className="retro">
      <div className="rt-mesa">
        <div className="rt-monitor">
          <div className="rt-tela">
            <div className="rt-vidro">
              {running && node
                ? <Term key={`${l.id}:${l.startedAt}:${node}`} node={node} visible retro />
                : (
                  <pre className="rt-boot">{snap.status === 'error'
                    ? `ERRO AO LIGAR A MÁQUINA\n\n${snap.error ?? ''}`
                    : `SRE-JOURNEY BIOS v0.2\nMEMÓRIA ............ OK\nREDE sj-net ........ OK\n\nSUBINDO ${node ?? 'node-1'}`}<span className="rt-cursor">█</span></pre>
                )}
            </div>
            <div className="rt-fogo"><Foguinho /></div>
            <div className="rt-scan" /><div className="rt-brilho" />
          </div>
          <div className="rt-queixo">
            <span className="rt-marca">SRE·JOURNEY <small>MONOCROMÁTICO</small></span>
            <span className={`rt-led${running ? ' on' : ''}`} title={running ? 'ligado' : 'esquentando'} />
            <div className="rt-botoes">
              <button onClick={botao(() => shell.open('livro', l.id))} title="O capítulo desta fase">📖 Livro</button>
              {!par && <button disabled={!podeDica} onClick={botao(dica)} title="Cada dica custa a estrela sem dicas">💡 Dica{l.dicasTotal ? ` ${l.dicas.length}/${l.dicasTotal}` : ''}</button>}
              <button onClick={botao(() => api.start(l.id).catch(() => {}))} title="Recomeça a fase do zero">⟲ Reiniciar</button>
              <button onClick={() => { const n = !som; setSomRetro(n); setSom(n); if (n) cliqueRetro(); }} title="Som das teclas">{som ? '🔊' : '🔇'}</button>
              <button onClick={botao(() => shell.close('workspace'))} title="Desliga o monitor e volta para a área de trabalho">⏻</button>
            </div>
          </div>
        </div>

        <aside className="rt-papel" aria-label="O que a fase pede">
          <h3>{l.titulo}</h3>
          <p className="rt-meta">{par ? 'em par com o Marcão · sem relógio' : `${mmss}${l.tempoMax ? ` · ★ em ${Math.round(l.tempoMax / 60)} min` : ''}`} · {feitos}/{l.objetivos.length}</p>
          <ol>
            {l.objetivos.map((o) => {
              const vez = o === atual;
              if (par && !o.done && !vez) return <li key={o.id} className="depois">…</li>;
              return <li key={o.id} className={o.done ? 'feito' : vez ? 'vez' : ''}>{inline(o.texto, o.id)}</li>;
            })}
          </ol>
          {par && atual && (
            <div className="rt-fala">
              {atual.fala && <p>🧔 {inline(atual.fala, 'f')}</p>}
              {atual.dica && (verDica === atual.id
                ? <p className="rt-dica">{inline(atual.dica, 'd')}</p>
                : <button className="rt-link" onClick={botao(() => setVerDica(atual.id))}>Travei: me dá uma dica</button>)}
            </div>
          )}
          {!par && l.dicas.map((d, i) => <p key={i} className="rt-dica">{inline(d, `h${i}`)}</p>)}
          {l.completed && <p className="rt-ok">✓ Fase concluída</p>}
        </aside>
      </div>
    </div>
  );
}
