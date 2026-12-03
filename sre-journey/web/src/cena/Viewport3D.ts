// O viewport: desenha o grafo de cena (modelo.ts) na lente atual, com o
// layout de layout.ts. Cada peça tem uma forma por lente; trocar de lente
// leva a MESMA peça de uma forma à outra (o rack achata e vira o card do
// host, o RJ45 do patch panel sobe e vira o soquete em L4), para a pessoa
// ver que é a mesma coisa olhada de outro jeito.
//
// Estilo vetorial: faces chapadas, contorno grosso (linhas com largura em
// pixels), cor só por sentido. Desenha sob demanda.
import * as THREE from 'three';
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
import { BRIDGE, GATEWAY, cenaDe, fioDe, portaId, type Grafo, type Host, type Lente, type Porta } from './modelo';
import { NIVEL, RACK, caminho, layoutDe, lerp3, type Layout, type V3 } from './layout';
import { icone } from './icones';

// tons por sentido (os mesmos nomes do catálogo do OpenLabs)
export const TOM = {
  container: 0x6aa8ff, processor: 0x3ef0c0, conduit: 0x4f6f9c, live: 0x3ef0c0, high: 0xff5c7a,
  controller: 0xffc65c, ink: 0xdbe7ff, gateway: 0x8597b8, muted: 0x2c4466, face: 0x15213a, faceTop: 0x22355a, fundo: 0x070b12,
};
const { w: W, h: H, d: D } = RACK;
const EPS = 0.001;
const CARD = 2.9; // largura do card de host na lente Rede
const DUR = 950;

type Label = { obj: CSS2DObject; el: HTMLDivElement };
type Ent = {
  id: string; g: THREE.Group; fis: THREE.Group; red: THREE.Group;
  /** a forma física achata (rack) em vez de encolher por igual */
  achata?: boolean;
  label?: Label; labelY?: [number, number];
  outline?: LineMaterial;
};
type HostEnt = Ent & { leds: THREE.Group; chips: THREE.Group; procsKey: string; status: THREE.MeshBasicMaterial; body: THREE.Mesh; card: THREE.Mesh };
type Fio = { id: string; line: Line2; geo: LineGeometry; mat: LineMaterial; pts: V3[] };
type Anim = { t0: number; dur: number; step: (k: number) => void; done?: () => void };

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export class Viewport3D {
  private renderer: THREE.WebGLRenderer;
  private labels: CSS2DRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private lineMats = new Set<LineMaterial>();
  private hosts = new Map<string, HostEnt>();
  private portas = new Map<string, Ent>();
  private fios = new Map<string, Fio>();
  private bridge!: Ent & { luzes: THREE.Group; bus: THREE.Mesh };
  private gateway!: Ent;
  private guias!: { g: THREE.Group; mats: LineMaterial[]; els: HTMLElement[] };
  private grid!: THREE.GridHelper;
  private chao!: THREE.MeshLambertMaterial;
  private grafo: Grafo = cenaDe([]);
  private layout: Layout;
  private lente: Lente = 'fisico';
  private morph = 0;      // 0 = físico, 1 = rede
  private tween: Anim | null = null;
  private anims: Anim[] = [];
  private dirty = true;
  private raf = 0;
  private ro: ResizeObserver;
  private ray = new THREE.Raycaster();
  private hover: string | null = null;
  private selected: string | null = null;
  private primeira = true;
  onSelect: (node: string) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(TOM.fundo);
    host.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels3d lente-fisico';
    host.appendChild(this.labels.domElement);

    this.scene.fog = new THREE.Fog(TOM.fundo, 22, 44);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 6; this.controls.maxDistance = 34;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.addEventListener('change', () => (this.dirty = true));

    // luz de ilustração: um lado claro, um escuro, o topo mais claro ainda
    this.scene.add(new THREE.HemisphereLight(0xb8ccff, 0x0b111b, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(5, 12, 9); this.scene.add(key);

    this.montarChao();
    this.montarGuias();
    this.bridge = this.montarBridge();
    this.gateway = this.montarGateway();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.32));
    this.composer.addPass(new OutputPass());

    this.layout = layoutDe(this.grafo, this.lente);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.renderer.domElement.addEventListener('pointermove', this.onMove);
    this.renderer.domElement.addEventListener('click', this.onClick);
    this.resize();
    this.irPara(this.layout, true);
    this.loop();
  }

  // ---------- peças ----------

  private linhaMat(cor: number, largura: number, extra: Partial<THREE.LineBasicMaterialParameters & { dashed: boolean; dashSize: number; gapSize: number }> = {}) {
    const m = new LineMaterial({ color: cor, linewidth: largura, transparent: true, ...extra } as never);
    m.resolution.set(this.host.clientWidth || 1, this.host.clientHeight || 1);
    this.lineMats.add(m);
    return m;
  }
  /** Caixa vetorial: faces chapadas (topo mais claro) e contorno grosso. */
  private caixa(w: number, h: number, d: number, tom: number, face = TOM.face, largura = 2.2) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, h, d);
    const lados = new THREE.MeshLambertMaterial({ color: face, flatShading: true });
    const topo = new THREE.MeshLambertMaterial({ color: TOM.faceTop, flatShading: true });
    const mesh = new THREE.Mesh(geo, [lados, lados, topo, lados, lados, lados]);
    g.add(mesh);
    const mat = this.linhaMat(tom, largura);
    const borda = new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(geo)), mat);
    g.add(borda);
    return { g, mesh, mat };
  }
  private label(cls: string, html: string): Label {
    const el = document.createElement('div');
    el.className = `l3d l3d-${cls}`;
    el.innerHTML = html;
    return { obj: new CSS2DObject(el), el };
  }
  private ent(id: string): Ent {
    const g = new THREE.Group(), fis = new THREE.Group(), red = new THREE.Group();
    g.add(fis, red); g.userData.node = id;
    this.scene.add(g);
    return { id, g, fis, red };
  }

  private montarChao() {
    this.chao = new THREE.MeshLambertMaterial({ color: 0x0b111b, transparent: true });
    const chao = new THREE.Mesh(new THREE.CircleGeometry(22, 64), this.chao);
    chao.rotation.x = -Math.PI / 2;
    this.scene.add(chao);
    this.grid = new THREE.GridHelper(44, 44, 0x1d3150, 0x132036);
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
    const e = this.ent(BRIDGE) as Ent & { luzes: THREE.Group; bus: THREE.Mesh };
    const sw = this.caixa(2.4, 0.26, 0.95, TOM.conduit, 0x111b2f);
    e.fis.add(sw.g);
    e.luzes = new THREE.Group(); e.fis.add(e.luzes);
    const bus = this.caixa(1, 0.16, 0.16, TOM.conduit, 0x1a2c4a, 2.6);
    e.red.add(bus.g); e.bus = bus.mesh;
    e.label = this.label('bridge', '');
    e.labelY = [-0.6, -0.42];
    e.g.add(e.label.obj);
    return e;
  }

  private montarGateway() {
    const e = this.ent(GATEWAY);
    const pe = this.caixa(0.2, 0.7, 0.2, TOM.muted); pe.g.position.y = 0.35; e.fis.add(pe.g);
    const tela = this.caixa(1.6, 1.05, 0.12, TOM.gateway, 0x0d1a30); tela.g.position.y = 1.2; e.fis.add(tela.g);
    const brilho = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), new THREE.MeshBasicMaterial({ color: 0x1b3d70 }));
    brilho.position.set(0, 1.2, 0.07); e.fis.add(brilho);
    const card = this.caixa(CARD, 0.9, 0.16, TOM.gateway, 0x182540, 2.4); e.red.add(card.g);
    const nic = this.caixa(0.5, 0.16, 0.18, TOM.conduit, 0x111b2f); nic.g.position.y = -0.42; e.red.add(nic.g);
    e.label = this.label('gw', '');
    e.labelY = [2.3, 0];
    e.g.add(e.label.obj);
    return e;
  }

  private montarHost(h: Host): HostEnt {
    const e = this.ent(h.id) as HostEnt;
    e.achata = true;
    // físico: o rack, com friso, LED de status, fileira de LEDs e patch panel
    const rack = this.caixa(W, H, D, TOM.container);
    rack.g.position.y = H / 2; e.fis.add(rack.g);
    rack.mesh.userData.node = h.id; e.body = rack.mesh; e.outline = rack.mat;
    for (let k = 1; k < 9; k++) {
      if (k === 5) continue; // o patch panel fica aqui
      const s = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.014, 0.01), new THREE.MeshBasicMaterial({ color: 0x2a4166 }));
      s.position.set(0, k * 0.27, D / 2 + 0.006); e.fis.add(s);
    }
    const painel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.34, 0.02), new THREE.MeshLambertMaterial({ color: 0x0c1424 }));
    painel.position.set(0, H * 0.56 - 0.02, D / 2 + 0.012); e.fis.add(painel);
    e.status = new THREE.MeshBasicMaterial({ color: TOM.live });
    const st = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), e.status);
    st.position.set(W / 2 - 0.18, H - 0.18, D / 2 + 0.012); e.fis.add(st);
    e.leds = new THREE.Group(); e.fis.add(e.leds);
    // rede: o card do host, com a placa de rede embaixo (de onde sai o fio)
    const card = this.caixa(CARD, 0.9, 0.16, TOM.container, 0x182540, 2.4);
    card.mesh.userData.node = h.id; e.card = card.mesh; e.red.add(card.g);
    const nic = this.caixa(0.5, 0.16, 0.18, TOM.conduit, 0x111b2f); nic.g.position.y = -0.42; e.red.add(nic.g);
    e.chips = new THREE.Group(); e.red.add(e.chips);
    e.procsKey = '';
    e.label = this.label('node', '');
    e.labelY = [H + 0.55, 0.02];
    e.g.add(e.label.obj);
    return e;
  }

  private montarPorta(p: Porta): Ent {
    const e = this.ent(p.id);
    e.g.userData.node = p.host;
    // físico: o RJ45 no patch panel, com o LED de link
    const jack = this.caixa(0.22, 0.16, 0.05, TOM.processor, 0x05080e, 1.6);
    e.fis.add(jack.g);
    const led = new THREE.Mesh(new THREE.CircleGeometry(0.025, 8), new THREE.MeshBasicMaterial({ color: TOM.live }));
    led.position.set(0.07, 0.11, 0.03); e.fis.add(led);
    // rede: o soquete em L4, preso ao card por uma haste
    const anel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 10, 36), new THREE.MeshBasicMaterial({ color: p.port === 22 ? TOM.container : TOM.processor }));
    e.red.add(anel);
    const miolo = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), new THREE.MeshBasicMaterial({ color: 0x0b2e2a }));
    miolo.position.z = -0.005; e.red.add(miolo);
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, NIVEL.l4 - NIVEL.l3 - 0.62, 8), new THREE.MeshBasicMaterial({ color: TOM.processor }));
    haste.position.y = -(NIVEL.l4 - NIVEL.l3 - 0.62) / 2 - 0.22; e.red.add(haste);
    e.label = this.label('port', '');
    e.labelY = [0.24, 0.42];
    e.g.add(e.label.obj);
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

  setNodes(nodes: NodeState[], gateway = '') {
    const g = cenaDe(nodes, gateway);
    const antes = this.grafo;
    this.grafo = g;
    const vivos = new Set(g.hosts.map((h) => h.id));
    for (const [id, e] of this.hosts) if (!vivos.has(id)) { this.remover(e); this.hosts.delete(id); }
    const portasVivas = new Set(g.hosts.flatMap((h) => h.portas.map((p) => p.id)));
    for (const [id, e] of this.portas) if (!portasVivas.has(id)) { this.remover(e); this.portas.delete(id); }
    const fiosVivos = new Set(g.fios.map((f) => f.id));
    for (const [id, f] of this.fios) if (!fiosVivos.has(id)) { this.scene.remove(f.line); f.geo.dispose(); this.fios.delete(id); }

    for (const h of g.hosts) {
      let e = this.hosts.get(h.id);
      if (!e) { e = this.montarHost(h); this.hosts.set(h.id, e); }
      this.sincHost(e, h);
      for (const p of h.portas) {
        let pe = this.portas.get(p.id);
        if (!pe) { pe = this.montarPorta(p); this.portas.set(p.id, pe); }
        pe.label!.el.innerHTML = `<span class="so-fis">:${p.port}</span><span class="so-rede">${icone('porta')}:${p.port}${p.proc ? ` <em>${icone('processo')}${p.proc}</em>` : ''}</span>`;
      }
    }
    for (const f of g.fios) if (!this.fios.has(f.id)) this.fios.set(f.id, this.montarFio(f.id));
    this.bridge.label!.el.innerHTML = `${icone('bridge')}<b>br0</b><span class="so-fis"> · switch virtual sj-net</span><span class="so-rede"> · ${g.bridge.rede} · bridge (L2)</span>`;
    this.gateway.label!.el.innerHTML = `${icone('gateway')}<span class="so-fis">navegador · sua máquina</span><span class="so-rede"><b>sua máquina</b><br/><small>gateway ${g.gateway.ip}</small></span>`;
    this.sincLuzes();

    // mudou a forma do mundo (máquina ou porta nova)? reorganiza, animando
    const forma = (x: Grafo) => x.hosts.map((h) => h.id + ':' + h.portas.map((p) => p.port).join('.')).join(',');
    if (forma(antes) !== forma(g) || this.primeira) {
      this.irPara(layoutDe(g, this.lente), this.primeira && g.hosts.length > 0);
      if (g.hosts.length) this.primeira = false;
    }
    this.dirty = true;
  }

  private sincHost(e: HostEnt, h: Host) {
    const frac = h.memMaxMB ? Math.min(1, h.memMB / h.memMaxMB) : 0;
    const nomes = h.procs.map((p) => p.name).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
    e.label!.el.innerHTML =
      `<div class="nm">${icone('host')}${h.id}</div>` +
      `<div class="so-fis ip">${h.ip}</div><div class="so-fis pr">${nomes}</div>` +
      `<div class="so-fis mem">RAM ${h.memMB} / ${h.memMaxMB} MB</div><div class="so-fis membar${frac > 0.8 ? ' hot' : ''}"><i style="width:${Math.max(2, frac * 100)}%"></i></div>` +
      `<div class="so-rede nic">eth0 · <b>${h.ip}</b>/24</div>`;
    e.label!.el.classList.toggle('sel', h.id === this.selected);
    e.status.color.setHex(h.up ? TOM.live : TOM.high);
    const key = h.procs.map((p) => p.pid).join(',');
    if (key === e.procsKey) return;
    e.procsKey = key;
    // um processo é um LED no rack e um chip no card: a mesma coisa nas duas lentes
    for (const grp of [e.leds, e.chips]) { grp.children.forEach((c) => (c as THREE.Mesh).geometry?.dispose()); grp.clear(); }
    h.procs.slice(0, 12).forEach((p, i) => {
      const cor = p.name === 'bash' ? TOM.container : TOM.processor;
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), new THREE.MeshBasicMaterial({ color: cor }));
      led.position.set(-W / 2 + 0.25 + (i % 5) * 0.24, H - 0.3 - Math.floor(i / 5) * 0.2, D / 2 + 0.012);
      e.leds.add(led);
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.04), new THREE.MeshBasicMaterial({ color: cor }));
      chip.position.set(-CARD / 2 + 0.3 + i * 0.2, -0.29, 0.1);
      e.chips.add(chip);
    });
  }

  /** Uma luz por fio no switch, como as luzes de link de verdade. */
  private sincLuzes() {
    const n = this.grafo.fios.length;
    if (this.bridge.luzes.children.length === n) return;
    this.bridge.luzes.clear();
    for (let i = 0; i < n; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: TOM.live }));
      l.position.set(-0.9 + i * (1.8 / Math.max(1, n - 1)), 0.04, 0.49);
      this.bridge.luzes.add(l);
    }
  }

  private remover(e: Ent) {
    this.scene.remove(e.g);
    e.label?.el.remove();
    e.g.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
  }

  // ---------- lentes ----------

  setLente(l: Lente) {
    if (l === this.lente) return;
    this.lente = l;
    this.irPara(layoutDe(this.grafo, l), false, true);
  }

  /** Leva todas as peças, fios, forma e câmera até o layout novo. */
  private irPara(alvo: Layout, instantaneo: boolean, moverCamera = instantaneo) {
    const ents: Ent[] = [...this.hosts.values(), ...this.portas.values(), this.bridge, this.gateway];
    const de = new Map(ents.map((e) => [e.id, [e.g.position.x, e.g.position.y, e.g.position.z] as V3]));
    const novos = new Set(ents.filter((e) => this.layout.pos[e.id] === undefined && !instantaneo).map((e) => e.id));
    const fiosDe = new Map([...this.fios.values()].map((f) => [f.id, f.pts.length ? f.pts : alvo.rotas[f.id]]));
    const m0 = this.morph, m1 = alvo.lente === 'rede' ? 1 : 0;
    const camDe = this.camera.position.clone(), alvoDe = this.controls.target.clone();
    const camPara = new THREE.Vector3(...alvo.camera.pos), alvoPara = new THREE.Vector3(...alvo.camera.alvo);
    const barDe = this.bridge.bus.scale.x, barPara = Math.max(1, alvo.barramento);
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
      this.aplicarForma(m0 + (m1 - m0) * k);
      this.bridge.bus.scale.x = barDe + (barPara - barDe) * k;
      (this.bridge.bus.parent!.children[1] as THREE.Object3D).scale.x = this.bridge.bus.scale.x;
      if (moverCamera) { this.camera.position.lerpVectors(camDe, camPara, k); this.controls.target.lerpVectors(alvoDe, alvoPara, k); }
    };
    this.tween = null;
    if (instantaneo) { passo(1); this.camera.position.copy(camPara); this.controls.target.copy(alvoPara); this.dirty = true; return; }
    this.tween = { t0: performance.now(), dur: DUR, step: passo };
  }

  /** m: 0 é a forma física, 1 a forma de rede. No meio, as duas se trocam. */
  private aplicarForma(m: number) {
    this.morph = m;
    const ents: Ent[] = [...this.hosts.values(), ...this.portas.values(), this.bridge, this.gateway];
    for (const e of ents) {
      const f = Math.max(EPS, 1 - m), r = Math.max(EPS, m);
      e.fis.visible = m < 1 - EPS; e.red.visible = m > EPS;
      if (e.achata) e.fis.scale.set(1, f, 1); else e.fis.scale.setScalar(f);
      e.red.scale.setScalar(r);
      if (e.label && e.labelY) e.label.obj.position.y = e.labelY[0] + (e.labelY[1] - e.labelY[0]) * m;
    }
    (this.grid.material as THREE.Material).opacity = 0.55 * (1 - m);
    this.chao.opacity = 1 - m; // na Rede não há chão: é um diagrama de camadas
    this.guias.mats.forEach((mt) => (mt.opacity = 0.7 * m));
    this.guias.els.forEach((el) => (el.style.opacity = String(m)));
    this.guias.g.visible = m > EPS;
    const cls = m < 0.5 ? 'lente-fisico' : 'lente-rede';
    if (!this.labels.domElement.classList.contains(cls)) this.labels.domElement.className = `labels3d ${cls}`;
    this.dirty = true;
  }

  // ---------- tráfego ----------

  // Uma conexão de verdade: a ficha sai da origem, passa pela bridge e chega
  // na porta; se foi recusada, bate e volta vermelha.
  onEvent(e: Ev) {
    if (e.kind !== 'conn' || !e.node) return;
    const de = e.from === 'navegador' ? GATEWAY : e.from ?? '';
    const pts = caminho(this.layout, de, e.node, e.ok ? portaId(e.node, e.port ?? 0) : undefined);
    if (pts.length < 2) return;
    const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1] + 0.06, p[2])), false, 'centripetal');
    const cor = e.ok ? TOM.live : TOM.high;
    const ficha = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshBasicMaterial({ color: cor, transparent: true }));
    const rastro = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.25 }));
    this.scene.add(ficha, rastro);
    const acesos = [this.fios.get(fioDe(de)), this.fios.get(fioDe(e.node))].filter(Boolean) as Fio[];
    acesos.forEach((f) => { f.mat.color.setHex(cor); f.mat.linewidth = 4; });
    const alvo = this.hosts.get(e.node);
    this.animar(1000, (k) => { const t = ease(k); ficha.position.copy(curva.getPointAt(t)); rastro.position.copy(curva.getPointAt(Math.max(0, t - 0.035))); }, () => {
      this.animar(e.ok ? 700 : 520, (k) => {
        const p = curva.getPointAt(1 - ease(k)); ficha.position.copy(p); rastro.position.copy(p);
        (ficha.material as THREE.MeshBasicMaterial).opacity = 1 - k;
        (rastro.material as THREE.MeshBasicMaterial).opacity = 0.25 * (1 - k);
        if (!e.ok && alvo) alvo.g.position.x = (this.layout.pos[alvo.id]?.[0] ?? 0) + Math.sin(k * 40) * 0.06 * (1 - k);
      }, () => {
        this.scene.remove(ficha, rastro); ficha.geometry.dispose(); rastro.geometry.dispose();
        acesos.forEach((f) => { f.mat.color.setHex(TOM.conduit); f.mat.linewidth = 3; });
      });
    });
  }

  setSelected(node: string | null) {
    this.selected = node;
    for (const e of this.hosts.values()) {
      e.outline!.color.setHex(e.id === node ? TOM.live : e.id === this.hover ? 0x9cc3ff : TOM.container);
      e.label!.el.classList.toggle('sel', e.id === node);
    }
    this.dirty = true;
  }

  // ---------- laço ----------

  private animar(dur: number, step: (k: number) => void, done?: () => void) {
    this.anims.push({ t0: performance.now(), dur, step, done });
  }

  private loop = () => {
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
    this.dirty = false;
    this.composer.render();
    this.labels.render(this.scene, this.camera);
  };

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.labels.setSize(w, h);
    this.lineMats.forEach((m) => m.resolution.set(w, h));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private pick(ev: PointerEvent | MouseEvent): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const alvos = [...this.hosts.values()].map((x) => (this.morph < 0.5 ? x.body : x.card));
    const hit = this.ray.intersectObjects(alvos)[0];
    return (hit?.object.userData.node as string) ?? null;
  }
  private onMove = (ev: PointerEvent) => {
    const h = this.pick(ev);
    if (h !== this.hover) { this.hover = h; this.renderer.domElement.style.cursor = h ? 'pointer' : 'grab'; this.setSelected(this.selected); }
  };
  private onClick = (ev: MouseEvent) => { const h = this.pick(ev); if (h) this.onSelect(h); };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
  }
}
