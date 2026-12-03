// A cena 3D do datacenter. Tudo é derivado do estado observado pela engine:
// rack = nó, LED = processo, anel na lateral = porta em LISTEN, partícula =
// conexão TCP vista pelo tcpdump. Renderiza sob demanda (só quando algo muda).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Ev, NodeState } from '../world';

const C = { ok: 0x3ef0c0, err: 0xff5c7a, info: 0x6aa8ff, warn: 0xffc65c, body: 0x1a2740, edge: 0x3a5f8f, floor: 0x0b111b };
const W = 1.6, H = 2.6, D = 1.4;

type Rack = {
  name: string; group: THREE.Group; body: THREE.Mesh; edges: THREE.LineSegments; leds: THREE.Group; ports: THREE.Group;
  label: HTMLDivElement; ip: HTMLDivElement; procs: HTMLDivElement; mem: HTMLDivElement; memBar: HTMLDivElement; cable: THREE.CatmullRomCurve3; cableMesh: THREE.Mesh;
  ledMap: Map<number, THREE.Mesh>; portMap: Map<number, THREE.Group>; base: THREE.Vector3; shake: number;
};
type Anim = { t0: number; dur: number; step: (k: number) => void; done?: () => void };

export class DatacenterScene {
  private renderer: THREE.WebGLRenderer;
  private labels: CSS2DRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private racks = new Map<string, Rack>();
  private switchPos = new THREE.Vector3(0, 0.12, 3.2);
  private gw!: { pos: THREE.Vector3; cable: THREE.CatmullRomCurve3; mesh: THREE.Mesh };
  private anims: Anim[] = [];
  private dirty = true;
  private raf = 0;
  private ro: ResizeObserver;
  private ray = new THREE.Raycaster();
  private hover: string | null = null;
  private selected: string | null = null;
  onSelect: (node: string) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x070b12);
    host.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels3d';
    host.appendChild(this.labels.domElement);

    this.scene.fog = new THREE.Fog(0x070b12, 18, 38);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    this.camera.position.set(9, 9.5, 13);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(-1.6, 0.8, 1.4);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 8; this.controls.maxDistance = 28;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.addEventListener('change', () => (this.dirty = true));

    this.scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x0b111b, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(6, 12, 8); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x3ef0c0, 0.5); rim.position.set(-8, 4, -6); this.scene.add(rim);

    this.buildFloor();
    this.buildSwitchAndGateway();
    this.buildLocked();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.5, 0.18));
    this.composer.addPass(new OutputPass());

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.renderer.domElement.addEventListener('pointermove', this.onMove);
    this.renderer.domElement.addEventListener('click', this.onClick);
    this.resize();
    this.loop();
  }

  // ---------- montagem ----------

  private buildFloor() {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ color: C.floor, roughness: 0.9, metalness: 0.1 }));
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(32, 32, 0x1d3150, 0x132036);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    grid.position.y = 0.002;
    this.scene.add(grid);
  }

  private buildSwitchAndGateway() {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 0.9), new THREE.MeshStandardMaterial({ color: 0x14203a, metalness: 0.7, roughness: 0.35 }));
    sw.position.copy(this.switchPos);
    this.scene.add(sw);
    for (let i = 0; i < 8; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: i % 3 ? C.info : C.ok }));
      l.position.set(this.switchPos.x - 0.84 + i * 0.24, this.switchPos.y + 0.03, this.switchPos.z + 0.46);
      this.scene.add(l);
    }
    this.scene.add(this.label('switch', 'br0 · sj-net', this.switchPos.clone().add(new THREE.Vector3(0, -0.55, 0.6))).obj);

    // o navegador do jogo entra na rede pelo gateway (a sua máquina)
    const pos = new THREE.Vector3(5.4, 0, 4.4);
    const g = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), new THREE.MeshStandardMaterial({ color: 0x223354 }));
    stand.position.y = 0.35; g.add(stand);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.1), new THREE.MeshStandardMaterial({ color: 0x0d1626, emissive: 0x16325c, emissiveIntensity: 0.9 }));
    screen.position.y = 1.15; g.add(screen);
    g.position.copy(pos); g.lookAt(this.switchPos.x, 0, this.switchPos.z);
    this.scene.add(g);
    this.scene.add(this.label('gw', 'navegador · sua máquina', pos.clone().add(new THREE.Vector3(0, 2.0, 0))).obj);
    const curve = this.cableCurve(pos.clone().setY(0.05), this.switchPos);
    this.gw = { pos, cable: curve, mesh: this.cableMesh(curve) };
  }

  private buildLocked() {
    const g = new THREE.Group();
    const m = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)), new THREE.LineDashedMaterial({ color: 0x3a5f8f, dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.45 }));
    m.computeLineDistances();
    m.position.y = H / 2; g.add(m);
    g.position.set(-5.2, 0, -3.0);
    this.scene.add(g);
    this.scene.add(this.label('locked', '🔒 control-plane · Ato 3', new THREE.Vector3(-5.2, H + 0.5, -3.0)).obj);
  }

  private label(cls: string, text: string, pos: THREE.Vector3) {
    const el = document.createElement('div');
    el.className = `l3d l3d-${cls}`;
    el.textContent = text;
    const obj = new CSS2DObject(el);
    obj.position.copy(pos);
    return { el, obj };
  }

  private cableCurve(a: THREE.Vector3, b: THREE.Vector3) {
    const mid = a.clone().lerp(b, 0.5); mid.y = 0.05;
    return new THREE.CatmullRomCurve3([a.clone().setY(0.05), mid, b.clone().setY(0.1)]);
  }

  private cableMesh(curve: THREE.CatmullRomCurve3) {
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.045, 8), new THREE.MeshStandardMaterial({ color: 0x1f3352, emissive: 0x0a1a30, roughness: 0.6 }));
    this.scene.add(m);
    return m;
  }

  private makeRack(name: string, i: number, n: number): Rack {
    const x = (i - (n - 1) / 2) * 3.6;
    const base = new THREE.Vector3(x, 0, 0);
    const group = new THREE.Group();
    group.position.copy(base);
    group.userData.node = name;
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshStandardMaterial({ color: C.body, metalness: 0.65, roughness: 0.35 }));
    body.position.y = H / 2; body.userData.node = name;
    group.add(body);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: C.edge, transparent: true, opacity: 0.9 }));
    edges.position.copy(body.position);
    group.add(edges);
    for (let k = 1; k < 9; k++) { // frisos da frente
      const s = new THREE.Mesh(new THREE.BoxGeometry(W - 0.25, 0.012, 0.01), new THREE.MeshBasicMaterial({ color: 0x24395a }));
      s.position.set(0, k * 0.27, D / 2 + 0.006);
      group.add(s);
    }
    const glow = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.3, 48), new THREE.MeshBasicMaterial({ color: C.info, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01;
    group.add(glow);
    const leds = new THREE.Group(); group.add(leds);
    const ports = new THREE.Group(); group.add(ports);
    this.scene.add(group);

    const box = document.createElement('div'); box.className = 'l3d l3d-node';
    const label = document.createElement('div'); label.className = 'nm'; label.textContent = name;
    const ip = document.createElement('div'); ip.className = 'ip';
    const procs = document.createElement('div'); procs.className = 'pr';
    const mem = document.createElement('div'); mem.className = 'mem';
    const memBar = document.createElement('div'); memBar.className = 'membar';
    const memFill = document.createElement('i'); memBar.append(memFill);
    box.append(label, ip, procs, mem, memBar);
    const lo = new CSS2DObject(box); lo.position.set(0, H + 0.55, 0); group.add(lo);

    const cable = this.cableCurve(new THREE.Vector3(x, 0, D / 2), this.switchPos);
    return { name, group, body, edges, leds, ports, label: box, ip, procs, mem, memBar, cable, cableMesh: this.cableMesh(cable), ledMap: new Map(), portMap: new Map(), base, shake: 0 };
  }

  // ---------- estado → cena ----------

  setNodes(nodes: NodeState[]) {
    const names = nodes.map((n) => n.name).join(',');
    if (names !== [...this.racks.keys()].join(',')) {
      for (const r of this.racks.values()) { this.scene.remove(r.group); this.scene.remove(r.cableMesh); r.label.remove(); }
      this.racks.clear();
      nodes.forEach((n, i) => this.racks.set(n.name, this.makeRack(n.name, i, nodes.length)));
    }
    for (const n of nodes) {
      const r = this.racks.get(n.name)!;
      r.ip.textContent = n.ip;
      const frac = n.memMaxMB ? Math.min(1, n.memMB / n.memMaxMB) : 0;
      r.mem.textContent = `RAM ${n.memMB} / ${n.memMaxMB} MB`;
      const fill = r.memBar.firstElementChild as HTMLElement;
      fill.style.width = `${Math.max(2, frac * 100)}%`;
      r.memBar.classList.toggle('hot', frac > 0.8);
      (r.body.material as THREE.MeshStandardMaterial).color.setHex(n.up ? C.body : 0x10151f);
      (r.edges.material as THREE.LineBasicMaterial).color.setHex(n.name === this.selected ? C.ok : n.name === this.hover ? 0x6a9bd8 : C.edge);
      r.label.classList.toggle('sel', n.name === this.selected);
      r.procs.textContent = n.procs.map((p) => p.name).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
      this.syncLeds(r, n);
      this.syncPorts(r, n);
    }
    this.dirty = true;
  }

  private syncLeds(r: Rack, n: NodeState) {
    const live = new Set(n.procs.map((p) => p.pid));
    for (const [pid, m] of r.ledMap) if (!live.has(pid)) { r.leds.remove(m); r.ledMap.delete(pid); }
    n.procs.forEach((p, i) => {
      let m = r.ledMap.get(p.pid);
      if (!m) {
        m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshBasicMaterial({ color: p.name === 'bash' ? C.info : C.ok }));
        m.userData.proc = `${p.name} (pid ${p.pid})`;
        r.leds.add(m); r.ledMap.set(p.pid, m);
        const mm = m;
        mm.scale.setScalar(0.01);
        this.animate(500, (k) => mm.scale.setScalar(0.01 + k * (k < 0.7 ? 1.6 : 1.6 - (k - 0.7) * 2)));
      }
      const col = i % 5, row = Math.floor(i / 5);
      m.position.set(-W / 2 + 0.3 + col * 0.25, H - 0.32 - row * 0.22, D / 2 + 0.04);
    });
  }

  private syncPorts(r: Rack, n: NodeState) {
    const live = new Set(n.listen);
    for (const [port, g] of r.portMap) if (!live.has(port)) { r.ports.remove(g); g.children.forEach((c) => c instanceof CSS2DObject && c.element.remove()); r.portMap.delete(port); }
    n.listen.forEach((port, i) => {
      let g = r.portMap.get(port);
      if (!g) {
        g = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 10, 32), new THREE.MeshBasicMaterial({ color: port === 22 ? C.info : C.ok }));
        ring.rotation.y = Math.PI / 2; g.add(ring);
        const core = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshBasicMaterial({ color: 0x0f3a33 }));
        core.rotation.y = Math.PI / 2; core.position.x = 0.002; g.add(core);
        const el = document.createElement('div'); el.className = 'l3d l3d-port'; el.textContent = `:${port}`;
        const lo = new CSS2DObject(el); lo.position.set(0.55, 0, 0); g.add(lo);
        r.ports.add(g); r.portMap.set(port, g);
        const gg = g;
        this.animate(1600, (k) => { const s = 1 + Math.sin(k * Math.PI * 4) * 0.35 * (1 - k); gg.scale.setScalar(s); });
      }
      g.position.set(W / 2 + 0.02, H * 0.62 - i * 0.42, 0);
    });
  }

  // uma conexão de verdade: a partícula sai da origem, passa pelo switch e
  // chega ao destino; se foi recusada, bate e volta vermelha.
  onEvent(e: Ev) {
    if (e.kind !== 'conn' || !e.node) return;
    const dst = this.racks.get(e.node);
    if (!dst) return;
    const srcCurve = e.from === 'navegador' ? this.gw.cable : this.racks.get(e.from ?? '')?.cable;
    if (!srcCurve) return;
    const portY = dst.portMap.get(e.port ?? 0)?.position.y ?? H * 0.62;
    const pts = [
      ...srcCurve.getPoints(16).map((p) => p.clone().setY(p.y + 0.12)),
      ...dst.cable.getPoints(16).reverse().map((p) => p.clone().setY(p.y + 0.12)),
      dst.base.clone().add(new THREE.Vector3(W / 2 + 0.05, portY, 0)),
    ];
    const path = new THREE.CatmullRomCurve3(pts);
    const color = e.ok ? C.ok : C.err;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshBasicMaterial({ color }));
    const trail = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25 }));
    this.scene.add(dot, trail);
    const lit = [srcCurve === this.gw.cable ? this.gw.mesh : this.racks.get(e.from!)!.cableMesh, dst.cableMesh];
    lit.forEach((m) => (m.material as THREE.MeshStandardMaterial).emissive.setHex(e.ok ? 0x0f5a4a : 0x5a1020));
    const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
    this.animate(900, (k) => { const p = path.getPointAt(ease(k)); dot.position.copy(p); trail.position.copy(path.getPointAt(Math.max(0, ease(k) - 0.04))); }, () => {
      if (!e.ok) dst.shake = 1;
      this.animate(e.ok ? 700 : 500, (k) => {
        const p = path.getPointAt(1 - ease(k)); dot.position.copy(p); trail.position.copy(p);
        (dot.material as THREE.MeshBasicMaterial).opacity = 1 - k; (dot.material as THREE.MeshBasicMaterial).transparent = true;
        (trail.material as THREE.MeshBasicMaterial).opacity = 0.25 * (1 - k);
        if (!e.ok) dst.group.position.x = dst.base.x + Math.sin(k * 40) * 0.06 * (1 - k);
      }, () => {
        this.scene.remove(dot, trail);
        dst.group.position.x = dst.base.x;
        lit.forEach((m) => (m.material as THREE.MeshStandardMaterial).emissive.setHex(0x0a1a30));
      });
    });
  }

  setSelected(node: string | null) {
    this.selected = node;
    for (const r of this.racks.values()) {
      (r.edges.material as THREE.LineBasicMaterial).color.setHex(r.name === node ? C.ok : r.name === this.hover ? 0x6a9bd8 : C.edge);
      r.label.classList.toggle('sel', r.name === node);
    }
    this.dirty = true;
  }

  // ---------- laço ----------

  private animate(dur: number, step: (k: number) => void, done?: () => void) {
    this.anims.push({ t0: performance.now(), dur, step, done });
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const moving = this.controls.update();
    const now = performance.now();
    if (this.anims.length) {
      const current = this.anims;
      this.anims = []; // um done() pode encadear a próxima animação
      for (const a of current) {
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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private pick(ev: PointerEvent | MouseEvent): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const hit = this.ray.intersectObjects([...this.racks.values()].map((x) => x.body))[0];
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
