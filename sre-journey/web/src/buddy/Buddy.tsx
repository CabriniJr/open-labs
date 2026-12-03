import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, useWorld } from '../world';
import { useShell } from '../desktop/Desktop';
import { buddy, useBuddy, type Line } from './store';
import { SKINS, SkinSvg, skinOf } from './skins';
import './buddy.css';

// O que cada coisa do 3D é. A representação é o ponto do jogo, então ele
// sempre sabe explicar o que está na tela.
const EXPLICA_3D: (string | Line)[] = [
  { text: 'Cada **rack** é uma máquina: um container de verdade, com IP próprio na rede `sj-net`.', mood: 'point' },
  'Os **LEDs** no rack são processos. Eu leio o `ps` de cada máquina a cada segundo; processo novo, LED novo.',
  'O **anel** em volta do rack é uma porta em LISTEN, que eu tiro do `ss`. Sem anel, ninguém atende.',
  'As **partículas** são conexões TCP que o `tcpdump` viu passar. Verde: alguém atendeu. Vermelha e voltando: recusada.',
  'O **switch** é a bridge da rede, e o **monitor** no canto é você: o seu navegador entrando pelo gateway.',
];

type Seg = { k: 't' | 'b' | 'c'; s: string };
function parse(text: string): Seg[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((p) =>
    p.startsWith('**') ? { k: 'b', s: p.slice(2, -2) } : p.startsWith('`') ? { k: 'c', s: p.slice(1, -1) } : { k: 't', s: p });
}
function typed(segs: Seg[], n: number): ReactNode[] {
  let left = n;
  return segs.map((g, i) => {
    if (left <= 0) return null;
    const part = g.s.slice(0, left); left -= g.s.length;
    return g.k === 'b' ? <b key={i}>{part}</b> : g.k === 'c' ? <code key={i}>{part}</code> : <span key={i}>{part}</span>;
  });
}

type Pos = { r: number; b: number };
const loadPos = (): Pos => { try { return JSON.parse(localStorage.getItem('sj-buddy-pos') || '') as Pos; } catch { return { r: 18, b: 44 }; } };

export function Buddy() {
  const st = useBuddy();
  const snap = useWorld();
  const shell = useShell();
  const skin = skinOf(st.skin);
  const l = snap.level;
  const [pos, setPos] = useState<Pos>(loadPos);
  const [n, setN] = useState(0);
  const hover = useRef(false);
  const drag = useRef<{ x: number; y: number; r: number; b: number; moved: boolean } | null>(null);

  const segs = useMemo(() => parse(st.line?.text ?? ''), [st.line]);
  const total = segs.reduce((a, g) => a + g.s.length, 0);
  const typing = !!st.line && n < total;

  // digitação: o balão cresce conforme ele fala
  useEffect(() => {
    setN(0);
    if (!st.line) return;
    const t = setInterval(() => setN((c) => (c >= total ? c : c + 2)), 26);
    if (st.voice && 'speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(segs.map((g) => g.s).join(''));
      u.lang = 'pt-BR'; u.pitch = skin.pitch; u.rate = 1.1;
      speechSynthesis.speak(u);
    }
    return () => clearInterval(t);
  }, [st.seq]);

  // terminou de falar: segue a fila ou some
  useEffect(() => {
    if (!st.line || typing || st.line.actions) return;
    const wait = st.queue.length ? 1800 + total * 22 : Math.max(5000, total * 45);
    const t = setTimeout(function tick() {
      if (hover.current) { tt = setTimeout(tick, 800); return; }
      if (st.queue.length) buddy.next(); else buddy.dismiss();
    }, wait);
    let tt = t;
    return () => clearTimeout(tt);
  }, [typing, st.seq, st.queue.length]);

  useEffect(() => { localStorage.setItem('sj-buddy-pos', JSON.stringify(pos)); }, [pos]);

  if (st.hidden) return null;

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, r: pos.r, b: pos.b, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    setPos({ r: Math.min(innerWidth - 120, Math.max(0, d.r - dx)), b: Math.min(innerHeight - 150, Math.max(34, d.b - dy)) });
  };
  const onUp = () => {
    const d = drag.current; drag.current = null;
    if (!d || d.moved) return;
    if (st.mood === 'sleep') { buddy.poke(); buddy.say({ text: 'Hã? Tô acordado! Tava só… compilando.', mood: 'shock' }); return; }
    if (st.panel || st.line) buddy.dismiss(); else buddy.panel('menu');
  };

  const pose = st.line?.mood ?? st.mood;
  const top = innerHeight - pos.b - 140;
  const below = top < 300;
  const left = pos.r > innerWidth - 360;
  const open = !!st.line || !!st.panel;
  const hintOk = !!l && !l.completed && l.dicas.length < l.dicasTotal;
  const perguntas = l?.mentor?.perguntas ?? [];

  const opt = (label: ReactNode, run: () => void, sub?: string, disabled?: boolean) => (
    <button className="bd-opt" onClick={run} disabled={disabled}>
      <span className="bd-bullet" /><span>{label}{sub && <small>{sub}</small>}</span>
    </button>
  );

  return (
    <div className={`bd${below ? ' below' : ''}${left ? ' left' : ''}`} style={{ right: pos.r, bottom: pos.b }}>
      {open && (
        <div className="bd-bubble" key={st.panel ?? st.seq} onPointerEnter={() => (hover.current = true)} onPointerLeave={() => (hover.current = false)}
          onClick={() => { if (typing) setN(total); }}>
          <div className="bd-who">{skin.name}<span> · dev sênior</span>
            <button className="bd-x" title="fechar" onClick={(e) => { e.stopPropagation(); buddy.dismiss(); }}>✕</button>
          </div>

          {st.line && (
            <>
              <div className="bd-text">{typed(segs, n)}{typing && <span className="bd-caret" />}</div>
              {!typing && (st.line.actions || st.queue.length > 0) && (
                <div className="bd-actions">
                  {st.line.actions?.map((a, i) => (
                    <button key={i} className={`xpbtn${a.primary ? ' primary' : ''}`} onClick={(e) => { e.stopPropagation(); buddy.dismiss(); a.run(); }}>{a.label}</button>
                  ))}
                  {!st.line.actions && <button className="xpbtn" onClick={(e) => { e.stopPropagation(); buddy.next(); }}>Próximo ▸</button>}
                </div>
              )}
            </>
          )}

          {st.panel === 'menu' && (
            <>
              <div className="bd-text">O que você quer fazer?</div>
              <div className="bd-opts">
                {l && opt('Me dá uma dica', () => api.hint().catch((e) => buddy.say(String(e.message || e))), 'custa a estrela "sem dicas"', !hintOk)}
                {opt('O que eu tô vendo no 3D?', () => buddy.say(EXPLICA_3D))}
                {perguntas.length > 0 && opt('Tenho uma pergunta…', () => buddy.panel('perguntas'))}
                {l && opt('Repete a missão', () => buddy.say([{ text: `**${l.titulo}**: ${l.briefing}`, mood: 'point' }, ...(l.mentor?.intro ?? []).slice(1)]))}
                {!l && opt('Por onde eu começo?', () => { shell.open('niveis'); buddy.say({ text: 'Abre os **Níveis** e escolhe a primeira fase. As máquinas sobem de verdade, na sua máquina.', mood: 'point' }); })}
                {opt('Trocar de visual…', () => buddy.panel('skins'))}
                {opt(st.voice ? 'Desligar a voz' : 'Ligar a voz (robótica, de propósito)', () => { buddy.voice(!st.voice); buddy.say(st.voice ? 'Ok, volto pro texto.' : 'Agora eu falo. Me desculpa antecipadamente.'); })}
                {opt('Fica quieto um pouco', () => buddy.hide(), 'ele espera na bandeja, ao lado do relógio')}
              </div>
            </>
          )}

          {st.panel === 'perguntas' && (
            <>
              <div className="bd-text">Manda.</div>
              <div className="bd-opts">
                {perguntas.map((p, i) => <div key={i}>{opt(p.pergunta, () => buddy.say(p.resposta.map((t, j) => ({ text: t, mood: j === 0 ? 'think' : undefined }))))}</div>)}
                {opt('Voltar', () => buddy.panel('menu'))}
              </div>
            </>
          )}

          {st.panel === 'skins' && (
            <>
              <div className="bd-text">Mesmo sênior, outra roupa:</div>
              <div className="bd-skins">
                {SKINS.map((s) => (
                  <button key={s.id} className={`bd-skin${s.id === st.skin ? ' on' : ''}`}
                    onClick={() => { buddy.skin(s.id); buddy.say({ text: s.hello, mood: 'wave' }); }}>
                    <SkinSvg id={s.id} /><b>{s.name}</b><small>{s.title}</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className={`bd-char st-${pose}${typing ? ' talking' : ''}`} key={`${st.skin}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
        title={`${skin.name}, dev sênior. Clique para conversar, arraste para mudar de lugar.`}>
        <SkinSvg id={st.skin} className="bd-svg" />
      </div>
    </div>
  );
}

/** O ícone da bandeja quando ele foi mandado ficar quieto. */
export function BuddyTray() {
  const st = useBuddy();
  if (!st.hidden) return null;
  return (
    <button className="bd-tray" title={`Chamar o ${skinOf(st.skin).name}`}
      onClick={() => { buddy.show(); buddy.say({ text: 'Voltei. Sentiu falta, né?', mood: 'wave' }); }}>
      <SkinSvg id={st.skin} />
    </button>
  );
}
