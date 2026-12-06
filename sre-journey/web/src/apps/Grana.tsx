// Carreira & Grana: o saldo, o cargo, o ciclo de avaliação, os dois jeitos
// de subir (PDI com o Marcão ou entrevista fora), a trilha e o extrato.
// Quem calcula é a engine; aqui é o internet banking do jogo.
import { useState } from 'react';
import { brl, diasAteQuebrar, ecoApi, fmtHoras, horasRestantes, quando, type Eco, type Entrevista, type Resultado } from '../game/eco';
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
      {fim ? <section className="eco-carreira"><ResultadoBox r={fim.r} tipo={fim.en.tipo} perguntas={fim.en.perguntas} respostas={fim.resp} onOk={() => setFim(null)} /></section>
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
        <span className={e.correndo ? 'eco-corre' : 'eco-parado'} title={`1 dia = ${e.horasDia} h de trabalho. Cada comando nas máquinas gasta horas (build e apply 1h, testar 15 min, olhar 5 min). Parado com a fase aberta, o relógio anda devagar (1 h a cada ${e.segundosPorHora} s).`}>
          ⏱ restam {fmtHoras(horasRestantes(e.dia))} hoje {e.correndo ? '' : '· parado'}
        </span>
        <span title={e.contasMes ? 'aluguel, internet e celular, todo dia 30' : 'morando com a família: quase sem custo, por enquanto'}>custo de vida {brl(e.custoDeVida)}/dia{e.contasMes ? ` · contas ${brl(e.contasMes)}/mês` : ' · mora com a família'}</span>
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
  const empregado = e.cargo > 0;
  const tenta = (f: () => Promise<unknown>) => { setErro(''); f().catch((x) => setErro(String(x.message ?? x))); };
  const motivoFora = !p ? 'Topo da carreira. Por enquanto.'
    : e.estrelas < p.estrelas ? `Precisa de ${p.estrelas}★ para tentar (você tem ${e.estrelas}). Faça fases.`
      : e.esperaAte && e.esperaAte > e.dia ? `O RH disse "a gente te liga". Pode tentar de novo no dia ${Math.floor(e.esperaAte) + 1}.` : '';
  return (
    <section className="eco-carreira">
      <div className="eco-cargo">
        <div><small>cargo</small><b>{e.cargoAtual.nome}</b>{e.empresa && <small className="eco-empresa">na {e.empresa}</small>}</div>
        <div><small>salário</small><b>{e.cargoAtual.salario ? `${brl(e.cargoAtual.salario)}/mês` : 'nenhum'}</b></div>
        <div><small>estrelas</small><b>{e.estrelas}★</b></div>
        {empregado && <div title="Duas advertências e é rua"><small>advertências</small><b className={e.advertencias ? 'neg' : ''}>{e.advertencias ? '⚠'.repeat(e.advertencias) + ` ${e.advertencias}/2` : 'nenhuma'}</b></div>}
      </div>
      {empregado && <CicloBox e={e} />}
      {e.precisaTrilha ? <Trilhas e={e} onErro={setErro} /> : p && (
        <div className="eco-proximo">
          <div>Próximo degrau: <b>{p.nome}</b> · {brl(p.salario)}/mês{p.trilha && <small> · trilha {p.trilha === 'gestao' ? 'gestão' : 'especialista'}</small>}</div>
          {empregado ? (
            <div className="eco-caminhos">
              <div className="eco-caminho">
                <button className="xpbtn" disabled={!e.pdi} title={e.porquePDI} onClick={() => tenta(() => ecoApi.entrevista('pdi'))}>📋 PDI com o Marcão</button>
                <p>Seguro: 3 perguntas, passa com 2, sem faltar. Mas só com nota ≥ 70 no último ciclo, uma vez por ciclo.</p>
                {e.porquePDI && <span className="eco-motivo">{e.porquePDI}</span>}
              </div>
              <div className="eco-caminho arriscado">
                <button className="xpbtn" disabled={!e.elegivel} title={motivoFora} onClick={() => tenta(() => ecoApi.entrevista('externa'))}>💼 Entrevista em outro lugar</button>
                <p>Paga 10% a mais e não depende do Marcão. 5 perguntas, passa com 4, custa um dia. <b>Se reprovar, 40% de chance dele ver seu "open to work"</b>, e aí é demissão.</p>
                {motivoFora && <span className="eco-motivo">{motivoFora}</span>}
              </div>
            </div>
          ) : (
            <>
              <p>{e.partidas || e.avaliacao ? 'Sem emprego. ' : ''}A entrevista tem 5 perguntas do que você já aprendeu nas fases. Passa com 4. Custa um dia (você falta no bico pra ir).</p>
              <button className="xpbtn" disabled={!e.elegivel} title={motivoFora} onClick={() => tenta(() => ecoApi.entrevista('externa'))}>💼 Procurar emprego</button>
              {motivoFora && <span className="eco-motivo">{motivoFora}</span>}
            </>
          )}
        </div>
      )}
      {erro && <div className="eco-erro">{erro}</div>}
      {(e.produtos?.length ?? 0) > 0 && <button className="xpbtn eco-nuvem-btn" onClick={() => shell.open('nuvem')}>☁ Abrir a Nuvenzinha ({e.produtos!.length} em prod)</button>}
    </section>
  );
}

/** o ciclo de avaliação: a nota que o Marcão daria hoje, e por quê */
function CicloBox({ e }: { e: Eco }) {
  const pv = e.previa;
  const proxima = (Math.floor(e.dia / 30) + 1) * 30;
  const curto = proxima - e.ciclo.inicio < 10;
  const tom = !pv ? '' : pv.nota >= 80 ? 'bom' : pv.nota >= 50 ? 'ok' : 'ruim';
  return (
    <div className="eco-ciclo">
      <div className="eco-ciclo-cab">
        <b>Ciclo de avaliação</b>
        <span>avaliação no dia {curto ? proxima + 31 : proxima + 1}</span>
      </div>
      {pv && (
        <>
          <div className={`eco-nota ${tom}`} title="≥ 80 destaque (tira advertência) · 50–79 ok · < 50 advertência">
            <i style={{ width: `${pv.nota}%` }} /><span>se fosse hoje: <b>{pv.nota}</b></span>
          </div>
          {(pv.motivos?.length ?? 0) > 0 && <ul className="eco-motivos">{pv.motivos!.map((m, k) => <li key={k}>{m}</li>)}</ul>}
        </>
      )}
      {e.avaliacao && <p className="eco-ultima">Última (dia {e.avaliacao.dia + 1}): nota {e.avaliacao.nota}. {e.avaliacao.resultado}</p>}
    </div>
  );
}

/** Sênior: a bifurcação */
function Trilhas({ e, onErro }: { e: Eco; onErro: (s: string) => void }) {
  const de = (t: string) => e.cargos.filter((c) => c.trilha === t);
  const card = (t: 'especialista' | 'gestao', titulo: string, texto: string) => (
    <button className={`eco-trilha ${t}`} onClick={() => ecoApi.trilha(t).catch((x) => onErro(String(x.message ?? x)))}>
      <b>{titulo}</b>
      <small>{de(t).map((c) => `${c.nome} (${c.estrelas}★, ${brl(c.salario)})`).join(' → ')}</small>
      <p>{texto}</p>
    </button>
  );
  return (
    <div className="eco-trilhas">
      <div>Você chegou a <b>Sênior</b>. Daqui, a carreira bifurca e não tem volta:</div>
      {card('gestao', '👥 Gestão', 'Foco total em prod: você ganha um time de bots plantonistas para escalar nos produtos, e eles resolvem os incidentes que o alerta pegar. Sua nota é a do time.')}
      {card('especialista', '🧠 Especialista', '"Fodasse custo": a empresa paga a fatura da Nuvenzinha. O plantão segura os incidentes pequenos; você só entra nos grandes, e nas arquiteturas difíceis.')}
    </div>
  );
}

function Quiz({ en, onFim }: { en: Entrevista; onFim: (r: Resultado, resp: number[]) => void }) {
  const [resp, setResp] = useState<number[]>(() => en.perguntas.map(() => -1));
  const [i, setI] = useState(0);
  const q = en.perguntas[i];
  return (
    <section className="eco-quiz">
      <div className="eco-quiz-cab">
        <b>{en.tipo === 'pdi' ? '📋 PDI com o Marcão' : `💼 Entrevista na ${en.empresa}`}</b>
        <span>com {en.recrutador}</span>
      </div>
      {en.risco && <div className="eco-risco">⚠ Você está empregado(a). Reprovar aqui pode custar o emprego.</div>}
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

function ResultadoBox({ r, tipo, perguntas, respostas, onOk }: { r: Resultado; tipo: Entrevista['tipo']; perguntas?: Entrevista['perguntas']; respostas?: number[]; onOk: () => void }) {
  const cab = r.demitido ? '📦 Reprovou, e o Marcão viu' : !r.passou ? '📭 Não foi dessa vez' : tipo === 'pdi' ? '🎉 Promovido!' : '🎉 Contratado!';
  return (
    <div className={`eco-res ${r.passou ? 'ok' : 'nao'}`}>
      <div className="eco-res-cab">{cab} · {r.acertos}/{r.total}</div>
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
