// O que faz o Marcão falar. Ele reage ao mundo de verdade (eventos da engine),
// ao andamento da fase e à carreira. Fala pouco de cada coisa: a primeira
// porta, a primeira recusa, o primeiro processo. Depois só os objetivos.
import { useEffect, useRef } from 'react';
import { api, world, type Snapshot } from '../world';
import { angerLevel, buddy, fill, type Line } from './store';
import type { Career } from '../game/career';
import { medals } from '../game/medals';
import { joke, roastFor } from './zoeira';
import { armadilhaPara, textoDoTerminal, type Gatilho } from './armadilhas';
import type { Armadilha } from '../world';

const funny = (key: string, vars?: Record<string, string>) => joke(key, buddy.s.humor, vars);

const IDLE_NUDGE_MS = 150_000;   // sem progresso por 2,5 min: oferece dica
const SLEEP_MS = 300_000;        // ninguém mexe em nada por 5 min: cochila
const BORING = /^(bash|sh|runc|sleep|tini|docker-init|ssh)/;
const BORED_MS = 45_000;         // ninguém faz nada: boceja, toma café
const COFFEE_MS = 20_000;        // quanto tempo ele fica fora quando larga tudo

// Irritação: erro sobe, demora sobe devagar, acerto desce. Ao cruzar um
// nível ele avisa; no máximo, com mais um erro, larga tudo e vai tomar café.
let quitThisLevel = false;
function hurt(n: number) {
  if (buddy.s.away || buddy.s.scene) return;
  const before = angerLevel(buddy.s.anger);
  const wasMax = buddy.s.anger >= 100;
  buddy.annoy(n);
  const after = angerLevel(buddy.s.anger);
  if (wasMax && n >= 5 && !quitThisLevel) {
    quitThisLevel = true;
    buddy.say(funny('rageQuit')!, { interrupt: true });
    medals.award('pausa-pro-cafe');
    setTimeout(() => buddy.rageQuit(COFFEE_MS, () => buddy.say(funny('voltou')!)), 3800);
  } else if (after > before) {
    buddy.say(funny(`irritado${after}`)!, { interrupt: true });
  }
}
function soothe(to: number) {
  const before = angerLevel(buddy.s.anger);
  buddy.calm(Math.min(buddy.s.anger, to));
  if (before >= 2 && angerLevel(buddy.s.anger) < before) return funny('acalmou');
  return null;
}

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
  const errors = useRef(0);          // erros na fase (para a desconfiança)
  const lastObj = useRef(0);
  const fastStreak = useRef(0);
  const suspected = useRef(false);
  const cmdTimes = useRef<number[]>([]);
  const lastCmds = useRef<string[]>([]);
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
    errors.current = 0; lastObj.current = Date.now(); fastStreak.current = 0; suspected.current = false; quitThisLevel = false;
    buddy.calm(0);
    if (l.completed) return;
    const intro = l.mentor?.intro?.length ? l.mentor.intro : [`Fase nova: **${l.titulo}**. ${l.briefing}`];
    buddy.say(intro.map((t, i): Line => ({ text: t, mood: i === 0 ? 'wave' : i === intro.length - 1 ? 'point' : undefined })), { interrupt: true });
  }, [l?.id, l?.startedAt, snap.status]);

  // dica nova (de qualquer botão): ele lê em voz alta
  useEffect(() => {
    if (!l) return;
    if (l.dicas.length > hints.current) {
      errors.current++; buddy.annoy(8);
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
    const secs = (Date.now() - l.startedAt) / 1000;
    buddy.calm(0);
    // perfeito demais: ele desconfia, olha o histórico e (de má vontade) absolve
    if (l.modo === 'par') buddy.say(funny(l.certificacao ? 'fimAulaCert' : l.tutorial ? 'fimTour' : l.nos.some((n) => n.tipo === 'prod') ? 'fimAulaProd' : 'fimPar')!, { interrupt: true });
    else if (l.prova) { if (s < 3) buddy.say(funny('provaForaDoTempo')!, { interrupt: true }); } // passou: quem fala é o evento do certificado
    else if (errors.current === 0 && l.tempoMax && secs < l.tempoMax / 3) {
      buddy.say([funny('suspeitoFim')!, funny('inocente')!], { interrupt: true });
      medals.award('auditado');
    } else buddy.say(funny(`fim${Math.max(1, Math.min(3, s))}`)!, { interrupt: true });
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
      const now = Date.now();
      fastStreak.current = now - lastObj.current < 15_000 ? fastStreak.current + 1 : 0;
      lastObj.current = now;
      const relief = soothe(buddy.s.anger - 35);
      const lines: Line[] = [];
      if (relief) lines.push(relief);
      const ultimo = lv.objetivos.filter((x) => !x.done).length <= 1;
      lines.push({ text: says, mood: ultimo ? 'dance' : Math.random() < 0.5 ? 'thumbs' : 'celebrate' });
      // pareando: ele já pede o próximo passo
      if (lv.modo === 'par' && o) {
        const i = lv.objetivos.findIndex((x) => x.id === o.id);
        const prox = lv.objetivos.slice(i + 1).find((x) => !x.done);
        if (prox?.fala) lines.push({ text: `Próximo: ${prox.fala}`, mood: 'point' });
      }
      // dois objetivos seguidos em segundos, sem nenhum erro: tem coisa aí
      if (fastStreak.current >= 2 && errors.current === 0 && !suspected.current && !lv.objetivos.every((x) => x.done)) {
        suspected.current = true;
        lines.push(funny('suspeito')!);
      }
      buddy.say(lines, { interrupt: !buddy.busy });
    } else if (e.kind === 'listen' && once(`listen:${e.node}:${e.port}`)) {
      buddy.say({ text: fill(ev.listen ?? GENERIC.listen, v), mood: 'point' }, { ifIdle: true });
    } else if (e.kind === 'cmd') {
      if (new Date().getHours() < 5) medals.award('plantao');
      const now = Date.now();
      // colou? vários comandos chegando juntos ninguém digita
      cmdTimes.current = [...cmdTimes.current.filter((t) => now - t < 1500), now];
      if (cmdTimes.current.length >= 3 && once('colou')) {
        buddy.say(funny('colou')!, { interrupt: true });
        medals.award('copia-e-cola');
        return;
      }
      // o mesmo comando três vezes seguidas
      lastCmds.current = [...lastCmds.current, e.text].slice(-3);
      if (lastCmds.current.length === 3 && lastCmds.current.every((c) => c === e.text)) {
        lastCmds.current = [];
        errors.current++;
        buddy.say(funny('repetido')!, { interrupt: true });
        hurt(12);
        return;
      }
      const key = roastFor(e.text, counts.current);
      const medalOf: Record<string, string> = { sudo: 'sudo-a-toa', vim: 'prisioneiro-vim', man: 'rtfm', kill9: 'marretada' };
      if (key) {
        buddy.say(funny(key)!, { interrupt: true });
        if (medalOf[key]) medals.award(medalOf[key]);
        if (key !== 'man') { errors.current++; hurt(key === 'typo' ? 8 : key === 'rmrf' ? 25 : 10); }
      }
    } else if (e.kind === 'conn' && !e.ok) {
      const n = ++refused.current;
      errors.current++;
      hurt(n <= 1 ? 4 : 12);
      if (n <= 1) buddy.say({ text: fill(ev.recusada ?? GENERIC.recusada, v), mood: 'shock' }, { interrupt: true });
      else if (n === 3) buddy.say(funny('recusadaDeNovo')!, { interrupt: true });
      if (n >= 5) medals.award('porta-errada');
    } else if (e.kind === 'conn' && e.ok && once('aceita')) {
      buddy.say({ text: fill(ev.aceita ?? GENERIC.aceita, v), mood: 'point' }, { ifIdle: true });
    } else if (e.kind === 'quase' && once(`quase:${e.text}`)) {
      // o arquivo do passo existe, mas ainda não confere: diz o que falta (não conta erro)
      buddy.say({ text: e.text, mood: 'point' }, { interrupt: true });
    } else if (e.kind === 'ssh' && once(`ssh:${e.node}`)) {
      // a primeira vez numa máquina: a aba dela abriu (engine/ssh.go)
      buddy.say([
        { text: `Entrou no **${e.node}** pelo ssh. É assim no trabalho: ninguém te dá uma aba, você chega na máquina de dentro de outra.`, mood: 'point' },
        { text: `Agora o ${e.node} tem aba própria no terminal. \`exit\` sai do ssh e te devolve para onde você estava.`, mood: 'smug' },
      ], { interrupt: true });
    } else if (e.kind === 'coletavel') {
      const it = medals.found(e.text);
      if (it) buddy.say(funny('achou', { item: it.nome })!, { interrupt: true });
    } else if (e.kind === 'proc') {
      const name = /processo (\S+)/.exec(e.text)?.[1] ?? '';
      if (!BORING.test(name) && once('proc')) buddy.say({ text: fill(ev.processo ?? GENERIC.processo, v), mood: 'point' }, { ifIdle: true });
    }
  }), []);

  // armadilhas: o erro previsível do conceito, com a dica na hora. Cada uma
  // fala no máximo duas vezes por fase, e nunca duas dicas em menos de 12 s.
  const armadas = useRef<{ vezes: Map<string, number>; ultima: number; nivel: string }>({ vezes: new Map(), ultima: 0, nivel: '' });
  useEffect(() => {
    const cauda = new Map<string, string>();
    // a armadilha da fase ganha da genérica: a saída do terminal chega antes do
    // aviso do comando, então a genérica espera um pouco antes de falar
    let pendente: number | undefined;
    const falar = (a: Armadilha) => {
      const st = armadas.current;
      const k = a.fala[0];
      const n = st.vezes.get(k) ?? 0;
      if (n >= 2 || Date.now() - st.ultima < 12_000) return;
      st.vezes.set(k, n + 1); st.ultima = Date.now();
      if (a.boa) { buddy.say(a.fala.map((t, i) => (i === 0 ? { text: t, mood: 'smug' as const } : t)), { interrupt: true }); return; }
      errors.current++;
      hurt(5);
      buddy.say(n === 0 ? a.fala.map((t, i) => (i === 0 ? { text: t, mood: 'point' as const } : t)) : [{ text: `De novo: ${a.fala[0].charAt(0).toLowerCase()}${a.fala[0].slice(1)}`, mood: 'shock' as const }], { interrupt: true });
    };
    const avaliar = (g: Gatilho) => {
      const lv = snapRef.current.level;
      if (!lv || lv.completed) return;
      const st = armadas.current;
      if (st.nivel !== lv.id) { st.nivel = lv.id; st.vezes = new Map(); st.ultima = 0; }
      const daFase = lv.mentor?.armadilhas ?? [];
      const a = armadilhaPara(g, daFase);
      if (!a) return;
      // na prova o Marcão só avisa o que a banca escreveu: a armadilha genérica ensina o caminho
      if (lv.prova && !daFase.includes(a)) return;
      if (daFase.includes(a)) { clearTimeout(pendente); falar(a); return; }
      clearTimeout(pendente);
      pendente = window.setTimeout(() => falar(a), 800);
    };
    const offCmd = world.onEvent((e) => { if (e.kind === 'cmd') avaliar({ tipo: 'cmd', texto: e.text }); });
    const saida = (ev: Event) => {
      const { node, texto } = (ev as CustomEvent<{ node: string; texto: string }>).detail;
      // junta os pedaços: um erro pode chegar quebrado em duas mensagens
      const buf = ((cauda.get(node) ?? '') + textoDoTerminal(texto)).slice(-600);
      const linhas = buf.split('\n');
      cauda.set(node, linhas.pop() ?? '');
      for (const l of linhas) if (l.trim()) avaliar({ tipo: 'saida', texto: l });
    };
    window.addEventListener('sj-saida', saida);
    return () => { offCmd(); window.removeEventListener('sj-saida', saida); clearTimeout(pendente); };
  }, []);

  // travou? cochilou?
  useEffect(() => {
    const t = setInterval(() => {
      const lv = snapRef.current.level;
      const now = Date.now();
      if (lv && lv.tempoMax && !lv.completed && !timeLost.current && now - lv.startedAt > lv.tempoMax * 1000) {
        timeLost.current = true;
        buddy.say(funny('tempoEstourou')!, { ifIdle: true });
        hurt(10);
      }
      // o fluxo demorando: a paciência vai acabando sozinha
      // (na POC em par não: baixar imagem da internet demora, e ninguém está sendo avaliado)
      if (lv && lv.modo !== 'par' && snapRef.current.status === 'running' && !lv.completed && now - progressAt.current > 60_000) hurt(2);
      // tédio: ninguém faz nada
      if (lv && !lv.completed && !buddy.busy && buddy.s.panel === null && buddy.s.mood === 'idle' && !buddy.s.scene
        && now - buddy.s.lastActivity > BORED_MS && now - buddy.s.lastActivity < SLEEP_MS && Math.random() < 0.35) {
        if (Math.random() < 0.3) buddy.say(funny('tedio')!);
        else buddy.flash(Math.random() < 0.5 ? 'yawn' : 'drink', 2200);
      }
      if (lv && lv.modo !== 'par' && snapRef.current.status === 'running' && !lv.completed && !nudged.current && !buddy.busy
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
