// A Faculdade (no tutorial) e o PDI (depois de contratado): antes de cada
// desafio, a aula. Mesma metodologia nos dois: no PDI é o Marcão gerente, num
// 1:1, ensinando o conceito que o pedido do trabalho exige. O Marcão explica página por
// página do capítulo e diz o que anotar no seu caderno, o de papel, da vida
// real. Não tem relógio (a engine para o tempo do jogo enquanto a aula está
// aberta). Quando você começa o desafio, as máquinas sobem e o Livro fecha:
// a consulta passa a ser o que você escreveu à mão.
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type LevelInfo, type Pagina, type ProjetoInfo } from '../world';
import { useShell } from '../desktop/Desktop';
import { buddy } from '../buddy/store';
import { PaginaConteudo, inline } from './Livro';
import { Demonstracao } from './demo/Demonstracao';

/** O que o Marcão diz numa página: a fala escrita na fase, ou os termos em negrito. */
const ABRE_PDI = '1:1 de PDI. Fecha a porta. O pedido que chegou pede uma coisa que você ainda não sabe, então antes eu te ensino. Caderno na mão, sem relógio. ';

/** No PDI a aula abre pelo pedido: quem pediu e o que ele exige. É a história andando. */
export function aberturaPdi(pedido?: { de: string } | null, titulo?: string): string {
  if (!pedido) return ABRE_PDI;
  const quem = pedido.de === 'Marcão' ? 'O pedido é meu' : `Chegou pedido de ${pedido.de}`;
  return `1:1 de PDI. Fecha a porta. ${quem}, e pra ele você precisa de ${titulo ? `**${titulo}**` : 'uma coisa'}, que ainda não sabe. Então antes eu te ensino. Caderno na mão, sem relógio. `;
}

export function falaDaPagina(p: Pagina, primeira: boolean, pdi = false, abrePdi = ABRE_PDI): string {
  if (p.marcao) return primeira && pdi ? abrePdi + p.marcao : p.marcao;
  if (p.anotar?.length) {
    const abre = !primeira ? '' : pdi ? abrePdi : 'Hora da faculdade. Pega um caderno de verdade e uma caneta: aqui não tem relógio. ';
    return `${abre}**${p.titulo}**. Lê a página e anota à mão o que está no quadro à direita${p.anotar.length > 2 ? `, principalmente isto: ${p.anotar[0]}` : ''}. No desafio o Livro fecha e fica só o seu caderno.`;
  }
  const termos = [...new Set([...p.texto.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]))].slice(0, 4);
  const lista = termos.length > 1 ? `${termos.slice(0, -1).map((t) => `**${t}**`).join(', ')} e **${termos.at(-1)}**` : termos[0] ? `**${termos[0]}**` : '';
  const abre = !primeira ? '' : pdi ? abrePdi : 'Hora da faculdade. Aqui não tem relógio: lê, anota, pergunta. ';
  return lista ? `${abre}**${p.titulo}**. O que importa nesta página: ${lista}. Anota com as suas palavras, que no desafio o Livro fecha.` : `${abre}**${p.titulo}**. Lê com calma e olha a saída de exemplo: no desafio ela vai ser a sua.`;
}

export function Faculdade({ fase }: { fase?: string }) {
  const shell = useShell();
  const [lv, setLv] = useState<LevelInfo | null>(null);
  const [projeto, setProjeto] = useState<ProjetoInfo | null>(null);
  useEffect(() => {
    if (!lv?.projeto) { setProjeto(null); return; }
    api.projetos().then((ps) => setProjeto(ps.find((x) => x.id === lv.projeto) ?? null)).catch(() => {});
  }, [lv?.projeto]);
  const [pag, setPag] = useState(0);
  const [subindo, setSubindo] = useState(false);
  const [anotei, setAnotei] = useState<Set<string>>(new Set());
  const [dir, setDir] = useState<'frente' | 'tras'>('frente');
  const [demo, setDemo] = useState(false);
  const irPara = (k: number) => { setDir(k >= pag ? 'frente' : 'tras'); setPag(k); };
  const cobrou = useRef(false);
  const comecou = useRef(false);

  useEffect(() => {
    if (!fase) return;
    api.levels().then((ls) => setLv(ls.find((l) => l.id === fase) ?? null)).catch(() => {});
    void api.faculdade(fase);
    setPag(0);
    return () => { if (!comecou.current) void api.faculdade(''); };
  }, [fase]);

  // depois do tutorial a aula é o PDI: o mesmo livro, num 1:1 com o gerente
  const pdi = !!lv && !lv.tutorial;
  useEffect(() => {
    if (!lv) return;
    shell.rotular('faculdade', lv.certificacao ? { title: `Certificação · ${lv.titulo}`, icon: '🎓', short: 'Certificação' }
      : pdi ? { title: `PDI — 1:1 com o Marcão · ${lv.titulo}`, icon: '📈', short: 'PDI' } : null);
    return () => shell.rotular('faculdade', null);
  }, [lv, pdi]); // eslint-disable-line react-hooks/exhaustive-deps

  const paginas: (Pagina | 'desafio')[] = useMemo(() => (lv?.manual ? [...lv.manual, 'desafio'] : []), [lv]);
  const p = paginas[Math.min(pag, paginas.length - 1)];

  // o Marcão dá a aula: uma fala por página
  useEffect(() => {
    if (!p) return;
    if (p === 'desafio') buddy.say([{ text: lv?.pedido ? `${lv.pedido.de === 'Marcão' ? 'Esse pedido é meu' : `Pedido de ${lv.pedido.de}`}. Lê com calma, confere se o seu caderno dá conta. Começou, o Livro fecha.` : 'Última coisa antes do desafio: lê o que ele pede e confere se o seu caderno dá conta. Começou, o Livro fecha.', mood: 'point' }], { interrupt: true });
    else buddy.say([{ text: falaDaPagina(p, pag === 0, pdi, aberturaPdi(lv?.pedido, lv?.titulo)), mood: 'point' }], { interrupt: true });
  }, [p, pag]); // eslint-disable-line react-hooks/exhaustive-deps

  const marcar = (k: string) => setAnotei((a) => { const n = new Set(a); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  // passar de página sem marcar nada: o Marcão cobra (uma vez por aula)
  const proxima = () => {
    if (p && p !== 'desafio' && p.anotar?.length && !p.anotar.some((x) => anotei.has(`${pag}:${x}`)) && !cobrou.current) {
      cobrou.current = true;
      buddy.say([{ text: 'Ei. Anotou? Não vi nenhum ✓ no quadro. No desafio não tem Livro, é você e o seu caderno. Mas a escolha é sua.', mood: 'shock' }], { interrupt: true });
    }
    irPara(Math.min(paginas.length - 1, pag + 1));
  };

  const comecar = async () => {
    if (!lv) return;
    setSubindo(true);
    comecou.current = true;
    await api.faculdade('');
    try {
      await api.start(lv.id);
      shell.close('faculdade'); shell.close('livro'); shell.open('workspace');
      buddy.say([{ text: lv.modo === 'par' ? 'Bora, pareando. Eu vou pedindo, você digita, e eu olho por cima do ombro. Sem pressa: aqui não tem relógio.' : 'Valendo. O Livro fechou: agora é você, o terminal e o seu caderno. O relógio começou.', mood: 'smug' }], { interrupt: true });
    } catch (e) { comecou.current = false; setSubindo(false); buddy.say(String((e as Error).message)); }
  };

  if (!lv) return <div className="fc-app">carregando a aula…</div>;
  return (
    <div className={`fc-app${pdi ? ' fc-modo-pdi' : ''}`} onKeyDown={(e) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement) return;
      if (e.key === 'ArrowRight') proxima();
      if (e.key === 'ArrowLeft') irPara(Math.max(0, pag - 1));
    }} tabIndex={0}>
      <header className="fc-topo">
        <span className="fc-selo">{lv.certificacao ? `🎓 Certificação ${lv.atoTitulo.replace(/^Certificação\s*/, '')}` : pdi ? '📈 PDI · 1:1 com o Marcão' : '🎓 Hora da faculdade'}</span>
        <b>{lv.titulo}</b>
        {lv.prova
          ? <span className="fc-semrelogio" title="A prova tem tempo: passa quem termina dentro dele, sem dica">⏱ {Math.round((lv.tempoMax ?? 0) / 60)} min · sem dica</span>
          : <span className="fc-semrelogio" title="Enquanto a aula está aberta, o relógio do jogo fica parado">⏸ sem relógio</span>}
        {pdi && projeto && <span className="fc-semrelogio" title={projeto.case}>📁 {projeto.titulo}</span>}
        {pdi && !lv.certificacao && <span className="fc-semrelogio" title="As estrelas dos desafios contam para a promoção pelo PDI">★ conta pra promoção</span>}
        {lv.certificacao && <span className="fc-semrelogio" title="Certificação é estudo: não paga, não gasta horas do emprego e não conta para cargo">🎓 conta pra aura</span>}
        <ol className="fc-passos">
          {paginas.map((x, i) => (
            <li key={i} className={`${i === pag ? 'on' : ''}${i < pag ? ' feito' : ''}`} onClick={() => irPara(i)} title={x === 'desafio' ? 'O desafio' : x.titulo}>
              {x === 'desafio' ? '🏁' : i + 1}
            </li>
          ))}
        </ol>
      </header>
      <div className="fc-corpo fc-livro">
        <article className={`lb-pagina fc-pagina vira-${dir}`} key={pag}>
          {p && p !== 'desafio' && <PaginaConteudo cap={lv} p={p} podeColar={false} />}
          {p && p !== 'desafio' && !!(p.snippets?.length || p.demo?.length) && (() => {
            const n = (p.snippets?.length ?? 0) + (p.demo?.length ?? 0);
            const ondeDemo = p.demo?.some((s) => /^\s*kubectl\b/.test(s.cmd)) ? 'no cluster da firma' : 'na máquina dele';
            return (
              <button className="fc-demo" onClick={() => setDemo(true)} title="O Marcão compartilha a tela e faz na frente de você">
                <span className="fc-demo-ico">▶</span><span><b>Ver o Marcão fazer</b><small>demonstração prática · {n} comando{n > 1 ? 's' : ''}{p.demo?.length ? ` · ${ondeDemo}` : ''}</small></span>
              </button>
            );
          })()}
          {p === 'desafio' && (
            <>
              <header><small>Capítulo {lv.ordem} · {lv.titulo}</small><h2>O desafio</h2></header>
              <div className="lb-texto">
                {projeto && <p className="fc-projeto"><b>Projeto · {projeto.titulo}</b> {projeto.case}</p>}
                {lv.pedido && <blockquote className="fc-pedido"><b>📨 {lv.pedido.de}</b>{lv.pedido.texto}</blockquote>}
                <p>{lv.briefing}</p>
                <ol className="lb-objs">{lv.objetivos?.map((o) => <li key={o}>{o}</li>)}</ol>
                <p className="lb-dim">{lv.prova
                  ? '🎓 É a prova da certificação: as máquinas sobem, o relógio conta, o Livro fecha e não tem dica nem cola. Passa quem termina sem dica e dentro do tempo. Leve o seu caderno.'
                  : lv.certificacao && lv.modo === 'par'
                  ? 'Aula da certificação, em par: o Marcão pede um passo de cada vez e o Livro continua aberto. Sem relógio. Anote no caderno: a prova não tem dica.'
                  : lv.tutorial && lv.modo === 'par'
                  ? 'É um tour em par: o Marcão pede uma coisinha de cada vez, você faz, vê o resultado e vai para a próxima. Sem relógio, e o Livro continua aberto.'
                  : lv.modo === 'par' && lv.prod
                  ? 'Aula em par no prod da Nuvenzinha: o cluster já existe e continua de pé depois da fase. O Marcão pede um passo de cada vez, sem relógio, e o Livro continua aberto.'
                  : lv.modo === 'par'
                  ? 'É POC em par: as máquinas sobem com internet de verdade e o Marcão te guia um passo de cada vez. Sem relógio, sem estrela, e o Livro continua aberto.'
                  : 'Quando você começar: as máquinas sobem, o relógio conta para as estrelas, e o Livro fica trancado até você terminar. A consulta é o seu caderno de papel.'}</p>
              </div>
              <div className="lb-acoes">
                <button className="xpbtn lb-vai" disabled={subindo} onClick={comecar}>{subindo ? 'Subindo as máquinas…' : lv.prova ? 'Começar a prova 🎓' : (lv.certificacao || lv.prod) && lv.modo === 'par' ? 'Começar a aula em par ▶' : lv.tutorial && lv.modo === 'par' ? (lv.interface === 'terminal' ? 'Ligar o terminal ▶' : 'Começar o tour ▶') : lv.modo === 'par' ? 'Começar a POC em par ▶' : 'Começar o desafio ▶'}</button>
              </div>
            </>
          )}
          <footer className="lb-rodape">
            <button className="xpbtn" disabled={pag === 0} onClick={() => irPara(pag - 1)}>◀ Anterior</button>
            <span className="fc-folha">página {pag + 1} de {paginas.length}</span>
            <button className="xpbtn" disabled={pag >= paginas.length - 1} onClick={proxima}>Próxima ▶</button>
          </footer>
        </article>
        <aside className="fc-caderno">
          <div className="fc-cad-topo">📝 Anota no seu caderno <small>o de papel, da vida real</small></div>
          {p && p !== 'desafio' && p.anotar?.length ? (
            <ul className="fc-anotar">
              {p.anotar.map((x) => {
                const k = `${pag}:${x}`;
                return (
                  <li key={k} className={anotei.has(k) ? 'feito' : ''} onClick={() => marcar(k)} title="Marque quando tiver escrito">
                    <span className="fc-check">{anotei.has(k) ? '✓' : ''}</span><span>{inline(x)}</span>
                  </li>
                );
              })}
            </ul>
          ) : p === 'desafio' ? (
            <p className="fc-cad-dica">Confere o seu caderno: dá para fazer cada objetivo ao lado só com ele? Se não, volta nas páginas (lá em cima, os números). Aqui ainda não tem relógio.</p>
          ) : null}
          <p className="fc-cad-pe">✍️ Escrever à mão fixa melhor do que copiar e colar. É a única consulta durante o desafio.</p>
        </aside>
      </div>
      {demo && p && p !== 'desafio' && (
        <Demonstracao pagina={p} cluster={!!lv.cluster} titulo={`${lv.titulo} · ${p.titulo}`} onFim={() => {
          setDemo(false);
          buddy.say([{ text: 'Viu? Não tem mágica: é digitar e olhar a saída. Agora anota no caderno do jeito que você entendeu.', mood: 'thumbs' }], { interrupt: true });
        }} />
      )}
    </div>
  );
}
