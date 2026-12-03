import { useState } from 'react';
import { useWorld } from '../world';
import { useShell } from '../desktop/Desktop';
import { Split } from './Split';
import { Editor } from './Editor';
import { Terminals } from './Terminals';
import { SceneView } from './SceneView';

// O lugar onde se trabalha: editor à esquerda; à direita, o mapa 3D em cima
// e os terminais embaixo. Tudo redimensionável.
export function Workspace() {
  const snap = useWorld();
  const shell = useShell();
  const [node, setNode] = useState<string | null>(null);

  if (!snap.level) {
    return (
      <div className="ws-empty">
        <div className="ws-empty-card">
          <div style={{ fontSize: 42 }}>🧊</div>
          <h2>Nenhuma fase em andamento</h2>
          <p>Escolha uma fase na campanha. As máquinas sobem de verdade, como containers na sua máquina.</p>
          <button className="btn" onClick={() => shell.open('niveis')}>Abrir Níveis</button>
        </div>
      </div>
    );
  }
  const key = `${snap.level.id}:${snap.level.startedAt}`;
  const active = node && snap.nodes.some((n) => n.name === node) ? node : snap.nodes[0]?.name ?? null;

  return (
    <div className="ws">
      {snap.status !== 'running' && (
        <div className="ws-boot">
          {snap.status === 'error'
            ? <><div className="boot-err">⚠️ {snap.error}</div><button className="btn" onClick={() => shell.open('niveis')}>Voltar aos níveis</button></>
            : <><div className="spinner" /><div>subindo as máquinas de <b>{snap.level.titulo}</b>…</div><div className="dim">docker · rede {snap.gateway || 'sj-net'} · {snap.level.nos.length} nó(s)</div></>}
        </div>
      )}
      <Split dir="h" initial={0.33}>
        <Editor key={key} nodes={snap.nodes.map((n) => n.name)} />
        <Split dir="v" initial={0.58}>
          <SceneView onSelect={setNode} selected={active} />
          {snap.status === 'running'
            ? <Terminals key={key} nodes={snap.nodes.map((n) => n.name)} active={active} onActive={setNode} />
            : <div className="term-wait" />}
        </Split>
      </Split>
    </div>
  );
}
