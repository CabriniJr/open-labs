// 📈 Progresso: o painel da carreira (spec 2026-12-08). O capítulo é o
// cargo; a barra é o XP dele; as bolinhas são o domínio por habilidade; o
// botão grande é o próximo passo do loop. Embaixo, as outras frentes:
// certificações, conquistas, a coleção do canto e o recorde do foguinho.
import { useEffect, useState } from 'react';
import { api, useWorld, type Certificacoes, type HabInfo } from '../world';
import { MEDALS, useMedals } from '../game/medals';
import { colecao, lojaApi, type Loja } from '../game/loja';
import { NIVEIS, nivelDe, useSequencia } from '../game/sequencia';
import { lugarFogo, useLugarFogo } from '../game/foguinhoLugar';
import { teclasLigadas, useTeclasLigadas } from '../game/teclas';
import { fracao, type Frente } from '../game/progresso';
import { useProgresso } from '../game/useProgresso';
import { BOLINHA, ESTAGIOS, porArea, proximoPasso, rotuloEstagio } from '../game/xp';
import { useShell, type AppId } from '../desktop/Desktop';
import './progresso.css';

function Barra({ f, blocos = 20 }: { f: number; blocos?: number }) {
  const cheios = Math.round(Math.min(1, f) * blocos);
  return <span className="pg-barra" aria-label={`${Math.round(f * 100)}%`}>{Array.from({ length: blocos }, (_, i) => <i key={i} className={i < cheios ? 'on' : ''} />)}</span>;
}

export function Progresso() {
  const snap = useWorld();
  const p = useProgresso();
  const md = useMedals();
  const seq = useSequencia();
  const lugar = useLugarFogo();
  const teclaLig = useTeclasLigadas();
  const shell = useShell();
  const [certs, setCerts] = useState<Certificacoes | null>(null);
  const [loja, setLoja] = useState<Loja | null>(null);
  const [aberta, setAberta] = useState<HabInfo | null>(null);
  const chave = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';
  useEffect(() => {
    api.certificacoes().then(setCerts).catch(() => {});
    lojaApi.ver().then(setLoja).catch(() => {});
  }, [chave]);
  if (!p) return <div className="pg">carregando…</div>;

  const col = loja ? colecao(loja) : { tem: 0, de: 0 };
  const cs = certs?.certificacoes ?? [];
  const frentes: Frente[] = [
    { id: 'certificacoes', titulo: 'Certificações', ico: '🎓', tem: cs.filter((c) => c.obtida).length, de: cs.length, detalhe: certs ? `aura ${certs.aura}` : undefined, app: 'certificacoes' },
    { id: 'conquistas', titulo: 'Conquistas', ico: '🏆', tem: MEDALS.filter((m) => m.id in md.got).length, de: MEDALS.length, app: 'conquistas' },
    { id: 'colecao', titulo: 'Coleção do canto', ico: '🪴', tem: col.tem, de: col.de, detalhe: loja ? `${loja.decor?.length ?? 0} itens no canto` : undefined, app: 'empresa' },
  ];
  const nv = nivelDe(seq.recorde);
  const ic = p.capitulos.findIndex((c) => c.id === p.capitulo.id);
  const passo = proximoPasso(p);
  const abrirPasso = () => shell.open((passo.tipo === 'plantao' ? 'plantao' : passo.tipo === 'promocao' ? 'grana' : 'niveis') as AppId);
  return (
    <div className="pg">
      <header className="pg-topo">
        <div className="pg-cargo">
          <div className="pg-cap">{p.capitulo.ico} Cap. {ic + 1} · {p.capitulo.titulo} · <b>{p.capitulo.cargo}</b></div>
          <Barra f={p.frac} blocos={24} />
          <small>{Math.max(0, p.xp - p.capitulo.xpDe)}/{p.capitulo.xpAte - p.capitulo.xpDe} XP · {p.xp} no total · {p.pagosHoje}/5 plantões pagos hoje</small>
        </div>
      </header>

      <button className="pg-prox" onClick={abrirPasso}><span>➜ Próximo</span> {passo.texto}</button>

      <section className="pg-caps">
        {p.capitulos.map((c, i) => (
          <span key={c.id} className={`pg-capi${i < p.abertos ? ' aberto' : ''}${c.id === p.capitulo.id ? ' atual' : ''}`} title={i < p.abertos ? c.ensina : `Trancado: ${c.ensina}`}>
            {c.ico} {c.titulo} {p.chefoes[c.id] ? '✔' : i < p.abertos ? '●' : '🔒'}
          </span>
        ))}
      </section>

      <section className="pg-dominio">
        <h3>Domínio <small>{BOLINHA.map((b, e) => `${b} ${ESTAGIOS[e]}`).join('  ')}</small></h3>
        {porArea(p.hab.filter((h) => p.capitulos.findIndex((c) => c.id === h.capitulo) < p.abertos)).map((g) => (
          <div key={g.area} className="pg-area"><b>{g.area}</b>
            {g.habs.map((h) => (
              <button key={h.id} className={`pg-bol e${h.estagio}${aberta?.id === h.id ? ' sel' : ''}`} onClick={() => setAberta(h)} title={`${h.nome} · ${rotuloEstagio(h.estagio)}`}>{BOLINHA[h.estagio]}</button>
            ))}
          </div>
        ))}
        {aberta && (
          <div className="pg-hab">
            <b>{aberta.nome}</b> · {rotuloEstagio(aberta.estagio)}
            {aberta.proxima ? <> · próxima revisão {new Date(aberta.proxima * 1000).toLocaleDateString('pt-BR')}</> : null}
            {aberta.ensinaEm && <button onClick={() => shell.open('livro')}>abrir no Livro</button>}
          </div>
        )}
      </section>

      {p.chefao && (
        <section className="pg-chefao">👑 Promoção a {p.capitulos[ic + 1]?.cargo ?? '—'}:
          {p.chefoes[p.capitulo.id] ? ' chefão vencido, já pode pedir' : p.frac >= 1 ? ' a barra encheu, vença o chefão' : ' libera com a barra cheia'}
        </section>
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
          <span className="pg-lugar" role="radiogroup" aria-label="Onde o foguinho acende">
            acende:
            {(['marcao', 'terminal'] as const).map((l) => (
              <button key={l} role="radio" aria-checked={lugar === l} className={`xpbtn${lugar === l ? ' primary' : ''}`} onClick={() => lugarFogo.set(l)}>
                {l === 'terminal' ? 'no terminal' : 'atrás do Marcão'}
              </button>
            ))}
          </span>
          <span className="pg-lugar" role="radiogroup" aria-label="O Marcão tecla junto com você">
            Marcão tecla junto:
            {([true, false] as const).map((v) => (
              <button key={String(v)} role="radio" aria-checked={teclaLig === v} className={`xpbtn${teclaLig === v ? ' primary' : ''}`} onClick={() => teclasLigadas.set(v)}>
                {v ? 'sim' : 'não'}
              </button>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}
