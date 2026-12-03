// O console da Nuvenzinha: o que você entregou rodando em "prod". Não é
// container de verdade: é o negócio. Demanda que cresce com a reputação,
// pico à noite, eventos (influencer, Black Friday), spot que some, fatura
// diária. A graça é atender o pico sem pagar máquina parada: FinOps.
import { useState } from 'react';
import { brl, dicaDe, ecoApi, lucroDia, quando, type Eco, type Produto } from '../game/eco';
import { useEco } from '../game/useEco';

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
          <span>fatura <b className="neg">{brl(fatura)}/dia</b></span>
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
    </div>
  );
}

function ProdutoCard({ p, e }: { p: Produto; e: Eco }) {
  const [erro, setErro] = useState('');
  const dica = dicaDe(p, e.catalogo);
  const lucro = lucroDia(p);
  const reservado = !!p.reservaAte && p.reservaAte > e.dia;
  const acao = (f: () => Promise<unknown>) => { setErro(''); f().catch((x) => setErro(String(x.message ?? x))); };
  return (
    <section className={`nv-prod${p.erro > 0.02 ? ' caindo' : ''}`}>
      <div className="nv-prod-cab">
        <b>{p.nome}</b>
        <span className="nv-desde">em prod desde o dia {Math.floor(p.desde) + 1}</span>
        <span className={`nv-lucro ${lucro >= 0 ? 'pos' : 'neg'}`}>{lucro >= 0 ? '+' : ''}{brl(lucro)}/dia</span>
      </div>
      {p.evento && <div className="nv-evento">📈 {p.evento}: ×{p.eventoX?.toFixed(1)} de tráfego até {quando(p.eventoAte ?? 0)}</div>}
      <div className="nv-corpo">
        <Grafico p={p} />
        <dl className="nv-kpis">
          <dt>demanda agora</dt><dd>{p.demandaAgora.toFixed(1)} req/s</dd>
          <dt>capacidade</dt><dd>{p.capacidade} req/s</dd>
          <dt>pedidos perdidos</dt><dd className={p.erro > 0.02 ? 'neg' : ''}>{(p.erro * 100).toFixed(1)}%</dd>
          <dt>utilização</dt><dd className={p.utilizacao < 0.3 ? 'aviso' : ''}>{Math.round(p.utilizacao * 100)}%</dd>
          <dt>receita</dt><dd className="pos">{brl(p.receitaDia)}/dia</dd>
          <dt>fatura</dt><dd className="neg">{brl(p.custoDia)}/dia</dd>
          <dt>reputação</dt><dd><span className="nv-rep"><i style={{ width: `${p.rep}%`, background: p.rep < 40 ? '#d33' : p.rep < 65 ? '#e9a400' : '#2a9d3c' }} /></span> {Math.round(p.rep)}</dd>
        </dl>
      </div>
      <div className={`nv-dica ${dica.tom}`}>💡 {dica.texto}</div>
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
