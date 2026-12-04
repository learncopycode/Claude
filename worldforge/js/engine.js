// 3D engine: turns world state into a Three.js scene, runs animations and
// Claude-written behaviours, moves the character, handles clicks & portals.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { space } from './world.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class Engine {
  constructor(canvas, hooks) {
    this.hooks = hooks; // { onOps(ops, source), onTravel(spaceId), onSay(text), onError(msg) }
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
    this.camera.position.set(0, 7, 14);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 80;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 0.7);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.5);
    this.sun.position.set(18, 30, 12);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 120 });
    this.scene.add(this.hemi, this.sun);

    this.ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x7cc576, roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.name = 'ground';
    this.scene.add(this.ground);
    this.stars = this.makeStars();
    this.scene.add(this.stars);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.objects = new Map(); // id -> { obj, json, spec, state, fn, err }
    this.avatar = this.makeAvatar('#ffcf4a');
    this.scene.add(this.avatar.group);
    this.keys = new Set();
    this.walkTarget = null;
    this.camAnim = null;
    this.followAvatar = true;
    this.clock = new THREE.Clock();
    this.time = 0;
    this.portalCooldown = 0;
    this.pointer = new THREE.Vector2();
    this.ray = new THREE.Raycaster();
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.4, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.visible = false;
    this.scene.add(this.marker);

    this.bindInput();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  makeStars() {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(250);
      v.y = Math.abs(v.y) + 10;
      p.set([v.x, v.y, v.z], i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, sizeAttenuation: false }));
  }

  // ---------- character ----------
  makeAvatar(color) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b2a2c, roughness: 0.6 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xf1c9a5, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.7, 6, 16), mat);
    body.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), skin);
    head.position.y = 2.0;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.1), dark);
    visor.position.set(0, 2.03, 0.3);
    const limb = (x, y, len, r, m) => {
      const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), m);
      mesh.position.y = -len / 2 - r; pivot.add(mesh); return pivot;
    };
    const armL = limb(-0.55, 1.55, 0.45, 0.11, mat), armR = limb(0.55, 1.55, 0.45, 0.11, mat);
    const legL = limb(-0.2, 0.75, 0.45, 0.13, dark), legR = limb(0.2, 0.75, 0.45, 0.13, dark);
    group.add(body, head, visor, armL, armR, legL, legR);
    group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    bubble.position.y = 3.1; bubble.visible = false; bubble.renderOrder = 10;
    group.add(bubble);
    return { group, mat, armL, armR, legL, legR, bubble, phase: 0, sayUntil: 0 };
  }

  setAvatarColor(c) { this.avatar.mat.color.set(c); }

  say(text, seconds = 4) {
    const b = this.avatar.bubble;
    const { texture, aspect, lines } = textTexture(text, { bg: 'rgba(255,255,255,0.95)', fg: '#102022', maxWidth: 520, size: 34, pad: 22, radius: 26 });
    b.material.map?.dispose();
    b.material.map = texture; b.material.needsUpdate = true;
    const h = 0.45 + lines * 0.38;
    b.scale.set(h * aspect, h, 1);
    b.position.y = 2.7 + h / 2;
    b.visible = true;
    this.avatar.sayUntil = this.time + seconds;
  }

  // ---------- environment ----------
  applyEnv(env) {
    const sky = new THREE.Color(env.sky || '#9fd6ff');
    this.scene.background = sky;
    this.scene.fog = env.fog ? new THREE.FogExp2(sky, env.fog) : null;
    this.ground.material.color.set(env.ground || '#7cc576');
    const size = env.groundSize || 80;
    this.ground.scale.set(size / 2, size / 2, 1);
    this.ground.visible = env.groundVisible !== false;
    this.sun.intensity = env.sun ?? 1.5;
    this.hemi.intensity = env.ambient ?? 0.7;
    const t = env.time || 'day';
    this.sun.color.set(t === 'sunset' ? '#ffb07a' : t === 'night' ? '#9fb4ff' : '#ffffff');
    this.stars.visible = t === 'night' || t === 'space';
  }

  // ---------- building objects from specs ----------
  build(spec) {
    const color = spec.color || '#d8d8d8';
    const mat = () => {
      const m = new THREE.MeshStandardMaterial({
        color, roughness: spec.roughness ?? 0.55, metalness: spec.metalness ?? 0.05,
        emissive: spec.emissive || '#000000', emissiveIntensity: spec.emissive ? (spec.glow ?? 1) : 0,
      });
      if (spec.opacity !== undefined && spec.opacity < 1) { m.transparent = true; m.opacity = spec.opacity; }
      if (spec.wireframe) m.wireframe = true;
      return m;
    };
    const mesh = (geo, y = 0) => { const m = new THREE.Mesh(geo, mat()); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; };
    const g = new THREE.Group();
    const s = spec.size || 1;
    switch (spec.shape) {
      case 'box': case 'cube': g.add(mesh(new THREE.BoxGeometry(s, s, s), s / 2)); break;
      case 'sphere': case 'ball': g.add(mesh(new THREE.SphereGeometry(s / 2, 32, 20), s / 2)); break;
      case 'cylinder': g.add(mesh(new THREE.CylinderGeometry(s / 2, s / 2, s, 32), s / 2)); break;
      case 'cone': g.add(mesh(new THREE.ConeGeometry(s / 2, s, 32), s / 2)); break;
      case 'torus': case 'ring': g.add(mesh(new THREE.TorusGeometry(s / 2, s / 6, 16, 48), s / 2)); break;
      case 'capsule': g.add(mesh(new THREE.CapsuleGeometry(s / 3, s / 2, 6, 16), s * 0.6)); break;
      case 'octahedron': case 'crystal': g.add(mesh(new THREE.OctahedronGeometry(s / 2), s / 2)); break;
      case 'rock': g.add(mesh(new THREE.DodecahedronGeometry(s / 2, 0), s / 3)); break;
      case 'plane': case 'floor': { const m = mesh(new THREE.PlaneGeometry(s, s), 0.02); m.rotation.x = -Math.PI / 2; g.add(m); break; }
      case 'water': { const m = mesh(new THREE.CircleGeometry(s / 2, 48), 0.03); m.rotation.x = -Math.PI / 2; m.material.transparent = true; m.material.opacity = spec.opacity ?? 0.75; m.material.color.set(spec.color || '#3aa0d8'); m.material.metalness = 0.3; m.material.roughness = 0.15; g.add(m); break; }
      case 'tree': {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.4, 10), new THREE.MeshStandardMaterial({ color: spec.trunk || '#7a5233' }));
        trunk.position.y = 0.7; trunk.castShadow = true;
        const leaves = mesh(new THREE.ConeGeometry(1.1, 2.4, 10), 2.4);
        const top = mesh(new THREE.ConeGeometry(0.8, 1.7, 10), 3.3);
        g.add(trunk, leaves, top); break;
      }
      case 'house': {
        const walls = mesh(new THREE.BoxGeometry(3, 2.2, 3), 1.1);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.5, 4), new THREE.MeshStandardMaterial({ color: spec.roof || '#c2553d' }));
        roof.position.y = 2.95; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 0.06), new THREE.MeshStandardMaterial({ color: '#5b3a24' }));
        door.position.set(0, 0.6, 1.52);
        g.add(walls, roof, door); break;
      }
      case 'portal': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.14, 16, 64), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4 }));
        ring.position.y = 1.5;
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
        disc.position.y = 1.5; disc.userData.swirl = true;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.12, 48), new THREE.MeshStandardMaterial({ color: '#2b3a3d' }));
        pad.position.y = 0.06; pad.receiveShadow = true;
        const light = new THREE.PointLight(color, 6, 8); light.position.y = 1.5;
        g.add(ring, disc, pad, light); break;
      }
      case 'light': {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15 * s, 16, 12), new THREE.MeshBasicMaterial({ color }));
        const l = new THREE.PointLight(color, spec.intensity ?? 12, spec.distance ?? 14);
        bulb.position.y = l.position.y = 0;
        g.add(bulb, l); break;
      }
      case 'text': case 'label': break;
      case 'group': case 'empty': default:
        if (!spec.parts && !['text', 'label'].includes(spec.shape)) g.add(mesh(new THREE.BoxGeometry(s, s, s), s / 2));
    }
    if (Array.isArray(spec.parts)) for (const p of spec.parts) g.add(this.place(this.build(p), p));
    const labelText = spec.shape === 'text' || spec.shape === 'label' ? spec.text : spec.label;
    if (labelText) {
      const big = spec.shape === 'text' || spec.shape === 'label';
      const { texture, aspect, lines } = textTexture(labelText, big
        ? { fg: spec.color || '#ffffff', bg: spec.background || 'rgba(10,22,24,0.55)', size: 44, pad: 22, radius: 18, maxWidth: 900 }
        : { fg: '#ffffff', bg: 'rgba(10,22,24,0.6)', size: 30, pad: 14, radius: 14, maxWidth: 520 });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
      const h = (big ? (spec.textSize || 1) : 0.55) * (0.6 + lines * 0.5);
      sp.scale.set(h * aspect, h, 1);
      sp.position.y = big ? 0 : (spec.shape === 'portal' ? 3.3 : (spec.shape === 'house' ? 4.4 : (spec.shape === 'tree' ? 4.7 : s + 0.8)));
      sp.userData.label = true;
      g.add(sp);
    }
    return g;
  }

  place(obj, spec) {
    if (spec.position) obj.position.copy(V(spec.position));
    if (spec.rotation) obj.rotation.set(...spec.rotation.map(d => d * Math.PI / 180));
    if (spec.scale) obj.scale.copy(V(spec.scale));
    if (spec.visible === false) obj.visible = false;
    return obj;
  }

  // Rebuild only entities whose spec changed.
  sync(world, { animate = true } = {}) {
    const sp = space(world);
    this.applyEnv(sp.env);
    this.setAvatarColor(world.avatar.color);
    const seen = new Set();
    for (const spec of Object.values(sp.entities)) {
      seen.add(spec.id);
      const json = JSON.stringify(spec);
      const cur = this.objects.get(spec.id);
      if (cur && cur.json === json) continue;
      const obj = this.place(this.build(spec), spec);
      obj.userData.id = spec.id;
      const entry = { obj, json, spec, state: cur?.state || {}, base: obj.position.clone(), baseScale: obj.scale.clone(), baseRot: obj.rotation.clone(), fn: null, err: null, near: false, appear: 0 };
      if (spec.script) {
        try { entry.fn = new Function('self', 'dt', 't', 'api', spec.script); }
        catch (e) { entry.err = e.message; this.hooks.onError?.(`Behaviour on "${spec.id}" has a syntax error: ${e.message}`); }
      }
      if (cur) this.root.remove(cur.obj), dispose(cur.obj);
      else if (animate) { entry.appear = 0.001; obj.scale.multiplyScalar(0.001); }
      this.root.add(obj);
      this.objects.set(spec.id, entry);
    }
    for (const [id, e] of this.objects) {
      if (seen.has(id)) continue;
      this.objects.delete(id);
      if (animate) { e.vanish = 1; this.leaving = (this.leaving || []).concat(e); }
      else { this.root.remove(e.obj); dispose(e.obj); }
    }
  }

  // Hard reset (used on travel and when restoring snapshots).
  reset(world) {
    for (const e of this.objects.values()) { this.root.remove(e.obj); dispose(e.obj); }
    for (const e of this.leaving || []) { this.root.remove(e.obj); dispose(e.obj); }
    this.objects.clear(); this.leaving = [];
    this.sync(world, { animate: false });
  }

  // ---------- input ----------
  bindInput() {
    const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    addEventListener('keydown', e => { if (!typing()) { this.keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); } });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    let down = null;
    this.canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    this.canvas.addEventListener('pointerup', e => {
      if (!down || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved < 6 && performance.now() - down.t < 500) this.click(e);
      down = null;
    });
  }

  click(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    const hits = this.ray.intersectObjects([...this.root.children, this.ground], true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.id && o !== this.ground) o = o.parent;
      if (o === this.ground) { this.walkTo(h.point); return; }
      if (o?.userData.id) {
        const entry = this.objects.get(o.userData.id);
        if (!entry) continue;
        this.hooks.onSelect?.(entry.spec);
        if (entry.spec.onClick) this.hooks.onOps(entry.spec.onClick, `click:${entry.spec.id}`);
        else if (entry.spec.shape === 'portal') this.walkTo(o.position);
        return;
      }
    }
  }

  walkTo(p) {
    this.walkTarget = new THREE.Vector3(p.x, 0, p.z);
    this.marker.position.set(p.x, 0.05, p.z);
    this.marker.visible = true;
  }

  placeAvatar(p) {
    this.avatar.group.position.set(p[0], 0, p[2]);
    this.walkTarget = null; this.marker.visible = false;
  }

  moveCamera({ position, target, duration = 1.5, follow = false }) {
    this.followAvatar = follow;
    this.camAnim = {
      from: this.camera.position.clone(), to: position ? V(position) : this.camera.position.clone(),
      tFrom: this.controls.target.clone(), tTo: target ? V(target) : this.controls.target.clone(),
      t: 0, d: Math.max(0.01, duration),
    };
  }

  // ---------- frame loop ----------
  tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;
    const t = this.time;
    this.updateAvatar(dt);
    const api = this.scriptApi();
    for (const e of this.objects.values()) {
      const { obj, spec } = e;
      if (e.appear) { e.appear = Math.min(1, e.appear + dt * 2.5); obj.scale.copy(e.baseScale).multiplyScalar(easeOutBack(e.appear)); if (e.appear >= 1) e.appear = 0; }
      const a = spec.anim;
      if (a && a.type) {
        const sp = a.speed ?? 1;
        if (a.type === 'spin') obj.rotation[a.axis || 'y'] = e.baseRot[a.axis || 'y'] + t * sp;
        else if (a.type === 'bob' || a.type === 'float') obj.position.y = e.base.y + Math.sin(t * sp * 2) * (a.amount ?? 0.4);
        else if (a.type === 'pulse' && !e.appear) obj.scale.copy(e.baseScale).multiplyScalar(1 + Math.sin(t * sp * 3) * (a.amount ?? 0.12));
        else if (a.type === 'orbit') { const r = a.radius ?? 3, c = a.center ? V(a.center) : e.base; obj.position.x = c.x + Math.cos(t * sp) * r; obj.position.z = c.z + Math.sin(t * sp) * r; }
        else if (a.type === 'sway') obj.rotation.z = e.baseRot.z + Math.sin(t * sp * 2) * (a.amount ?? 0.12);
      }
      obj.traverse(o => { if (o.userData.swirl) o.material.opacity = 0.28 + Math.sin(t * 3) * 0.12; });
      if (e.fn && !e.err) {
        try { e.fn(obj, dt, t, { ...api, state: e.state, spec }); }
        catch (err) { e.err = err.message; this.hooks.onError?.(`Behaviour on "${spec.id}" stopped: ${err.message}`); }
      }
      // proximity triggers
      if (spec.onNear || spec.shape === 'portal') {
        const d = obj.position.distanceTo(this.avatar.group.position);
        const r = spec.nearDistance ?? (spec.shape === 'portal' ? 1.4 : 3);
        const isNear = d < r;
        if (isNear && !e.near) {
          if (spec.shape === 'portal' && spec.to && this.portalCooldown <= 0 && !this.playing) { this.portalCooldown = 1.2; this.hooks.onTravel(spec.to); return; }
          if (spec.onNear) this.hooks.onOps(spec.onNear, `near:${spec.id}`);
        }
        e.near = isNear;
      }
    }
    for (const e of this.leaving || []) {
      e.vanish -= dt * 3;
      e.obj.scale.multiplyScalar(Math.max(0.001, 0.8));
      if (e.vanish <= 0) { this.root.remove(e.obj); dispose(e.obj); }
    }
    if (this.leaving) this.leaving = this.leaving.filter(e => e.vanish > 0);
    this.portalCooldown -= dt;
    this.updateCamera(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.hooks.onFrame?.(dt);
  }

  scriptApi() {
    const self = this;
    return {
      THREE,
      avatar: this.avatar.group.position,
      time: this.time,
      get: (id) => self.objects.get(id)?.obj || null,
      say: (text) => self.hooks.onSay(String(text)),
      run: (ops) => self.hooks.onOps(ops, 'script'),
      distanceToAvatar: (obj) => obj.position.distanceTo(self.avatar.group.position),
    };
  }

  updateAvatar(dt) {
    const av = this.avatar, g = av.group;
    const k = this.keys;
    const dir = new THREE.Vector3();
    if (k.has('w') || k.has('arrowup')) dir.z -= 1;
    if (k.has('s') || k.has('arrowdown')) dir.z += 1;
    if (k.has('a') || k.has('arrowleft')) dir.x -= 1;
    if (k.has('d') || k.has('arrowright')) dir.x += 1;
    const speed = k.has('shift') ? 9 : 5;
    if (dir.lengthSq()) {
      // relative to camera heading
      const yaw = Math.atan2(this.camera.position.x - this.controls.target.x, this.camera.position.z - this.controls.target.z);
      dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this.walkTarget = null; this.marker.visible = false;
    } else if (this.walkTarget) {
      dir.subVectors(this.walkTarget, g.position).setY(0);
      if (dir.length() < 0.15) { this.walkTarget = null; this.marker.visible = false; dir.set(0, 0, 0); }
      else dir.normalize();
    }
    const moving = dir.lengthSq() > 0;
    if (moving) {
      const step = dir.clone().multiplyScalar(speed * dt);
      g.position.add(step);
      const limit = (space(this.worldRef || { spaces: {}, current: '' })?.env?.groundSize || 80) / 2 - 1;
      const r = Math.hypot(g.position.x, g.position.z);
      if (r > limit) g.position.multiplyScalar(limit / r);
      const targetYaw = Math.atan2(dir.x, dir.z);
      g.rotation.y += angleDiff(g.rotation.y, targetYaw) * Math.min(1, dt * 12);
      if (this.followAvatar) { this.camera.position.add(step); this.controls.target.add(step); }
    }
    av.phase += dt * (moving ? speed * 2 : 0);
    const swing = moving ? Math.sin(av.phase) * 0.7 : av.armL.rotation.x * 0.85;
    av.armL.rotation.x = swing; av.armR.rotation.x = -swing;
    av.legL.rotation.x = -swing; av.legR.rotation.x = swing;
    g.position.y = moving ? Math.abs(Math.sin(av.phase)) * 0.08 : 0;
    if (av.bubble.visible && this.time > av.sayUntil) av.bubble.visible = false;
    this.marker.rotation.z += dt;
  }

  updateCamera(dt) {
    const c = this.camAnim;
    if (!c) return;
    c.t += dt / c.d;
    const k = easeInOut(Math.min(1, c.t));
    this.camera.position.lerpVectors(c.from, c.to, k);
    this.controls.target.lerpVectors(c.tFrom, c.tTo, k);
    if (c.t >= 1) this.camAnim = null;
  }

  frameAvatar() {
    const p = this.avatar.group.position;
    this.controls.target.set(p.x, 1.4, p.z);
    this.camera.position.set(p.x, 7, p.z + 12);
    this.followAvatar = true;
  }
}

// ---------- helpers ----------
function textTexture(text, { fg = '#fff', bg = 'rgba(0,0,0,.5)', size = 32, pad = 16, radius = 12, maxWidth = 600 } = {}) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const font = `600 ${size}px Sora, system-ui, sans-serif`;
  x.font = font;
  const words = String(text).split(/\s+/);
  const lines = []; let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (x.measureText(test).width > maxWidth && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  const lh = size * 1.25;
  const W = Math.ceil(Math.max(...lines.map(l => x.measureText(l).width)) + pad * 2);
  const H = Math.ceil(lines.length * lh + pad * 2);
  c.width = W; c.height = H;
  x.font = font;
  x.fillStyle = bg;
  x.beginPath(); x.roundRect(0, 0, W, H, radius); x.fill();
  x.fillStyle = fg; x.textBaseline = 'middle'; x.textAlign = 'center';
  lines.forEach((l, i) => x.fillText(l, W / 2, pad + lh * (i + 0.5)));
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: W / H, lines: lines.length };
}

function dispose(o) {
  o.traverse(n => {
    n.geometry?.dispose();
    const m = n.material;
    if (m) for (const mm of [].concat(m)) { mm.map?.dispose(); mm.dispose(); }
  });
}
const easeInOut = (k) => k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
const easeOutBack = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };
const angleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
