// O viewport: desenha o grafo de cena (modelo.ts) na lente atual, com o
// layout de layout.ts. Cada peça tem uma forma por lente; trocar de lente
// leva a MESMA peça de uma forma à outra (o servidor do rack vira o card do
// IP e depois a base do Node; o RJ45 vira o soquete em L4 e depois a porta do
// container no Pod), para a pessoa ver que é a mesma coisa olhada de outro
// jeito.
//
// Estilo: faces chapadas, contorno grosso, cor só por sentido, e um
// modo opcional que pixela tudo (combina com o Marcão). A vista
// chapada (2D) é uma câmera ortográfica de frente. Desenha sob demanda.
import * as THREE from 'three';
import { onTema, temaAtual } from '../tema';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { Ev, NodeState } from '../world';
import { BRIDGE, CONTROL_PLANE, GATEWAY, LENTES, MOTOR, cenaDe, fioDe, portaId, type Grafo, type Host, type Lente, type Pod, type Porta } from './modelo';
import { CARD, DOCKER, K8S, NIVEL, RACK, SERVIDOR, caminho, layoutDe, lerp3, rackId, type Layout, type V3 } from './layout';
import { icone } from './icones';

// tons por sentido (os mesmos nomes do catálogo do OpenLabs)
export const TOM = {
  container: 0x6aa8ff, processor: 0x3ef0c0, conduit: 0x4f6f9c, live: 0x3ef0c0, high: 0xff5c7a,
  controller: 0xffc65c, ink: 0xdbe7ff, gateway: 0x8597b8, muted: 0x2c4466, face: 0x15213a, faceTop: 0x22355a, fundo: 0x070b12,
};
const EPS = 0.001;
const DUR = 950;
const PIXEL = 2; // tamanho do "pixel" do modo retrô, em pixels de tela (sutil: é estilo, não filtro)
const DPR = Math.min(devicePixelRatio, 1.5);
/** teto de pixels desenhados por quadro: acima disso o 3D baixa a resolução */
const MAX_PX = 2_400_000;
/** troca o HTML de um rótulo só se mudou: reescrever igual custa estilo e layout */
function html(el: HTMLElement & { _h?: string }, s: string) { if (el._h !== s) { el._h = s; el.innerHTML = s; } }
const ORTO_Z = 20; // distância da câmera chapada (dentro do maxDistance)

type Peso = Record<Lente, number>;
const IDS = LENTES.map((l) => l.id);
const um = (l: Lente): Peso => Object.fromEntries(IDS.map((x) => [x, x === l ? 1 : 0])) as Peso;

type Label = { obj: CSS2DObject; el: HTMLDivElement };
type Ent = {
  id: string; g: THREE.Group; forma: Record<Lente, THREE.Group>;
  /** a forma física achata (o servidor) em vez de encolher por igual */
  achata?: boolean;
  label?: Label; labelOff?: Partial<Record<Lente, V3>>;
  outline?: LineMaterial[]; alvo?: Partial<Record<Lente, THREE.Mesh>>;
};
type HostEnt = Ent & { leds: THREE.Group; chips: THREE.Group; procsKey: string; status: THREE.MeshBasicMaterial };
type Fio = { id: string; line: Line2; geo: LineGeometry; mat: LineMaterial; pts: V3[] };
type Anim = { t0: number; dur: number; step: (k: number) => void; done?: () => void };

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export class Viewport3D {
  private renderer: THREE.WebGLRenderer;
  private labels: CSS2DRenderer;
  private scene = new THREE.Scene();
  private persp: THREE.PerspectiveCamera;
  private orto: THREE.OrthographicCamera;
  private meiaAltura = 3;
  private meiaLargura = 4;
  private nevoa = new THREE.Fog(TOM.fundo, 22, 46);
  private controls: OrbitControls;
  private composer: EffectComposer;
  private passNormal: RenderPass;
  private bloom: UnrealBloomPass;
  private lineMats = new Set<LineMaterial>();
  private hosts = new Map<string, HostEnt>();
  private portas = new Map<string, Ent>();
  private pods = new Map<string, Ent>();
  private racks = new Map<string, Ent>();
  private fios = new Map<string, Fio>();
  private bridge!: Ent & { luzes: THREE.Group; bus: THREE.Group[] };
  private gateway!: Ent;
  private cp!: Ent;
  private motor!: Ent & { laje: THREE.Group };
  private guias!: { g: THREE.Group; mats: LineMaterial[]; els: HTMLElement[] };
  private grid!: THREE.GridHelper;
  private chao!: THREE.MeshLambertMaterial;
  private grafo: Grafo = cenaDe([]);
  private layout: Layout;
  private lente: Lente = 'fisico';
  private peso: Peso = um('fisico');
  private pixel = false;
  private plano = false;
  private tween: Anim | null = null;
  private anims: Anim[] = [];
  private dirty = true;
  private raf = 0;
  private ro: ResizeObserver;
  private ray = new THREE.Raycaster();
  private hover: string | null = null;
  private selected: string | null = null;
  private primeira = true;
  private girar = false;
  private brilho = true;
  private leve = false;
  private autoLeve = true;
  private quadros: number[] = [];   // intervalos entre quadros seguidos, para o modo leve automático
  private ultimoQuadro = 0;
  onSelect: (node: string) => void = () => {};
  /** a máquina sob o mouse (o HUD mostra o cartão dela) */
  onHover: (node: string | null) => void = () => {};
  private io: IntersectionObserver;
  private visivel = true;
  /** avisa a interface quando o modo leve ligou sozinho */
  onLeve: (on: boolean) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(DPR);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.aplicarTema();
    this.semTema = onTema(this.aplicarTema);
    host.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels3d lente-fisico';
    host.appendChild(this.labels.domElement);

    this.scene.fog = this.nevoa;
    this.persp = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
    this.orto = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.controls = new OrbitControls(this.persp, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 5; this.controls.maxDistance = 34;
    this.controls.minZoom = 0.5; this.controls.maxZoom = 4;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.addEventListener('change', () => (this.dirty = true));

    // luz de ilustração: um lado claro, um escuro, o topo mais claro ainda
    this.scene.add(new THREE.HemisphereLight(0xb8ccff, 0x0b111b, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(5, 12, 9); this.scene.add(key);

    this.montarChao();
    this.montarGuias();
    this.bridge = this.montarBridge();
    this.gateway = this.montarGateway();
    this.cp = this.montarControlPlane();
    this.motor = this.montarMotor();

    this.composer = new EffectComposer(this.renderer);
    this.passNormal = new RenderPass(this.scene, this.persp);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.32);
    this.composer.addPass(this.passNormal);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.layout = layoutDe(this.grafo, this.lente);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.renderer.domElement.addEventListener('pointermove', this.onMove);
    this.renderer.domElement.addEventListener('click', this.onClick);
    this.renderer.domElement.addEventListener('dblclick', this.onDbl);
    this.renderer.domElement.addEventListener('pointerleave', this.onLeave);
    // fora da tela (janela minimizada, aba escondida, rolado para longe): não desenha nada
    this.io = new IntersectionObserver(([e]) => {
      this.visivel = !!e?.isIntersecting;
      if (this.visivel && !this.raf) { this.dirty = true; this.loop(); }
    });
    this.io.observe(host);
    this.resize();
    this.irPara(this.layout, true);
    this.loop();
  }

  private get cam(): THREE.Camera { return this.plano ? this.orto : this.persp; }
  private get dominante(): Lente { return IDS.reduce((a, b) => (this.peso[b] > this.peso[a] ? b : a)); }

  // ---------- peças ----------

  private linhaMat(cor: number, largura: number, extra: Record<string, unknown> = {}) {
    const m = new LineMaterial({ color: cor, linewidth: largura, transparent: true, ...extra });
    this.largura(m, largura);
    this.lineMats.add(m);
    return m;
  }
  /** Caixa vetorial: faces chapadas (topo mais claro) e contorno grosso. */
  private caixa(w: number, h: number, d: number, tom: number, face = TOM.face, largura = 2.2) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, h, d);
    // as faces recuam um tico na profundidade: o contorno nunca briga com elas
    // (no pixelado, em resolução baixa, a briga picotava as linhas)
    const off = { flatShading: true, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 };
    const lados = new THREE.MeshLambertMaterial({ color: face, ...off });
    const topo = new THREE.MeshLambertMaterial({ color: TOM.faceTop, ...off });
    const mesh = new THREE.Mesh(geo, [lados, lados, topo, lados, lados, lados]);
    g.add(mesh);
    const mat = this.linhaMat(tom, largura);
    g.add(new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(geo)), mat));
    return { g, mesh, mat };
  }
  private tracejada(w: number, h: number, d: number, tom: number) {
    const geo = new LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)));
    const mat = this.linhaMat(tom, 1.6, { dashed: true, dashSize: 0.16, gapSize: 0.12, opacity: 0.8 });
    const l = new LineSegments2(geo, mat); l.computeLineDistances();
    return l;
  }
  /** Container na lente Docker: caixa de vidro (dá para ver os processos dentro). */
  private vidro(w: number, h: number, d: number, tom: number) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: tom, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }));
    g.add(mesh);
    const mat = this.linhaMat(tom, 2.2);
    g.add(new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(geo)), mat));
    return { g, mesh, mat };
  }
  private plaquinha(w: number, h: number, cor: number, z: number, x = 0, y = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: cor }));
    m.position.set(x, y, z);
    return m;
  }
  private label(cls: string, html = ''): Label {
    const el = document.createElement('div');
    el.className = `l3d l3d-${cls}`;
    el.innerHTML = html;
    return { obj: new CSS2DObject(el), el };
  }
  private ent(id: string, cls?: string, off?: Partial<Record<Lente, V3>>): Ent {
    const g = new THREE.Group();
    const forma = Object.fromEntries(IDS.map((l) => [l, new THREE.Group()])) as Record<Lente, THREE.Group>;
    g.add(...Object.values(forma)); g.userData.node = id;
    this.scene.add(g);
    const e: Ent = { id, g, forma };
    if (cls) { e.label = this.label(cls); e.labelOff = off; g.add(e.label.obj); }
    return e;
  }

  private montarChao() {
    this.chao = new THREE.MeshLambertMaterial({ color: 0x0b111b, transparent: true });
    const chao = new THREE.Mesh(new THREE.CircleGeometry(24, 64), this.chao);
    chao.rotation.x = -Math.PI / 2;
    this.scene.add(chao);
    this.grid = new THREE.GridHelper(48, 48, 0x1d3150, 0x132036);
    const gm = this.grid.material as THREE.Material; gm.transparent = true; gm.opacity = 0.55;
    this.grid.position.y = 0.002;
    this.scene.add(this.grid);
  }

  /** Lente Rede: as três camadas desenhadas atrás das peças. */
  private montarGuias() {
    const g = new THREE.Group();
    const mats: LineMaterial[] = [], els: HTMLElement[] = [];
    const nomes: [number, string][] = [[NIVEL.l4, 'L4 · portas TCP'], [NIVEL.l3, 'L3 · IP'], [NIVEL.l2, 'L2 · enlace']];
    for (const [y, nome] of nomes) {
      const geo = new LineGeometry(); geo.setPositions([-40, y, -0.9, 40, y, -0.9]);
      const mat = this.linhaMat(TOM.muted, 1.2, { dashed: true, dashSize: 0.25, gapSize: 0.18, opacity: 0 });
      const l = new Line2(geo, mat); l.computeLineDistances(); g.add(l); mats.push(mat);
      const lb = this.label('nivel', `<span>${nome}</span>`); lb.obj.position.set(0, y, -0.9); lb.obj.userData.nivel = true; g.add(lb.obj); els.push(lb.el);
    }
    this.scene.add(g);
    this.guias = { g, mats, els };
  }

  private montarBridge() {
    const e = this.ent(BRIDGE, 'bridge', { fisico: [-RACK.w / 2 - 0.25, 0, 0.3], rede: [0, -0.42, 0], docker: [0, -0.3, 0.25], k8s: [0, -0.3, 0.2] }) as Ent & { luzes: THREE.Group; bus: THREE.Group[] };
    // físico: o switch 1U no topo do rack, com uma luz de link por cabo
    const sw = this.caixa(RACK.w - 0.14, 0.2, SERVIDOR.d + 0.1, TOM.conduit, 0x0f182b);
    e.forma.fisico.add(sw.g);
    e.forma.fisico.add(this.plaquinha(RACK.w - 0.4, 0.1, 0x070c16, SERVIDOR.d / 2 + 0.056, 0.05));
    e.luzes = new THREE.Group(); e.forma.fisico.add(e.luzes);
    // rede e kubernetes: o barramento (a bridge; no cluster, a rede dos Pods)
    e.bus = [];
    for (const l of ['rede', 'docker', 'k8s'] as const) {
      const bus = this.caixa(1, l === 'rede' ? 0.16 : 0.1, l === 'rede' ? 0.16 : 0.5, TOM.conduit, 0x1a2c4a, 2.6);
      e.forma[l].add(bus.g); e.bus.push(bus.g);
    }
    return e;
  }

  private montarGateway() {
    const e = this.ent(GATEWAY, 'gw', { fisico: [0, 2.3, 0], rede: [0, 0, 0], docker: [0, 0, 0], k8s: [0, 0, 0] });
    const pe = this.caixa(0.2, 0.7, 0.2, TOM.muted); pe.g.position.y = 0.35; e.forma.fisico.add(pe.g);
    const tela = this.caixa(1.6, 1.05, 0.12, TOM.gateway, 0x0d1a30); tela.g.position.y = 1.2; e.forma.fisico.add(tela.g);
    e.forma.fisico.add(this.plaquinha(1.4, 0.85, 0x1b3d70, 0.07, 0, 1.2));
    for (const l of ['rede', 'docker', 'k8s'] as const) {
      const card = this.caixa(l === 'rede' ? CARD : 2.2, 0.9, 0.16, TOM.gateway, 0x182540, 2.4); e.forma[l].add(card.g);
      const nic = this.caixa(0.5, 0.16, 0.18, TOM.conduit, 0x111b2f); nic.g.position.y = -0.42; e.forma[l].add(nic.g);
    }
    return e;
  }

  /** Só no Kubernetes: o lugar do control plane, tracejado até o Ato 2. */
  private montarControlPlane() {
    const e = this.ent(CONTROL_PLANE, 'cp', { k8s: [0, 1.75, 0] });
    e.forma.k8s.add(this.tracejada(2.0, 0.24, 1.7, TOM.controller));
    for (let i = 0; i < 3; i++) { const p = this.tracejada(0.5, 0.5, 0.5, TOM.controller); p.position.set(-0.6 + i * 0.6, 0.4, 0); e.forma.k8s.add(p); }
    html(e.label!.el, `${icone('controle')}<b>control plane</b><br/><small>apiserver · etcd · scheduler<br/>você monta no Ato 2</small>`);
    return e;
  }

  /** Só no Docker: a laje do Docker Engine, onde todos os containers ficam.
   *  É a sua máquina: os "servidores" do jogo moram todos nela. */
  private montarMotor() {
    const e = this.ent(MOTOR, 'motor', { docker: [0, 0.1, 1.1] }) as Ent & { laje: THREE.Group };
    e.laje = new THREE.Group();
    const laje = this.caixa(1, 0.2, DOCKER.fundo + 0.5, TOM.conduit, 0x0e1a30, 2.2);
    laje.g.position.y = DOCKER.laje; e.laje.add(laje.g);
    // a faixa da frente, com as luzes do daemon
    e.laje.add(this.plaquinha(0.96, 0.06, 0x16345e, (DOCKER.fundo + 0.5) / 2 + 0.003, 0, DOCKER.laje));
    e.forma.docker.add(e.laje);
    html(e.label!.el, `${icone('motor')}<b>Docker Engine</b> <small>· dockerd · a sua máquina</small>`);
    return e;
  }

  private montarRack(id: string): Ent {
    const e = this.ent(id);
    const f = e.forma.fisico;
    const { w, h, d } = RACK;
    const pm = new THREE.MeshLambertMaterial({ color: 0x101a2c, flatShading: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // os quatro montantes
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), pm); p.position.set(sx * (w / 2 - 0.04), h / 2, sz * (d / 2 - 0.04)); f.add(p);
    }
    const tampa = this.caixa(w, 0.08, d, TOM.muted, 0x101a2c, 1.6); tampa.g.position.y = h; f.add(tampa.g);
    const base = this.caixa(w, 0.12, d, TOM.muted, 0x101a2c, 1.6); base.g.position.y = 0.06; f.add(base.g);
    const contorno = this.tracejada(w, h, d, TOM.muted); contorno.position.y = h / 2; f.add(contorno);
    // trilhos com furos de U, na frente
    for (const sx of [-1, 1]) for (let k = 0; k < 18; k++) f.add(this.plaquinha(0.03, 0.03, 0x2a4166, d / 2 + 0.001, sx * (w / 2 - 0.12), 0.25 + k * 0.15));
    return e;
  }

  private montarHost(h: Host): HostEnt {
    const e = this.ent(h.id, 'node', { fisico: [-RACK.w / 2 - 0.2, 0, 0.4], rede: [0, 0.02, 0], docker: [0, DOCKER.alto * 0.86, DOCKER.fundo / 2], k8s: [0, -0.02, 0.95] }) as HostEnt;
    e.achata = true;
    e.alvo = {};
    // físico: o servidor 2U, com LED de status, um LED por processo e grade de ventilação
    const srv = this.caixa(SERVIDOR.w, SERVIDOR.h, SERVIDOR.d, TOM.container);
    srv.mesh.userData.node = h.id; e.alvo.fisico = srv.mesh; e.outline = [srv.mat];
    e.forma.fisico.add(srv.g);
    const fz = SERVIDOR.d / 2 + 0.003;
    e.forma.fisico.add(this.plaquinha(SERVIDOR.w - 0.1, SERVIDOR.h - 0.08, 0x0c1424, fz));
    for (let k = 0; k < 5; k++) e.forma.fisico.add(this.plaquinha(0.025, SERVIDOR.h - 0.14, 0x22365a, fz + 0.001, -0.15 + k * 0.06));
    e.status = new THREE.MeshBasicMaterial({ color: TOM.live });
    const st = new THREE.Mesh(new THREE.CircleGeometry(0.035, 10), e.status);
    st.position.set(-SERVIDOR.w / 2 + 0.12, 0.06, fz + 0.002); e.forma.fisico.add(st);
    e.leds = new THREE.Group(); e.forma.fisico.add(e.leds);
    // rede: o card do IP, com a placa de rede embaixo (de onde sai o fio)
    const card = this.caixa(CARD, 0.9, 0.16, TOM.container, 0x182540, 2.4);
    card.mesh.userData.node = h.id; e.alvo.rede = card.mesh; e.forma.rede.add(card.g); e.outline.push(card.mat);
    const nic = this.caixa(0.5, 0.16, 0.18, TOM.conduit, 0x111b2f); nic.g.position.y = -0.42; e.forma.rede.add(nic.g);
    e.chips = new THREE.Group(); e.forma.rede.add(e.chips);
    // kubernetes: o Node é a base onde os Pods ficam, com o kubelet na frente
    const node = this.caixa(K8S.passo - 0.6, 0.24, 1.7, TOM.container, 0x182540, 2.4);
    node.mesh.userData.node = h.id; e.alvo.k8s = node.mesh; e.forma.k8s.add(node.g); e.outline.push(node.mat);
    const kubelet = this.caixa(0.42, 0.14, 0.14, TOM.controller, 0x2a2410, 1.6); kubelet.g.position.set(-(K8S.passo - 0.6) / 2 + 0.4, 0, 0.86); e.forma.k8s.add(kubelet.g);
    // docker: o container é uma caixa de vidro com tampa; os processos ficam dentro
    const W = DOCKER.passo - 0.6;
    const ctr = this.vidro(W, DOCKER.alto, DOCKER.fundo, TOM.container);
    ctr.g.position.y = DOCKER.alto / 2; ctr.mesh.userData.node = h.id;
    e.alvo.docker = ctr.mesh; e.forma.docker.add(ctr.g); e.outline.push(ctr.mat);
    const tampa = this.caixa(W, 0.05, DOCKER.fundo, TOM.container, 0x182540, 1.4); tampa.g.position.y = DOCKER.alto; e.forma.docker.add(tampa.g);
    const piso = this.caixa(W, 0.04, DOCKER.fundo, TOM.conduit, 0x101a2c, 1.2); piso.g.position.y = 0.02; e.forma.docker.add(piso.g);
    // a placa de rede virtual (veth) na frente, de onde sai o fio para a sj-net
    const veth = this.caixa(0.36, 0.12, 0.08, TOM.conduit, 0x111b2f, 1.4); veth.g.position.set(0, 0.12, DOCKER.fundo / 2); e.forma.docker.add(veth.g);
    e.procsKey = '';
    return e;
  }

  private montarPod(p: Pod): Ent {
    const e = this.ent(p.id, 'pod', { docker: [0, -0.36, 0.35], k8s: [0, 0.48, 0] });
    e.g.userData.node = p.host;
    // o Pod é uma caixa com o container dentro: o programa de verdade
    e.forma.k8s.add(this.tracejada(0.84, 0.66, 0.84, TOM.processor));
    const ctr = this.caixa(0.56, 0.42, 0.56, TOM.processor, 0x0f2a28, 2); e.forma.k8s.add(ctr.g);
    // docker: o processo, um chip sólido dentro do vidro
    const chip = this.caixa(0.46, 0.38, 0.46, TOM.processor, 0x0f2a28, 1.8); e.forma.docker.add(chip.g);
    html(e.label!.el, `<span class="so-k8s">${icone('pod')}pod <b>${p.nome}</b></span><span class="so-docker">${icone('processo')}<b>${p.nome}</b> <small>pid ${p.pid}</small></span>`);
    return e;
  }

  private montarPorta(p: Porta): Ent {
    const e = this.ent(p.id, 'port', { fisico: [0, 0.2, 0], rede: [0, 0.42, 0], docker: [0, 0.3, 0], k8s: [0, 0.3, 0] });
    e.g.userData.node = p.host;
    // físico: o RJ45 na frente do servidor, com o LED de link
    const jack = this.caixa(0.14, 0.11, 0.04, TOM.processor, 0x05080e, 1.4); e.forma.fisico.add(jack.g);
    e.forma.fisico.add(this.plaquinha(0.03, 0.03, TOM.live, 0.025, 0.05, 0.075));
    // rede: o soquete em L4, preso ao card por uma haste
    const cor = p.port === 22 ? TOM.container : TOM.processor;
    const anel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 10, 36), new THREE.MeshBasicMaterial({ color: cor }));
    e.forma.rede.add(anel);
    const miolo = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), new THREE.MeshBasicMaterial({ color: 0x0b2e2a }));
    miolo.position.z = -0.005; e.forma.rede.add(miolo);
    const hr = NIVEL.l4 - NIVEL.l3 - 0.66;
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, hr, 8), new THREE.MeshBasicMaterial({ color: cor }));
    haste.position.y = -hr / 2 - 0.22; e.forma.rede.add(haste);
    // kubernetes: a porta do container, em cima do Pod
    const anel2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 28), new THREE.MeshBasicMaterial({ color: cor }));
    e.forma.k8s.add(anel2);
    const hk = K8S.porta - K8S.pod - 0.33 - 0.13;
    const haste2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, Math.max(0.05, hk), 6), new THREE.MeshBasicMaterial({ color: cor }));
    haste2.position.y = -hk / 2 - 0.13; e.forma.k8s.add(haste2);
    // docker: a porta no teto do container, onde o -p publica
    const anel3 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 28), new THREE.MeshBasicMaterial({ color: cor }));
    e.forma.docker.add(anel3);
    const hd = DOCKER.porta - DOCKER.base - DOCKER.alto - 0.15;
    const haste3 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, Math.max(0.05, hd), 6), new THREE.MeshBasicMaterial({ color: cor }));
    haste3.position.y = -hd / 2 - 0.15; e.forma.docker.add(haste3);
    // nasce com um pulo: porta nova é notícia
    e.g.scale.setScalar(0.01);
    this.animar(700, (k) => e.g.scale.setScalar(Math.max(0.01, 1 + Math.sin(k * Math.PI) * 0.6 - (1 - k) * (1 - k) * 0.99)));
    return e;
  }

  private montarFio(id: string): Fio {
    const geo = new LineGeometry();
    const mat = this.linhaMat(TOM.conduit, 3);
    const line = new Line2(geo, mat);
    this.scene.add(line);
    return { id, line, geo, mat, pts: [] };
  }

  // ---------- estado → cena ----------

  private assinatura = '';
  setNodes(nodes: NodeState[], gateway = '') {
    const g = cenaDe(nodes, gateway);
    // o que muda o desenho 3D: máquinas, ligadas ou não, processos, portas, Pods, fios.
    // RAM e textos ficam nos rótulos (HTML), que não pedem quadro novo do WebGL.
    const assin = g.hosts.map((h) => `${h.id}:${h.up}:${h.procs.map((p) => p.pid).join('.')}:${h.portas.map((p) => p.id).join('.')}:${h.pods.map((p) => p.id).join('.')}`).join('|') + '#' + g.fios.map((f) => f.id).join('.');
    const mudou3d = assin !== this.assinatura;
    this.assinatura = assin;
    const antes = this.grafo;
    this.grafo = g;
    const sumir = <T extends Ent>(m: Map<string, T>, vivos: Set<string>) => { for (const [id, e] of m) if (!vivos.has(id)) { this.remover(e); m.delete(id); } };
    sumir(this.hosts, new Set(g.hosts.map((h) => h.id)));
    sumir(this.portas, new Set(g.hosts.flatMap((h) => h.portas.map((p) => p.id))));
    sumir(this.pods, new Set(g.hosts.flatMap((h) => h.pods.map((p) => p.id))));
    const nRacks = layoutDe(g, 'fisico').racks;
    sumir(this.racks, new Set(Array.from({ length: nRacks }, (_, i) => rackId(i))));
    const fiosVivos = new Set(g.fios.map((f) => f.id));
    for (const [id, f] of this.fios) if (!fiosVivos.has(id)) { this.scene.remove(f.line); f.geo.dispose(); this.fios.delete(id); }

    for (let i = 0; i < nRacks; i++) if (!this.racks.has(rackId(i))) this.racks.set(rackId(i), this.montarRack(rackId(i)));
    for (const h of g.hosts) {
      let e = this.hosts.get(h.id);
      if (!e) { e = this.montarHost(h); this.hosts.set(h.id, e); }
      this.sincHost(e, h);
      for (const p of h.pods) if (!this.pods.has(p.id)) this.pods.set(p.id, this.montarPod(p));
      for (const p of h.portas) {
        let pe = this.portas.get(p.id);
        if (!pe) { pe = this.montarPorta(p); this.portas.set(p.id, pe); }
        html(pe.label!.el, `<span class="so-fisico">:${p.port}</span>` +
          `<span class="so-rede">${icone('porta')}:${p.port}${p.proc ? ` <em>${icone('processo')}${p.proc}</em>` : ''}</span>` +
          `<span class="so-docker">${icone('porta')}<b>${p.port}</b>/tcp${p.proc ? ` <em>${p.proc}</em>` : ''}</span>` +
          `<span class="so-k8s">containerPort <b>${p.port}</b></span>`);
      }
    }
    for (const f of g.fios) if (!this.fios.has(f.id)) this.fios.set(f.id, this.montarFio(f.id));
    html(this.bridge.label!.el, `${icone('bridge')}<b>br0</b><span class="so-fisico"> switch</span><span class="so-rede"> · ${g.bridge.rede} · bridge (L2)</span><span class="so-docker"> · rede <b>${g.hosts[0]?.rede ?? 'sj-net'}</b> · bridge do Docker · ${g.bridge.rede}</span><span class="so-k8s"> · rede dos Pods (CNI) · ${g.bridge.rede}</span>`);
    html(this.gateway.label!.el, `${icone('gateway')}<span class="so-fisico">navegador · sua máquina</span><span class="so-rede"><b>sua máquina</b><br/><small>gateway ${g.gateway.ip}</small></span><span class="so-docker"><b>você</b><br/><small>docker CLI · navegador</small></span><span class="so-k8s"><b>você</b><br/><small>kubectl · navegador</small></span>`);
    this.sincLuzes();

    // mudou a forma do mundo (máquina, porta ou Pod novo)? reorganiza, animando
    const forma = (x: Grafo) => x.hosts.map((h) => h.id + ':' + h.portas.map((p) => p.port).join('.') + ':' + h.pods.map((p) => p.pid).join('.')).join(',');
    if (forma(antes) !== forma(g) || this.primeira) {
      this.irPara(layoutDe(g, this.lente), this.primeira && g.hosts.length > 0, this.primeira);
      if (g.hosts.length) this.primeira = false;
    }
    if (mudou3d) this.dirty = true;
  }

  private sincHost(e: HostEnt, h: Host) {
    const frac = h.memMaxMB ? Math.min(1, h.memMB / h.memMaxMB) : 0;
    const nomes = h.procs.map((p) => p.name).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
    html(e.label!.el, `<div class="lb">` +
      `<div class="nm">${icone('host')}${h.id}<span class="so-k8s tipo"> Node</span><span class="so-docker tipo"> container</span></div>` +
      `<div class="so-docker ctn">${h.container}${h.imagem ? ` · <i>${h.imagem.replace(/^.*\//, '')}</i>` : ''}</div>` +
      `<div class="so-docker nic"><b>${h.ip}</b> · ${h.cpus ? `${h.cpus} CPU · ` : ''}${h.memMB}/${h.memMaxMB} MB</div>` +
      `<div class="so-docker membar${frac > 0.8 ? ' hot' : ''}"><i style="width:${Math.max(2, frac * 100)}%"></i></div>` +
      `<div class="so-fisico ip">${h.ip}</div><div class="so-fisico pr">${nomes}</div>` +
      `<div class="so-fisico membar${frac > 0.8 ? ' hot' : ''}" title="RAM ${h.memMB} / ${h.memMaxMB} MB"><i style="width:${Math.max(2, frac * 100)}%"></i></div>` +
      `<div class="so-rede nic">eth0 · <b>${h.ip}</b>/24</div>` +
      `<div class="so-k8s nic">${h.pods.length ? `${h.pods.length} pod${h.pods.length > 1 ? 's' : ''}` : 'sem pods'} · ${h.memMB}/${h.memMaxMB} Mi</div></div>`);
    e.label!.el.classList.toggle('sel', h.id === this.selected);
    e.status.color.setHex(h.up ? TOM.live : TOM.high);
    const key = h.procs.map((p) => p.pid).join(',');
    if (key === e.procsKey) return;
    e.procsKey = key;
    // um processo é um LED no servidor e um chip no card: a mesma coisa nas duas lentes
    for (const grp of [e.leds, e.chips]) { grp.children.forEach((c) => (c as THREE.Mesh).geometry?.dispose()); grp.clear(); }
    h.procs.slice(0, 10).forEach((p, i) => {
      const cor = p.name === 'bash' ? TOM.container : TOM.processor;
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.03, 8), new THREE.MeshBasicMaterial({ color: cor }));
      led.position.set(-SERVIDOR.w / 2 + 0.12 + (i % 5) * 0.07, -0.05 - Math.floor(i / 5) * 0.06, SERVIDOR.d / 2 + 0.006);
      e.leds.add(led);
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.04), new THREE.MeshBasicMaterial({ color: cor }));
      chip.position.set(-CARD / 2 + 0.3 + i * 0.2, -0.29, 0.1);
      e.chips.add(chip);
    });
  }

  /** Uma luz por cabo no switch, como as luzes de link de verdade. */
  private sincLuzes() {
    const n = this.grafo.fios.length;
    if (this.bridge.luzes.children.length === n) return;
    this.bridge.luzes.clear();
    for (let i = 0; i < n; i++) this.bridge.luzes.add(this.plaquinha(0.07, 0.05, TOM.live, SERVIDOR.d / 2 + 0.058, -0.7 + (i % 12) * 0.12, 0.01));
  }

  private remover(e: Ent) {
    this.scene.remove(e.g);
    e.label?.el.remove();
    e.g.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
  }

  // ---------- lentes, pixel e 2D ----------

  setLente(l: Lente) {
    if (l === this.lente) return;
    this.lente = l;
    this.irPara(layoutDe(this.grafo, l), false, true);
  }

  /** Mergulho: a câmera voa para dentro da máquina (a do cluster, quando o
   *  kubectl escolhe o contexto). null volta para o enquadramento da lente. */
  mergulhar(id: string | null, longe = 1.6) {
    if (!id) { this.irPara(this.layout, false, true); return; }
    const p = this.layout.pos[id];
    if (!p) return;
    const camDe = this.persp.position.clone(), alvoDe = this.controls.target.clone();
    const alvo = new THREE.Vector3(p[0], p[1] + (longe > 2 ? 0.5 : 0), p[2]);
    const cam = alvo.clone().add(new THREE.Vector3(0.25, 0.35, 1.6).multiplyScalar(longe / 1.6));
    const mhDe = this.meiaAltura, ortoDe = this.orto.position.clone();
    this.tween = {
      t0: performance.now(), dur: 800, step: (k0) => {
        const k = ease(k0);
        this.controls.target.lerpVectors(alvoDe, alvo, k);
        if (this.plano) {
          this.orto.position.lerpVectors(ortoDe, alvo.clone().setZ(alvo.z + ORTO_Z), k);
          this.meiaAltura = mhDe + ((longe > 2 ? 1.8 : 0.5) - mhDe) * k; this.meiaLargura = this.meiaAltura; this.ajustarOrto();
        } else this.persp.position.lerpVectors(camDe, cam, k);
      },
    };
  }

  /** Pixelado: a cena inteira é desenhada em 1/PIXEL da resolução e o canvas
   *  é ampliado sem suavizar (image-rendering: pixelated). Fica mais leve, não
   *  mais pesado, e o contorno vira degrau de pixel de verdade. */
  /** desliga a troca automática (o jogador escolheu a qualidade na mão) */
  setAutoLeve(on: boolean) { this.autoLeve = on; this.quadros = []; }

  setPixel(on: boolean) {
    this.pixel = on;
    this.renderer.domElement.classList.toggle('pixelado', on);
    this.bloom.strength = on ? 0.4 : 0.55;
    this.lineMats.forEach((m) => this.largura(m, m.userData.base));
    this.resize();
  }

  /** Câmera girando devagar em volta da cena (só no 3D). */
  setGirar(on: boolean) {
    this.girar = on;
    this.controls.autoRotate = on && !this.plano;
    this.controls.autoRotateSpeed = 0.7;
    this.dirty = true;
  }

  /** Volta a câmera para o enquadramento da lente, com transição. */
  centralizar() {
    const l = this.layout, de = this.persp.position.clone(), alvoDe = this.controls.target.clone();
    if (this.plano) {
      this.orto.zoom = 1; this.orto.updateProjectionMatrix();
      this.controls.target.set(...l.plano.alvo); this.orto.position.set(l.plano.alvo[0], l.plano.alvo[1], l.plano.alvo[2] + ORTO_Z);
      this.dirty = true; return;
    }
    const pos = new THREE.Vector3(...l.camera.pos), alvo = new THREE.Vector3(...l.camera.alvo);
    this.animar(700, (k) => { const t = ease(k); this.persp.position.lerpVectors(de, pos, t); this.controls.target.lerpVectors(alvoDe, alvo, t); });
  }

  /** Mostra ou esconde as etiquetas (nomes, IPs, portas). */
  setRotulos(on: boolean) {
    this.labels.domElement.style.visibility = on ? '' : 'hidden';
    this.dirty = true;
  }

  /** O brilho (bloom) é o efeito mais caro: dá para desligar. */
  setBrilho(on: boolean) {
    this.brilho = on;
    this.bloom.enabled = on && !this.leve;
    this.dirty = true;
  }

  /** Modo leve: sem brilho e com menos pixels. Liga sozinho se a máquina sofrer. */
  setLeve(on: boolean) {
    this.leve = on;
    this.bloom.enabled = this.brilho && !on;
    this.resize();
  }

  /** Vista chapada: câmera ortográfica, de frente, sem girar. */
  setPlano(on: boolean) {
    if (on === this.plano) return;
    this.plano = on;
    this.controls.object = this.cam;
    this.passNormal.camera = this.cam;
    this.controls.enableRotate = !on;
    this.controls.autoRotate = this.girar && !on;
    // de frente de verdade, e sem névoa: no 2D a distância não quer dizer nada
    this.controls.maxPolarAngle = on ? Math.PI / 2 : Math.PI * 0.47;
    this.scene.fog = on ? null : this.nevoa;
    const l = this.layout;
    if (on) {
      this.orto.zoom = 1; this.meiaAltura = l.plano.meiaAltura; this.meiaLargura = l.plano.meiaLargura;
      this.controls.target.set(...l.plano.alvo);
      this.orto.position.set(l.plano.alvo[0], l.plano.alvo[1], l.plano.alvo[2] + ORTO_Z);
      this.ajustarOrto();
    } else {
      this.controls.target.set(...l.camera.alvo);
      this.persp.position.set(...l.camera.pos);
    }
    this.controls.update();
    this.dirty = true;
  }

  private ajustarOrto() {
    const a = (this.host.clientWidth || 1) / (this.host.clientHeight || 1);
    const h = Math.max(this.meiaAltura, this.meiaLargura / a);
    Object.assign(this.orto, { left: -h * a, right: h * a, top: h, bottom: -h });
    this.orto.updateProjectionMatrix();
  }

  // O Line2 mede a espessura em pixels de tela (ele mesmo lê a resolução a
  // cada quadro). No pixelado, a espessura vira "pixels grandes": senão o
  // contorno fica com menos de um pixel e some aos pedaços.
  private largura(m: LineMaterial, base: number) {
    m.userData.base = base;
    m.linewidth = base * (this.pixel ? PIXEL * 0.8 : 1);
  }

  /** Leva todas as peças, fios, forma e câmera até o layout novo. */
  private irPara(alvo: Layout, instantaneo: boolean, moverCamera = instantaneo) {
    const ents: Ent[] = [...this.hosts.values(), ...this.portas.values(), ...this.pods.values(), ...this.racks.values(), this.bridge, this.gateway, this.cp, this.motor];
    const de = new Map(ents.map((e) => [e.id, [e.g.position.x, e.g.position.y, e.g.position.z] as V3]));
    const novos = new Set(ents.filter((e) => this.layout.pos[e.id] === undefined && !instantaneo).map((e) => e.id));
    const fiosDe = new Map([...this.fios.values()].map((f) => [f.id, f.pts.length ? f.pts : alvo.rotas[f.id]]));
    const p0 = { ...this.peso }, p1 = um(alvo.lente);
    const camDe = this.persp.position.clone(), alvoDe = this.controls.target.clone();
    const camPara = new THREE.Vector3(...alvo.camera.pos);
    const alvoPara = new THREE.Vector3(...(this.plano ? alvo.plano.alvo : alvo.camera.alvo));
    const ortoDe = this.orto.position.clone(), ortoPara = new THREE.Vector3(alvo.plano.alvo[0], alvo.plano.alvo[1], alvo.plano.alvo[2] + ORTO_Z);
    const mhDe = this.meiaAltura, mhPara = alvo.plano.meiaAltura;
    const mlDe = this.meiaLargura, mlPara = alvo.plano.meiaLargura;
    const barDe = this.bridge.bus.map((b) => b.scale.x), barPara = Math.max(1, alvo.barramento);
    const lajeDe = this.motor.laje.scale.x, lajePara = Math.max(1, alvo.motor || lajeDe);
    // o nome do engine fica na ponta esquerda da laje, longe do nome da rede
    if (alvo.lente === 'docker') this.motor.labelOff = { docker: [-alvo.motor / 2 + 1.5, 0.1, (DOCKER.fundo + 0.5) / 2] };
    // os nomes das camadas ficam à esquerda do barramento, fora das peças
    if (alvo.lente === 'rede') {
      const x0 = alvo.pos[BRIDGE][0] - alvo.barramento / 2 - 0.7;
      this.guias.g.children.forEach((o) => { if (o.userData.nivel) o.position.x = x0; });
    }
    this.layout = alvo;

    const passo = (k0: number) => {
      const k = ease(k0);
      for (const e of ents) {
        const p = alvo.pos[e.id]; if (!p) continue;
        const q = novos.has(e.id) ? p : lerp3(de.get(e.id)!, p, k);
        e.g.position.set(q[0], q[1], q[2]);
      }
      for (const f of this.fios.values()) {
        const a = fiosDe.get(f.id), b = alvo.rotas[f.id];
        if (!a || !b) continue;
        f.pts = b.map((p, i) => lerp3(a[i] ?? p, p, k));
        f.geo.setPositions(f.pts.flat());
        f.line.computeLineDistances();
      }
      const pk = {} as Peso;
      for (const l of IDS) pk[l] = p0[l] + (p1[l] - p0[l]) * k;
      this.aplicarForma(pk);
      this.bridge.bus.forEach((b, i) => (b.scale.x = barDe[i] + (barPara - barDe[i]) * k));
      this.motor.laje.scale.x = lajeDe + (lajePara - lajeDe) * k;
      if (moverCamera) {
        this.controls.target.lerpVectors(alvoDe, alvoPara, k);
        if (this.plano) { this.orto.position.lerpVectors(ortoDe, ortoPara, k); this.meiaAltura = mhDe + (mhPara - mhDe) * k; this.meiaLargura = mlDe + (mlPara - mlDe) * k; this.ajustarOrto(); }
        else this.persp.position.lerpVectors(camDe, camPara, k);
      }
    };
    this.tween = null;
    if (instantaneo) {
      passo(1);
      this.persp.position.copy(camPara); this.controls.target.copy(alvoPara);
      this.orto.position.copy(ortoPara); this.meiaAltura = mhPara; this.meiaLargura = mlPara; this.ajustarOrto();
      this.dirty = true; return;
    }
    this.tween = { t0: performance.now(), dur: DUR, step: passo };
  }

  /** Cada forma aparece com o peso da sua lente; no meio, elas se trocam. */
  private aplicarForma(p: Peso) {
    this.peso = p;
    const ents: Ent[] = [...this.hosts.values(), ...this.portas.values(), ...this.pods.values(), ...this.racks.values(), this.bridge, this.gateway, this.cp, this.motor];
    for (const e of ents) {
      let lx = 0, ly = 0, lz = 0, vis = 0;
      for (const l of IDS) {
        const w = p[l], f = e.forma[l];
        f.visible = w > EPS && f.children.length > 0;
        const s = Math.max(EPS, w);
        if (l === 'fisico' && e.achata) f.scale.set(1, s, 1); else f.scale.setScalar(s);
        const o = e.labelOff?.[l];
        if (o) { lx += o[0] * w; ly += o[1] * w; lz += o[2] * w; vis += w; }
      }
      if (e.label) {
        e.label.obj.position.set(lx / (vis || 1), ly / (vis || 1), lz / (vis || 1));
        e.label.obj.visible = vis > 0.5;
      }
    }
    const m = p.rede;
    (this.grid.material as THREE.Material).opacity = 0.55 * (1 - m);
    this.chao.opacity = 1 - m; // na Rede não há chão: é um diagrama de camadas
    this.guias.mats.forEach((mt) => (mt.opacity = 0.7 * m));
    this.guias.els.forEach((el) => (el.style.opacity = String(m)));
    this.guias.g.visible = m > EPS;
    const cls = `labels3d lente-${this.dominante}${this.selected && this.hosts.has(this.selected) ? ' foco' : ''}`;
    if (this.labels.domElement.className !== cls) this.labels.domElement.className = cls;
    this.dirty = true;
  }

  // ---------- tráfego ----------

  // Uma conexão de verdade: a ficha sai da origem, passa pela bridge e chega
  // na porta; se foi recusada, bate e volta vermelha.
  onEvent(e: Ev) {
    this.efeito(e);
    if (e.kind !== 'conn' || !e.node) return;
    const de = e.from === 'navegador' ? GATEWAY : e.from ?? '';
    const pts = caminho(this.layout, de, e.node, e.ok ? portaId(e.node, e.port ?? 0) : undefined);
    if (pts.length < 2) return;
    const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1] + 0.04, p[2])), false, 'centripetal');
    const cor = e.ok ? TOM.live : TOM.high;
    const ficha = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: cor, transparent: true }));
    const rastro = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.25 }));
    this.scene.add(ficha, rastro);
    const acesos = [this.fios.get(fioDe(de)), this.fios.get(fioDe(e.node))].filter(Boolean) as Fio[];
    acesos.forEach((f) => { f.mat.color.setHex(cor); this.largura(f.mat, 4); });
    const alvo = this.hosts.get(e.node);
    this.animar(1000, (k) => { const t = ease(k); ficha.position.copy(curva.getPointAt(t)); rastro.position.copy(curva.getPointAt(Math.max(0, t - 0.035))); }, () => {
      this.animar(e.ok ? 700 : 520, (k) => {
        const p = curva.getPointAt(1 - ease(k)); ficha.position.copy(p); rastro.position.copy(p);
        (ficha.material as THREE.MeshBasicMaterial).opacity = 1 - k;
        (rastro.material as THREE.MeshBasicMaterial).opacity = 0.25 * (1 - k);
        if (!e.ok && alvo) alvo.g.position.x = (this.layout.pos[alvo.id]?.[0] ?? 0) + Math.sin(k * 40) * 0.05 * (1 - k);
      }, () => {
        this.scene.remove(ficha, rastro); ficha.geometry.dispose(); rastro.geometry.dispose();
        acesos.forEach((f) => { f.mat.color.setHex(TOM.conduit); this.largura(f.mat, 3); });
      });
    });
  }

  // ---------- efeitos ----------

  /** Cada coisa que acontece de verdade deixa um rastro no viewport. */
  private efeito(e: Ev) {
    const host = e.node ? this.layout.pos[e.node] : undefined;
    switch (e.kind) {
      case 'cmd': // digitou: uma onda sai da máquina
        if (host) this.onda(host, TOM.container, 0.8, 700);
        break;
      case 'tempo': { // o comando custou horas: a etiqueta sobe da máquina
        if (!host) break;
        const [oque, quanto] = (e.text.split(' (')[0] ?? '').split(' · ');
        const caro = /h/.test(quanto ?? '') && !/min/.test(quanto ?? '');
        this.flutua(host, `−${quanto ?? ''} ${oque ?? ''}`, caro ? 'caro' : 'barato');
        break;
      }
      case 'listen': { // porta nova: o soquete estoura em verde
        const p = (e.port && e.node && this.layout.pos[portaId(e.node, e.port)]) || host;
        if (p) { this.onda(p, TOM.live, 1.1, 900); this.faiscas(p, TOM.live, 18, 1000, 1.2); }
        break;
      }
      case 'conn':
        if (!e.ok && host) setTimeout(() => this.onda(host, TOM.high, 1.6, 800), 950); // bate e volta: onda de choque
        break;
      case 'proc':
        if (host && !/^(bash|sh|sleep|runc|tini)/.test(/processo (\S+)/.exec(e.text)?.[1] ?? '')) this.faiscas(host, TOM.processor, 10, 800, 1.6);
        break;
      case 'objective': { // objetivo: confete onde está a ação
        const p = (this.selected && this.layout.pos[this.selected]) || host || [0, 0, 0] as V3;
        this.faiscas(p, TOM.controller, 40, 1500, 2.6);
        this.faiscas(p, TOM.live, 24, 1300, 2.2);
        break;
      }
    }
  }

  /** um anel que se abre no chão e some */
  private onda(p: V3, cor: number, raio: number, dur: number) {
    const geo = new THREE.RingGeometry(0.34, 0.42, 48);
    const mat = new THREE.MeshBasicMaterial({ color: cor, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(p[0], p[1] + 0.03, p[2]);
    this.scene.add(m);
    this.animar(dur, (k) => { m.scale.setScalar(1 + ease(k) * raio * 3); mat.opacity = 0.85 * (1 - k); }, () => {
      this.scene.remove(m); geo.dispose(); mat.dispose();
    });
  }

  /** faíscas que pulam e caem (pontos com gravidade) */
  private faiscas(p: V3, cor: number, n: number, dur: number, alto: number) {
    const pos = new Float32Array(n * 3), vel: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.4;
      vel.push(Math.cos(a) * r, alto * (0.8 + Math.random() * 0.8), Math.sin(a) * r);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: cor, size: 0.12, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.position.set(p[0], p[1] + 0.5, p[2]);
    this.scene.add(pts);
    const T = dur / 1000;
    this.animar(dur, (k) => {
      const t = k * T;
      for (let i = 0; i < n; i++) {
        pos[i * 3] = vel[i * 3] * t;
        pos[i * 3 + 1] = vel[i * 3 + 1] * t - 4.5 * t * t;
        pos[i * 3 + 2] = vel[i * 3 + 2] * t;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 1 - k * k;
    }, () => { this.scene.remove(pts); geo.dispose(); mat.dispose(); });
  }

  /** uma etiqueta que sobe da máquina e some (o custo do comando) */
  private flutua(p: V3, texto: string, cls: string) {
    const el = document.createElement('div');
    el.className = `fx-flutua ${cls}`;
    el.textContent = texto;
    const o = new CSS2DObject(el);
    o.position.set(p[0], p[1] + 1.4, p[2]);
    this.scene.add(o);
    this.animar(1900, (k) => {
      o.position.y = p[1] + 1.4 + ease(k) * 0.9;
      el.style.opacity = String(k < 0.12 ? k / 0.12 : 1 - Math.max(0, k - 0.6) / 0.4);
    }, () => { this.scene.remove(o); el.remove(); });
  }

  setSelected(node: string | null) {
    this.selected = node;
    for (const e of this.hosts.values()) {
      const cor = e.id === node ? TOM.live : e.id === this.hover ? 0x9cc3ff : TOM.container;
      e.outline!.forEach((m) => m.color.setHex(cor));
      e.label!.el.classList.toggle('sel', e.id === node);
    }
    // o resto apaga um pouco: o olho vai para a máquina escolhida e o que é dela
    for (const m of [this.portas, this.pods]) for (const e of m.values()) e.label?.el.classList.toggle('sel', e.g.userData.node === node);
    this.labels.domElement.classList.toggle('foco', !!node && this.hosts.has(node));
    this.dirty = true;
  }

  // ---------- laço ----------

  private animar(dur: number, step: (k: number) => void, done?: () => void) {
    this.anims.push({ t0: performance.now(), dur, step, done });
  }

  private loop = () => {
    if (!this.visivel) { this.raf = 0; return; }
    this.raf = requestAnimationFrame(this.loop);
    const moving = this.controls.update();
    const now = performance.now();
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.t0) / this.tween.dur);
      this.tween.step(k);
      if (k >= 1) this.tween = null;
      this.dirty = true;
    }
    if (this.anims.length) {
      const atuais = this.anims;
      this.anims = []; // um done() pode encadear a próxima animação
      for (const a of atuais) {
        const k = Math.min(1, (now - a.t0) / a.dur);
        a.step(k);
        if (k < 1) this.anims.push(a); else a.done?.();
      }
      this.dirty = true;
    }
    if (!this.dirty && !moving) return;
    const w = window as unknown as { __sj3d?: Record<string, number> };
    if (w.__sj3d) { w.__sj3d.render++; if (moving) w.__sj3d.moving++; if (this.tween) w.__sj3d.tween++; if (this.anims.length) w.__sj3d.anims++; }
    this.dirty = false;
    // modo leve automático: 60 quadros seguidos lentos (média acima de 34 ms) desligam o brilho
    if (this.autoLeve && !this.leve) {
      const dt = now - this.ultimoQuadro;
      if (dt < 120) { this.quadros.push(dt); if (this.quadros.length > 60) this.quadros.shift(); } else this.quadros = [];
      if (this.quadros.length === 60 && this.quadros.reduce((a, b) => a + b, 0) / 60 > 34) {
        this.quadros = []; this.setLeve(true); this.onLeve(true);
      }
    }
    this.ultimoQuadro = now;
    this.composer.render();
    this.labels.render(this.scene, this.cam);
  };

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    const base = this.leve ? Math.min(1, DPR) / (this.pixel ? PIXEL : 1) : this.pixel ? DPR / PIXEL : DPR;
    const pr = Math.min(base, Math.sqrt(MAX_PX / (w * h)));
    if (Math.abs(this.renderer.getPixelRatio() - pr) > 0.01) { this.renderer.setPixelRatio(pr); this.composer.setPixelRatio(pr); }
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.labels.setSize(w, h);
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    this.ajustarOrto();
    this.dirty = true;
  }

  private pick(ev: PointerEvent | MouseEvent): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), this.cam);
    const l = this.dominante;
    const alvos = [...this.hosts.values()].map((x) => x.alvo?.[l]).filter(Boolean) as THREE.Mesh[];
    const hit = this.ray.intersectObjects(alvos)[0];
    return (hit?.object.userData.node as string) ?? null;
  }
  private onMove = (ev: PointerEvent) => {
    const h = this.pick(ev);
    if (h !== this.hover) { this.hover = h; this.renderer.domElement.style.cursor = h ? 'pointer' : 'grab'; this.setSelected(this.selected); this.onHover(h); }
  };
  private onClick = (ev: MouseEvent) => { const h = this.pick(ev); if (h) this.onSelect(h); };
  // duplo clique: a câmera vai até a máquina
  private onDbl = (ev: MouseEvent) => { const h = this.pick(ev); if (h) { this.onSelect(h); this.focar(h); } };
  /** Chega perto de uma máquina sem entrar nela (duplo clique, Tab). */
  focar(id: string) { this.mergulhar(id, 5.2); }
  private onLeave = () => { if (this.hover) { this.hover = null; this.onHover(null); this.setSelected(this.selected); } };

  // no OLED o fundo do mundo é preto puro (o pixel apaga); nos outros, o azul-noite
  private semTema = () => {};
  private aplicarTema = () => {
    const fundo = temaAtual() === 'oled' ? 0x000000 : TOM.fundo;
    this.renderer.setClearColor(fundo);
    this.nevoa.color.setHex(fundo);
  };

  dispose() {
    this.semTema();
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
  }
}
