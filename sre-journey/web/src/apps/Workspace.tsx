import { useEffect, useRef, useState } from 'react';
import { api, useOnline, useWorld, world, type Ev } from '../world';
import { useShell } from '../desktop/Desktop';
import { Split } from './Split';
import { Editor, type EditorCmd } from './Editor';
import { Terminals } from './Terminals';
import { SceneView } from './SceneView';
import { TaskPane } from './TaskPane';
import { MenuBar, Progress, StatusBar, StatusPane, ToolButton, ToolSep, Toolbar } from './xp/widgets';
import { IBook, IBulb, IClock, IComputer, IGlobe, IHelp, IList, IMap, INew, IRefresh, ISave, IFlag } from './xp/icons';
import './xp/xp.css';
import { TEMAS, setTema, useTema } from '../tema';

export type LoggedEv = Ev & { id: number };

// O Journey: um programa de janela clássica. Por fora, menus, barra de
// ferramentas, painel de tarefas e barra de status; no meio, o editor e, à
// direita, o viewport 3D (moderno) em cima e os terminais embaixo.
export function Workspace() {
  const snap = useWorld();
  const online = useOnline();
  const shell = useShell();
  const [node, setNode] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const [pane, setPane] = useState(true);
  const tema = useTema();
  const [msg, setMsg] = useState('Pronto');
  const [events, setEvents] = useState<LoggedEv[]>([]);
  const [now, setNow] = useState(Date.now());
  const cmd = useRef<EditorCmd | null>(null);
  const seq = useRef(0);

  useEffect(() => world.onEvent((e) => setEvents((l) => [{ ...e, id: ++seq.current }, ...l].slice(0, 300))), []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const l = snap.level;
  // fase nova, máquinas novas: começa pelo primeiro terminal
  useEffect(() => { setTab(null); setNode(null); }, [l?.id]);
  const running = snap.status === 'running';
  const active = node && snap.nodes.some((n) => n.name === node) ? node : snap.nodes[0]?.name ?? null;
  const selectNode = (n: string) => { setNode(n); setTab(n); };
  const hint = () => api.hint().catch((e) => setMsg(String(e.message || e)));
  const restart = () => l && api.start(l.id).catch((e) => setMsg(String(e.message || e)));
  const about = () => shell.balloon('SRE Journey', 'Ferramentas de verdade, numa campanha. Versão 0.1 · Ato 0.');

  const menus = [
    { label: 'Arquivo', key: 'A', entries: [
      { label: 'Novo arquivo…', icon: <INew />, onClick: () => cmd.current?.newFile(), disabled: !running },
      { label: 'Gravar', shortcut: 'Ctrl+S', icon: <ISave />, onClick: () => cmd.current?.save(), disabled: !running },
      'sep' as const,
      { label: 'Fechar', onClick: () => shell.close('workspace') },
    ] },
    { label: 'Exibir', key: 'x', entries: [
      { label: 'Painel de tarefas', checked: pane, onClick: () => setPane((p) => !p) },
      { label: 'Eventos', icon: <IList />, onClick: () => setTab('eventos') },
      'sep' as const,
      ...TEMAS.map((t) => ({ label: `Tema ${t.nome}`, checked: tema === t.id, onClick: () => setTema(t.id) })),
    ] },
    { label: 'Fase', key: 'F', entries: [
      { label: 'Pedir uma dica', icon: <IBulb />, onClick: hint, disabled: !l || l.completed || l.dicas.length >= l.dicasTotal },
      { label: 'Reiniciar a fase', icon: <IRefresh />, onClick: restart, disabled: !l },
      'sep' as const,
      { label: 'Níveis…', icon: <IMap />, onClick: () => shell.open('niveis') },
    ] },
    { label: 'Ferramentas', key: 'r', entries: [
      { label: 'Navegador', icon: <IGlobe />, onClick: () => shell.open('navegador') },
    ] },
    { label: 'Ajuda', key: 'u', entries: [
      { label: 'Sobre o SRE Journey', icon: <IHelp />, onClick: about },
    ] },
  ];

  if (!l) {
    return (
      <div className="xpapp">
        <MenuBar menus={menus} />
        <div className="xp-empty">
          <div className="xp-groupbox">
            <div className="xp-groupbox-t">Nenhuma fase em andamento</div>
            <p>Escolha uma fase na campanha. As máquinas sobem de verdade, como containers na sua máquina.</p>
            <button className="xpbtn" onClick={() => shell.open('niveis')}>Abrir Níveis…</button>
          </div>
        </div>
      </div>
    );
  }

  const key = `${l.id}:${l.startedAt}`;
  const secs = l.startedAt ? Math.max(0, Math.floor((now - l.startedAt) / 1000)) : 0;
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const sel = snap.nodes.find((n) => n.name === active);
  // as máquinas que ainda não têm aba: você chega nelas por `ssh` (a aba abre na primeira vez)
  const abertas = snap.nodes.filter((n) => !n.trancada).map((n) => n.name);
  const trancadas = snap.nodes.filter((n) => n.trancada).map((n) => n.name);
  const used = snap.nodes.reduce((a, n) => a + n.memMB, 0);
  const done = l.objetivos.filter((o) => o.done).length;

  return (
    <div className="xpapp">
      <MenuBar menus={menus} />
      <Toolbar>
        <ToolButton icon={<INew s={20} />} label="Novo" onClick={() => cmd.current?.newFile()} disabled={!running} />
        <ToolButton icon={<ISave s={20} />} label="Gravar" title="Gravar (Ctrl+S)" onClick={() => cmd.current?.save()} disabled={!running} />
        <ToolSep />
        <ToolButton icon={<IFlag s={20} />} label="Tarefas" pressed={pane} onClick={() => setPane((p) => !p)} />
        {l.completed
          ? <ToolButton icon={<IBook s={20} />} label="Livro" title="O capítulo desta fase" onClick={() => shell.open('livro', l.id)} />
          : <ToolButton icon={<IBook s={20} />} label="Livro 🔒" title="Durante o desafio o Livro fica fechado: consulte o seu caderno (o de papel)" onClick={() => shell.open('livro')} />}
        <ToolButton icon={<IBulb s={20} />} label="Dica" onClick={hint} disabled={l.completed || l.dicas.length >= l.dicasTotal} />
        <ToolButton icon={<IGlobe s={20} />} label="Navegador" onClick={() => shell.open('navegador')} />
        <ToolSep />
        <ToolButton icon={<IRefresh s={20} />} label="Reiniciar" onClick={restart} />
        <ToolButton icon={<IMap s={20} />} label="Níveis" onClick={() => shell.open('niveis')} />
      </Toolbar>

      <div className="xp-main">
        {pane && <TaskPane level={l} nodes={snap.nodes} selected={active} onSelect={selectNode} onHint={hint} onRestart={restart} secs={secs} />}
        <div className="xp-work">
          <Split dir="h" initial={0.36}>
            <Editor key={key} nodes={abertas} cmd={cmd} onMsg={setMsg} />
            <Split dir="v" initial={0.6}>
              <div className="xp-viewport"><SceneView onSelect={selectNode} selected={active} /></div>
              {running
                ? <Terminals key={key} nodes={abertas} trancadas={trancadas} tab={tab ?? active} onTab={(t) => { setTab(t); if (t !== 'eventos') setNode(t); }} events={events} />
                : <div className="xp-panel-blank" />}
            </Split>
          </Split>
        </div>
      </div>

      <StatusBar>
        <StatusPane grow>{msg}</StatusPane>
        <StatusPane title="máquina selecionada"><IComputer s={14} /> {sel ? `${sel.name} · ${sel.ip}` : '—'}</StatusPane>
        <StatusPane title="RAM em uso pelas máquinas / teto do jogo">RAM {used} MB / {(snap.memMaxMB / 1024).toFixed(0)} GB</StatusPane>
        <StatusPane title="objetivos">{done}/{l.objetivos.length} objetivos</StatusPane>
        <StatusPane title={l.tempoMax ? `★ em até ${Math.round(l.tempoMax / 60)} min` : ''}><IClock s={14} /> {l.completed ? 'concluída' : mmss}</StatusPane>
        <StatusPane>{online ? 'Engine conectada' : 'Engine desconectada'}</StatusPane>
      </StatusBar>

      {snap.status !== 'running' && (
        <div className="xp-modal">
          <div className="xp-dialog">
            <div className="xp-dialog-bar">{snap.status === 'error' ? 'Não foi possível iniciar a fase' : 'Iniciando a fase'}</div>
            <div className="xp-dialog-body">
              {snap.status === 'error' ? (
                <>
                  <p className="xp-err">{snap.error}</p>
                  <div className="xp-dialog-actions"><button className="xpbtn" onClick={() => shell.open('niveis')}>Voltar aos Níveis</button></div>
                </>
              ) : (
                <>
                  <div className="xp-boot-anim"><IComputer s={32} /><span className="xp-boot-dots"><i /><i /><i /><i /><i /></span><IComputer s={32} /></div>
                  <p>Subindo as máquinas de <b>{l.titulo}</b>…</p>
                  <Progress marquee />
                  <p className="xp-dim">docker · rede sj-net · {l.nos.length} máquina(s)</p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
