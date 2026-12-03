// O que faz o Marcão falar. Ele reage ao mundo de verdade (eventos da engine),
// ao andamento da fase e à carreira. Fala pouco de cada coisa: a primeira
// porta, a primeira recusa, o primeiro processo. Depois só os objetivos.
import { useEffect, useRef } from 'react';
import { api, world, type Snapshot } from '../world';
import { buddy, fill, type Line } from './store';
import type { Career } from '../game/career';
import { medals } from '../game/medals';
import { joke, roastFor } from './zoeira';

const funny = (key: string, vars?: Record<string, string>) => joke(key, buddy.s.humor, vars);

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
  const counts = useRef<Record<string, number>>({});
  const timeLost = useRef(false);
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
    seen.current = new Set(); refused.current = 0; counts.current = {}; timeLost.current = false; hints.current = l.dicas.length;
    progressAt.current = Date.now(); nudged.current = false;
    if (l.completed) return;
    const intro = l.mentor?.intro?.length ? l.mentor.intro : [`Fase nova: **${l.titulo}**. ${l.briefing}`];
    buddy.say(intro.map((t, i): Line => ({ text: t, mood: i === 0 ? 'wave' : i === intro.length - 1 ? 'point' : undefined })), { interrupt: true });
  }, [l?.id, l?.startedAt, snap.status]);

  // dica nova (de qualquer botão): ele lê em voz alta
  useEffect(() => {
    if (!l) return;
    if (l.dicas.length > hints.current) {
      buddy.say([funny('dica')!, { text: `Dica: ${l.dicas[l.dicas.length - 1]}`, mood: 'point' }], { interrupt: true });
    }
    hints.current = l.dicas.length;
  }, [l?.dicas.length]);

  // fase concluída
  const done = useRef('');
  useEffect(() => {
    if (!l?.completed || done.current === levelKey.current) return;
    done.current = levelKey.current;
    const s = l.stars;
    buddy.say(funny(`fim${Math.max(1, Math.min(3, s))}`)!, { interrupt: true });
    // conquistas da fase
    const secs = (Date.now() - l.startedAt) / 1000;
    const byLevel: Record<string, string> = { 'linux-01-ola-maquina': 'primeiro-boot', 'linux-02-primeiro-servico': 'primeiro-servico' };
    if (byLevel[l.id]) medals.award(byLevel[l.id]);
    if (l.dicas.length === 0) medals.award('sem-rodinhas');
    if (s === 3) medals.award('tres-estrelas');
    if (l.tempoMax && secs < l.tempoMax / 2) medals.award('speedrun');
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
    // quem já tinha jogado antes das conquistas existirem não perde nada
    const byId: Record<string, string> = { 'linux-01-ola-maquina': 'primeiro-boot', 'linux-02-primeiro-servico': 'primeiro-servico' };
    career.levels.forEach((x) => { if (x.stars > 0 && byId[x.id]) medals.award(byId[x.id]); if (x.stars === 3) medals.award('tres-estrelas'); });
    const ato0 = career.levels.filter((x) => x.ato === 0);
    if (ato0.length && ato0.every((x) => x.stars === 3)) medals.award('jaqueta-dourada');
  }, [career?.rank, career?.stars]);

  // conquista nova: ele comenta
  useEffect(() => {
    medals.listen((m) => buddy.say(funny('conquista', { nome: m.nome })!));
    if (new Date().getHours() < 5) medals.award('plantao');
  }, []);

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
    } else if (e.kind === 'cmd') {
      if (new Date().getHours() < 5) medals.award('plantao');
      const key = roastFor(e.text, counts.current);
      const medalOf: Record<string, string> = { sudo: 'sudo-a-toa', vim: 'prisioneiro-vim', man: 'rtfm', kill9: 'marretada' };
      if (key) {
        buddy.say(funny(key)!, { interrupt: true });
        if (medalOf[key]) medals.award(medalOf[key]);
      }
    } else if (e.kind === 'conn' && !e.ok) {
      const n = ++refused.current;
      if (n <= 1) buddy.say({ text: fill(ev.recusada ?? GENERIC.recusada, v), mood: 'shock' }, { interrupt: true });
      else if (n === 3) buddy.say(funny('recusadaDeNovo')!, { interrupt: true });
      if (n >= 5) medals.award('porta-errada');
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
      if (lv && lv.tempoMax && !lv.completed && !timeLost.current && now - lv.startedAt > lv.tempoMax * 1000) {
        timeLost.current = true;
        buddy.say(funny('tempoEstourou')!, { ifIdle: true });
      }
      if (lv && snapRef.current.status === 'running' && !lv.completed && !nudged.current && !buddy.busy
        && now - progressAt.current > IDLE_NUDGE_MS && lv.dicas.length < lv.dicasTotal) {
        nudged.current = true;
        buddy.say({
          ...funny('travou')!,
          actions: [
            { label: 'Quero uma dica', primary: true, run: () => api.hint().catch((e) => buddy.say(String(e.message || e))) },
            { label: 'Não, tô indo bem', run: () => buddy.say({ text: 'Tá bom. Fico aqui olhando. Sem julgar. Muito.', mood: 'smug' }) },
          ],
        });
      } else if (!buddy.busy && buddy.s.panel === null && now - buddy.s.lastActivity > SLEEP_MS) {
        buddy.mood('sleep');
      }
    }, 5000);
    return () => clearInterval(t);
  }, []);
}
