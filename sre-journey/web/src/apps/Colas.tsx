// As colas: o resumo de bolso de cada fase. Cada estrela vira um ponto de
// estudo; a cola de uma fase concluída custa alguns e fica sua para sempre.
// A janela é estreita de propósito: fica aberta ao lado do terminal.
import { useEffect, useState } from 'react';
import { api, useWorld, type Colas, type LevelInfo } from '../world';
import { buddy } from '../buddy/store';
import { digitar } from './Livro';

// o que vira comando de verdade (dá para colar); "Tab", "/24", "200 / 404" não
const ehComando = (c: string) => /^(kubectl|curl|ps|ls|cd|cat|kill|ping|ip|ss|go|getent|mkdir|echo|less|head|tail|jobs|fg|hostname|whoami|id|pwd)\b/.test(c) && !/ nome| arq|PID|img|cmd|host:|svc\.ns| x\b|\/x\b/.test(c);

export function ColasApp() {
  const snap = useWorld();
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const [colas, setColas] = useState<Colas | null>(null);
  const [erro, setErro] = useState('');
  const recarregar = () => { api.levels().then(setLevels).catch(() => {}); api.colas().then(setColas).catch(() => {}); };
  useEffect(recarregar, [snap.level?.completed, snap.level?.id]);
  if (!colas) return <div className="cl-app">carregando…</div>;
  const livres = colas.pontos - colas.gastos;
  const comprar = async (l: LevelInfo) => {
    setErro('');
    try {
      setColas(await api.comprarCola(l.id));
      buddy.say([{ text: `Cola de **${l.titulo}** na mão. Colar não é vergonha: vergonha é decorar flag.`, mood: 'smug' }], { interrupt: true });
    } catch (e) { setErro(String((e as Error).message)); }
  };
  const naFase = !!snap.level && snap.status === 'running';
  const comCola = levels.filter((l) => l.temCola);
  if (naFase && snap.level?.prova && !snap.level.completed) return (
    <div className="cl-app"><header className="cl-saldo"><b>🎓 Prova em andamento</b><small>Na prova não tem cola: só você e o seu caderno. As colas voltam quando a prova acabar.</small></header></div>
  );
  return (
    <div className="cl-app">
      <header className="cl-saldo">
        <b>{livres}★</b> pontos de estudo livres
        <small>{colas.pontos}★ ganhos nas fases · {colas.gastos}★ em colas · cada cola custa {colas.preco}★</small>
      </header>
      {erro && <p className="cl-erro">{erro}</p>}
      <div className="cl-lista">
        {comCola.map((l) => {
          const tem = colas.tem[l.id];
          const aVenda = colas.aVenda.includes(l.id);
          return (
            <section key={l.id} className={`cl-cola${tem ? ' tem' : ''}`}>
              <h3><span className="cl-ato">{l.ato === 0 ? 'Linux' : l.atoTitulo}</span>{l.titulo}</h3>
              {tem ? (
                <dl>
                  {tem.map((c) => (
                    <div key={c.cmd} className="cl-linha">
                      <dt>
                        <code>{c.cmd}</code>
                        {naFase && ehComando(c.cmd) && <button className="cl-colar" title="Cola no terminal, sem Enter" onClick={() => digitar(c.cmd)}>⧉</button>}
                      </dt>
                      <dd>{c.faz}</dd>
                    </div>
                  ))}
                </dl>
              ) : aVenda ? (
                <button className="xpbtn" disabled={livres < colas.preco} onClick={() => comprar(l)}>
                  Comprar por {colas.preco}★{livres < colas.preco ? ' (faltam pontos)' : ''}
                </button>
              ) : (
                <p className="cl-trancada">🔒 conclua a fase para poder comprar</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
