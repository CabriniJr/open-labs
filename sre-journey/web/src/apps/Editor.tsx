import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment, Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { html } from '@codemirror/lang-html';
import { yaml } from '@codemirror/lang-yaml';
import { markdown } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';
import { python } from '@codemirror/lang-python';
import { go } from '@codemirror/lang-go';
import { oneDark } from '@codemirror/theme-one-dark';
import { TEMAS, proximoTema, setTema, useTema } from '../tema';
import { clienteLSP, fecharLSP, lspDe } from './lsp';
import { api, useWorld } from '../world';
import { IFile, IFileCode, IFolder, IFolderUp, IComputer } from './xp/icons';

export type EditorCmd = { save: () => void; newFile: () => void };

function langFor(path: string) {
  switch (path.split('.').pop()?.toLowerCase()) {
    case 'html': case 'htm': return html();
    case 'yaml': case 'yml': return yaml();
    case 'md': return markdown();
    case 'json': return json();
    case 'py': return python();
    case 'go': return go();
    default: return [];
  }
}
const codeExt = /\.(html?|ya?ml|json|py|sh|conf|service|js|ts|go)$/i;

// Realce no estilo dos editores da época: fundo branco, palavras-chave azuis,
// strings vinho, comentários verdes.
const classic = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.modifier], color: '#0000ff' },
  { tag: [t.string, t.special(t.string)], color: '#a31515' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#008000', fontStyle: 'italic' },
  { tag: [t.number, t.bool, t.null], color: '#098658' },
  { tag: [t.tagName], color: '#800000' },
  { tag: [t.attributeName, t.propertyName], color: '#e50000' },
  { tag: [t.attributeValue], color: '#0000ff' },
  { tag: [t.heading], color: '#000080', fontWeight: 'bold' },
  { tag: [t.link, t.url], color: '#0645ad', textDecoration: 'underline' },
  { tag: [t.function(t.variableName)], color: '#795e26' },
]);
const classicTheme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px', backgroundColor: '#fff', color: '#000' },
  '.cm-scroller': { fontFamily: '"Lucida Console", Consolas, "Courier New", monospace', lineHeight: '1.45' },
  '.cm-gutters': { backgroundColor: '#f4f3ee', color: '#8a8a8a', borderRight: '1px solid #d6d3c4' },
  '.cm-activeLine': { backgroundColor: '#fffbdd' },
  '.cm-activeLineGutter': { backgroundColor: '#ebe8d8', color: '#000' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: '#b5ccf0 !important' },
  '.cm-cursor': { borderLeftColor: '#000' },
  '.cm-matchingBracket': { backgroundColor: '#d8e6ff', outline: '1px solid #9db8e8' },
}, { dark: false });

// Nos temas escuro e OLED (tema.ts): as cores do One Dark, com a mesma fonte;
// o fundo segue o tema (tema.css), preto puro no OLED.
const darkExtra = EditorView.theme({
  '&': { height: '100%', fontSize: '13px' },
  '.cm-scroller': { fontFamily: '"Lucida Console", Consolas, "Courier New", monospace', lineHeight: '1.45' },
}, { dark: true });
const temaDe = (escuro: boolean) => (escuro ? [oneDark, darkExtra] : [classicTheme, syntaxHighlighting(classic)]);

type Entry = { name: string; dir: boolean };

// O editor grava DENTRO da máquina (API de arquivos do Docker), não no seu
// disco: é o mesmo arquivo que o terminal enxerga.
/** `pronto`: quem manda se a máquina está de pé (a sandbox não é fase: não segue o status da fase). */
export function Editor({ nodes, cmd, onMsg, pronto }: { nodes: string[]; cmd: MutableRefObject<EditorCmd | null>; onMsg: (m: string) => void; pronto?: boolean }) {
  const snap = useWorld();
  const [node, setNode] = useState(nodes[0] ?? '');
  const [dir, setDir] = useState('/root');
  const [addr, setAddr] = useState('/root');
  const [entries, setEntries] = useState<Entry[]>([]);
  // como o Explorer da época: ocultos só aparecem se você pedir (no terminal,
  // `ls -a`). É parte do jogo achar o que está escondido.
  const [hidden, setHidden] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const lang = useRef(new Compartment());
  const tema = useRef(new Compartment());
  const lsp = useRef(new Compartment());
  const temaJogo = useTema();
  const escuro = temaJogo !== 'claro';
  // o que o servidor de linguagem está fazendo com o arquivo aberto
  const [lspEstado, setLspEstado] = useState<'' | 'ligando' | 'ok' | 'fora'>('');
  const aberto = useRef<string | null>(null);
  const saveRef = useRef<() => void>(() => {});
  const ready = pronto ?? snap.status === 'running';
  const err = (e: unknown) => onMsg(String((e as Error).message || e));

  useEffect(() => { if (!nodes.includes(node) && nodes[0]) setNode(nodes[0]); }, [nodes, node]);
  useEffect(() => setAddr(dir), [dir]);

  const refresh = useCallback(async () => {
    if (!ready || !node) return;
    try { setEntries(await api.list(node, dir)); } catch (e) { err(e); }
  }, [ready, node, dir]);
  useEffect(() => { refresh(); const iv = setInterval(refresh, 3000); return () => clearInterval(iv); }, [refresh]);

  useEffect(() => {
    view.current = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: '',
        extensions: [
          basicSetup, tema.current.of(temaDe(escuro)), lang.current.of([]), lsp.current.of([]),
          Prec.highest(keymap.of([{ key: 'Mod-s', preventDefault: true, run: () => { saveRef.current(); return true; } }])),
          EditorView.updateListener.of((u) => { if (u.docChanged) setDirty(true); }),
        ],
      }),
    });
    return () => view.current?.destroy();
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: tema.current.reconfigure(temaDe(escuro)) });
  }, [escuro]);

  // fase acabou ou trocou: as máquinas (e os gopls dentro delas) somem
  useEffect(() => {
    if (ready) return;
    fecharLSP();
    view.current?.dispatch({ effects: lsp.current.reconfigure([]) });
    setLspEstado('');
  }, [ready, snap.level?.id]);

  async function openFile(path: string) {
    try {
      const text = await api.read(node, path);
      const v = view.current!;
      // primeiro o texto novo sem LSP; o plugin entra depois, já com o documento certo
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text }, effects: [lang.current.reconfigure(langFor(path)), lsp.current.reconfigure([])] });
      setFile(path); setDirty(false); onMsg(`${node}:${path} aberto`);
      aberto.current = `${node}:${path}`;
      v.focus();
      const id = lspDe(path);
      setLspEstado(id ? 'ligando' : '');
      if (id) {
        clienteLSP(node, id).then((client) => {
          if (aberto.current !== `${node}:${path}`) return;
          v.dispatch({ effects: lsp.current.reconfigure(client.plugin(`file://${path}`, id)) });
          setLspEstado('ok');
        }).catch(() => { if (aberto.current === `${node}:${path}`) setLspEstado('fora'); });
      }
    } catch (e) { err(e); }
  }

  const save = useCallback(async () => {
    if (!file) { onMsg('Nenhum arquivo aberto para gravar.'); return; }
    try {
      await api.write(node, file, view.current!.state.doc.toString());
      setDirty(false); onMsg(`Gravado em ${node}:${file}`); refresh();
    } catch (e) { onMsg('Erro ao gravar: ' + String((e as Error).message || e)); }
  }, [file, node, refresh, onMsg]);
  saveRef.current = save;

  const newFile = useCallback(async () => {
    const name = prompt(`Novo arquivo em ${node}:${dir}/`, 'index.html');
    if (!name) return;
    const path = name.startsWith('/') ? name : `${dir === '/' ? '' : dir}/${name}`;
    try { await api.write(node, path, ''); await refresh(); await openFile(path); } catch (e) { err(e); }
  }, [node, dir, refresh]);
  cmd.current = { save, newFile };

  const join = (n: string) => `${dir === '/' ? '' : dir}/${n}`;
  const parent = dir === '/' ? null : dir.replace(/\/[^/]+$/, '') || '/';
  const fname = file?.split('/').pop();

  return (
    <div className="xp-editor">
      <div className="xp-addr">
        <label><IComputer s={14} />
          <select value={node} onChange={(e) => { setNode(e.target.value); setFile(null); setDir('/root'); }} title="máquina">
            {nodes.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <span className="xp-addr-l">Endereço</span>
        <input value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addr.startsWith('/') && setDir(addr.replace(/\/+$/, '') || '/')} spellCheck={false} />
        <button className="xpbtn" onClick={() => addr.startsWith('/') && setDir(addr.replace(/\/+$/, '') || '/')}>Ir</button>
      </div>
      <div className="xp-ed-main">
        <div className="xp-tree">
          <div className="xp-tree-h">Pastas e arquivos
            <label className="xp-tree-opt" title="Arquivos que começam com ponto"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> ocultos</label>
          </div>
          <div className="xp-tree-list">
            {parent && <div className="xp-te" onClick={() => setDir(parent)}><IFolderUp /> ..</div>}
            {entries.filter((e) => hidden || !e.name.startsWith('.')).map((e) => (
              <div key={e.name} className={`xp-te${file === join(e.name) ? ' on' : ''}${e.name.startsWith('.') ? ' hidden' : ''}`}
                onClick={() => (e.dir ? setDir(join(e.name)) : openFile(join(e.name)))} title={join(e.name)}>
                {e.dir ? <IFolder /> : codeExt.test(e.name) ? <IFileCode /> : <IFile />} <span>{e.name}</span>
              </div>
            ))}
            {!entries.length && <div className="xp-te dim">{ready ? '(pasta vazia)' : 'aguardando a máquina…'}</div>}
          </div>
        </div>
        <div className="xp-doc">
          <div className="xp-doctabs">
            <span className={`xp-doctab${file ? ' on' : ''}`} title={file ? `${node}:${file}` : ''}>
              {file ? <><IFileCode s={14} /> {fname}{dirty && ' *'}</> : 'sem arquivo'}
            </span>
            <span className="xp-doctabs-path">{file ? `${node}:${file}` : ''}</span>
            {lspEstado && <span className={`xp-lsp ${lspEstado}`} title={lspEstado === 'ok' ? 'gopls ligado: erros enquanto digita, Ctrl+Espaço completa, passe o mouse para ver a documentação, F12 vai para a definição' : lspEstado === 'ligando' ? 'ligando o gopls dentro da máquina…' : 'o gopls não respondeu (a imagem das máquinas é antiga?)'}>
              {lspEstado === 'ok' ? '● Go · gopls' : lspEstado === 'ligando' ? '○ gopls…' : '× sem gopls'}
            </span>}
            <button className="xp-tema" onClick={() => setTema(proximoTema(temaJogo))} title={`Tema ${TEMAS.find((t) => t.id === temaJogo)!.nome} (vale para o jogo todo) · clique para ${TEMAS.find((t) => t.id === proximoTema(temaJogo))!.nome}`}>
              {TEMAS.find((t) => t.id === temaJogo)!.ico}
            </button>
          </div>
          <div className="xp-code">
            <div className="cm" ref={host} style={{ visibility: file ? 'visible' : 'hidden' }} />
            {!file && <div className="xp-code-empty"><div>Abra um arquivo em <b>Pastas e arquivos</b> ou crie um com <b>Novo</b>.<br />Ctrl+S grava dentro da máquina.</div></div>}
          </div>
        </div>
      </div>
    </div>
  );
}
