// 🏢 Empresa: a sua empresa viva, em pixel art, com o ano passando e os
// times contratando. Passe o mouse num minion: ele pula e fala (conforme o
// time está: de boa, pegando fogo ou agindo no alerta). Embaixo, os placares
// e a sala de servidores: cada vaga é uma capacidade de plataforma que só
// entra em prod depois de aprender de verdade (a fase do desafio feita).
import { useEffect, useRef, useState } from 'react';
import { empresaApi, type EmpresaInfo } from '../../game/empresa';
import { useEco } from '../../game/useEco';
import { brl } from '../../game/eco';
import { useShell } from '../../desktop/Desktop';
import { NOME_ESTAGIO, W, calendario, falaDe, montarCena, quemEsta, type Cena, type Minion } from './cena';
import { pintar } from './pixel';
import './empresa.css';

type Hover = { m: Minion; desde: number; vez: number };

export function Empresa() {
  const eco = useEco();
  const [info, setInfo] = useState<EmpresaInfo | null>(null);
  const [erro, setErro] = useState('');
  const shell = useShell();
  const chave = eco ? `${Math.floor(eco.dia * 8)}:${JSON.stringify((eco as unknown as { plataforma?: unknown }).plataforma ?? null).length}` : '';
  useEffect(() => { empresaApi.info().then(setInfo).catch(() => {}); }, [chave]);

  const cv = useRef<HTMLCanvasElement>(null);
  const infoRef = useRef(info); infoRef.current = info;
  const diaRef = useRef(0); diaRef.current = info?.dia ?? 0;
  const cena = useRef<Cena | null>(null);
  const mouse = useRef<{ x: number; y: number } | null>(null);
  const hoverRef = useRef<Hover | null>(null);
  const vezes = useRef(0);
  const [hover, setHover] = useState<Hover | null>(null);
  const [tam, setTam] = useState({ w: W, h: 140 });
  // a câmera: empresa pequena aparece grande; conforme cresce, afasta
  const caixa = useRef<HTMLDivElement>(null);
  const [larg, setLarg] = useState(960);
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(() => setLarg(el.clientWidth - 24)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ESCALA = Math.max(2, Math.min(6, Math.floor(larg / tam.w)));

  useEffect(() => {
    let raf = 0;
    const loop = (ms: number) => {
      const t = ms / 1000;
      const el = cv.current, i = infoRef.current;
      if (el) {
        const c = montarCena(i, t, diaRef.current); cena.current = c;
        if (el.height !== c.H || el.width !== c.W) { el.height = c.H; el.width = c.W; setTam({ w: c.W, h: c.H }); }
        // quem está sob o mouse (re-testa a cada quadro: eles andam)
        const ms2 = mouse.current, achou = ms2 ? quemEsta(c, ms2.x, ms2.y) : null;
        const h = hoverRef.current;
        if ((achou?.id ?? null) !== (h?.m.id ?? null)) {
          const novo = achou ? { m: achou, desde: t, vez: vezes.current++ } : null;
          hoverRef.current = novo; setHover(novo);
        } else if (h && achou) h.m = achou;
        const ctx = el.getContext('2d');
        if (ctx) pintar(ctx, c, t, hoverRef.current ? { id: hoverRef.current.m.id, desde: hoverRef.current.desde } : undefined);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    mouse.current = { x: ((e.clientX - b.left) / b.width) * tam.w, y: ((e.clientY - b.top) / b.height) * tam.h };
  };
  const palco = (
    <div className="emp-palco" style={{ width: tam.w * ESCALA, height: tam.h * ESCALA }}>
      <canvas ref={cv} width={tam.w} height={tam.h} style={{ width: tam.w * ESCALA, height: tam.h * ESCALA, cursor: hover ? 'pointer' : 'default' }} className="emp-cena"
        onPointerMove={mover} onPointerLeave={() => { mouse.current = null; }} />
      {hover && (
        <div className="emp-fala" style={{ left: (hover.m.x + 4) * ESCALA, top: (hover.m.y - 4) * ESCALA }}>
          <b>{hover.m.nome}</b>{hover.m.time ? <small> · {info?.placar.times.find((t) => t.time === hover.m.time)?.nome}</small> : <small> · {PAPEL[hover.m.papel]}</small>}
          <div>{falaDe(hover.m, hover.vez, cena.current ?? undefined)}</div>
        </div>
      )}
    </div>
  );
  if (!info) {
    return (
      <div className="emp" ref={caixa}>
        <header className="emp-cab"><b>🏚️ A garagem</b><span className="emp-est">só você, o PC e um rack improvisado</span></header>
        {palco}
        <p>Por enquanto é freela da garagem: primeiro rodar na máquina. Quando chegar a Júnior I, as propostas de empresa aparecem no 💬 Tims.</p>
        <button className="xpbtn" onClick={() => shell.open('tims')}>Abrir o Tims</button>
      </div>
    );
  }
  const p = info.placar;
  const total = p.times.reduce((a, t) => a + t.devs, 0);
  const estagio = cena.current?.estagio ?? info.empresa.porte ?? 'pequena';
  const colocar = async (vaga: string) => {
    setErro('');
    try { await empresaApi.colocar(vaga); setInfo(await empresaApi.info()); } catch (e) { setErro(String(e).replace(/^Error: /, '')); }
  };
  return (
    <div className="emp" ref={caixa}>
      <header className="emp-cab">
        <b>🏢 {info.empresa.nome}</b>
        <span className="emp-cal">{calendario(info.ano, info.mes, info.diaDoMes)}</span>
        <span className="emp-est" title="o escritório muda conforme a empresa cresce">{NOME_ESTAGIO[estagio]} · {total} devs</span>
        <span className={`emp-orc${p.custo > p.orcamento ? ' estourou' : ''}`} title="o que estoura sai do seu bônus no fim do mês">plataforma {brl(p.custo)} / {brl(p.orcamento)} por mês</span>
      </header>
      {palco}
      <div className="emp-times">
        {p.times.map((t) => (
          <div key={t.time} className={`emp-time${t.evento ? (t.alerta ? ' alerta' : ' fogo') : ''}`}>
            <b>{t.nome} <small>{t.devs} devs</small></b>
            <span title={t.visivel ? 'medido pela observabilidade' : 'sem observabilidade ninguém sabe'}>SLA {t.visivel ? `${t.sla.toFixed(1)}%` : '??'}</span>
            <span title="horas por semana que o time gasta fazendo na mão (cresce com o time)">toil {Math.round(t.toil)} h/sem</span>
            <span title="deploys por semana">{t.deploys} deploys/sem</span>
            {t.evento && <em>{t.alerta ? '🔔 alerta no canal do time: estão agindo' : '🔥 problema, e ninguém sabe o que é'}</em>}
          </div>
        ))}
      </div>
      <div className="emp-vagas">
        <b>Sala de servidores</b>
        {info.vagas.map((v) => (
          <div key={v.id} className="emp-vaga">
            <span className="emp-v-tit">{v.peca ? (v.peca.saude > 0 ? '🟢' : '🔴') : '⬚'} {v.titulo}</span>
            <small>{v.descricao} · {brl(v.custo)}/mês{v.peca?.extra ? ` + ${brl(v.peca.extra)}` : ''}{v.peca ? ` · adoção ${Math.round((p.adocao[v.id] ?? 0) * 100)}%` : ''}</small>
            {!v.peca && (v.liberada
              ? <button className="xpbtn" onClick={() => colocar(v.id)}>Colocar em prod</button>
              : <button className="xpbtn" onClick={() => shell.open('niveis')} title="primeiro aprenda de verdade">🔒 Aprenda antes: Níveis</button>)}
            {v.peca && v.peca.saude <= 0 && <button className="xpbtn" onClick={() => shell.open('tims')}>Quebrou: decidir no Tims</button>}
          </div>
        ))}
        {erro && <div className="tims-erro">{erro}</div>}
      </div>
    </div>
  );
}

const PAPEL: Record<string, string> = { pm: 'produto', design: 'design', estag: 'estagiário(a)', ops: 'facilities', marcao: 'gerente de plataforma (de novo)', dev: 'dev', noc: 'plantão do command center', ferias: 'saindo de férias', voce: 'dono da garagem' };
