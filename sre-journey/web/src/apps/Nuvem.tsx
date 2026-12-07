// O console da Nuvenzinha: o que você entregou rodando em "prod". Não é
// container de verdade: é o negócio. Demanda que cresce com a reputação,
// pico à noite, eventos (influencer, Black Friday), spot que some, fatura
// diária. A graça é atender o pico sem pagar máquina parada: FinOps.
// E prod quebra: incidentes aleatórios que só se veem com observabilidade
// ligada (senão, quando o cliente reclama), e um SLO por ciclo que pesa na
// avaliação do Marcão.
import { useEffect, useRef, useState } from 'react';
import { auraDe, deltaParaMostrar, falaDaAura, nivelDaAura } from '../game/aura';
import { ACOES, botsEmUso, brl, dicaDe, disponibilidade, ecoApi, lucroDia, pct, quando, type Eco, type Produto } from '../game/eco';
import { useEco } from '../game/useEco';
import { buddy } from '../buddy/store';
import { licaoDoSintoma } from '../buddy/tycoon';

export function Nuvem() {
  const e = useEco();
  if (!e) return <div className="eco-vazio">conectando na Nuvenzinha…</div>;
  const ps = e.produtos ?? [];
  const fatura = ps.reduce((a, p) => a + p.custoDia, 0), receita = ps.reduce((a, p) => a + p.receitaDia, 0);
  return (
    <div className="nv">
      <header className="nv-cab">
        <div className="nv-marca">☁ Nuvenzinha <small>console · região sa-leste-do-bairro-1</small></div>
        <div className="nv-totais">
          <span>receita <b className="pos">{brl(receita)}/dia</b></span>
          <span>fatura <b className="neg">{brl(fatura)}/dia</b>{e.trilha === 'especialista' && e.cargo > 0 && <small className="nv-paga"> (a empresa paga)</small>}</span>
          {e.bots > 0 && <span title="bots plantonistas do seu time">🤖 {botsEmUso(e)}/{e.bots} escalados</span>}
          <span>{quando(e.dia)}</span>
        </div>
      </header>
      {!ps.length && (
        <div className="nv-vazio">
          <div className="nv-vazio-ico">🌥️</div>
          <p><b>Nada em prod ainda.</b></p>
          <p>Algumas entregas viram produto: termine <i>O primeiro serviço</i> e a página da cooperativa aparece aqui, esperando máquina para rodar.</p>
        </div>
      )}
      {ps.map((p) => <ProdutoCard key={p.id} p={p} e={e} />)}
      <RecriarProd />
    </div>
  );
}

/** O cluster de prod de verdade (as fases do Ato 3) fica entre as fases; quando
 *  o estado quebra de vez, isto apaga tudo e a próxima fase sobe do zero. */
function RecriarProd() {
  const [passo, setPasso] = useState<'nada' | 'confirmar' | 'apagando' | 'feito'>('nada');
  const [erro, setErro] = useState('');
  const recriar = async () => {
    setPasso('apagando'); setErro('');
    const r = await fetch('/api/prod/recriar', { method: 'POST' }).catch(() => null);
    if (r?.ok) setPasso('feito');
    else { setErro(r ? (await r.text()).trim() : 'o engine não respondeu'); setPasso('nada'); }
  };
  return (
    <section className="nv-recriar">
      <b>🧯 Cluster de prod (Ato 3)</b>
      <p>O prod do plantão fica de pé entre as fases: o que você commitou continua lá. Se ele quebrar de vez, dá para recriar do zero.</p>
      {passo === 'nada' && <button className="xpbtn" onClick={() => setPasso('confirmar')}>Recriar o prod…</button>}
      {passo === 'confirmar' && (
        <div className="nv-recriar-conf">
          <span>Apaga o cluster, o Gitea com os seus commits e o histórico do Argo. A próxima fase sobe tudo de novo (uns 2 minutos).</span>
          <button className="xpbtn" onClick={recriar}>Apagar e recriar</button>
          <button className="xpbtn" onClick={() => setPasso('nada')}>Cancelar</button>
        </div>
      )}
      {passo === 'apagando' && <span>apagando…</span>}
      {passo === 'feito' && <span>Prod apagado. A próxima fase do Ato 3 sobe um novo.</span>}
      {erro && <div className="nv-recriar-erro">{erro}</div>}
    </section>
  );
}

/** A Aura do produto: a barra, o número e o "+30 aura" que sobe flutuando. */
function Aura({ p }: { p: Produto }) {
  const aura = auraDe(p.rep);
  const base = useRef(aura);
  const [boias, setBoias] = useState<{ id: number; d: number }[]>([]);
  useEffect(() => {
    const d = deltaParaMostrar(aura - base.current);
    if (d === null) return;
    base.current = aura;
    const id = Date.now();
    setBoias((b) => [...b.slice(-2), { id, d }]);
    setTimeout(() => setBoias((b) => b.filter((x) => x.id !== id)), 2200);
    const fala = falaDaAura(d, p.nome);
    if (fala) buddy.say([{ text: fala, mood: d < 0 ? 'facepalm' : 'thumbs' }], { ifIdle: d > 0 });
  }, [aura, p.nome]);
  // na primeira vez que a Aura aparece, o Marcão explica o meme (e a métrica)
  useEffect(() => {
    if (localStorage.getItem('sj-aura-explicou')) return;
    localStorage.setItem('sj-aura-explicou', '1');
    buddy.say([
      { text: `Tá vendo esse **✨ ${aura}** do lado de ${p.nome}? É a **aura** do produto. Sim, o meme.`, mood: 'smug' },
      { text: 'Fica no ar, responde rápido: a aura sobe devagar. Cai, perde pedido: desce de elevador. E aura baixa é cliente indo embora, a demanda encolhe.', mood: 'point' },
    ], { ifIdle: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const n = nivelDaAura(aura);
  return (
    <span className={`nv-aura t-${n.tom}`} title={n.nome}>
      <span className="nv-rep"><i style={{ width: `${aura / 10}%` }} /></span>
      <b>✨ {aura}</b>
      {boias.map((b) => <em key={b.id} className={b.d > 0 ? 'sobe' : 'desce'}>{b.d > 0 ? '+' : ''}{b.d} aura</em>)}
    </span>
  );
}

function ProdutoCard({ p, e }: { p: Produto; e: Eco }) {
  const [erro, setErro] = useState('');
  const dica = dicaDe(p, e.catalogo);
  const lucro = lucroDia(p);
  const reservado = !!p.reservaAte && p.reservaAte > e.dia;
  const acao = (f: () => Promise<unknown>) => { setErro(''); f().catch((x) => setErro(String(x.message ?? x))); };
  return (
    <section className={`nv-prod${p.erro > 0.02 ? ' caindo' : ''}${p.incidente?.detectado ? ' fogo' : ''}`}>
      <div className="nv-prod-cab">
        <b>{p.nome}</b>
        <span className="nv-desde">em prod desde o dia {Math.floor(p.desde) + 1}</span>
        <span className={`nv-lucro ${lucro >= 0 ? 'pos' : 'neg'}`}>{lucro >= 0 ? '+' : ''}{brl(lucro)}/dia</span>
      </div>
      {p.incidente?.detectado && <IncidenteBox p={p} e={e} acao={acao} />}
      {p.evento && <div className="nv-evento">📈 {p.evento}: ×{p.eventoX?.toFixed(1)} de tráfego até {quando(p.eventoAte ?? 0)}</div>}
      <div className="nv-corpo">
        {p.obs ? <Grafico p={p} /> : <div className="nv-graf nv-cego" title="Sem observabilidade não tem métrica: você vê a fatura e a receita, mais nada">🙈 sem observabilidade<small>você não vê demanda, erro nem latência: só a fatura</small></div>}
        <dl className="nv-kpis">
          <dt>demanda agora</dt><dd>{p.obs ? `${p.demandaAgora.toFixed(1)} req/s` : '?'}</dd>
          <dt>capacidade</dt><dd>{p.capacidade} req/s</dd>
          <dt>pedidos perdidos</dt><dd className={p.obs && p.erro > 0.02 ? 'neg' : ''}>{p.obs ? `${(p.erro * 100).toFixed(1)}%` : '?'}</dd>
          <dt>utilização</dt><dd className={p.obs && p.utilizacao < 0.3 ? 'aviso' : ''}>{p.obs ? `${Math.round(p.utilizacao * 100)}%` : '?'}</dd>
          <dt>receita</dt><dd className="pos">{brl(p.receitaDia)}/dia</dd>
          <dt>fatura</dt><dd className="neg">{brl(p.custoDia)}/dia</dd>
          <dt title="a reputação do produto: estabilidade sobe devagar, erro derruba rápido">aura</dt><dd><Aura p={p} /></dd>
        </dl>
      </div>
      <SLOBar p={p} />
      <div className={`nv-dica ${dica.tom}`}>💡 {p.obs ? dica.texto : 'Sem observabilidade, isto é chute: liga a stack para ver demanda e erro, e para o alerta chegar antes do cliente reclamar.'}</div>
      <div className="nv-ops">
        <label className={e.obsLiberada ? '' : 'trancado'} title={e.obsLiberada ? `Métricas, logs e alertas: ${brl(e.obsPreco)}/dia` : 'Você ainda não aprendeu: termine "Sua primeira stack" para saber montar observabilidade em prod'}>
          <input type="checkbox" checked={p.obs} disabled={!e.obsLiberada} onChange={(x) => acao(() => ecoApi.obs(p.id, x.target.checked))} />
          📡 Observabilidade {e.obsLiberada ? <small>{brl(e.obsPreco)}/dia</small> : <small>🔒 aprenda numa fase</small>}
        </label>
        {e.bots > 0 && (
          <label title="Um bot do seu time fica de plantão: resolve o que o alerta pegar (precisa de observabilidade)">
            <input type="checkbox" checked={!!p.plantonista} disabled={!p.plantonista && botsEmUso(e) >= e.bots} onChange={(x) => acao(() => ecoApi.plantonista(p.id, x.target.checked))} />
            🤖 Bot plantonista
          </label>
        )}
      </div>
      <table className="nv-maqs">
        <thead><tr><th>máquina</th><th>req/s</th><th>R$/dia</th><th>ligadas</th></tr></thead>
        <tbody>
          {e.catalogo.map((t) => {
            const n = p.maquinas[t.id] ?? 0, r = reservado ? p.reserva?.[t.id] ?? 0 : 0;
            return (
              <tr key={t.id} className={n ? 'on' : ''}>
                <td><b>{t.nome}</b><small>{t.desc}</small></td>
                <td>{t.cap}</td>
                <td>{brl(t.precoDia, true)}{r ? <small className="nv-res">{r} reservada{r > 1 ? 's' : ''} −35%</small> : null}</td>
                <td className="nv-qtd">
                  <button className="xpbtn" disabled={n === 0} onClick={() => acao(() => ecoApi.maquinas(p.id, t.id, -1))} aria-label={`desligar uma ${t.nome}`}>−</button>
                  <span>{n}</span>
                  <button className="xpbtn" onClick={() => acao(() => ecoApi.maquinas(p.id, t.id, 1))} aria-label={`ligar uma ${t.nome}`}>+</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="nv-pe">
        {reservado
          ? <span>🔒 Reserva até o dia {Math.floor(p.reservaAte!) + 1}: as reservadas custam 35% menos, ligadas ou não.</span>
          : <button className="xpbtn" onClick={() => acao(() => ecoApi.reservar(p.id))} title="Compromisso de 30 dias com as máquinas ligadas agora (spot não entra)">🔒 Reservar 30 dias (−35%)</button>}
        {erro && <span className="eco-erro">{erro}</span>}
      </div>
    </section>
  );
}

/** demanda (área) contra capacidade (linha): onde a área passa da linha, é pedido perdido */
function Grafico({ p }: { p: Produto }) {
  const s = p.serie ?? [];
  const W = 300, H = 110;
  if (s.length < 2) return <svg className="nv-graf" viewBox={`0 0 ${W} ${H}`}><text x={W / 2} y={H / 2} textAnchor="middle">esperando o tempo passar…</text></svg>;
  const max = Math.max(1, ...s.map((x) => Math.max(x.dem, x.cap))) * 1.15;
  const X = (i: number) => (i / (s.length - 1)) * W, Y = (v: number) => H - (v / max) * H;
  const dem = s.map((x, i) => `${X(i)},${Y(x.dem)}`).join(' ');
  const cap = s.map((x, i) => `${X(i)},${Y(x.cap)}`).join(' ');
  return (
    <svg className="nv-graf" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="demanda e capacidade">
      <defs>
        <clipPath id={`acima-${p.id}`}><polygon points={`0,0 ${cap} ${W},0`} /></clipPath>
      </defs>
      <polygon className="dem" points={`0,${H} ${dem} ${W},${H}`} />
      <polygon className="perdido" points={`0,${H} ${dem} ${W},${H}`} clipPath={`url(#acima-${p.id})`} />
      <polyline className="cap" points={cap} />
      <text x={4} y={11}>{Math.round(max)} req/s</text>
      <text x={W - 4} y={H - 4} textAnchor="end">agora</text>
    </svg>
  );
}

/** o incidente detectado: sintoma e as três ações; o jogador escolhe */
function IncidenteBox({ p, e, acao }: { p: Produto; e: Eco; acao: (f: () => Promise<unknown>) => void }) {
  const i = p.incidente!;
  const horas = Math.max(0, (e.dia - i.desde) * 8);
  const cuida = e.trilha === 'especialista' && e.cargo > 0 && !i.grande ? 'o plantão está segurando' : p.plantonista ? 'o bot plantonista está nisso' : '';
  return (
    <div className={`nv-incidente${i.grande ? ' grande' : ''}`} role="alert">
      <div className="nv-inc-cab">
        <b>{i.como === 'alerta' ? '🚨 ALERTA' : '🐦 Cliente reclamou'}{i.grande ? ' · SEV1' : ''}</b>
        <span>começou há {horas < 1 ? 'menos de 1h' : `${Math.round(horas)}h`}{i.como === 'reclamação' ? ' (você soube agora)' : ''}</span>
      </div>
      <p>Sintoma: <b>{i.sintoma}</b>.{cuida && <i> ({cuida})</i>}</p>
      <div className="nv-inc-acoes">
        {ACOES.map((a) => <button key={a.id} className="xpbtn" onClick={() => acao(() => ecoApi.resolver(p.id, a.id))}>{a.nome}</button>)}
        <button className="xpbtn nv-marcao" title="Ele explica o raciocínio (e fica um pouco impaciente)" onClick={() => {
          if (buddy.s.hidden) buddy.show();
          buddy.annoy(6);
          buddy.say([{ text: `Sintoma: ${i.sintoma}. Vamos pensar juntos.`, mood: 'think' }, ...(licaoDoSintoma(i.sintoma) ?? [])], { interrupt: true });
        }}>🧔 Pergunta pro Marcão</button>
      </div>
      <small>Ação errada não resolve e conta uma hora a mais no MTTR. O MTTR entra na avaliação do ciclo.</small>
    </div>
  );
}

/** o SLO do ciclo: atendidos ÷ pedidos, contra a meta */
function SLOBar({ p }: { p: Produto }) {
  const meta = p.slo || 0.99;
  const d = disponibilidade(p);
  if (d === null) return null;
  // a barra mostra de (meta − 5 pontos) a 100%: o que importa é a beira
  const piso = meta - 0.05, f = (x: number) => Math.max(0, Math.min(1, (x - piso) / (1 - piso))) * 100;
  return (
    <div className={`nv-slo ${d >= meta ? 'ok' : 'furado'}`} title="Disponibilidade do ciclo: pedidos atendidos sobre pedidos feitos. Furou, pesa na avaliação">
      <span>SLO do ciclo</span>
      <div className="nv-slo-barra"><i style={{ width: `${f(d)}%` }} /><b style={{ left: `${f(meta)}%` }} /></div>
      <span><b>{p.obs ? pct(d, 2) : '?'}</b> / meta {pct(meta, 1)}</span>
    </div>
  );
}
