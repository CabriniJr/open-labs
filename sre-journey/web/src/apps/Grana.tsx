// Carreira & Grana: o saldo, o cargo, a entrevista para o próximo e o
// extrato. Quem calcula é a engine; aqui é o internet banking do jogo.
import { useState } from 'react';
import { brl, diasAteQuebrar, ecoApi, quando, type Eco, type Entrevista, type Resultado } from '../game/eco';
import { useEco } from '../game/useEco';
import { useShell } from '../desktop/Desktop';

export function Grana() {
  const e = useEco();
  // o resultado mora aqui: a engine encerra a entrevista ao responder, e o
  // quiz some; o gabarito precisa continuar na tela
  const [fim, setFim] = useState<{ r: Resultado; en: Entrevista; resp: number[] } | null>(null);
  if (!e) return <div className="eco-vazio">conectando no Banco Bão…</div>;
  return (
    <div className="eco">
      <Saldo e={e} />
      {fim ? <section className="eco-carreira"><ResultadoBox r={fim.r} perguntas={fim.en.perguntas} respostas={fim.resp} onOk={() => setFim(null)} /></section>
        : e.entrevista ? <Quiz key={e.entrevista.empresa + e.dia} en={e.entrevista} onFim={(r, resp) => setFim({ r, en: e.entrevista!, resp })} /> : <Carreira e={e} />}
      <Extrato e={e} />
    </div>
  );
}

function Saldo({ e }: { e: Eco }) {
  const quebra = diasAteQuebrar(e);
  // a barra vai do limite do cheque especial até 3× o limite em positivo
  const frac = Math.max(0, Math.min(1, (e.caixa - e.limite) / (-e.limite * 4)));
  return (
    <section className={`eco-saldo${e.caixa < 0 ? ' neg' : ''}`}>
      <div className="eco-banco">🏦 Banco Bão · conta corrente</div>
      <div className="eco-valor">{brl(e.caixa)}</div>
      <div className="eco-limite"><i style={{ width: `${frac * 100}%` }} /><span style={{ left: `${(1 / 4) * 100}%` }} title="zero" /></div>
      <div className="eco-linha">
        <span>{quando(e.dia)}</span>
        <span className={e.correndo ? 'eco-corre' : 'eco-parado'} title={`1 dia = ${e.segundosPorDia} s · o tempo só anda com uma fase aberta ou máquinas ligadas em prod`}>
          {e.correndo ? '▶ o tempo está correndo' : '⏸ tempo parado'}
        </span>
        <span>custo de vida {brl(e.custoDeVida)}/dia</span>
      </div>
      {quebra !== null && quebra < 25 && (
        <div className="eco-alerta">⚠ No ritmo de agora, o cheque especial ({brl(e.limite)}) estoura em {Math.ceil(quebra)} dia{Math.ceil(quebra) === 1 ? '' : 's'}. Entregue uma fase ou arrume um emprego.</div>
      )}
    </section>
  );
}

function Carreira({ e }: { e: Eco }) {
  const [erro, setErro] = useState('');
  const shell = useShell();
  const p = e.proximo;
  const motivo = !p ? 'Topo da carreira. Por enquanto.'
    : e.estrelas < p.estrelas ? `Precisa de ${p.estrelas}★ para tentar (você tem ${e.estrelas}). Faça fases.`
      : e.esperaAte && e.esperaAte > e.dia ? `O RH disse "a gente te liga". Pode tentar de novo no dia ${Math.floor(e.esperaAte) + 1}.` : '';
  return (
    <section className="eco-carreira">
      <div className="eco-cargo">
        <div><small>cargo</small><b>{e.cargoAtual.nome}</b></div>
        <div><small>salário</small><b>{e.cargoAtual.salario ? `${brl(e.cargoAtual.salario)}/mês` : 'nenhum'}</b></div>
        <div><small>estrelas</small><b>{e.estrelas}★</b></div>
      </div>
      {p && (
        <div className="eco-proximo">
          <div>Próximo degrau: <b>{p.nome}</b> · {brl(p.salario)}/mês</div>
          <p>A entrevista tem 5 perguntas do que você já aprendeu nas fases. Passa com 4. Custa um dia (você falta no bico pra ir).</p>
          <button className="xpbtn" disabled={!e.elegivel} title={motivo} onClick={() => { setErro(''); ecoApi.entrevista().catch((x) => setErro(String(x.message ?? x))); }}>💼 Marcar entrevista</button>
          {motivo && <span className="eco-motivo">{motivo}</span>}
          {erro && <div className="eco-erro">{erro}</div>}
        </div>
      )}
      {(e.produtos?.length ?? 0) > 0 && <button className="xpbtn eco-nuvem-btn" onClick={() => shell.open('nuvem')}>☁ Abrir a Nuvenzinha ({e.produtos!.length} em prod)</button>}
    </section>
  );
}

function Quiz({ en, onFim }: { en: Entrevista; onFim: (r: Resultado, resp: number[]) => void }) {
  const [resp, setResp] = useState<number[]>(() => en.perguntas.map(() => -1));
  const [i, setI] = useState(0);
  const q = en.perguntas[i];
  return (
    <section className="eco-quiz">
      <div className="eco-quiz-cab">
        <b>💼 Entrevista na {en.empresa}</b>
        <span>com {en.recrutador}</span>
      </div>
      <div className="eco-quiz-prog">{en.perguntas.map((_, k) => <i key={k} className={k === i ? 'on' : resp[k] >= 0 ? 'ok' : ''} />)}</div>
      <p className="eco-q"><b>{i + 1}.</b> <Md t={q.texto} /></p>
      <div className="eco-opcoes">
        {q.opcoes.map((o, k) => (
          <label key={k} className={resp[i] === k ? 'on' : ''}>
            <input type="radio" name={`q${i}`} checked={resp[i] === k} onChange={() => setResp((r) => r.map((x, j) => (j === i ? k : x)))} />
            <Md t={o} />
          </label>
        ))}
      </div>
      <div className="eco-quiz-pe">
        <button className="xpbtn" disabled={i === 0} onClick={() => setI(i - 1)}>‹ Voltar</button>
        {i < en.perguntas.length - 1
          ? <button className="xpbtn" disabled={resp[i] < 0} onClick={() => setI(i + 1)}>Próxima ›</button>
          : <button className="xpbtn" disabled={resp.some((x) => x < 0)} onClick={() => ecoApi.responder(resp).then((r) => onFim(r, resp))}>Entregar respostas</button>}
      </div>
    </section>
  );
}

function ResultadoBox({ r, perguntas, respostas, onOk }: { r: Resultado; perguntas?: Entrevista['perguntas']; respostas?: number[]; onOk: () => void }) {
  return (
    <div className={`eco-res ${r.passou ? 'ok' : 'nao'}`}>
      <div className="eco-res-cab">{r.passou ? '🎉 Contratado!' : '📭 Não foi dessa vez'} · {r.acertos}/{r.total}</div>
      <p>{r.fala}</p>
      {perguntas && (
        <ol>
          {perguntas.map((q, k) => (
            <li key={k} className={respostas?.[k] === r.certas[k] ? 'certa' : 'errada'}>
              <Md t={q.texto} /><br /><small>{respostas?.[k] === r.certas[k] ? '✔' : `✘ era: ${q.opcoes[r.certas[k]].replace(/`/g, '')}`} · <Md t={r.feedbacks[k]} /></small>
            </li>
          ))}
        </ol>
      )}
      <button className="xpbtn" onClick={onOk}>OK</button>
    </div>
  );
}

function Extrato({ e }: { e: Eco }) {
  const ls = [...(e.extrato ?? [])].reverse().slice(0, 30);
  return (
    <section className="eco-extrato">
      <div className="eco-sub">Extrato</div>
      <table>
        <tbody>
          {ls.map((l, k) => (
            <tr key={k}><td>dia {l.dia}</td><td>{l.texto}</td><td className={l.valor < 0 ? 'neg' : l.valor > 0 ? 'pos' : ''}>{l.valor ? brl(l.valor, true) : '—'}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** `código` vira <code> */
export function Md({ t }: { t: string }) {
  return <>{t.split(/(`[^`]+`)/).map((p, i) => (p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p))}</>;
}

/** o bad ending, por cima de tudo */
export function GameOver() {
  const e = useEco();
  if (!e?.fim) return null;
  return (
    <div className="eco-fim" role="alertdialog" aria-label={e.fim.titulo}>
      <div className="eco-fim-caixa">
        <div className="eco-fim-carro">🚗💨</div>
        <h1>{e.fim.titulo}</h1>
        <p>{e.fim.texto}</p>
        <dl>
          <dt>durou</dt><dd>{e.fim.dia} dias</dd>
          <dt>cargo</dt><dd>{e.cargoAtual.nome}</dd>
          <dt>saldo final</dt><dd>{brl(e.caixa)}</dd>
          <dt>tentativas</dt><dd>{e.partidas + 1}</dd>
        </dl>
        <p className="eco-fim-moral">Moral da história: prazo é dinheiro, máquina parada é dinheiro, e cheque especial é o boss final.</p>
        <button className="xpbtn" autoFocus onClick={() => ecoApi.recomecar()}>Recomeçar do zero (as estrelas ficam: o que você aprendeu ninguém tira)</button>
      </div>
    </div>
  );
}
