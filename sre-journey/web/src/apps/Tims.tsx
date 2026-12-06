// 💬 Tims: a paródia do chat corporativo. É por aqui que chegam os eventos da
// empresa (os canais dos times), as propostas de emprego e o Marcão (DM).
// Os botões das mensagens são as decisões: aceitar a proposta, escolher o
// que fazer num incidente. Cada escolha explica o que custa.
import { useEffect, useMemo, useState } from 'react';
import { useEco } from '../game/useEco';
import { conversas, daConversa, empresaApi, type EstadoEmpresa } from '../game/empresa';
import { quando } from '../game/eco';
import { useShell } from '../desktop/Desktop';

export function Tims() {
  const eco = useEco() as (ReturnType<typeof useEco> & { plataforma?: EstadoEmpresa }) | undefined;
  const msgs = useMemo(() => eco?.plataforma?.tims ?? [], [eco?.plataforma?.tims]);
  const convs = useMemo(() => conversas(msgs), [msgs]);
  const [aberta, setAberta] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState('');
  const shell = useShell();
  const atual = aberta && convs.some((c) => c.chave === aberta) ? aberta : convs.find((c) => c.dm)?.chave ?? convs[0]?.chave ?? null;
  const lidas = eco?.plataforma?.lidas ?? 0;
  const ultima = msgs.at(-1)?.id ?? 0;

  // abriu o Tims: tudo lido
  useEffect(() => { if (ultima > lidas) empresaApi.lidas(ultima); }, [ultima, lidas]);

  if (!msgs.length) {
    return (
      <div className="tims vazio">
        <b>💬 Tims</b>
        <p>Nenhuma conversa ainda. Quando uma empresa de verdade te contratar, os times, os alertas e o Marcão falam com você por aqui.</p>
        <small>As propostas chegam quando você vira Júnior I.</small>
      </div>
    );
  }
  const naoLidas = (chave: string) => daConversa(msgs, chave).filter((x) => x.id > lidas).length;

  const agir = async (id: string) => {
    setErro(''); setIndo(id);
    try {
      await empresaApi.acao(id);
      if (id.startsWith('aceitar:')) shell.open('empresa');
    } catch (e) { setErro(String(e).replace(/^Error: /, '')); }
    setIndo('');
  };

  return (
    <div className="tims">
      <aside className="tims-lado">
        <div className="tims-org">{eco?.empresa ?? 'Tims'}</div>
        <div className="tims-sec">Canais</div>
        {convs.filter((c) => !c.dm).map((c) => (
          <button key={c.chave} className={`tims-conv${c.chave === atual ? ' on' : ''}`} onClick={() => setAberta(c.chave)}>
            {c.nome}{naoLidas(c.chave) > 0 && <i>{naoLidas(c.chave)}</i>}
          </button>
        ))}
        <div className="tims-sec">Mensagens diretas</div>
        {convs.filter((c) => c.dm).map((c) => (
          <button key={c.chave} className={`tims-conv dm${c.chave === atual ? ' on' : ''}`} onClick={() => setAberta(c.chave)}>
            <span className="tims-ava">{c.nome === 'Marcão' ? '🧔' : '👤'}</span>{c.nome}{naoLidas(c.chave) > 0 && <i>{naoLidas(c.chave)}</i>}
          </button>
        ))}
      </aside>
      <section className="tims-chat">
        <header>{convs.find((c) => c.chave === atual)?.nome}</header>
        <div className="tims-msgs">
          {atual && daConversa(msgs, atual).map((m) => (
            <div key={m.id} className={`tims-msg${m.id > lidas ? ' nova' : ''}`}>
              <div className="tims-quem"><b>{m.de}</b> <small>{quando(m.dia)}</small></div>
              <div className="tims-txt">{formatar(m.texto)}</div>
              {m.acoes && m.acoes.length > 0 && (
                <div className="tims-acoes">
                  {m.acoes.map((a) => (
                    <div key={a.id} className={`tims-acao${m.feita === a.id ? ' feita' : ''}`}>
                      <button className="xpbtn" disabled={!!m.feita || !!indo} onClick={() => agir(a.id)}>{m.feita === a.id ? '✔ ' : ''}{a.titulo}</button>
                      {a.explica && <small>{a.explica}</small>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        {erro && <div className="tims-erro">{erro}</div>}
      </section>
    </div>
  );
}

/** `código` vira <code>, o resto texto */
function formatar(t: string) {
  return t.split(/(`[^`]+`)/).map((p, i) => (p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <span key={i}>{p}</span>));
}
