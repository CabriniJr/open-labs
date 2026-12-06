import { useEffect, useState } from 'react';
import { api, useWorld, type LevelInfo, type ProjetoInfo } from '../world';
import { useShell } from '../desktop/Desktop';
import { useEco } from '../game/useEco';

// O ícone e o nome de cada área de projeto.
const AREA: Record<string, [string, string]> = {
  operacao: ['🧯', 'operação'], plataforma: ['☸️', 'plataforma'], release: ['🚀', 'engenharia de release'], automacao: ['⚙️', 'automação'],
  seguranca: ['🔐', 'segurança'], devex: ['🛠️', 'DevEx'], observabilidade: ['📈', 'observabilidade'], sre: ['🤖', 'SRE'],
};

/** a primeira frase da missão, para o cartão */
const frase = (s?: string) => (s ?? '').split(/(?<=[.!?])\s/)[0];

const TRAVA: Record<string, string> = {
  tutorial: 'Abre depois do tutorial: primeiro o básico, depois o trabalho.',
  cargo: 'Projeto de um cargo acima: chega com a promoção.',
  entrevista: 'Abre quando você for contratado: passe na entrevista de Estagiário.',
  anterior: 'Conclua a fase anterior para abrir.',
  empresa: 'É um projeto de outra empresa: chega quando você trabalhar lá.',
};

export function Levels() {
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const snap = useWorld();
  const shell = useShell();
  const completedKey = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';

  const [projetos, setProjetos] = useState<ProjetoInfo[]>([]);
  const cargoKey = (snap.eco as { cargo?: number } | undefined)?.cargo ?? 0;
  useEffect(() => { api.levels().then(setLevels).catch((e) => setErr(String(e))); }, [completedKey, cargoKey]);
  useEffect(() => { api.projetos().then(setProjetos).catch(() => {}); }, [cargoKey]);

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
  const desafios = levels.filter((l) => !l.tutorial && !l.certificacao); // certificação mora no app 🎓
  const tutorialFeito = tutorial.every((l) => l.stars > 0);
  const proxima = [...tutorial, ...desafios].find((l) => l.unlocked && !l.stars && !l.current)?.id;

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
        {(l.produz || l.usa?.length) && (
          <div className="lv-kit">
            {l.produz && <span title={l.produz.descricao}>🧰 deixa: {l.produz.titulo}</span>}
            {l.usa?.map((id) => <span key={id} className="usa" title="sobe a peça do seu kit, se você tem">🧩 usa o seu: {levels.find((x) => x.produz?.id === id)?.produz?.titulo ?? id}</span>)}
          </div>
        )}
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
      {projetos.length > 0 && <h2 className="lv-projs-tit">Projetos <small>a linha continua em cases reais; cada cargo abre os seus</small></h2>}
      {projetos.map((pj) => {
        const fs = desafios.filter((l) => l.projeto === pj.id);
        const feitas = fs.filter((l) => l.stars > 0).length, estrelas = fs.reduce((t, l) => t + l.stars, 0);
        const [ico, area] = AREA[pj.area] ?? ['◆', pj.area];
        const espera = !empregado && tutorial.length > 0 ? (pj.nivelIdx > 1 ? 'cargo' : 'entrevista') : !pj.aberto ? 'cargo' : '';
        return (
          <section key={pj.id} className={`lv-ato lv-proj a-${pj.area}${espera ? ' lv-esperando' : ''}${fs.length ? '' : ' lv-embreve'}`}>
            <h3>
              <span className="lv-ico">{ico}</span>
              <span className="lv-h">{pj.titulo}</span>
              <span className="lv-area">{area} · {pj.nivel}{espera === 'cargo' ? ' 🔒' : ''}</span>
              {fs.length > 0 && <span className="lv-prog"><b>{feitas}/{fs.length}</b> fases · <b>{estrelas}/{fs.length * 3}</b>★</span>}
            </h3>
            <p className="lv-case">{pj.case}</p>
            {(pj.ferramentas?.length || pj.pecas?.length || pj.usa?.length) ? (
              <div className="lv-pj-chips">
                {pj.ferramentas?.map((x) => <span key={x} className="f" title="open source, roda local">🔧 {x}</span>)}
                {pj.usa?.map((x) => <span key={x} className="u" title="reusa uma peça do seu kit">🧩 {x}</span>)}
                {pj.pecas?.map((x) => <span key={x} className="p" title="vai para o seu kit">🧰 {x}</span>)}
              </div>
            ) : null}
            {fs.length > 0 && <div className="lv-barra"><i style={{ width: `${(feitas / Math.max(1, fs.length)) * 100}%` }} /></div>}
            {fs.length > 0
              ? <div className="lv-grid">{fs.map((l, k) => cartao(l, k + 1))}</div>
              : <ol className="lv-plano">{pj.emBreve?.map((x) => <li key={x}>{x}</li>)}<li className="lv-plano-pe">em produção: as fases chegam numa atualização</li></ol>}
          </section>
        );
      })}
      {desafios.filter((l) => !l.projeto).length > 0 && (
        <section className="lv-ato">
          <h3><span className="lv-ico">◆</span><span className="lv-h">Outros desafios</span></h3>
          <div className="lv-grid">{desafios.filter((l) => !l.projeto).map((l, k) => cartao(l, k + 1))}</div>
        </section>
      )}
    </div>
  );
}
