import { useEffect, useState } from 'react';
import { api, useWorld, type LevelInfo } from '../world';
import { useShell } from '../desktop/Desktop';

// O que vem depois do Ato 0, como no roteiro da campanha (docs/jogo/design.md).
const ROADMAP = [
  [1, 'Rede', 'IP e rotas · bridge · DNS · iptables · NAT'],
  [2, 'Container na mão', 'namespaces · cgroups · rootfs · runc · containerd'],
  [3, 'Control plane do zero', 'PKI · etcd · apiserver · scheduler · controller-manager'],
  [4, 'Workers', 'kubelet · CNI · kube-proxy · CoreDNS'],
  [5, 'Apps e microsserviços', 'Deployment · Service · probes · carga · HPA'],
  [6, 'Plataforma', 'Git · release · Argo CD · drift e self-heal'],
  [7, 'Observabilidade', 'métricas RED · traces OTel · SLO'],
  [8, 'Operators em Go', 'CRD · reconcile · status · finalizers'],
  [9, 'Incidentes', 'plantão às cegas · postmortem'],
] as const;

export function Levels() {
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const snap = useWorld();
  const shell = useShell();
  const completedKey = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';

  useEffect(() => { api.levels().then(setLevels).catch((e) => setErr(String(e))); }, [completedKey]);

  // Jogar = ir para a Faculdade: a aula vem antes, sem relógio; as máquinas
  // só sobem quando você começa o desafio (lá na última página da aula)
  async function play(id: string) {
    setErr('');
    const l = levels.find((x) => x.id === id);
    if (!l?.manual?.length) {
      setBusy(id);
      try { await api.start(id); shell.open('workspace'); shell.close('niveis'); }
      catch (e) { setErr(String((e as Error).message || e)); }
      finally { setBusy(null); }
      return;
    }
    shell.close('niveis'); shell.open('faculdade', id);
  }

  const atos = [...new Set(levels.map((l) => l.ato))];
  return (
    <div className="levels">
      <div className="lv-hero">
        <div className="lv-logo">SRE <b>JOURNEY</b></div>
        <p>Monte uma plataforma de nuvem do zero, com ferramentas de verdade. Primeiro na mão; depois, do jeito certo.</p>
      </div>
      {err && <div className="lv-err">⚠️ {err}</div>}
      {atos.map((a) => (
        <section key={a} className="lv-ato">
          <h3>Ato {a} · {levels.find((l) => l.ato === a)?.atoTitulo}</h3>
          <div className="lv-grid">
            {levels.filter((l) => l.ato === a).map((l) => (
              <div key={l.id} className={`lv-card${l.unlocked ? '' : ' locked'}${l.current ? ' current' : ''}`}>
                <div className="lv-n">{l.ordem}</div>
                <div className="lv-t">{l.titulo}</div>
                <div className="lv-stars">{'★'.repeat(l.stars)}<span>{'★'.repeat(3 - l.stars)}</span></div>
                <button className="xpbtn" disabled={!l.unlocked || busy !== null} onClick={() => play(l.id)}>
                  {!l.unlocked ? '🔒 trancada' : busy === l.id ? 'subindo…' : l.current ? 'Reiniciar' : l.stars ? 'Jogar de novo' : 'Jogar ▶'}
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="lv-ato">
        <h3>Em breve</h3>
        <div className="lv-road">
          {ROADMAP.map(([n, t, d]) => <div key={n} className="lv-r"><b>Ato {n} · {t}</b><span>{d}</span></div>)}
        </div>
      </section>
    </div>
  );
}
