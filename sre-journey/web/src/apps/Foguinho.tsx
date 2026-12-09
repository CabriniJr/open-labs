// O foguinho: com sequência de acertos (game/sequencia.ts), o pé do terminal
// (ou o quarto do Marcão, se o jogador escolheu: game/foguinhoLugar.ts) pega
// fogo em pixel art, mais alto a cada nível, e azul no último. Erro apaga
// com fumaça. É um fogo de autômato celular, numa grade pequena
// ampliada sem suavizar: barato (algumas centenas de células por quadro) e o
// laço só roda com fogo aceso.
import { useEffect, useRef, useState } from 'react';
import { NIVEIS, nivelDe, sequencia, useSequencia, type Nivel } from '../game/sequencia';
import { buddy } from '../buddy/store';
import { medals } from '../game/medals';
import { useWorld, world } from '../world';
import { useLugarFogo } from '../game/foguinhoLugar';

const CEL = 4;          // um pixel do fogo, em pixels de tela
const ALTURA = 22;      // linhas da grade
const QUENTE: Record<Nivel, number> = { 0: 0, 1: 14, 2: 22, 3: 30, 4: 36 }; // calor da base
const N = 37;
const quente = Array.from({ length: N }, (_, i) => {
  const t = i / (N - 1);
  const r = Math.min(255, t * 3 * 255), g = Math.max(0, Math.min(255, (t * 3 - 1) * 255)), b = Math.max(0, (t * 3 - 2) * 255);
  return `rgba(${r | 0},${g | 0},${b | 0},${Math.min(1, t * 2.2).toFixed(2)})`;
});
const azul = Array.from({ length: N }, (_, i) => {
  const t = i / (N - 1);
  return `rgba(${Math.max(0, (t * 3 - 2) * 255) | 0},${Math.max(0, Math.min(255, (t * 3 - 1) * 255)) | 0},${Math.min(255, t * 2 * 255) | 0},${Math.min(1, t * 2.2).toFixed(2)})`;
});

// o Foguinho pode estar montado em mais de um terminal (o retrô e o de abas):
// só o primeiro escuta a engine e fala pelo Marcão, senão contaria em dobro
let assinado = false;

export function Foguinho() {
  const s = useSequencia();
  const snap = useWorld();
  const fase = snap.level?.id;

  // os eventos da engine alimentam a sequência; fase nova começa do zero
  const dono = useRef(false);
  useEffect(() => {
    if (assinado) return;
    assinado = true; dono.current = true;
    const off = world.onEvent((e) => sequencia.evento(e));
    return () => { off(); assinado = false; dono.current = false; };
  }, []);
  useEffect(() => { if (dono.current) sequencia.zerar(); }, [fase]);
  // subiu de nível: o Marcão comenta, e os dois últimos viram conquista
  useEffect(() => {
    if (!s.subiu || !dono.current) return;
    const nv = s.subiu.nivel;
    if (nv >= 2) buddy.say({ text: NIVEIS[nv].fala, mood: nv >= 3 ? 'thumbs' : 'point' }, { ifIdle: nv < 3 });
    if (nv >= 3) medals.award('pegando-fogo');
    if (nv >= 4) medals.award('fogo-azul');
  }, [s.subiu?.k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (dono.current && s.apagou && s.apagou.n >= 5) buddy.say(`Apagou. ${s.apagou.n} seguidas era bonito. Lê o erro com calma e volta.`, { ifIdle: true });
  }, [s.apagou?.k]); // eslint-disable-line react-hooks/exhaustive-deps

  const lugar = useLugarFogo();
  return lugar === 'terminal' ? <FogoVisual /> : null;
}

/** O desenho do fogo, com o placar e o letreiro. Fica no terminal ou na
 *  janelinha do Marcão (classe `no-marcao`), conforme a escolha. */
export function FogoVisual({ className = '' }: { className?: string }) {
  const s = useSequencia();
  const nivel = nivelDe(s.n);
  const cv = useRef<HTMLCanvasElement>(null);
  const nivelRef = useRef(nivel); nivelRef.current = nivel;

  // o fogo: cada célula esfria um pouco subindo e venta para o lado
  useEffect(() => {
    if (nivel === 0) return;
    const el = cv.current; if (!el) return;
    let raf = 0, grade = new Uint8Array(0), cols = 0, ultimo = 0;
    const passo = (t: number) => {
      raf = requestAnimationFrame(passo);
      if (t - ultimo < 50) return; // 20 quadros por segundo bastam para fogo de pixel
      ultimo = t;
      const w = Math.max(1, Math.floor(el.clientWidth / CEL));
      if (w !== cols) { cols = w; grade = new Uint8Array(w * ALTURA); el.width = w; el.height = ALTURA; }
      const base = QUENTE[nivelRef.current];
      for (let x = 0; x < cols; x++) grade[(ALTURA - 1) * cols + x] = Math.random() < 0.85 ? base : base >> 1;
      for (let y = 0; y < ALTURA - 1; y++) for (let x = 0; x < cols; x++) {
        const de = grade[(y + 1) * cols + x], vento = (Math.random() * 3) | 0;
        const alvo = y * cols + Math.min(cols - 1, Math.max(0, x - vento + 1));
        grade[alvo] = Math.max(0, de - (Math.random() < 0.55 ? 1 : 2));
      }
      const c = el.getContext('2d')!;
      c.clearRect(0, 0, cols, ALTURA);
      const pal = nivelRef.current >= 4 ? azul : quente;
      for (let y = 0; y < ALTURA; y++) for (let x = 0; x < cols; x++) {
        const v = grade[y * cols + x];
        if (v > 2) { c.fillStyle = pal[Math.min(N - 1, v)]; c.fillRect(x, y, 1, 1); }
      }
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [nivel]);

  // o letreiro de quando sobe de nível, e a fumaça de quando apaga
  const [aviso, setAviso] = useState<{ k: number; texto: string; cls: string } | null>(null);
  useEffect(() => { if (s.subiu && s.subiu.nivel >= 2) setAviso({ k: s.subiu.k, texto: `${NIVEIS[s.subiu.nivel].nome.toUpperCase()}!`, cls: `nv${s.subiu.nivel}` }); }, [s.subiu?.k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.apagou) setAviso({ k: s.apagou.k, texto: `apagou · ${s.apagou.n} seguidas`, cls: 'apagou' }); }, [s.apagou?.k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 1800); return () => clearTimeout(t); }, [aviso]);

  return (
    <>
      {nivel > 0 && <canvas ref={cv} className={`fogo-base nv${nivel} ${className}`} aria-hidden="true" />}
      {s.n > 0 && (
        <div key={s.n} className={`fogo-placar nv${nivel} ${className}`} title={`${s.n} acertos seguidos · recorde ${s.recorde}. Comando que dá certo soma, objetivo soma 3, erro apaga. ls, cd e clear não contam.`}>
          {nivel > 0 ? '🔥' : '✓'} <b>{s.n}</b> <small>{nivel > 0 ? NIVEIS[nivel].nome : 'seguidos'}</small>
        </div>
      )}
      {aviso && <div key={aviso.k} className={`fogo-aviso ${aviso.cls} ${className}`} aria-live="polite">{aviso.texto}</div>}
    </>
  );
}
