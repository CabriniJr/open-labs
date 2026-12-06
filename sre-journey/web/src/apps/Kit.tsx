// O kit: as peças que você construiu e que voltam depois. Como montar uma
// porta lógica na mão uma vez e usar ela dentro de algo maior: o main.go da
// cooperativa, o repo de release, o Jenkinsfile. Cada peça diz de onde veio
// e onde volta; os arquivos são os seus, como você deixou.
import { useEffect, useState } from 'react';
import { api, useWorld, type ItemDoKit, type LevelInfo } from '../world';

export function Kit() {
  const [itens, setItens] = useState<ItemDoKit[]>([]);
  const [levels, setLevels] = useState<LevelInfo[]>([]);
  const [aberto, setAberto] = useState<{ id: string; arq: string } | null>(null);
  const snap = useWorld();
  const chave = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';
  useEffect(() => { api.kit().then(setItens).catch(() => {}); api.levels().then(setLevels).catch(() => {}); }, [chave]);

  const titulo = (id: string) => levels.find((l) => l.id === id)?.titulo ?? id;
  const aFazer = levels.filter((l) => l.produz && !itens.some((i) => i.id === l.produz!.id));
  return (
    <div className="kit">
      <header className="kit-cab">
        <b>🧰 Seu kit</b>
        <span>o que você construiu na mão vira peça e volta pronto nos próximos projetos (e na próxima empresa)</span>
      </header>
      {!itens.length && <p className="kit-vazio">Vazio por enquanto. Algumas fases deixam uma peça aqui: o servidor que você escreve no tutorial é a primeira.</p>}
      <div className="kit-lista">
        {itens.map((it) => {
          const usam = levels.filter((l) => l.usa?.includes(it.id));
          const arqs = Object.keys(it.arquivos).sort();
          return (
            <section key={it.id} className="kit-peca">
              <div className="kit-bloco" aria-hidden="true"><i /><i /><i /><span>{it.titulo.slice(0, 1)}</span></div>
              <div className="kit-txt">
                <b>{it.titulo}</b>
                <p>{it.descricao}</p>
                <small>construído em <i>{titulo(it.de)}</i> · {new Date(it.quando).toLocaleDateString('pt-BR')} · {it.no}:~/{it.caminho}</small>
                {usam.length > 0 && <div className="kit-usos">volta em: {usam.map((l) => <span key={l.id}>🧩 {l.titulo}</span>)}</div>}
                <div className="kit-arqs">
                  {arqs.map((a) => (
                    <button key={a} className={aberto?.id === it.id && aberto.arq === a ? 'on' : ''} onClick={() => setAberto(aberto?.id === it.id && aberto.arq === a ? null : { id: it.id, arq: a })}>📄 {a}</button>
                  ))}
                </div>
                {aberto?.id === it.id && <pre className="kit-ver">{it.arquivos[aberto.arq]}</pre>}
              </div>
            </section>
          );
        })}
      </div>
      {aFazer.length > 0 && (
        <div className="kit-falta">
          <b>Peças que ainda dá para construir</b>
          {aFazer.map((l) => <span key={l.id} title={l.produz!.descricao}>⬚ {l.produz!.titulo} <small>em {l.titulo}</small></span>)}
        </div>
      )}
    </div>
  );
}
