import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment, Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { oneDark } from '@codemirror/theme-one-dark';
import { html } from '@codemirror/lang-html';
import { yaml } from '@codemirror/lang-yaml';
import { markdown } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';
import { python } from '@codemirror/lang-python';
import { api, useWorld } from '../world';

function langFor(path: string) {
  const ext = path.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'html': case 'htm': return html();
    case 'yaml': case 'yml': return yaml();
    case 'md': return markdown();
    case 'json': return json();
    case 'py': return python();
    default: return [];
  }
}

type Entry = { name: string; dir: boolean };

// O editor grava DENTRO da máquina (API de arquivos do Docker), não no seu
// disco: é o mesmo arquivo que o terminal enxerga.
export function Editor({ nodes }: { nodes: string[] }) {
  const snap = useWorld();
  const [node, setNode] = useState(nodes[0] ?? '');
  const [dir, setDir] = useState('/root');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [file, setFile] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const lang = useRef(new Compartment());
  const saveRef = useRef<() => void>(() => {});
  const ready = snap.status === 'running';

  useEffect(() => { if (!nodes.includes(node) && nodes[0]) setNode(nodes[0]); }, [nodes, node]);

  const refresh = useCallback(async () => {
    if (!ready || !node) return;
    try { setEntries(await api.list(node, dir)); } catch (e) { setMsg(String((e as Error).message || e)); }
  }, [ready, node, dir]);

  useEffect(() => { refresh(); const t = setInterval(refresh, 3000); return () => clearInterval(t); }, [refresh]);

  useEffect(() => {
    view.current = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: '',
        extensions: [
          basicSetup, oneDark, lang.current.of([]),
          Prec.highest(keymap.of([{ key: 'Mod-s', preventDefault: true, run: () => { saveRef.current(); return true; } }])),
          EditorView.updateListener.of((u) => { if (u.docChanged) setDirty(true); }),
          EditorView.theme({ '&': { height: '100%', fontSize: '13px' }, '.cm-scroller': { fontFamily: 'var(--mono)' } }),
        ],
      }),
    });
    return () => view.current?.destroy();
  }, []);

  async function openFile(path: string) {
    try {
      const text = await api.read(node, path);
      const v = view.current!;
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text }, effects: lang.current.reconfigure(langFor(path)) });
      setFile(path); setDirty(false); setMsg('');
    } catch (e) { setMsg(String((e as Error).message || e)); }
  }

  const save = useCallback(async () => {
    if (!file) return;
    try {
      await api.write(node, file, view.current!.state.doc.toString());
      setDirty(false); setMsg(`gravado em ${node}:${file}`); refresh();
    } catch (e) { setMsg('erro ao gravar: ' + String((e as Error).message || e)); }
  }, [file, node, refresh]);
  saveRef.current = save;

  async function newFile() {
    const name = prompt(`Novo arquivo em ${node}:${dir}/`, 'index.html');
    if (!name) return;
    const path = name.startsWith('/') ? name : `${dir === '/' ? '' : dir}/${name}`;
    try {
      await api.write(node, path, '');
      await refresh();
      await openFile(path);
    } catch (e) { setMsg(String((e as Error).message || e)); }
  }

  const go = (d: string) => setDir(d);
  const parent = dir === '/' ? null : dir.replace(/\/[^/]+$/, '') || '/';
  const crumbs = dir.split('/').filter(Boolean);

  return (
    <div className="editor">
      <div className="ed-bar">
        <select value={node} onChange={(e) => { setNode(e.target.value); setFile(null); }} title="máquina">
          {nodes.map((n) => <option key={n}>{n}</option>)}
        </select>
        <span className="crumbs">
          <a onClick={() => go('/')}>/</a>
          {crumbs.map((c, i) => <span key={i}><a onClick={() => go('/' + crumbs.slice(0, i + 1).join('/'))}>{c}</a>/</span>)}
        </span>
        <button className="ghost" onClick={newFile} disabled={!ready} title="novo arquivo nesta pasta">+ novo</button>
      </div>
      <div className="ed-main">
        <div className="tree">
          {parent && <div className="te dir" onClick={() => go(parent)}>📁 ..</div>}
          {entries.map((e) => (
            <div key={e.name} className={`te${e.dir ? ' dir' : ''}${file === `${dir === '/' ? '' : dir}/${e.name}` ? ' on' : ''}${e.name.startsWith('.') ? ' hidden' : ''}`}
              onClick={() => { const p = `${dir === '/' ? '' : dir}/${e.name}`; e.dir ? go(p) : openFile(p); }}>
              {e.dir ? '📁' : '📄'} {e.name}
            </div>
          ))}
          {!entries.length && <div className="te dim">{ready ? '(vazio)' : 'aguardando a máquina…'}</div>}
        </div>
        <div className="code">
          <div className="code-head">
            <span>{file ? `${node}:${file}` : 'abra um arquivo à esquerda'}{dirty && <b className="dirty"> ●</b>}</span>
            {file && <button className="ghost" onClick={save} title="Ctrl+S">gravar</button>}
          </div>
          <div className="cm" ref={host} style={{ visibility: file ? 'visible' : 'hidden' }} />
        </div>
      </div>
      <div className="ed-status">{msg || 'Ctrl+S grava o arquivo dentro da máquina'}</div>
    </div>
  );
}
