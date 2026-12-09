// A demonstração prática: o Marcão compartilha a tela numa call (estilo
// Teams), a tela demora a carregar, e abre o "notebook" dele: um terminal e um
// viewport simples. O mouse dele vai até os lugares, ele digita os comandos da
// página, a saída aparece e o viewport reage. A legenda é a fala dele.
//
// É o mesmo roteiro que os testes jogam, só que encenado: roteiro.ts monta.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { marcaoDigita } from '../../game/teclas';
import type { Pagina } from '../../world';
import { buddy } from '../../buddy/store';
import { balbucioLigado, silabaDoTexto } from '../../som/som';
import { CLUSTER, maquinasDo, roteiroDa, type Efeito } from './roteiro';
import './demo.css';

type Linha = { k: 'cmd' | 'out'; t: string; no?: string };
type Vp = {
  portas: Record<string, number[]>; arquivos: Record<string, string[]>;
  cartoes: { tipo: string; itens: { nome: string; estado: string }[]; k: number } | null;
  pacotes: { id: number; de: number; para: number; ok: boolean }[];
};
const VP0: Vp = { portas: {}, arquivos: {}, cartoes: null, pacotes: [] };
const espera = (ms: number, vivo: { v: boolean }) => new Promise<void>((r, x) => setTimeout(() => (vivo.v ? r() : x(new Error('parou'))), ms));

/** O prompt de cada máquina: o notebook é o dele, sem root. */
const prompt = (no?: string) => (no === 'notebook' ? <><b>marcao@notebook</b>:~$ </> : <><b>{no ?? 'node-1'}</b>:~# </>);

export function Demonstracao({ pagina, titulo, onFim, cluster = false }: { pagina: Pagina; titulo: string; onFim: () => void; cluster?: boolean }) {
  const passos = useMemo(() => roteiroDa(pagina, { cluster }), [pagina, cluster]);
  const maqs = useMemo(() => maquinasDo(passos, cluster), [passos, cluster]);
  const terminais = maqs.filter((m) => m !== CLUSTER);
  const [fase, setFase] = useState<'conectando' | 'tela' | 'fim'>('conectando');
  const [leg, setLeg] = useState(''); const [n, setN] = useState(0);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [digitando, setDigitando] = useState(''); const [noAtual, setNoAtual] = useState(maqs[0]);
  const [vp, setVp] = useState<Vp>(VP0);
  const [cursor, setCursor] = useState<{ x: number; y: number; clique: number }>({ x: 70, y: 80, clique: 0 });
  const [rodada, setRodada] = useState(0);
  const [t0] = useState(() => Date.now());
  const [, tique] = useState(0);
  const palco = useRef<HTMLDivElement>(null);
  const termFim = useRef<HTMLDivElement>(null);

  useEffect(() => { const id = setInterval(() => tique((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  // a legenda digita como o balão dele, com a fala no ritmo
  useEffect(() => {
    setN(0);
    if (!leg) return;
    const id = setInterval(() => setN((c) => (c >= leg.length ? c : c + 2)), 28);
    return () => clearInterval(id);
  }, [leg]);
  const sil = useRef(-1);
  useEffect(() => {
    if (!leg || n >= leg.length || !balbucioLigado()) return;
    const k = Math.floor(n / 6);
    if (k !== sil.current) { sil.current = k; silabaDoTexto(leg, n); }
  }, [n, leg]);
  useEffect(() => { termFim.current?.scrollIntoView({ block: 'end' }); }, [linhas, digitando]);

  /** o mouse dele vai até um alvo da tela (data-alvo) */
  const mirar = (alvo: string, clicar = false) => {
    const p = palco.current, el = p?.querySelector(`[data-alvo="${alvo}"]`);
    if (!p || !el) return;
    const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
    setCursor((c) => ({ x: a.left - b.left + Math.min(a.width * 0.5, 120), y: a.top - b.top + Math.min(a.height * 0.5, 40), clique: clicar ? c.clique + 1 : c.clique }));
  };

  useEffect(() => {
    const vivo = { v: true };
    const efeito = (e: Efeito) => setVp((v) => {
      const idx = (no: string) => Math.max(0, maqs.indexOf(no));
      switch (e.tipo) {
        case 'cartoes': return { ...v, cartoes: { tipo: e.tipoObj, itens: e.itens, k: Date.now() } };
        case 'porta': return { ...v, portas: { ...v.portas, [e.no]: [...new Set([...(v.portas[e.no] ?? []), e.porta])] } };
        case 'arquivo': return { ...v, arquivos: { ...v.arquivos, [e.no]: [...(v.arquivos[e.no] ?? []), e.nome].slice(-3) } };
        case 'pacote': return { ...v, pacotes: [...v.pacotes.slice(-3), { id: Date.now(), de: idx(e.de), para: idx(e.para), ok: e.ok }] };
      }
      return v;
    });
    (async () => {
      buddy.dismiss(); buddy.mood('typing');
      setFase('conectando'); setLinhas([]); setVp(VP0); setLeg('');
      await espera(2300, vivo);           // "Marcão está compartilhando a tela…"
      setFase('tela');
      await espera(500, vivo);
      // a página tem figura: ele começa pelo quadro, apontando, e lê a legenda
      if (pagina.figura) {
        buddy.mood('point'); mirar('quadro', true);
        const f = pagina.legenda ? `Antes, o desenho. ${pagina.legenda}` : 'Antes, o desenho: guarda essa figura, que o resto é ela acontecendo.';
        setLeg(f);
        await espera(Math.max(2600, f.length * 32 + 900), vivo);
      }
      for (const p of passos) {
        // fala sem comando entra na hora; com comando, a legenda (o que olhar na
        // saída) só aparece quando a saída aparece
        if (!p.cmd) setLeg(p.fala);
        if (p.cmd) {
          setNoAtual(p.no ?? maqs[0]); buddy.mood('typing');
          await espera(500, vivo); mirar('term', true); await espera(650, vivo);
          const passo = Math.max(1, Math.ceil(p.cmd.length / 40));   // no máximo ~1,6 s digitando
          for (let i = passo; i <= p.cmd.length + passo - 1; i += passo) { setDigitando(p.cmd.slice(0, i)); marcaoDigita(p.cmd.slice(i - passo, i)); await espera(40, vivo); }
          await espera(280, vivo); marcaoDigita('\n');
          setDigitando(''); buddy.mood('point');
          // kubectl: o pedido sai da máquina e vai até a API do cluster, que responde
          if (p.api) {
            efeito({ tipo: 'pacote', de: p.no ?? maqs[0], para: CLUSTER, ok: !/error|refused|not found|forbidden/i.test(p.saida ?? '') });
            mirar(`no:${CLUSTER}`);
            await espera(700, vivo);
          }
          setLinhas((l) => [...l, { k: 'cmd', t: p.cmd!, no: p.no }, ...(p.saida ? p.saida.replace(/\n$/, '').split('\n').map((t): Linha => ({ k: 'out', t })) : [])]);
          setLeg(p.fala);
          efeito(p.efeito);
          if (p.efeito.tipo !== 'nada') {
            await espera(350, vivo);
            mirar(p.efeito.tipo === 'cartoes' ? 'cartoes' : `no:${p.efeito.tipo === 'pacote' ? p.efeito.para : p.efeito.no}`);
          }
        } else mirar('vp');
        await espera(Math.max(1400, p.fala.length * 30 + 900), vivo);
      }
      setFase('fim'); buddy.flash('thumbs', 2500);
    })().catch(() => {});
    return () => { vivo.v = false; buddy.mood('idle'); };
  }, [passos, rodada]); // eslint-disable-line react-hooks/exhaustive-deps

  const seg = Math.floor((Date.now() - t0) / 1000);
  const relogio = `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;
  return (
    <div className="dm-call" role="dialog" aria-label="Demonstração do Marcão">
      <header className="dm-topo">
        <span className="dm-app">◫ Teams<span>ou quase</span></span>
        <span className="dm-quem"><i />Marcão está apresentando · {titulo}</span>
        <span className="dm-rel">{relogio}</span>
        <button className="dm-parar" onClick={onFim}>Parar de assistir</button>
      </header>
      <div className="dm-palco" ref={palco}>
        {fase === 'conectando' && (
          <div className="dm-carregando">
            <div className="dm-roda" />
            <b>Marcão está compartilhando a tela…</b>
            <small>{['conectando ao notebook dele', 'negociando o vídeo', 'quase lá (a internet dele é de plantão)'][Math.min(2, Math.floor((Date.now() - t0) / 800))]}</small>
          </div>
        )}
        {fase !== 'conectando' && (
          <div className="dm-tela">
            <div className="dm-janela">
              <div className="dm-barra"><i /><i /><i /><span>marcao@notebook: ~/sre-journey (demo)</span></div>
              <div className="dm-ide">
                <div className="dm-term" data-alvo="term">
                  <div className="dm-abas">{terminais.map((m) => <span key={m} className={m === noAtual ? 'on' : ''}>{m}</span>)}</div>
                  <div className="dm-linhas">
                    {linhas.map((l, i) => l.k === 'cmd'
                      ? <div key={i} className="dm-cmd">{prompt(l.no)}{l.t}</div>
                      : <div key={i} className="dm-out">{l.t || ' '}</div>)}
                    <div className="dm-cmd" ref={termFim}>{prompt(noAtual)}{digitando}<span className="dm-caret" /></div>
                  </div>
                </div>
                <div className={`dm-vp${pagina.figura ? ' com-quadro' : ''}`} data-alvo="vp">
                  {pagina.figura && (
                    <figure className="dm-quadro" data-alvo="quadro">
                      <img src={`figuras/${pagina.figura}.svg`} alt={pagina.legenda ?? ''} />
                    </figure>
                  )}
                  <div className="dm-maqs" style={{ '--n': maqs.length } as CSSProperties}>
                    {maqs.map((m) => (
                      <div key={m} className={`dm-maq${m === CLUSTER ? ' dm-cluster' : ''}`} data-alvo={`no:${m}`}>
                        {m === CLUSTER ? <div className="dm-api" title="A API do Kubernetes">☸</div> : <div className="dm-srv"><i /><i /><i /></div>}
                        <b>{m === CLUSTER ? 'API do cluster' : m === 'notebook' ? 'notebook do Marcão' : m}</b>
                        <div className="dm-portas">{(vp.portas[m] ?? []).map((p) => <span key={p} className="dm-porta">:{p}</span>)}</div>
                        <div className="dm-arqs">{(vp.arquivos[m] ?? []).map((a, i) => <span key={a + i}>📄 {a}</span>)}</div>
                      </div>
                    ))}
                    {vp.pacotes.map((p) => (
                      <span key={p.id} className={`dm-pacote${p.ok ? '' : ' ruim'}`}
                        style={{ '--de': `${((p.de + 0.5) / maqs.length) * 100}%`, '--para': `${((p.para + 0.5) / maqs.length) * 100}%` } as CSSProperties} />
                    ))}
                  </div>
                  <div className="dm-cartoes" data-alvo="cartoes">
                    {vp.cartoes && (
                      <>
                        <small>{vp.cartoes.tipo}s · resposta da API</small>
                        <div key={vp.cartoes.k}>
                          {vp.cartoes.itens.map((it, i) => (
                            <span key={it.nome} className={`dm-cartao e-${/run|ready|active|1\/1|rodando/i.test(it.estado) ? 'ok' : /crash|err|fail|back/i.test(it.estado) ? 'ruim' : 'meio'}`} style={{ '--i': i } as CSSProperties}>
                              <b>{it.nome}</b><em>{it.estado}</em>
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="dm-cursor" style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}>
              <svg viewBox="0 0 16 22" aria-hidden="true"><path d="M1 1l13 12.5-6 .6 3.6 6.4-2.6 1.3-3.5-6.5L1 19z" /></svg>
              <span className="dm-nome">Marcão</span>
              {cursor.clique > 0 && <i key={cursor.clique} className="dm-clique" />}
            </div>
          </div>
        )}
        {fase === 'fim' && (
          <div className="dm-fim">
            <b>Fim da demonstração</b>
            <p>Agora é você. Anota no caderno o que viu: no desafio não tem replay.</p>
            <div>
              <button className="xpbtn" onClick={() => setRodada((x) => x + 1)}>↻ Ver de novo</button>
              <button className="xpbtn primary" onClick={onFim}>Voltar ao livro ▶</button>
            </div>
          </div>
        )}
        {leg && fase !== 'conectando' && (
          <div className="dm-legenda" aria-live="polite"><b>Marcão:</b> {leg.slice(0, n)}</div>
        )}
      </div>
    </div>
  );
}
