import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Window, type Geom } from './Window';
import { reencaixar } from './encaixe';
import { api, useOnline, useWorld, world, type LevelInfo } from '../world';
// o Workspace traz three.js, o editor e o xterm: carrega só quando abre
const Workspace = lazy(() => import('../apps/Workspace').then((m) => ({ default: m.Workspace })));
const Sandbox = lazy(() => import('../apps/Sandbox').then((m) => ({ default: m.Sandbox })));
import { Levels } from '../apps/Levels';
import { Livro } from '../apps/Livro';
import { Retro } from '../apps/Retro';
import { LivroAberto } from '../apps/LivroAberto';
import { ColasApp } from '../apps/Colas';
import { Faculdade } from '../apps/Faculdade';
import { Kit } from '../apps/Kit';
import { Certificacoes } from '../apps/Certificacoes';
import { Progresso } from '../apps/Progresso';
import { Plantao } from '../apps/Plantao';
import { XpFlutuante } from '../apps/XpFlutuante';
import { useProgresso } from '../game/useProgresso';
import { Tims } from '../apps/Tims';
import { Empresa } from '../apps/empresa/Empresa';
import { Chamada } from './Chamada';
import { diagAuto } from '../diag';
import { bipeChamada } from '../som/som';
import './boot.css';
import '../som/som.css';
import { PlayerBandeja, useVigiaMusica } from '../som/Player';
import { plim } from '../som/som';
import { Browser } from '../apps/Browser';
import { LevelDone } from '../apps/LevelDone';
import { Conquistas, MedalToast } from '../apps/Conquistas';
import { Buddy, BuddyTray } from '../buddy/Buddy';
import { useBuddyBrain } from '../buddy/brain';
import { useBuddyTycoon } from '../buddy/tycoon';
import { buddy } from '../buddy/store';
import { useCareer } from '../game/career';
import { Grana, GameOver } from '../apps/Grana';
import { Nuvem } from '../apps/Nuvem';
import { useEco } from '../game/useEco';
import { brl, fmtHoras, horasRestantes } from '../game/eco';
import '../apps/eco.css';
import { TEMAS, proximoTema, setTema, useTema } from '../tema';

export type AppId = 'workspace' | 'sandbox' | 'niveis' | 'livro' | 'faculdade' | 'colas' | 'navegador' | 'conquistas' | 'grana' | 'nuvem' | 'kit' | 'certificacoes' | 'tims' | 'empresa' | 'progresso' | 'plantao' | 'concluida';

const APPS: Record<AppId, { title: string; icon: string; short: string; dialog?: boolean }> = {
  workspace: { title: 'SRE Journey — Workspace', icon: '🧊', short: 'Workspace' },
  niveis: { title: 'Níveis — Campanha', icon: '🗺️', short: 'Níveis' },
  livro: { title: 'Livro do SRE', icon: '📖', short: 'Livro' },
  sandbox: { title: 'Sandbox', icon: '🧪', short: 'Sandbox' },
  colas: { title: 'Colas — o resumo de bolso', icon: '📋', short: 'Colas' },
  faculdade: { title: 'Faculdade — hora da aula', icon: '🎓', short: 'Faculdade' },
  navegador: { title: 'Navegador', icon: '🌐', short: 'Navegador' },
  conquistas: { title: 'Conquistas', icon: '🏆', short: 'Conquistas' },
  grana: { title: 'Carreira & Grana — Banco Bão', icon: '💰', short: 'Grana' },
  nuvem: { title: 'Nuvenzinha — Console', icon: '☁️', short: 'Nuvenzinha' },
  kit: { title: 'Kit — as peças que você construiu', icon: '🧰', short: 'Kit' },
  certificacoes: { title: 'Certificações', icon: '🎓', short: 'Certificações' },
  tims: { title: 'Tims — chat da firma', icon: '💬', short: 'Tims' },
  empresa: { title: 'Empresa — a sua plataforma em prod', icon: '🏢', short: 'Empresa' },
  progresso: { title: 'Progresso — a sua jornada', icon: '📈', short: 'Progresso' },
  plantao: { title: 'Plantão relâmpago', icon: '🚨', short: 'Plantão' },
  concluida: { title: 'Fase concluída', icon: '🏆', short: 'Fase concluída', dialog: true },
};

type Win = { app: AppId; geom: Geom; z: number; min: boolean; max: boolean; arg?: string };

function defaultGeom(app: AppId, tela = { w: innerWidth, h: innerHeight }): Geom {
  const W = tela.w, H = tela.h - 34;
  // tela grande: as janelas crescem junto (até 1,6× o tamanho pensado para 1366×768)
  const k = Math.min(1.6, Math.max(1, Math.min(W / 1366, H / 734)));
  const M = (n: number) => Math.round(n * k);
  switch (app) {
    case 'workspace': return { x: 96, y: 8, w: W - 106, h: H - 16 };
    case 'sandbox': return { x: 120, y: 30, w: Math.min(M(1200), W - 140), h: Math.min(M(720), H - 50) };
    case 'livro': { const w = Math.min(M(980), W - 140), h = Math.min(M(700), H - 20); return { x: Math.max(110, (W - w) / 2), y: 10, w, h }; }
    case 'faculdade': { const w = Math.min(M(1180), W - 120), h = Math.min(M(740), H - 16); return { x: Math.max(100, (W - w) / 2), y: 8, w, h }; }
    case 'colas': { const w = Math.min(M(440), W - 40), h = Math.min(M(640), H - 20); return { x: Math.max(110, W - w - 20), y: 10, w, h }; }
    case 'niveis': { const w = Math.min(M(720), W - 40), h = Math.min(M(560), H - 40); return { x: (W - w) / 2, y: Math.max(10, (H - h) / 2), w, h }; }
    case 'navegador': { const w = Math.min(M(960), W - 140), h = Math.min(M(640), H - 60); return { x: Math.max(110, W - w - 40), y: 30, w, h }; }
    case 'conquistas': { const w = Math.min(M(820), W - 140), h = Math.min(M(620), H - 40); return { x: Math.max(110, (W - w) / 2), y: 20, w, h }; }
    case 'grana': { const w = Math.min(M(560), W - 40), h = Math.min(M(680), H - 20); return { x: Math.max(110, W - w - 30), y: 10, w, h }; }
    case 'plantao': { const w = Math.min(M(460), W - 40), h = Math.min(M(300), H - 40); return { x: Math.max(110, (W - w) / 2), y: Math.max(10, (H - h) / 3), w, h }; }
    case 'progresso': { const w = Math.min(M(760), W - 140), h = Math.min(M(620), H - 30); return { x: Math.max(110, (W - w) / 2), y: 14, w, h }; }
    case 'certificacoes': { const w = Math.min(M(760), W - 140), h = Math.min(M(640), H - 30); return { x: Math.max(110, (W - w) / 2), y: 14, w, h }; }
    case 'kit': { const w = Math.min(M(720), W - 140), h = Math.min(M(620), H - 40); return { x: Math.max(110, (W - w) / 2), y: 20, w, h }; }
    case 'nuvem': { const w = Math.min(M(820), W - 140), h = Math.min(M(700), H - 20); return { x: Math.max(110, (W - w) / 2), y: 10, w, h }; }
    case 'tims': { const w = Math.min(M(820), W - 140), h = Math.min(M(560), H - 40); return { x: Math.max(110, W - w - 30), y: 20, w, h }; }
    case 'empresa': { const w = Math.min(M(1000), W - 120), h = Math.min(M(860), H - 16); return { x: Math.max(100, (W - w) / 2), y: 8, w, h }; }
    case 'concluida': { const w = Math.min(M(460), W - 20); return { x: (W - w) / 2, y: Math.max(20, H / 2 - 230), w, h: 420 }; }
  }
}

type Shell = {
  open: (app: AppId, arg?: string) => void;
  close: (app: AppId) => void;
  balloon: (title: string, body: ReactNode, alerta?: boolean) => void;
  /** o app troca o próprio título/ícone (a aula é Faculdade no tutorial, PDI depois) */
  rotular: (app: AppId, r: Partial<{ title: string; icon: string; short: string }> | null) => void;
  /** fixa a janela por cima das outras (o navegador com a doc, ao lado do terminal) */
  fixar: (app: AppId, on: boolean) => void;
  fixado: (app: AppId) => boolean;
};
const ShellCtx = createContext<Shell>(null!);
export const useShell = () => useContext(ShellCtx);

export function Desktop() {
  const [wins, setWins] = useState<Partial<Record<AppId, Win>>>({});
  const [focus, setFocus] = useState<AppId | null>(null);
  const [menu, setMenu] = useState(false);
  const [bal, setBal] = useState<{ title: string; body: ReactNode; k: number; alerta?: boolean } | null>(null);
  const zTop = useRef(10);
  const snap = useWorld();
  const online = useOnline();
  const career = useCareer();
  const eco = useEco();
  useBuddyBrain(snap, career);
  useBuddyTycoon();
  useVigiaMusica();
  // a intro: até ela acabar, o desktop fica embaixo, sem o Marcão; depois monta
  // o desktop monta depois do login: ícones entrando um a um, e o Marcão liga
  const [montando, setMontando] = useState(true);
  const [chamada, setChamada] = useState<'tocando' | 'atendida' | 'recusada' | 'desistiu'>('recusada');
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => setTimeout(() => plim((i % 4) * 2), 200 + i * 150));
    const a = setTimeout(() => setMontando(false), 2600);
    const b = setTimeout(() => setChamada('tocando'), 3200);
    if (diagAuto) setTimeout(() => { setChamada('atendida'); open('workspace'); }, 3600);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const atender = () => { bipeChamada(true); if (buddy.s.hidden) buddy.show(); setChamada('atendida'); };
  const recusar = () => {
    bipeChamada(false);
    if (tentativa >= 2) {
      setChamada('desistiu');
      buddy.fora();
      balloon('💬 Marcão', 'Beleza, fica aí sozinho. Quando precisar, me liga pela bandeja (o ícone dele lá embaixo).');
      return;
    }
    setChamada('recusada');
    setTimeout(() => { setTentativa((t) => t + 1); setChamada('tocando'); }, 25_000);
  };

  const open = useCallback((app: AppId, arg?: string) => {
    setWins((ws) => {
      const cur = ws[app];
      const z = ++zTop.current + (APPS[app].dialog ? 1000 : 0);
      return { ...ws, [app]: cur ? { ...cur, min: false, z, arg: arg ?? cur.arg } : { app, geom: defaultGeom(app), z, min: false, max: false, arg } };
    });
    setFocus(app);
    setMenu(false);
  }, []);
  const close = useCallback((app: AppId) => {
    setWins((ws) => { const n = { ...ws }; delete n[app]; return n; });
    setFocus((f) => (f === app ? null : f));
  }, []);
  // a tela mudou de tamanho: reencaixa as janelas abertas
  const tela = useRef({ w: innerWidth, h: innerHeight });
  useEffect(() => {
    let t = 0;
    const onResize = () => {
      clearTimeout(t);
      t = window.setTimeout(() => {
        const antes = tela.current, agora = { w: innerWidth, h: innerHeight };
        if (antes.w === agora.w && antes.h === agora.h) return;
        tela.current = agora;
        setWins((ws) => {
          const n: typeof ws = {};
          for (const [k, w] of Object.entries(ws) as [AppId, Win][]) {
            n[k] = { ...w, geom: reencaixar(w.geom, defaultGeom(k, antes), defaultGeom(k, agora), agora.w, agora.h) };
          }
          return n;
        });
      }, 120);
    };
    addEventListener('resize', onResize);
    return () => { removeEventListener('resize', onResize); clearTimeout(t); };
  }, []);
  const patch = (app: AppId, p: Partial<Win>) => setWins((ws) => (ws[app] ? { ...ws, [app]: { ...ws[app]!, ...p } } : ws));

  const balloonT = useRef<number>(0);
  const balloon = useCallback((title: string, body: ReactNode, alerta?: boolean) => {
    setBal({ title, body, k: Date.now(), alerta });
    clearTimeout(balloonT.current);
    balloonT.current = window.setTimeout(() => setBal(null), alerta ? 9000 : 5500);
  }, []);
  const [rotulos, setRotulos] = useState<Partial<Record<AppId, Partial<{ title: string; icon: string; short: string }>>>>({});
  const rotular = useCallback((app: AppId, r: Partial<{ title: string; icon: string; short: string }> | null) =>
    setRotulos((x) => { const n = { ...x }; if (r) n[app] = r; else delete n[app]; return n; }), []);
  const rot = (app: AppId) => ({ ...APPS[app], ...rotulos[app] });
  const [fixos, setFixos] = useState<Set<AppId>>(new Set());
  const fixar = useCallback((app: AppId, on: boolean) => setFixos((f) => { const n = new Set(f); if (on) n.add(app); else n.delete(app); return n; }), []);
  const shell: Shell = { open, close, balloon, rotular, fixar, fixado: (app) => fixos.has(app) };

  // papel de parede da pessoa (-papel-de-parede na engine), se houver
  useEffect(() => {
    fetch('/papel-de-parede', { method: 'HEAD' }).then((r) => {
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/')) return;
      document.body.style.setProperty('--wall', 'url(/papel-de-parede)');
      document.body.classList.add('wall-user');
    }).catch(() => {});
  }, []);

  // o papel de parede da empresa onde você trabalha (ganho na contratação)
  const empAtual = (eco as unknown as { plataforma?: { empresa?: string } } | undefined)?.plataforma?.empresa ?? '';
  useEffect(() => {
    for (const c of [...document.body.classList]) if (c.startsWith('wall-emp-')) document.body.classList.remove(c);
    if (empAtual) document.body.classList.add(`wall-emp-${empAtual}`);
  }, [empAtual]);

  // primeira tela: a campanha aberta no desktop
  useEffect(() => { open('niveis'); }, [open]);

  // eventos reais viram balões na bandeja (quando o Marcão está escondido;
  // senão ele mesmo conta)
  useEffect(() => world.onEvent((e) => {
    if (!buddy.s.hidden) return;
    if (e.kind === 'listen') balloon('🔌 Nova porta encontrada', <><b>{e.node}</b> está ouvindo em <code>:{e.port}</code>. O socket acendeu no mapa.</>);
    else if (e.kind === 'objective') balloon('✅ Objetivo concluído', e.text);
    else if (e.kind === 'ssh') balloon('🔑 Nova aba', <>Você entrou no <b>{e.node}</b> por ssh: a aba dele abriu no terminal.</>);
    else if (e.kind === 'grana') return; // dinheiro avisa sempre (abaixo)
    else if (e.kind === 'conn' && !e.ok) balloon('⛔ Conexão recusada', <>{e.from} tentou <b>{e.node}:{e.port}</b>, mas ninguém estava ouvindo.</>);
  }), [balloon]);

  // o Marcão pede para abrir um app (botão na fala dele)
  useEffect(() => {
    const f = (e: Event) => { const app = (e as CustomEvent).detail as AppId; if (app in APPS) open(app); };
    window.addEventListener('sj-abrir', f);
    return () => window.removeEventListener('sj-abrir', f);
  }, [open]);

  // cada comando gasta horas: a etiqueta sobe da carteira e some
  const [gasto, setGasto] = useState<{ texto: string; k: number } | null>(null);
  useEffect(() => world.onEvent((e) => {
    if (e.kind !== 'tempo') return;
    setGasto({ texto: e.text.split(' (')[0], k: Date.now() });
  }), []);
  useEffect(() => {
    if (!gasto) return;
    const t = window.setTimeout(() => setGasto(null), 2700);
    return () => clearTimeout(t);
  }, [gasto]);

  // dinheiro e prod avisam mesmo com o Marcão na tela: é o tycoon
  useEffect(() => world.onEvent((e) => {
    if (e.kind === 'tims' || (e.kind === 'grana' && (e.text ?? '').startsWith('Tims: '))) {
      plim();
      balloon('💬 Tims', <>{(e.text ?? '').replace(/^Tims: /, '')} <button className="linkbtn" onClick={() => open('tims')}>Abrir o Tims</button></>);
      return;
    }
    if (e.kind === 'grana') {
      const t = e.text ?? '';
      const prod = /^ALERTA|^Cliente reclamou/.test(t);
      balloon(e.ok ? '💰 Grana' : prod ? '🚨 Prod pegando fogo' : '🚨 Grana', prod ? <>{t} <button className="linkbtn" onClick={() => open('nuvem')}>Abrir a Nuvenzinha</button></> : t, !e.ok);
    }
  }), [balloon, open]);

  // fase concluída: abre o diálogo uma vez
  const wasDone = useRef<string | null>(null);
  useEffect(() => {
    const l = snap.level;
    if (l?.completed && wasDone.current !== l.id) { wasDone.current = l.id; setTimeout(() => open('concluida'), 700); }
    if (l && !l.completed && wasDone.current === l.id) wasDone.current = null;
  }, [snap.level, open]);

  const [clock, setClock] = useState(() => new Date());
  const prog = useProgresso();
  const [vencidas, setVencidas] = useState(0);
  useEffect(() => {
    const ver = () => api.plantao().then((i) => setVencidas(i.vencidas)).catch(() => {});
    ver();
    return world.onEvent((e) => { if (e.kind === 'level' || e.kind === 'xp') ver(); });
  }, []);
  useEffect(() => { const t = setInterval(() => setClock(new Date()), 15000); return () => clearInterval(t); }, []);

  // a parte 1 do tutorial é só terminal: o Workspace vira o monitor retrô e o
  // Livro (e a aula) abrem como um livro por cima da tela, não como janela
  const [infos, setInfos] = useState<LevelInfo[]>([]);
  useEffect(() => { api.levels().then(setInfos).catch(() => {}); }, [snap.level?.id, snap.level?.completed]);
  const soTerminal = (id?: string) => !!id && infos.find((x) => x.id === id)?.interface === 'terminal';
  const emTerminal = snap.level?.interface === 'terminal';
  const comoLivro = (app: AppId, arg?: string) =>
    (app === 'faculdade' && soTerminal(arg)) || (app === 'livro' && soTerminal(arg ?? snap.level?.id));

  const order = Object.keys(APPS) as AppId[];
  const stars = snap.level?.completed ? snap.level.stars : 0;

  return (
    <ShellCtx.Provider value={shell}>
      <div className={`desk${montando ? ' montando' : ''}`} onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('.menu, .start')) setMenu(false); }}>
        <XpFlutuante />
        <div className="icons">
          <DeskIcon ico="🧊" label="SRE Journey" onOpen={() => open('workspace')} />
          <DeskIcon ico="🗺️" label="Níveis" onOpen={() => open('niveis')} />
          <DeskIcon ico="📖" label="Livro" onOpen={() => open('livro')} />
          <DeskIcon ico="🧪" label="Sandbox" onOpen={() => open('sandbox')} />
          <DeskIcon ico="📋" label="Colas" onOpen={() => open('colas')} />
          <DeskIcon ico="🌐" label="Navegador" onOpen={() => open('navegador')} />
          <DeskIcon ico="🏆" label="Conquistas" onOpen={() => open('conquistas')} />
          <DeskIcon ico="💰" label="Grana" onOpen={() => open('grana')} />
          <DeskIcon ico="☁️" label="Nuvenzinha" onOpen={() => open('nuvem')} />
          <DeskIcon ico="🧰" label="Kit" onOpen={() => open('kit')} />
          <DeskIcon ico="🎓" label="Certificações" onOpen={() => open('certificacoes')} />
          <DeskIcon ico="💬" label="Tims" onOpen={() => open('tims')} />
          <DeskIcon ico="🏢" label="Empresa" onOpen={() => open('empresa')} />
          <DeskIcon ico="📈" label="Progresso" onOpen={() => open('progresso')} />
          <DeskIcon ico="🚨" label="Plantão" selo={vencidas} onOpen={() => open('plantao')} />
          <DeskIcon ico="🗑️" label="Lixeira" onOpen={() => balloon('🗑️ Lixeira', <>Vazia. Por enquanto. Aqui vão parar os <code>kubectl edit</code> que você vai se arrepender de ter feito.</>)} />
        </div>

        {order.map((app) => {
          const w = wins[app];
          if (!w) return null;
          if (app === 'workspace' && emTerminal) return w.min ? null : <Retro key="retro" />;
          if (comoLivro(app, w.arg)) {
            return (
              <LivroAberto key={app} onClose={() => close(app)}>
                {app === 'livro' ? <Livro inicial={w.arg} /> : <Faculdade fase={w.arg} />}
              </LivroAberto>
            );
          }
          const a = rot(app);
          return (
            <Window key={app} title={a.title} icon={a.icon} geom={w.geom} z={w.z + (fixos.has(app) ? 3000 : 0)} min={w.min} max={w.max} dialog={a.dialog}
              active={focus === app}
              onFocus={() => { if (focus !== app) { patch(app, { z: ++zTop.current + (a.dialog ? 1000 : 0) }); setFocus(app); } }}
              onGeom={(geom) => patch(app, { geom })}
              onMin={() => { patch(app, { min: true }); setFocus(null); }}
              onMax={() => patch(app, { max: !w.max })}
              onClose={() => close(app)}>
              {app === 'workspace' && <Suspense fallback={<div className="ws-loading">carregando o workspace…</div>}><Workspace /></Suspense>}
              {app === 'sandbox' && <Suspense fallback={<div className="ws-loading">ligando a sandbox…</div>}><Sandbox /></Suspense>}
              {app === 'niveis' && <Levels />}
              {app === 'livro' && <Livro inicial={w.arg} />}
              {app === 'colas' && <ColasApp />}
              {app === 'faculdade' && <Faculdade fase={w.arg} />}
              {app === 'navegador' && <Browser initial={w.arg} />}
              {app === 'conquistas' && <Conquistas />}
              {app === 'grana' && <Grana />}
              {app === 'nuvem' && <Nuvem />}
              {app === 'kit' && <Kit />}
              {app === 'certificacoes' && <Certificacoes />}
              {app === 'progresso' && <Progresso />}
              {app === 'plantao' && <Plantao />}
              {app === 'tims' && <Tims />}
              {app === 'empresa' && <Empresa />}
              {app === 'concluida' && <LevelDone />}
            </Window>
          );
        })}
      </div>

      {(chamada === 'atendida' || chamada === 'desistiu') && <Buddy />}
      {chamada === 'tocando' && <Chamada tentativa={tentativa} onAtender={atender} onRecusar={recusar} />}
      <MedalToast />
      <GameOver />

      {bal && (
        <div className={`balloon${bal.alerta ? ' alerta' : ''}`} key={bal.k} role={bal.alerta ? 'alert' : 'status'}>
          <button className="bx" onClick={() => setBal(null)}>✕</button>
          <b className="btitle">{bal.title}</b>
          <div>{bal.body}</div>
        </div>
      )}

      {menu && (
        <div className="menu">
          <div className="mhead"><div className="ava">🧑‍💻</div><div>aluno{career && <div className="mrank">{eco?.cargoAtual.nome ?? career.rank} · {career.xp} XP</div>}</div></div>
          <div className="mcols">
            <div className="mc1">
              <MenuItem ico="🧊" label="Workspace" sub="editor · mapa 3D · terminais" onClick={() => open('workspace')} />
              <MenuItem ico="🗺️" label="Níveis" sub="a campanha" onClick={() => open('niveis')} />
              <MenuItem ico="📖" label="Livro do SRE" sub="o que você já aprendeu" onClick={() => open('livro')} />
              <MenuItem ico="🧪" label="Sandbox" sub="máquina livre para mexer à vontade" onClick={() => open('sandbox')} />
              <MenuItem ico="📋" label="Colas" sub="os comandos de bolso, comprados com estrelas" onClick={() => open('colas')} />
              <MenuItem ico="🌐" label="Navegador" sub="as UIs das suas máquinas" onClick={() => open('navegador')} />
              <MenuItem ico="🏆" label="Conquistas" sub="medalhas e roupas do Marcão" onClick={() => open('conquistas')} />
              <MenuItem ico="💰" label="Carreira & Grana" sub="saldo, entrevistas, extrato" onClick={() => open('grana')} />
              <MenuItem ico="☁️" label="Nuvenzinha" sub="o que você pôs em prod" onClick={() => open('nuvem')} />
              <MenuItem ico="💬" label="Tims" sub="o chat da firma: times, alertas, Marcão" onClick={() => open('tims')} />
              <MenuItem ico="🏢" label="Empresa" sub="a plataforma que você montou" onClick={() => open('empresa')} />
              <MenuItem ico="📈" label="Progresso" sub="tudo o que você já fez" onClick={() => open('progresso')} />
              <MenuItem ico="🚨" label="Plantão relâmpago" sub={vencidas ? `${vencidas} revisões vencendo` : 'treine o que já viu'} onClick={() => open('plantao')} />
            </div>
            <div className="mc2">
              <MenuItem ico="🧠" label="Meu Cluster" sub="Ato 2" disabled />
              <MenuItem ico="📦" label="Repositório Git" sub="Ato 5" disabled />
              <MenuItem ico="🐙" label="Argo CD" sub="Ato 6" disabled />
              <MenuItem ico="📈" label="Observabilidade" sub="Ato 7" disabled />
            </div>
          </div>
          <div className="mfoot">
            <SeletorTema />
            {snap.level && <MenuItem ico="🔄" label="Reiniciar fase" onClick={() => { setMenu(false); api.start(snap.level!.id).catch((e) => balloon('Erro', String(e))); }} />}
            <MenuItem ico="⏻" label="Desligar o cluster" onClick={() => { setMenu(false); balloon('⏻ Desligar o cluster?', 'Você ainda nem montou um. Volte no Ato 2. 😄'); }} />
          </div>
        </div>
      )}

      <div className={`task${montando ? ' montando' : ''}`}>
        <button className="start" onClick={() => setMenu((m) => !m)}><span className="cube" />iniciar</button>
        <div className="tasks">
          {order.filter((a) => wins[a]).map((app) => {
            const w = wins[app]!;
            const on = focus === app && !w.min;
            return (
              <button key={app} className={`tbtn${on ? ' on' : ''}`}
                onClick={() => (on ? (patch(app, { min: true }), setFocus(null)) : open(app))}>
                <span>{rot(app).icon}</span><span className="tl">{rot(app).short}</span>
              </button>
            );
          })}
        </div>
        <div className="tray">
          <PlayerBandeja />
          <BotaoTema />
          <BuddyTray />
          {eco && (
            <button className={`carteira${eco.caixa < 0 ? ' neg' : ''}`} onClick={() => open('grana')} title={`dia de 8 h de trabalho: cada comando gasta horas${eco.correndo ? "" : " · relógio parado"}`}>
              💰 {brl(eco.caixa)} <span className="cdia">dia {Math.floor(eco.dia) + 1} · ⏱ {fmtHoras(horasRestantes(eco.dia))}</span>
              {gasto && <span className="gasto" key={gasto.k}>⏱ {gasto.texto}</span>}
            </button>
          )}
          <span title={online ? 'engine conectada' : 'engine desconectada'} className={online ? 'net on' : 'net'}>{online ? '🟢' : '🔴'}</span>
          {snap.nodes.length > 0 && (() => {
            const used = snap.nodes.reduce((a, n) => a + n.memMB, 0);
            const res = snap.nodes.reduce((a, n) => a + n.memMaxMB, 0);
            return <span className="ram" title={`RAM em uso pelas máquinas: ${used} MB · reservado pela fase: ${res} MB · teto do jogo: ${snap.memMaxMB} MB`}>🧠 {used} MB / {(snap.memMaxMB / 1024).toFixed(0)} GB</span>;
          })()}
          {snap.level && <span title="estrelas da fase">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</span>}
          {prog && <span className="tb-xp" title={`${prog.capitulo.cargo} · ${prog.xp} XP`}><i style={{ width: `${Math.round(Math.min(1, prog.frac) * 100)}%` }} /></span>}
          <span className="clock">{clock.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>
    </ShellCtx.Provider>
  );
}

function DeskIcon({ ico, label, onOpen, selo }: { ico: string; label: string; onOpen: () => void; selo?: number }) {
  // mouse abre com duplo clique (como no XP); dedo e caneta, com um toque só
  const toque = useRef(false);
  return (
    <button className="icon" onPointerDown={(e) => (toque.current = e.pointerType !== 'mouse')}
      onClick={() => toque.current && onOpen()} onDoubleClick={() => !toque.current && onOpen()}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <span className="ico">{ico}</span><span className="il">{label}</span>{selo ? <span className="selo">{selo}</span> : null}
    </button>
  );
}

/** Claro, escuro ou OLED, no rodapé do menu iniciar. */
function SeletorTema() {
  const tema = useTema();
  return (
    <div className="mtema" onClick={(e) => e.stopPropagation()}>
      <span>Tema</span>
      <div className="mtema-ops" role="radiogroup" aria-label="Tema">
        {TEMAS.map((t) => (
          <button key={t.id} role="radio" aria-checked={tema === t.id} className={tema === t.id ? 'on' : ''} title={t.desc} onClick={() => setTema(t.id)}>
            <span aria-hidden>{t.ico}</span>{t.nome}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Na bandeja: um clique passa para o próximo tema. */
function BotaoTema() {
  const tema = useTema();
  const atual = TEMAS.find((t) => t.id === tema)!;
  const prox = TEMAS.find((t) => t.id === proximoTema(tema))!;
  return (
    <button className="tema-btn" onClick={() => setTema(prox.id)} title={`Tema ${atual.nome} · clique para ${prox.nome}`} aria-label={`Tema ${atual.nome}; mudar para ${prox.nome}`}>
      {atual.ico}
    </button>
  );
}

function MenuItem({ ico, label, sub, onClick, disabled }: { ico: string; label: string; sub?: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <div className={`mi${disabled ? ' dis' : ''}`} onClick={disabled ? undefined : onClick}>
      <span className="mico">{ico}</span>
      <span><span className="ml">{label}</span>{sub && <span className="ms">{disabled ? '🔒 ' : ''}{sub}</span>}</span>
    </div>
  );
}
