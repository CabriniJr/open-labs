// O que faz o Marcão falar. Ele reage ao mundo de verdade (eventos da engine),
// ao andamento da fase e à carreira. Fala pouco de cada coisa: a primeira
// porta, a primeira recusa, o primeiro processo. Depois só os objetivos.
import { useEffect, useRef } from 'react';
import { api, world, type Snapshot } from '../world';
import { buddy, fill, type Line } from './store';
import type { Career } from '../game/career';

const IDLE_NUDGE_MS = 150_000;   // sem progresso por 2,5 min: oferece dica
const SLEEP_MS = 300_000;        // ninguém mexe em nada por 5 min: cochila
const BORING = /^(bash|sh|runc|sleep|tini|docker-init)/;

const GENERIC = {
  listen: '{no} abriu a porta :{porta}. Viu o anel acender no rack?',
  aceita: '{de} conectou na :{porta} do {no}. A partícula verde é essa conexão.',
  recusada: '{de} bateu na :{porta} do {no} e ninguém atendeu. Partícula vermelha: conexão recusada.',
  processo: 'Processo novo no {no}. Cada LED do rack é um.',
};

export function useBuddyBrain(snap: Snapshot, career: Career | null) {
  const levelKey = useRef('');
  const seen = useRef(new Set<string>());
  const refused = useRef(0);
  const hints = useRef(0);
  const progressAt = useRef(Date.now());
  const nudged = useRef(false);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const l = snap.level;

  // fase nova: apresenta a missão
  useEffect(() => {
    if (!l || snap.status !== 'running') return;
    const key = `${l.id}:${l.startedAt}`;
    if (key === levelKey.current) return;
    levelKey.current = key;
    seen.current = new Set(); refused.current = 0; hints.current = l.dicas.length;
    progressAt.current = Date.now(); nudged.current = false;
    if (l.completed) return;
    const intro = l.mentor?.intro?.length ? l.mentor.intro : [`Fase nova: **${l.titulo}**. ${l.briefing}`];
    buddy.say(intro.map((t, i): Line => ({ text: t, mood: i === 0 ? 'wave' : i === intro.length - 1 ? 'point' : undefined })), { interrupt: true });
  }, [l?.id, l?.startedAt, snap.status]);

  // dica nova (de qualquer botão): ele lê em voz alta
  useEffect(() => {
    if (!l) return;
    if (l.dicas.length > hints.current) {
      buddy.say({ text: `Dica: ${l.dicas[l.dicas.length - 1]}`, mood: 'point' }, { interrupt: true });
    }
    hints.current = l.dicas.length;
  }, [l?.dicas.length]);

  // fase concluída
  const done = useRef('');
  useEffect(() => {
    if (!l?.completed || done.current === levelKey.current) return;
    done.current = levelKey.current;
    const s = l.stars;
    const quip = s === 3 ? 'Três estrelas. Vou mostrar pro gestor.' : s === 2 ? 'Duas estrelas. Dá pra buscar a terceira depois.' : 'Fechou! Estrela é estrela.';
    buddy.say({ text: `Fase concluída! ${quip}`, mood: 'celebrate' }, { interrupt: true });
  }, [l?.completed]);

  // promoção
  const rank = useRef<string | null>(null);
  useEffect(() => {
    if (!career) return;
    if (rank.current && rank.current !== career.rank) {
      buddy.say([
        { text: `Promoção! Agora você é **${career.rank}**.`, mood: 'celebrate' },
        career.rank.startsWith('Júnior') ? 'Contratação justificada. Ainda tem muito chão, mas o crachá já é seu.' : 'O próximo degrau está na campanha. Bora.',
      ]);
    }
    rank.current = career.rank;
  }, [career?.rank]);

  // eventos de verdade
  useEffect(() => world.onEvent((e) => {
    buddy.poke();
    const lv = snapRef.current.level;
    if (!lv) return;
    const ev = lv.mentor?.eventos ?? {};
    const v = { no: e.node, porta: e.port, de: e.from };
    const once = (k: string) => (seen.current.has(k) ? false : (seen.current.add(k), true));

    if (e.kind === 'objective') {
      progressAt.current = Date.now(); nudged.current = false;
      const o = lv.objetivos.find((x) => x.texto === e.text);
      const says = (o && lv.mentor?.objetivos?.[o.id]) || `Feito: ${e.text}.`;
      buddy.say({ text: says, mood: 'celebrate' }, { interrupt: !buddy.busy });
    } else if (e.kind === 'listen' && once(`listen:${e.node}:${e.port}`)) {
      buddy.say({ text: fill(ev.listen ?? GENERIC.listen, v), mood: 'point' }, { ifIdle: true });
    } else if (e.kind === 'conn' && !e.ok && refused.current++ < 2) {
      buddy.say({ text: fill(ev.recusada ?? GENERIC.recusada, v), mood: 'shock' }, { interrupt: true });
    } else if (e.kind === 'conn' && e.ok && once('aceita')) {
      buddy.say({ text: fill(ev.aceita ?? GENERIC.aceita, v), mood: 'point' }, { ifIdle: true });
    } else if (e.kind === 'proc') {
      const name = /processo (\S+)/.exec(e.text)?.[1] ?? '';
      if (!BORING.test(name) && once('proc')) buddy.say({ text: fill(ev.processo ?? GENERIC.processo, v), mood: 'point' }, { ifIdle: true });
    }
  }), []);

  // travou? cochilou?
  useEffect(() => {
    const t = setInterval(() => {
      const lv = snapRef.current.level;
      const now = Date.now();
      if (lv && snapRef.current.status === 'running' && !lv.completed && !nudged.current && !buddy.busy
        && now - progressAt.current > IDLE_NUDGE_MS && lv.dicas.length < lv.dicasTotal) {
        nudged.current = true;
        buddy.say({
          text: 'Travou? Normal, acontece com todo mundo. Quer uma dica? Custa a estrela "sem dicas".',
          mood: 'think',
          actions: [
            { label: 'Quero uma dica', primary: true, run: () => api.hint().catch((e) => buddy.say(String(e.message || e))) },
            { label: 'Não, tô indo bem', run: () => buddy.say('Boa. Fico aqui torcendo.') },
          ],
        });
      } else if (!buddy.busy && buddy.s.panel === null && now - buddy.s.lastActivity > SLEEP_MS) {
        buddy.mood('sleep');
      }
    }, 5000);
    return () => clearInterval(t);
  }, []);
}
