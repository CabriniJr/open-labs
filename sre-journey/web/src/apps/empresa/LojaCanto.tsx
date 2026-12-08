// A loja do seu canto e o modo decorar: compra com o caixa do tycoon, e o que
// você tem vai para a mão; clique no canto da cena para pôr, clique num item
// do canto para pegar de volta. Os certificados viram quadrinho na parede.
import { useEffect, useRef } from 'react';
import { brl } from '../../game/eco';
import { colecao, sobrando, tamanho, type Loja } from '../../game/loja';
import { desenharItem, type Posto } from './decor';

function Miniatura({ id, w, h }: { id: string; w: number; h: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const k = Math.max(1, Math.floor(28 / Math.max(w, h)));
  useEffect(() => {
    const c = cv.current?.getContext('2d'); if (!c) return;
    c.clearRect(0, 0, w + 2, h + 2);
    desenharItem(c, id, 1, 1, 0.6);
  }, [id, w, h]);
  return <span className="lj-mini"><canvas ref={cv} width={w + 2} height={h + 2} style={{ width: (w + 2) * k, height: (h + 2) * k }} /></span>;
}

type Props = {
  loja: Loja; decor: Posto[]; decorando: boolean; pegando: string | null; erro: string;
  onDecorar: (v: boolean) => void; onPegar: (id: string | null) => void; onComprar: (id: string) => void; onLimpar: () => void;
};

export function LojaCanto({ loja, decor, decorando, pegando, erro, onDecorar, onPegar, onComprar, onLimpar }: Props) {
  const col = colecao(loja);
  const meus = [...loja.itens.filter((i) => (loja.tem?.[i.id] ?? 0) > 0).map((i) => ({ id: i.id, nome: i.nome })),
    ...loja.certificados.map((c) => ({ id: `cert:${c}`, nome: `Quadro ${c.toUpperCase()}` }))];
  return (
    <section className="lj">
      <header className="lj-cab">
        <b>🛒 Loja do seu canto</b>
        <span className="lj-col" title="itens diferentes que você já comprou">coleção {col.tem}/{col.de}
          <i style={{ width: `${(col.tem / Math.max(1, col.de)) * 100}%` }} /></span>
        <span className="lj-caixa">caixa {brl(loja.caixa)}</span>
        <button className={`xpbtn${decorando ? ' lj-on' : ''}`} onClick={() => onDecorar(!decorando)}>{decorando ? '✔ Pronto' : '🪴 Decorar'}</button>
      </header>
      {decorando ? (
        <div className="lj-mao">
          <small>{pegando ? 'Clique no canto (o tracejado na cena) para pôr. Clique num item do canto para pegar de volta.' : meus.length ? 'Escolha o que pôr no canto, ou clique num item da cena para pegar.' : 'Nada para pôr ainda: compre algo ou tire uma certificação.'}</small>
          <div className="lj-grade">
            {meus.map((m) => {
              const { w, h } = tamanho(loja, m.id), resta = sobrando(loja, decor, m.id);
              return (
                <button key={m.id} className={`lj-item${pegando === m.id ? ' on' : ''}`} disabled={resta <= 0} onClick={() => onPegar(pegando === m.id ? null : m.id)} title={m.nome}>
                  <Miniatura id={m.id} w={w} h={h} /><span>{m.nome}</span><small>×{resta}</small>
                </button>
              );
            })}
          </div>
          {decor.length > 0 && <button className="xpbtn" onClick={onLimpar}>Tirar tudo do canto</button>}
        </div>
      ) : (
        <div className="lj-grade">
          {loja.itens.map((i) => {
            const tem = loja.tem?.[i.id] ?? 0;
            return (
              <div key={i.id} className={`lj-item loja${tem ? ' tem' : ''}`} title={i.desc}>
                <Miniatura id={i.id} w={i.w} h={i.h} />
                <span>{i.nome}{tem ? <em> ×{tem}</em> : null}</span>
                <button className="xpbtn" disabled={loja.caixa < i.preco} onClick={() => onComprar(i.id)}>{brl(i.preco)}</button>
              </div>
            );
          })}
        </div>
      )}
      {erro && <div className="tims-erro">{erro}</div>}
    </section>
  );
}
