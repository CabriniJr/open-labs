// 📈 Progresso: tudo o que você já fez num lugar só. Campanha por ato,
// cargo, certificações, conquistas, a coleção do seu canto e o recorde do
// foguinho, com um número total e o próximo passo (a frente mais atrasada).
import { useEffect, useState } from 'react';
import { api, useWorld, type Certificacoes } from '../world';
import { useCareer } from '../game/career';
import { MEDALS, useMedals } from '../game/medals';
import { useEco } from '../game/useEco';
import { brl } from '../game/eco';
import { colecao, lojaApi, type Loja } from '../game/loja';
import { NIVEIS, nivelDe, useSequencia } from '../game/sequencia';
import { fracao, maisAtrasada, porAto, total, type Frente } from '../game/progresso';
import { useShell, type AppId } from '../desktop/Desktop';
import './progresso.css';

function Barra({ f, blocos = 20 }: { f: number; blocos?: number }) {
  const cheios = Math.round(f * blocos);
  return <span className="pg-barra" aria-label={`${Math.round(f * 100)}%`}>{Array.from({ length: blocos }, (_, i) => <i key={i} className={i < cheios ? 'on' : ''} />)}</span>;
}

export function Progresso() {
  const snap = useWorld();
  const career = useCareer();
  const md = useMedals();
  const eco = useEco();
  const seq = useSequencia();
  const shell = useShell();
  const [certs, setCerts] = useState<Certificacoes | null>(null);
  const [loja, setLoja] = useState<Loja | null>(null);
  const chave = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';
  useEffect(() => {
    api.certificacoes().then(setCerts).catch(() => {});
    lojaApi.ver().then(setLoja).catch(() => {});
  }, [chave]);

  const atos = career ? porAto(career.levels) : [];
  const col = loja ? colecao(loja) : { tem: 0, de: 0 };
  const cs = certs?.certificacoes ?? [];
  const frentes: Frente[] = [
    { id: 'campanha', titulo: 'Campanha', ico: '🗺️', tem: career?.stars ?? 0, de: career?.max ?? 0, detalhe: `${atos.reduce((a, x) => a + x.feitas, 0)} de ${atos.reduce((a, x) => a + x.fases, 0)} fases`, app: 'niveis' },
    { id: 'certificacoes', titulo: 'Certificações', ico: '🎓', tem: cs.filter((c) => c.obtida).length, de: cs.length, detalhe: certs ? `aura ${certs.aura}` : undefined, app: 'certificacoes' },
    { id: 'conquistas', titulo: 'Conquistas', ico: '🏆', tem: MEDALS.filter((m) => m.id in md.got).length, de: MEDALS.length, app: 'conquistas' },
    { id: 'colecao', titulo: 'Coleção do canto', ico: '🪴', tem: col.tem, de: col.de, detalhe: loja ? `${loja.decor?.length ?? 0} itens no canto` : undefined, app: 'empresa' },
  ];
  const tot = total(frentes);
  const prox = maisAtrasada(frentes);
  const nv = nivelDe(seq.recorde);
  return (
    <div className="pg">
      <header className="pg-topo">
        <div className="pg-total"><b>{Math.round(tot * 100)}%</b><small>da jornada</small></div>
        <div className="pg-cargo">
          <div><b>{career?.rank ?? '—'}</b>{career?.next ? <small> → {career.next} com {career.nextAt} XP</small> : <small> · topo da carreira</small>}</div>
          <Barra f={career?.frac ?? 0} blocos={24} />
          <small>{career?.stars ?? 0}★ de {career?.max ?? 0} · caixa {eco ? brl(eco.caixa) : '—'}</small>
        </div>
      </header>

      {prox && (
        <button className="pg-prox" onClick={() => prox.app && shell.open(prox.app as AppId)}>
          <span>➜ Próximo passo</span> {prox.ico} {prox.titulo}: {prox.tem} de {prox.de}. É a frente mais atrasada.
        </button>
      )}

      <div className="pg-frentes">
        {frentes.map((f) => (
          <button key={f.id} className="pg-frente" onClick={() => f.app && shell.open(f.app as AppId)} disabled={f.de === 0}>
            <span className="pg-ico">{f.ico}</span>
            <b>{f.titulo}</b>
            <span className="pg-num">{f.tem}/{f.de}</span>
            <Barra f={fracao(f)} />
            {f.detalhe && <small>{f.detalhe}</small>}
          </button>
        ))}
        <div className={`pg-frente pg-fogo nv${nv}`}>
          <span className="pg-ico">🔥</span>
          <b>Foguinho</b>
          <span className="pg-num">{seq.recorde}</span>
          <small>recorde de comandos certos seguidos{nv ? ` · ${NIVEIS[nv].nome}` : ''}</small>
          <small>agora: {seq.n} seguidos</small>
        </div>
      </div>

      <section className="pg-atos">
        <b>Campanha por ato</b>
        {atos.map((a) => (
          <div key={a.ato} className={`pg-ato${a.estrelas === a.max ? ' cheio' : ''}`}>
            <span className="pg-ato-nome">Ato {a.ato} · {a.titulo}</span>
            <Barra f={a.max ? a.estrelas / a.max : 0} blocos={15} />
            <small>{a.estrelas}/{a.max}★ · {a.feitas}/{a.fases} fases</small>
          </div>
        ))}
      </section>
    </div>
  );
}
