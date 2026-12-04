import { useEffect, useState } from 'react';
import { api, useWorld, type LevelInfo } from '../world';
import { useShell } from '../desktop/Desktop';
import { useEco } from '../game/useEco';

// O que vem depois dos atos prontos, como no roteiro da campanha (docs/jogo/design.md §7).
const ROADMAP = [
  [2, 'Instalar o Kubernetes', 'k3s por dentro · etcd backup · scheduler · worker entra · DNS · certificado'],
  [3, 'Apps e microsserviços', 'carga · HPA · rollout · rollback'],
  [4, 'Plataforma', 'Git · release · Argo CD · drift e self-heal'],
  [5, 'Observabilidade', 'métricas RED · traces OTel · SLO'],
  [6, 'Operators em Go', 'CRD · reconcile · status · finalizers'],
  [7, 'Incidentes', 'plantão às cegas · postmortem'],
] as const;
const ICONE_ATO: Record<number, string> = { 0: '🐧', 1: '☸️', 2: '🔧', 3: '📦', 4: '🚀', 5: '📈', 6: '🤖', 7: '🚨' };

/** a primeira frase da missão, para o cartão */
const frase = (s?: string) => (s ?? '').split(/(?<=[.!?])\s/)[0];

const TRAVA: Record<string, string> = {
  tutorial: 'Abre depois do tutorial: primeiro o básico, depois o trabalho.',
  entrevista: 'Abre quando você for contratado: passe na entrevista de Estagiário.',
  anterior: 'Conclua a fase anterior para abrir.',
};

export function Levels() {
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const snap = useWorld();
  const shell = useShell();
  const completedKey = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';

  useEffect(() => { api.levels().then(setLevels).catch((e) => setErr(String(e))); }, [completedKey]);

  // Jogar = ir para a Faculdade (no tutorial) ou o PDI (desafio): a aula vem antes, sem relógio; as máquinas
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

  const eco = useEco();
  const empregado = !!eco && eco.cargo > 0;
  const tutorial = levels.filter((l) => (l.tutorial ?? 0) > 0).sort((a, b) => (a.tutorial ?? 0) - (b.tutorial ?? 0));
  const desafios = levels.filter((l) => !l.tutorial);
  const tutorialFeito = tutorial.every((l) => l.stars > 0);
  const atos = [...new Set(desafios.map((l) => l.ato))];
  const proxima = [...tutorial, ...desafios].find((l) => l.unlocked && !l.stars && !l.current)?.id;
  const ultimoAto = Math.max(-1, ...levels.map((l) => l.ato));

  const cartao = (l: LevelInfo, n: number | string) => {
    const estado = l.current ? 'current' : !l.unlocked ? 'locked' : l.stars ? 'feita' : l.id === proxima ? 'proxima' : 'aberta';
    return (
      <div key={l.id} className={`lv-card ${estado}${l.pedido ? ' desafio' : ''}`}>
        <div className="lv-n">{n}</div>
        {estado === 'feita' && <div className="lv-selo" title="fase concluída">✓</div>}
        {estado === 'proxima' && <div className="lv-tag">próxima</div>}
        {estado === 'current' && <div className="lv-tag jogo">em jogo</div>}
        <div className="lv-t">{l.titulo}</div>
        {l.pedido && l.unlocked
          ? <div className="lv-pedido" title={l.pedido.texto}><b>📨 {l.pedido.de}:</b> “{frase(l.pedido.texto)}”</div>
          : <div className="lv-b" title={l.briefing}>{l.unlocked ? frase(l.briefing) : TRAVA[l.trava ?? 'anterior']}</div>}
        <div className="lv-pe">
          <div className="lv-stars" aria-label={`${l.stars} de 3 estrelas`}>{'★'.repeat(l.stars)}<span>{'★'.repeat(3 - l.stars)}</span></div>
          <button className={`xpbtn${estado === 'proxima' ? ' primary' : ''}`} disabled={!l.unlocked || busy !== null} onClick={() => play(l.id)}>
            {!l.unlocked ? '🔒' : busy === l.id ? 'subindo…' : l.current ? 'Reiniciar' : l.stars ? 'Jogar de novo' : l.pedido ? 'Aceitar ▶' : 'Jogar ▶'}
          </button>
        </div>
      </div>
    );
  };

  const tFeitas = tutorial.filter((l) => l.stars > 0).length;
  const entrevista = empregado ? 'feita' : tutorialFeito ? 'proxima' : 'locked';
  return (
    <div className="levels">
      <div className="lv-hero">
        <div className="lv-logo">SRE <b>JOURNEY</b></div>
        <p>Monte uma plataforma de nuvem do zero, com ferramentas de verdade. Primeiro na mão; depois, do jeito certo.</p>
      </div>
      {err && <div className="lv-err">⚠️ {err}</div>}
      {tutorial.length > 0 && (
        <section className="lv-ato lv-tutorial">
          <h3>
            <span className="lv-ico">🎓</span>
            <span className="lv-h">Tutorial · do terminal ao cluster</span>
            <span className="lv-prog"><b>{tFeitas}/{tutorial.length}</b> fases · termina na entrevista</span>
          </h3>
          <div className="lv-barra"><i style={{ width: `${((tFeitas + (empregado ? 1 : 0)) / (tutorial.length + 1)) * 100}%` }} /></div>
          <div className="lv-grid">
            {tutorial.map((l) => cartao(l, l.tutorial ?? ''))}
            <div className={`lv-card lv-entrevista ${entrevista}`}>
              <div className="lv-n">🎤</div>
              {entrevista === 'feita' && <div className="lv-selo" title="contratado">✓</div>}
              {entrevista === 'proxima' && <div className="lv-tag">agora</div>}
              <div className="lv-t">Entrevista de Estagiário</div>
              <div className="lv-b">{empregado ? `Contratado. Hoje: ${eco?.cargoAtual?.nome ?? 'Estagiário'}.` : tutorialFeito ? 'O Marcão te indicou. Passou, o trabalho começa a chegar como desafio.' : 'Termine o tutorial e o Marcão te indica para a vaga.'}</div>
              <div className="lv-pe">
                <span className="lv-dim">{empregado ? 'desafios liberados' : 'perguntas do que você jogou'}</span>
                <button className={`xpbtn${entrevista === 'proxima' ? ' primary' : ''}`} disabled={entrevista !== 'proxima'} onClick={() => { shell.close('niveis'); shell.open('grana'); }}>
                  {entrevista === 'locked' ? '🔒' : empregado ? '✓' : 'Ir pra entrevista ▶'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
      {atos.map((a) => {
        const fs = desafios.filter((l) => l.ato === a);
        const feitas = fs.filter((l) => l.stars > 0).length, estrelas = fs.reduce((t, l) => t + l.stars, 0);
        return (
          <section key={a} className={`lv-ato${empregado || tutorial.length === 0 ? '' : ' lv-esperando'}`}>
            <h3>
              <span className="lv-ico">{ICONE_ATO[a] ?? '◆'}</span>
              <span className="lv-h">{tutorial.length ? 'Desafios · ' : ''}Ato {a} · {fs[0]?.atoTitulo}</span>
              <span className="lv-prog"><b>{feitas}/{fs.length}</b> fases · <b>{estrelas}/{fs.length * 3}</b>★</span>
            </h3>
            <div className="lv-barra"><i style={{ width: `${(feitas / Math.max(1, fs.length)) * 100}%` }} /></div>
            <div className="lv-grid">{fs.map((l, k) => cartao(l, k + 1))}</div>
          </section>
        );
      })}
      <section className="lv-ato">
        <h3>Em breve</h3>
        <div className="lv-road">
          {ROADMAP.filter(([n]) => n > ultimoAto).map(([n, t, d]) => <div key={n} className="lv-r"><b>{ICONE_ATO[n]} Ato {n} · {t}</b><span>{d}</span></div>)}
        </div>
      </section>
    </div>
  );
}
