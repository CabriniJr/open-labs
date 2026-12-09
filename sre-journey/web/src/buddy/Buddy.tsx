import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { api, useWorld } from '../world';
import { useShell } from '../desktop/Desktop';
import { ANGER_MOOD, ANGER_NAME, angerLevel, buddy, useBuddy, type CanecaId, type ChapeuId, type Line, type OutfitId } from './store';
import { olharPara, type Olhar } from './olhar';
import { PixelMarcao, viseme, type Look, type Tecla } from './pixel';
import { joke } from './zoeira';
import { ITEMS, MEDALS, OUTFIT_INFO, itemUnlocked, outfitUnlocked, useMedals } from '../game/medals';
import { ItemPreview } from '../apps/Conquistas';
import { lente } from '../cena/lente';
import { LENTES, type Lente } from '../cena/modelo';
import { dimensao } from '../dimensoes/dimensao';
import './buddy.css';
import { useMusica } from '../som/estado';
import { FogoVisual } from '../apps/Foguinho';
import { useLugarFogo } from '../game/foguinhoLugar';
import { useBatida } from '../game/teclas';
import { balbucioLigado, bipeChamada, setBalbucio, silabaDoTexto } from '../som/som';

// O que cada coisa do 3D é. A representação é o ponto do jogo, então ele
// sempre sabe explicar o que está na tela.
const EXPLICA_3D: Record<Lente, (string | Line)[]> = {
  fisico: [
    { text: 'Esta é a lente **Físico**, no padrão de datacenter: cada **servidor** é uma máquina, um container de verdade com IP próprio na `sj-net`.', mood: 'point' },
    'Os servidores ficam empilhados no **rack**, seis por rack. Os **LEDs** na frente são processos: eu leio o `ps` a cada segundo.',
    'O **RJ45** na frente é uma porta em LISTEN, tirada do `ss`. Sem conector, ninguém atende.',
    'No topo do rack fica o **switch** (top-of-rack): é a bridge da rede. Os cabos descem pela lateral; de outro rack, passam pela **bandeja**. As **bolinhas** são conexões que o `tcpdump` viu: verde atendeu, vermelha voltou recusada.',
    'Aperta **2** pra lente Rede, **3** pra ver o que cada servidor é de verdade aqui (um container Docker). A **4**, Kubernetes, abre quando a fase tem um cluster.',
  ],
  rede: [
    { text: 'Lente **Rede**: aqui a altura é a camada. Embaixo, **L2**, a bridge: o barramento onde todo mundo se enxerga.', mood: 'point' },
    'No meio, **L3**: um card por máquina, com o IP da `eth0`. É o endereço que você usa no `curl`.',
    'Em cima, **L4**: as portas TCP. Cada soquete mostra **quem** está ouvindo, tirado do `ss -p`. Porta sem dono não existe.',
    'Uma conexão desce do card, anda pelo barramento e sobe até a porta. Se não tem soquete lá em cima, volta vermelha: é o **connection refused**.',
    'Aperta **1** pra voltar pro datacenter, **3** pra ver os containers. Com cluster, a **4** mostra como o Kubernetes enxerga: o card vira Node.',
  ],
  docker: [
    { text: 'Lente **Docker**: a verdade por trás do rack. Cada "servidor" do jogo é um **container** rodando no Docker da sua máquina. A caixa de vidro é ele.', mood: 'point' },
    'Embaixo de todos, a laje é o **Docker Engine** (`dockerd`): um computador só, vários containers. É por isso que dá pra ter um datacenter no notebook.',
    'Dentro do vidro, os **processos**: o que o `ps` mostra lá dentro, com o pid. O container é só um processo isolado com cara de máquina (namespaces e cgroups).',
    'No teto, as **portas** em LISTEN. Na frente passa a `sj-net`, a **bridge do Docker**: cada container ganha uma `veth` e um IP nela. Na etiqueta tem a imagem, o IP, a CPU e a RAM que o `docker run` deu.',
    'Repara que é a **mesma planta** do Node do Kubernetes (aperta **4** quando tiver cluster): processo vira Pod, container vira Node. Um degrau de abstração por lente.',
  ],
  k8s: [
    { text: 'Lente **Kubernetes**: é o jeito que o `kubectl` vai te mostrar o mundo. Cada máquina vira um **Node**, a base onde as coisas rodam.', mood: 'point' },
    'Em cima do Node ficam os **Pods**: cada programa que você sobe (menos o seu shell) vira um. O shell é você entrando, tipo `kubectl exec`.',
    'A argolinha em cima do Pod é a **containerPort**: a mesma porta do `ss`, agora dita do jeito do manifesto.',
    'Embaixo corre a **rede dos Pods** (CNI). E à esquerda, tracejado, o **control plane**: apiserver, etcd, scheduler. Hoje tá vazio porque quem monta é você, no Ato 2.',
    'Aperta **1** pra voltar pro rack, **3** pro Docker. O container é o Node, o processo é o Pod: nada mágico, é Linux por baixo.',
  ],
};

// As dimensões do cluster têm explicação própria: não é mais máquina, é API.
const EXPLICA_DIM: Record<'cluster' | 'namespace', (string | Line)[]> = {
  cluster: [
    { text: 'Aqui é o **cluster**: tudo o que a API do Kubernetes sabe. Você entrou quando escolheu o contexto com `kubectl config use-context`.', mood: 'point' },
    'Em cima, o **control plane**: apiserver (a porta), scheduler (escolhe o nó), controller-manager (fecha a diferença) e o banco do estado.',
    'Cada quadro é um **namespace**, com a árvore dele em miniatura. Embaixo, os **Nodes**, onde os Pods rodam de verdade.',
    'As **bolinhas** são eventos da API: amarela é o scheduler agendando, verde é um controller criando. Clica num namespace, ou fixa ele no kubectl, pra entrar.',
  ],
  namespace: [
    { text: 'Dentro do **namespace**: é a mesma árvore que o Argo CD te mostra. Dono na esquerda, filho na direita.', mood: 'point' },
    'O **Deployment** cria o **ReplicaSet**, que cria os **Pods**. Muda a imagem e nasce um ReplicaSet novo: o velho fica aí, zerado, é o histórico do rollout.',
    'O **Service** não é dono de ninguém: a linha tracejada é o **seletor**, os Pods que ele acha pelo rótulo. Service sem Pod fica amarelo, **Missing**.',
    'Coração verde é **Healthy**, o girando é **Progressing**. Clica num cartão pra ver o `kubectl describe` dele. Esc volta um nível.',
  ],
};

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
  const lugarFogo = useLugarFogo();
  const snap = useWorld();
  // contratado, o Marcão vira o seu gerente (o PDI é com ele)
  const papel = ((snap.eco as { cargo?: number } | undefined)?.cargo ?? 0) > 0 ? 'seu gerente' : 'dev sênior';
  const shell = useShell();
  const md = useMedals();
  const pokes = useRef<number[]>([]);
  const [dragging, setDragging] = useState(false);
  const l = snap.level;
  const [pos, setPos] = useState<Pos>(loadPos);
  const [n, setN] = useState(0);
  const [balb, setBalb] = useState(balbucioLigado);
  const hover = useRef(false);
  const drag = useRef<{ x: number; y: number; r: number; b: number; moved: boolean } | null>(null);
  const charRef = useRef<HTMLDivElement>(null);
  const [gaze, setGaze] = useState<Olhar | null>(null);
  const olhaTerm = useRef(0);       // o jogador digitou no terminal: ele espia
  const [pousou, setPousou] = useState(false);
  const shake = useRef<{ dir: number; flips: number[] }>({ dir: 0, flips: [] });
  const pet = useRef<{ dir: number; x: number; flips: number[]; at: number }>({ dir: 0, x: 0, flips: [], at: 0 });
  const stare = useRef<{ t: number; said: number }>({ t: 0, said: 0 });

  // os olhos seguem o mouse pela tela inteira (8 direções)
  useEffect(() => {
    let last = 0;
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - last < 90) return;
      last = now;
      const r = charRef.current?.getBoundingClientRect();
      if (!r) return;
      if (now < olhaTerm.current) return;
      setGaze(olharPara(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 3)));
    };
    // digitando no terminal: ele olha para baixo, para a "sua tela", por um instante
    const onKey = (e: KeyboardEvent) => {
      if (!(e.target as Element)?.closest?.('.xp-term')) return;
      olhaTerm.current = performance.now() + 1400;
      setGaze('olha_b');
      clearTimeout(tKey); tKey = window.setTimeout(() => setGaze(null), 1500);
    };
    let tKey = 0;
    addEventListener('pointermove', onMove);
    addEventListener('keydown', onKey, true);
    return () => { removeEventListener('pointermove', onMove); removeEventListener('keydown', onKey, true); clearTimeout(tKey); };
  }, []);

  const segs = useMemo(() => parse(st.line?.text ?? ''), [st.line]);
  const plain = useMemo(() => segs.map((g) => g.s).join(''), [segs]);
  const total = plain.length;
  const typing = !!st.line && n < total;
  // lip sync: a boca acompanha a letra que está saindo (amostrada a ~80 ms,
  // senão vira borrão)
  const mouthOf = typing ? viseme(plain[Math.floor(n / 6) * 6]) : undefined;

  // teclando junto (o pet de live): a cada tecla uma mão desce por um instante;
  // enquanto o jogador digita, as duas esperam em cima da tampa do notebook
  const batida = useBatida();
  const [teclaFase, setTeclaFase] = useState<'bate' | 'pronta' | null>(null);
  useEffect(() => {
    if (!batida) { setTeclaFase(null); return; }
    setTeclaFase('bate');
    const a = setTimeout(() => setTeclaFase('pronta'), 110);
    const b = setTimeout(() => setTeclaFase(null), 1800);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [batida?.k]); // eslint-disable-line react-hooks/exhaustive-deps
  const tecla: Tecla | null = teclaFase === 'bate' ? (batida?.lado ?? null) : teclaFase;

  // digitação: o balão cresce conforme ele fala
  useEffect(() => {
    setN(0);
    if (!st.line) return;
    const t = setInterval(() => setN((c) => (c >= total ? c : c + 2)), 26);
    if (st.voice && 'speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(segs.map((g) => g.s).join(''));
      u.lang = 'pt-BR'; u.pitch = 0.7; u.rate = 1.12;
      speechSynthesis.speak(u);
    }
    return () => clearInterval(t);
  }, [st.seq]);

  // a fala: uma sílaba a cada ~6 letras (≈ 6 por segundo), se a voz robótica
  // não estiver falando por ele
  const sil = useRef(-1);
  useEffect(() => {
    if (!typing || st.voice || st.hidden || st.away) { sil.current = -1; return; }
    const k = Math.floor(n / 6);
    if (k === sil.current) return;
    sil.current = k;
    silabaDoTexto(plain, n);
  }, [n, typing, st.voice, st.hidden, st.away, plain]);

  // terminou de falar: segue a fila ou some
  useEffect(() => {
    if (!st.line || typing) return;
    // com botão, ele espera mais para você decidir, mas não trava a fila para sempre
    const wait = st.line.actions ? Math.max(14000, total * 60) : st.queue.length ? 1800 + total * 22 : Math.max(5000, total * 45);
    const t = setTimeout(function tick() {
      if (hover.current) { tt = setTimeout(tick, 800); return; }
      if (st.queue.length) buddy.next(); else buddy.dismiss();
    }, wait);
    let tt = t;
    return () => clearTimeout(tt);
  }, [typing, st.seq, st.queue.length]);

  useEffect(() => { localStorage.setItem('sj-buddy-pos', JSON.stringify(pos)); }, [pos]);

  const musica = useMusica();
  // o relógio da chamada: conta desde que ele entrou na tela
  const [inicio] = useState(() => Date.now());
  const [, tique] = useState(0);
  useEffect(() => { const id = setInterval(() => tique((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  const seg = Math.floor((Date.now() - inicio) / 1000);
  const duracao = `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;

  // com música tocando e nada para fazer, de vez em quando ele dança um pouco
  const vibeRef = useRef(false);
  useEffect(() => {
    const id = setInterval(() => { if (vibeRef.current && Math.random() < 0.35) buddy.flash('dance', 4200); }, 12_000);
    return () => clearInterval(id);
  }, []);

  // desenho animado: pose forte chega com squash & stretch
  const [boing, setBoing] = useState('');
  const poseFx = dragging ? 'dangle' : st.line?.mood ?? st.mood;
  const poseAnt = useRef(poseFx);
  useEffect(() => {
    if (poseAnt.current === poseFx) return;
    poseAnt.current = poseFx;
    const tipo = poseFx === 'shock' ? 'pula' : ['celebrate', 'laugh', 'thumbs', 'dance'].includes(poseFx) ? 'boing' : ['facepalm', 'sad'].includes(poseFx) ? 'murcha' : '';
    if (!tipo) return;
    setBoing(tipo);
    const id = setTimeout(() => setBoing(''), 460);
    return () => clearTimeout(id);
  }, [poseFx]);

  if (st.hidden || st.away) return null;

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, r: pos.r, b: pos.b, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) { setDragging(true); shake.current = { dir: 0, flips: [] }; }
    d.moved = true;
    // sacudindo: conta as viradas de direção no último 1,2 s
    const sx = Math.sign(e.movementX);
    if (sx && Math.abs(e.movementX) > 6) {
      const sh = shake.current, t = performance.now();
      if (sh.dir && sx !== sh.dir) sh.flips = [...sh.flips.filter((f) => t - f < 1200), t];
      sh.dir = sx;
    }
    setPos({ r: Math.min(innerWidth - 120, Math.max(0, d.r - dx)), b: Math.min(innerHeight - 150, Math.max(34, d.b - dy)) });
  };
  const onUp = () => {
    const d = drag.current; drag.current = null;
    if (d?.moved) {
      setDragging(false);
      setPousou(true); setTimeout(() => setPousou(false), 450);
      const tonto = shake.current.flips.filter((f) => performance.now() - f < 1500).length >= 5;
      shake.current = { dir: 0, flips: [] };
      if (tonto) { buddy.annoy(4); buddy.flash('dizzy', 2600); buddy.say(joke('tonto', st.humor)!, { interrupt: true }); return; }
      if (Math.random() < 0.25) buddy.say(joke(Math.random() < 0.5 ? 'pousou' : 'arrastar', st.humor)!, { interrupt: true });
      return;
    }
    if (!d || st.scene) return;
    if (st.mood === 'sleep') { buddy.poke(); buddy.say(joke('acordar', st.humor)!); return; }
    const now = Date.now();
    pokes.current = [...pokes.current.filter((t) => now - t < 3000), now];
    if (pokes.current.length >= 5) { pokes.current = []; buddy.annoy(6); buddy.say(joke('cutucar', st.humor)!, { interrupt: true }); return; }
    if (pokes.current.length >= 3) { buddy.flash(pokes.current.length === 3 ? 'shock' : 'roll', 500); return; }
    if (st.panel || st.line) buddy.dismiss(); else buddy.panel('menu');
  };

  const lvl = angerLevel(st.anger);
  const look: Look = {
    caneca: ITEMS.some((i) => i.id === st.caneca && itemUnlocked(i, md.got)) ? st.caneca : 'padrao',
    chapeu: ITEMS.some((i) => i.id === st.chapeu && itemUnlocked(i, md.got)) ? st.chapeu : 'nenhum',
  };
  // ficou parado com o mouse em cima dele: comenta (no máximo a cada 2 min)
  const onEnterChar = () => { stare.current.t = Date.now(); };
  const onHoverChar = (e: React.PointerEvent) => {
    const r = charRef.current?.getBoundingClientRect();
    if (r && !drag.current && e.clientY < r.top + r.height * 0.4) {
      const pt = pet.current, t = performance.now(), sx = Math.sign(e.clientX - pt.x);
      if (sx && Math.abs(e.clientX - pt.x) > 3) {
        if (pt.dir && sx !== pt.dir) pt.flips = [...pt.flips.filter((f) => t - f < 1600), t];
        pt.dir = sx;
      }
      pt.x = e.clientX;
      if (pt.flips.length >= 5 && t - pt.at > 30_000 && !st.scene) {
        pt.at = t; pt.flips = [];
        buddy.calm(Math.max(0, st.anger - 15));
        buddy.flash('blush', 2400);
        if (!st.line) buddy.say(joke('carinho', st.humor)!, { ifIdle: true });
      }
    }
    const s0 = stare.current;
    if (s0.t && Date.now() - s0.t > 2500 && Date.now() - s0.said > 120_000 && !st.line && !st.panel) {
      s0.said = Date.now(); s0.t = 0;
      buddy.say(joke('olhando', st.humor)!, { ifIdle: true });
    }
  };
  const pose = dragging ? 'dangle' : st.line?.mood ?? (st.mood !== 'idle' ? st.mood : ANGER_MOOD[lvl]);
  // o Spotify da máquina tocando e ele sem nada para fazer: põe o fone e curte
  const vibe = musica.fonte === 'maquina' && !dragging && !st.line && !st.panel && !st.scene && (pose === 'idle' || pose === 'annoyed' || pose === 'dance');
  vibeRef.current = vibe;
  if (vibe && look.chapeu === 'nenhum') look.chapeu = 'headset';
  const top = innerHeight - pos.b - 140;
  const below = top < 300;
  const left = pos.r > innerWidth - 360;
  const open = (!!st.line || !!st.panel) && !st.scene;
  const hintOk = !!l && !l.completed && l.dicas.length < l.dicasTotal;
  const perguntas = l?.mentor?.perguntas ?? [];

  const opt = (label: ReactNode, run: () => void, sub?: string, disabled?: boolean) => (
    <button className="bd-opt" onClick={run} disabled={disabled}>
      <span className="bd-bullet" /><span>{label}{sub && <small>{sub}</small>}</span>
    </button>
  );

  return (
    <div className={`bd chamada${below ? ' below' : ''}${left ? ' left' : ''}`} style={{ right: pos.r, bottom: pos.b }}>
      {open && (
        <div className="bd-bubble" key={st.panel ?? st.seq} onPointerEnter={() => (hover.current = true)} onPointerLeave={() => (hover.current = false)}
          onClick={() => { if (typing) setN(total); }}>
          <div className="bd-who">Marcão<span> · {papel}</span>
            <span className={`bd-anger a${lvl}`} title={`Paciência do Marcão: ${100 - st.anger}%`}><i style={{ width: `${st.anger}%` }} /><b>{ANGER_NAME[lvl]}</b></span>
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
                {(() => {
                  const d = dimensao.get();
                  if (d.nivel !== 'datacenter') return opt('O que eu tô vendo no viewport?', () => buddy.say(EXPLICA_DIM[d.nivel]), d.nivel === 'cluster' ? 'cluster' : `namespace ${d.ns}`);
                  return opt('O que eu tô vendo no 3D?', () => buddy.say(EXPLICA_3D[lente.get()]), `lente ${LENTES.find((x) => x.id === lente.get())!.nome}`);
                })()}
                {perguntas.length > 0 && opt('Tenho uma pergunta…', () => buddy.panel('perguntas'))}
                {l && opt('Repete a missão', () => buddy.say([{ text: `**${l.titulo}**: ${l.briefing}`, mood: 'point' }, ...(l.mentor?.intro ?? []).slice(1)]))}
                {!l && opt('Por onde eu começo?', () => { shell.open('niveis'); buddy.say({ text: 'Abre os **Níveis** e escolhe a primeira fase. As máquinas sobem de verdade, na sua máquina.', mood: 'point' }); })}
                {opt('Trocar de roupa…', () => buddy.panel('roupas'), `${Object.keys(OUTFIT_INFO).filter((o) => outfitUnlocked(o as OutfitId, md.got)).length} de ${Object.keys(OUTFIT_INFO).length} coletadas`)}
                {opt(st.humor === 'zoeiro' ? 'Modo família (sem palavrão)' : 'Modo zoeiro (com palavrão)', () => {
                  const h = st.humor === 'zoeiro' ? 'familia' : 'zoeiro';
                  buddy.humor(h);
                  buddy.say(h === 'zoeiro' ? { text: 'Agora sim, porra. Vou falar como falo no café.', mood: 'smug' } : { text: 'Tá bom, vou me comportar. Mas a ironia fica.', mood: 'roll' });
                })}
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

          {st.panel === 'roupas' && (
            <>
              <div className="bd-text">Roupa se ganha, não se compra. {MEDALS.filter((m) => m.id in md.got).length} de {MEDALS.length} conquistas.</div>
              <div className="bd-skins">
                {(Object.keys(OUTFIT_INFO) as OutfitId[]).map((o) => {
                  const ok = outfitUnlocked(o, md.got);
                  const medal = MEDALS.find((m) => m.id === OUTFIT_INFO[o].medal);
                  return (
                    <button key={o} className={`bd-skin${o === st.outfit ? ' on' : ''}${ok ? '' : ' locked'}`} disabled={!ok}
                      title={ok ? OUTFIT_INFO[o].desc : `Trancada: ${medal?.desc}`}
                      onClick={() => { buddy.outfit(o); buddy.say(joke('roupa', st.humor)!); }}>
                      <PixelMarcao mood="idle" talking={false} outfit={o} scale={1.4} still />
                      <b>{OUTFIT_INFO[o].nome}</b>
                      <small>{ok ? 'vestir' : medal?.futura ? `🔒 ${medal.futura}` : `🔒 ${medal?.nome}`}</small>
                    </button>
                  );
                })}
              </div>
              {(['caneca', 'chapeu'] as const).map((slot) => (
                <div key={slot}>
                  <div className="bd-slot">{slot === 'caneca' ? 'Caneca' : 'Na cabeça'}</div>
                  <div className="bd-items">
                    {ITEMS.filter((i) => i.slot === slot).map((it) => {
                      const ok = itemUnlocked(it, md.got);
                      const on = (slot === 'caneca' ? look.caneca : look.chapeu) === it.id;
                      const medal = MEDALS.find((m) => m.id === it.medal);
                      return (
                        <button key={it.id} className={`bd-skin${on ? ' on' : ''}${ok ? '' : ' locked'}`} disabled={!ok}
                          title={ok ? it.desc : it.onde ? `Trancado: ${it.onde}` : `Trancado: ${medal?.desc}`}
                          onClick={() => { if (slot === 'caneca') buddy.caneca(it.id as CanecaId); else buddy.chapeu(it.id as ChapeuId); buddy.say(joke('vestiu', st.humor)!); }}>
                          <ItemPreview it={it} size={34} />
                          <small>{ok ? it.nome : it.onde ? '🔒 escondido' : `🔒 ${medal?.nome ?? ''}`}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      <div className="bd-call">
        <div className="bd-call-bar"><i className="rec" /><b>Marcão</b><span>{duracao}</span></div>
        <div className="bd-video">
            {/* antes do Marcão no DOM: o fogo fica atrás dele e da mesa */}
            {lugarFogo === 'marcao' && <FogoVisual className="no-marcao" />}
            <div ref={charRef} className={`bd-char st-${pose}${vibe ? ' vibe' : ''}${pousou ? ' pousou' : ''}${boing ? ` fx-${boing}` : ''}`} style={vibe ? ({ '--bpm': musica.bpm } as CSSProperties) : undefined}
              onPointerDown={onDown} onPointerMove={(e) => { onMove(e); onHoverChar(e); }} onPointerUp={onUp}
              onPointerEnter={onEnterChar} onPointerLeave={() => { stare.current.t = 0; }}
              title={`Marcão, ${papel}. Clique para conversar, arraste para mudar de lugar.`}>
              <PixelMarcao mood={pose} talking={typing && !st.scene} anger={lvl} play={st.scene} look={look} mouthOf={mouthOf} gaze={gaze} fidgets tecla={st.scene ? null : tecla}
                onDone={() => { const was = st.scene; buddy.sceneDone(); if (was === 'enter' && !buddy.busy) buddy.say(joke('chegou', st.humor)!, { ifIdle: true }); }}
                outfit={outfitUnlocked(st.outfit, md.got) ? st.outfit : 'moletom'} />
              {pose === 'sleep' && <span className="bd-fx zz">z<i>z</i><b>Z</b></span>}
              {pose === 'shock' && <span className="bd-fx bang">!</span>}
              {pose === 'think' && <span className="bd-fx dots">...</span>}
              {pose === 'celebrate' && <span className="bd-fx stars">✦ ✧ ✦</span>}
              {(pose === 'celebrate' || pose === 'dance') && <Confete key={st.seq} />}
              {pose === 'blush' && <span className="bd-fx hearts"><i>♥</i><i>♥</i><i>♥</i></span>}
              {pose === 'dizzy' && <span className="bd-fx orbita"><i>★</i><i>✦</i><i>★</i></span>}
              {pose === 'laugh' && <span className="bd-fx kkk">KKKK</span>}
              {pose === 'thumbs' && <span className="bd-fx brilho">✦</span>}
              {pose === 'shrug' && <span className="bd-fx dots">?</span>}
              {pose === 'sad' && <span className="bd-fx chuva"><b>☁</b><i>'</i><i>'</i><i>'</i></span>}
              {pousou && <span className="bd-fx poeira"><i /><i /><i /><i /></span>}
              {vibe && <span className="bd-fx notas"><i>♪</i><i>♫</i><i>♪</i></span>}
            </div>
          <div className="bd-mesa" />
          <div className={`bd-note${teclaFase === 'bate' && batida ? ` bate bate-${batida.lado}` : ''}${teclaFase && batida?.rastro ? ' com-rastro' : ''}`} title="o notebook dele: ele está mexendo em alguma coisa enquanto fala com você">
            {teclaFase && batida?.rastro && <span className="bd-rastro">{batida.rastro}</span>}
          </div>
          {teclaFase && batida && <span key={batida.k} className="bd-tecla" aria-hidden="true">{batida.rotulo}</span>}
          {teclaFase === 'bate' && batida && <span key={`p${batida.k}`} className={`bd-pancada ${batida.lado}`} aria-hidden="true"><i /><i /><i /></span>}
        </div>
        <div className="bd-call-ctl">
          <button className={st.voice || balb ? '' : 'off'}
            title={st.voice ? 'voz robótica (clique: mudo)' : balb ? 'o Marcão fala no jeito dele (clique: voz robótica)' : 'mudo, só o balão (clique: ligar a fala)'}
            onClick={() => {
              if (st.voice) { buddy.voice(false); setBalbucio(false); setBalb(false); }
              else if (balb) buddy.voice(true);
              else { setBalbucio(true); setBalb(true); }
            }}>{st.voice ? '🤖' : balb ? '🔊' : '🔇'}</button>
          <button className="desliga" title="desligar a chamada" onClick={() => { bipeChamada(false); buddy.hide(); }}>☎</button>
        </div>
      </div>
    </div>
  );
}

// Confete de festa: 18 pedacinhos com direção e cor sorteadas uma vez.
const CORES = ['#ffd400', '#ff5a5f', '#3ad29f', '#4aa8ff', '#c77dff', '#ff9f1c'];
function Confete() {
  const pecas = useMemo(() => Array.from({ length: 18 }, (_, i) => ({
    x: (Math.random() - 0.5) * 170, y: -40 - Math.random() * 70, r: Math.random() * 720 - 360,
    c: CORES[i % CORES.length], d: Math.random() * 0.25, w: 3 + Math.round(Math.random() * 3),
  })), []);
  return (
    <span className="bd-confete" aria-hidden>
      {pecas.map((p, i) => <i key={i} style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg`, background: p.c, width: p.w, animationDelay: `${p.d}s` } as CSSProperties} />)}
    </span>
  );
}

/** O ícone da bandeja quando ele foi mandado ficar quieto. */
export function BuddyTray() {
  const st = useBuddy();
  if (!st.hidden) return null;
  return (
    <button className="bd-tray" title="Ligar para o Marcão (videochamada)"
      onClick={() => { bipeChamada(true); buddy.show(); buddy.say({ text: 'Atendi. Sentiu falta, né? Claro que sentiu.', mood: 'smug' }); }}>
      <PixelMarcao mood="idle" talking={false} outfit={st.outfit} scale={0.5} still />
    </button>
  );
}
