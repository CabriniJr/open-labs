// O player da bandeja: a trilha do jogo ou o Spotify da sua máquina.
// Quando o player da máquina toca, a trilha do jogo sai de cena sozinha.
import { useEffect, useRef, useState } from 'react';
import { abafarMusica, pararMusica, setVolumes, tocarMusica, volumes } from './som';
import { setEstadoMusica, useMusica, type Tocando } from './estado';

const TRILHA_KEY = 'sj-trilha';
export const trilhaLigada = () => localStorage.getItem(TRILHA_KEY) !== 'nao';

/** Vigia o player da máquina (a cada 3 s) e abafa a trilha quando ele toca. */
export function useVigiaMusica() {
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      const t: Tocando | null = await fetch('/api/player').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!vivo) return;
      setEstadoMusica({ maquina: t });
      abafarMusica(t?.status === 'Playing');
    };
    void ler();
    const id = setInterval(ler, 3000);
    return () => { vivo = false; clearInterval(id); };
  }, []);
}

async function controlar(acao: 'play-pause' | 'next' | 'previous') {
  await fetch(`/api/player/${acao}`, { method: 'POST' }).catch(() => {});
}

export function PlayerBandeja() {
  const m = useMusica();
  const [aberto, setAberto] = useState(false);
  const [vol, setVol] = useState(volumes());
  const t = m.maquina;
  const nomePlayer = t ? (t.player === 'spotify' ? 'Spotify' : t.player.charAt(0).toUpperCase() + t.player.slice(1)) : '';
  const icone = m.fonte === 'maquina' ? '🎧' : m.fonte === 'jogo' ? '🎵' : '🔇';
  const titulo = m.fonte === 'maquina' ? `${t!.titulo} · ${t!.artista}` : m.fonte === 'jogo' ? 'Trilha do jogo (lo-fi gerado)' : 'sem música';
  const alternarTrilha = () => {
    if (m.trilha) { pararMusica(); localStorage.setItem(TRILHA_KEY, 'nao'); setEstadoMusica({ trilha: false }); }
    else { tocarMusica(); localStorage.setItem(TRILHA_KEY, 'sim'); setEstadoMusica({ trilha: true }); }
  };
  const mudarVol = (k: 'geral' | 'musica' | 'efeitos', v: number) => { setVolumes({ [k]: v }); setVol(volumes()); };
  return (
    <span className="pl-bandeja">
      <button className={`pl-ico${m.fonte ? ' tocando' : ''}`} title={titulo} onClick={() => setAberto((a) => !a)}>{icone}</button>
      {aberto && (
        <div className="pl-pop" onMouseLeave={() => setAberto(false)}>
          {t ? <Vinil t={t} nomePlayer={nomePlayer} /> : (
            <p className="pl-dica">Abra o Spotify no seu computador e ele aparece aqui: o jogo lê o que está tocando (MPRIS), sem login nenhum.</p>
          )}
          <label className="pl-linha">
            <input type="checkbox" checked={m.trilha} onChange={alternarTrilha} /> Trilha do jogo
            {t?.status === 'Playing' && m.trilha && <small> (em pausa enquanto o {nomePlayer} toca)</small>}
          </label>
          {(['geral', 'musica', 'efeitos'] as const).map((k) => (
            <label key={k} className="pl-vol">
              <span>{k === 'geral' ? 'Volume' : k === 'musica' ? 'Trilha' : 'Efeitos'}</span>
              <input type="range" min={0} max={1} step={0.05} value={vol[k]} onChange={(e) => mudarVol(k, Number(e.target.value))} />
            </label>
          ))}
        </div>
      )}
    </span>
  );
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A posição anda sozinha entre uma leitura e outra (a engine lê a cada 3 s). */
function usePosicao(t: Tocando) {
  const base = useRef({ pos: t.pos ?? 0, em: Date.now() });
  const [, tick] = useState(0);
  useEffect(() => { base.current = { pos: t.pos ?? 0, em: Date.now() }; }, [t.pos, t.titulo]);
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id); }, []);
  const anda = t.status === 'Playing' ? (Date.now() - base.current.em) / 1000 : 0;
  return Math.min(t.dur || Infinity, base.current.pos + anda);
}

/** A barra ondulada: a parte tocada ondula, o resto é reto. Clique para pular. */
function Onda({ pos, dur, tocando }: { pos: number; dur: number; tocando: boolean }) {
  const W = 260, H = 22, f = dur > 0 ? Math.min(1, pos / dur) : 0, x = W * f;
  const fase = tocando ? (Date.now() / 160) % (Math.PI * 2) : 0;
  let d = `M 0 ${H / 2}`;
  for (let i = 0; i <= x; i += 3) d += ` L ${i} ${H / 2 + Math.sin(i / 7 - fase) * 4}`;
  const pular = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    void fetch(`/api/player/seek?s=${Math.round(((e.clientX - r.left) / r.width) * dur)}`, { method: 'POST' });
  };
  return (
    <svg className="pl-onda" viewBox={`0 0 ${W} ${H}`} onClick={pular}>
      <line x1={x} y1={H / 2} x2={W} y2={H / 2} className="resto" />
      <path d={d} className="tocado" />
      <circle cx={x} cy={H / 2} r={5} className="bolinha" />
    </svg>
  );
}

function Vinil({ t, nomePlayer }: { t: Tocando; nomePlayer: string }) {
  const pos = usePosicao(t);
  const tocando = t.status === 'Playing';
  return (
    <div className="pl-maquina">
      {t.capa && <div className="pl-ambiente" style={{ backgroundImage: `url(${t.capa})` }} />}
      <small className="pl-fonte">{nomePlayer} da sua máquina</small>
      <div className={`pl-vinil${tocando ? ' gira' : ''}`}>
        <div className="pl-selo" style={t.capa ? { backgroundImage: `url(${t.capa})` } : undefined}>{!t.capa && '♫'}</div>
      </div>
      <b className="pl-titulo" title={t.titulo}>{t.titulo}</b>
      <span className="pl-artista" title={t.artista}>{t.artista}{t.album ? ` — ${t.album}` : ''}</span>
      {t.dur ? (
        <div className="pl-tempo">
          <span>{mmss(pos)}</span><Onda pos={pos} dur={t.dur} tocando={tocando} /><span>{mmss(t.dur)}</span>
        </div>
      ) : null}
      <div className="pl-ctl">
        <button onClick={() => controlar('previous')} title="anterior">⏮</button>
        <button className="play" onClick={() => controlar('play-pause')} title="tocar/pausar">{tocando ? '⏸' : '▶'}</button>
        <button onClick={() => controlar('next')} title="próxima">⏭</button>
      </div>
    </div>
  );
}
