// Last Arc procedural VFX engine.
//
// Everything here is drawn at runtime with PIXI (the renderer Foundry already
// ships), so the system needs no video files or third-party animation module.
// A Stage owns one PIXI container placed in world coordinates on the canvas;
// recipes (spell-recipes.mjs, weapon-recipes.mjs) compose the primitives below
// into one short animation per spell or weapon style.

const TAU = Math.PI * 2;
export const rand = (min, max) => min + Math.random() * (max - min);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = t => Math.max(0, Math.min(1, t));
export const easeOut = t => 1 - (1 - t) ** 3;
export const easeIn = t => t ** 3;
export const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const along = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
export const polar = (origin, angle, length) => ({ x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length });

export function color(hex) {
  const value = typeof hex === "number" ? hex : parseInt(String(hex).replace("#", ""), 16);
  return value;
}

export function mixColor(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
}

// Gradient lookup: stops is an array of colours spread evenly over 0..1.
function gradient(stops, t) {
  if (!Array.isArray(stops)) return stops;
  if (stops.length === 1) return stops[0];
  const scaled = clamp01(t) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  return mixColor(stops[index], stops[index + 1], scaled - index);
}

function curve(values, t) {
  if (!Array.isArray(values)) return values;
  if (values.length === 1) return values[0];
  const scaled = clamp01(t) * (values.length - 1);
  const index = Math.min(values.length - 2, Math.floor(scaled));
  return lerp(values[index], values[index + 1], scaled - index);
}

// ---------------------------------------------------------------------------
// Textures, drawn once on a 2D canvas.

const TEXTURES = {};
function canvasTexture(size, draw) {
  const element = document.createElement("canvas");
  element.width = element.height = size;
  const context = element.getContext("2d");
  draw(context, size);
  return PIXI.Texture.from(element);
}

function radial(context, size, stops) {
  const g = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, value] of stops) g.addColorStop(offset, value);
  context.fillStyle = g;
  context.fillRect(0, 0, size, size);
}

function glyphTexture(text, size = 64, font = "bold 48px serif") {
  return canvasTexture(size, (context, s) => {
    context.font = font;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#fff";
    context.shadowColor = "rgba(255,255,255,0.8)";
    context.shadowBlur = 6;
    context.fillText(text, s / 2, s / 2 + 2);
  });
}

function weaponTexture(draw, w = 160, h = 40) {
  const element = document.createElement("canvas");
  element.width = w;
  element.height = h;
  const context = element.getContext("2d");
  context.shadowColor = "rgba(0,0,0,0.6)";
  context.shadowBlur = 3;
  draw(context, w, h);
  return PIXI.Texture.from(element);
}

export function texture(name) {
  if (TEXTURES[name]) return TEXTURES[name];
  const make = {
    dot: () => canvasTexture(64, (c, s) => radial(c, s, [[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,0.9)"], [0.7, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]])),
    hard: () => canvasTexture(32, (c, s) => radial(c, s, [[0, "rgba(255,255,255,1)"], [0.7, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]])),
    glow: () => canvasTexture(128, (c, s) => radial(c, s, [[0, "rgba(255,255,255,1)"], [0.2, "rgba(255,255,255,0.85)"], [0.5, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]])),
    smoke: () => canvasTexture(128, (c, s) => {
      for (let i = 0; i < 14; i++) {
        const x = s / 2 + rand(-s / 5, s / 5), y = s / 2 + rand(-s / 5, s / 5), r = rand(s / 6, s / 3);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(255,255,255,0.22)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, s, s);
      }
    }),
    spark: () => canvasTexture(64, (c, s) => {
      const g = c.createLinearGradient(0, 0, s, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.7, "rgba(255,255,255,0.9)");
      g.addColorStop(1, "rgba(255,255,255,1)");
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(s / 2, s / 2, s / 2, s / 14, 0, 0, TAU);
      c.fill();
    }),
    star: () => canvasTexture(64, (c, s) => {
      radial(c, s, [[0, "rgba(255,255,255,0.9)"], [0.15, "rgba(255,255,255,0.4)"], [0.4, "rgba(255,255,255,0)"]]);
      c.fillStyle = "#fff";
      c.beginPath();
      const m = s / 2;
      c.moveTo(m, 0); c.quadraticCurveTo(m, m, s, m); c.quadraticCurveTo(m, m, m, s); c.quadraticCurveTo(m, m, 0, m); c.quadraticCurveTo(m, m, m, 0);
      c.fill();
    }),
    shard: () => canvasTexture(64, (c, s) => {
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(s * 0.05, s / 2); c.lineTo(s * 0.55, s * 0.3); c.lineTo(s * 0.95, s / 2); c.lineTo(s * 0.55, s * 0.7);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.55)";
      c.beginPath(); c.moveTo(s * 0.05, s / 2); c.lineTo(s * 0.55, s * 0.3); c.lineTo(s * 0.55, s / 2); c.closePath(); c.fill();
    }),
    rock: () => canvasTexture(64, (c, s) => {
      c.fillStyle = "#fff";
      c.beginPath();
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, r = s * rand(0.3, 0.46);
        const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(0,0,0,0.35)";
      c.beginPath(); c.arc(s * 0.58, s * 0.6, s * 0.2, 0, TAU); c.fill();
    }),
    leaf: () => canvasTexture(64, (c, s) => {
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(s * 0.1, s / 2);
      c.quadraticCurveTo(s / 2, s * 0.1, s * 0.9, s / 2);
      c.quadraticCurveTo(s / 2, s * 0.9, s * 0.1, s / 2);
      c.fill();
      c.strokeStyle = "rgba(0,0,0,0.3)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(s * 0.15, s / 2); c.lineTo(s * 0.85, s / 2); c.stroke();
    }),
    feather: () => canvasTexture(64, (c, s) => {
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(s * 0.05, s / 2);
      c.quadraticCurveTo(s * 0.5, s * 0.22, s * 0.95, s * 0.45);
      c.quadraticCurveTo(s * 0.5, s * 0.72, s * 0.05, s / 2);
      c.fill();
    }),
    ring: () => canvasTexture(128, (c, s) => {
      c.strokeStyle = "#fff"; c.lineWidth = s / 14;
      c.shadowColor = "#fff"; c.shadowBlur = s / 10;
      c.beginPath(); c.arc(s / 2, s / 2, s * 0.38, 0, TAU); c.stroke();
    }),
    drop: () => canvasTexture(64, (c, s) => {
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(s * 0.95, s / 2);
      c.quadraticCurveTo(s * 0.4, s * 0.15, s * 0.2, s / 2);
      c.quadraticCurveTo(s * 0.4, s * 0.85, s * 0.95, s / 2);
      c.fill();
    }),
    flake: () => canvasTexture(64, (c, s) => {
      c.strokeStyle = "#fff"; c.lineWidth = 4; c.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        c.beginPath();
        c.moveTo(s / 2 + Math.cos(a) * s * 0.42, s / 2 + Math.sin(a) * s * 0.42);
        c.lineTo(s / 2 - Math.cos(a) * s * 0.42, s / 2 - Math.sin(a) * s * 0.42);
        c.stroke();
      }
    }),
    square: () => canvasTexture(16, (c, s) => { c.fillStyle = "#fff"; c.fillRect(2, 2, s - 4, s - 4); }),
    heart: () => glyphTexture("♥", 64, "bold 54px sans-serif"),
    note: () => glyphTexture("♪", 64, "bold 50px serif"),
    question: () => glyphTexture("?", 64, "bold 52px serif"),
    zzz: () => glyphTexture("z", 64, "italic bold 50px serif"),
    skull: () => glyphTexture("☠", 64, "bold 52px sans-serif"),
    cross: () => canvasTexture(64, (c, s) => {
      c.fillStyle = "#fff";
      c.shadowColor = "#fff"; c.shadowBlur = 8;
      c.fillRect(s * 0.4, s * 0.12, s * 0.2, s * 0.76);
      c.fillRect(s * 0.12, s * 0.4, s * 0.76, s * 0.2);
    }),
    bubble: () => canvasTexture(64, (c, s) => {
      c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 4;
      c.beginPath(); c.arc(s / 2, s / 2, s * 0.38, 0, TAU); c.stroke();
      c.fillStyle = "rgba(255,255,255,0.8)";
      c.beginPath(); c.arc(s * 0.38, s * 0.38, s * 0.08, 0, TAU); c.fill();
    }),
    eye: () => glyphTexture("◉", 64, "bold 48px sans-serif"),
    // Weapon silhouettes, drawn pointing right with the grip on the left.
    sword: () => weaponTexture((c, w, h) => {
      c.fillStyle = "#6b4a2a"; c.fillRect(2, h / 2 - 4, 26, 8);
      c.fillStyle = "#d8b25a"; c.fillRect(26, h / 2 - 14, 7, 28);
      const g = c.createLinearGradient(0, h / 2 - 6, 0, h / 2 + 6);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, "#cfd8e4"); g.addColorStop(1, "#8a98aa");
      c.fillStyle = g;
      c.beginPath(); c.moveTo(33, h / 2 - 6); c.lineTo(w - 18, h / 2 - 6); c.lineTo(w - 2, h / 2); c.lineTo(w - 18, h / 2 + 6); c.lineTo(33, h / 2 + 6); c.closePath(); c.fill();
    }),
    axeHead: () => weaponTexture((c, w, h) => {
      c.fillStyle = "#6b4a2a"; c.fillRect(2, h / 2 - 4, w - 30, 8);
      c.fillStyle = "#c8d0dc";
      c.beginPath(); c.moveTo(w - 44, h / 2 - 4); c.quadraticCurveTo(w - 30, 2, w - 6, 2); c.quadraticCurveTo(w - 14, h / 2, w - 6, h - 2); c.quadraticCurveTo(w - 30, h - 2, w - 44, h / 2 + 4); c.closePath(); c.fill();
    }),
    spear: () => weaponTexture((c, w, h) => {
      c.fillStyle = "#7a5530"; c.fillRect(2, h / 2 - 3, w - 34, 6);
      c.fillStyle = "#dfe6ee";
      c.beginPath(); c.moveTo(w - 36, h / 2 - 8); c.lineTo(w - 2, h / 2); c.lineTo(w - 36, h / 2 + 8); c.closePath(); c.fill();
    }),
    hammer: () => weaponTexture((c, w, h) => {
      c.fillStyle = "#6b4a2a"; c.fillRect(2, h / 2 - 4, w - 30, 8);
      c.fillStyle = "#9aa4b0"; c.fillRect(w - 34, 3, 28, h - 6);
      c.fillStyle = "#c8d0dc"; c.fillRect(w - 34, 3, 28, 6);
    }),
    dagger: () => weaponTexture((c, w, h) => {
      c.fillStyle = "#3a2a1a"; c.fillRect(w * 0.35, h / 2 - 3, 16, 6);
      c.fillStyle = "#d8b25a"; c.fillRect(w * 0.35 + 15, h / 2 - 9, 5, 18);
      c.fillStyle = "#e6eef8";
      c.beginPath(); c.moveTo(w * 0.35 + 20, h / 2 - 5); c.lineTo(w - 4, h / 2); c.lineTo(w * 0.35 + 20, h / 2 + 5); c.closePath(); c.fill();
    }),
    exclaim: () => glyphTexture("!", 64, "bold 54px serif"),
    hourglass: () => glyphTexture("⧗", 64, "bold 50px sans-serif"),
    chain: () => glyphTexture("⛓", 64, "bold 46px sans-serif")
  }[name];
  TEXTURES[name] = make ? make() : texture("dot");
  return TEXTURES[name];
}

// ---------------------------------------------------------------------------
// Effects. Each effect has update(dt seconds) returning false when finished.

const ADD = () => PIXI.BLEND_MODES.ADD;
const NORMAL = () => PIXI.BLEND_MODES.NORMAL;

class Particle {
  constructor(sprite) { this.sprite = sprite; }
}

class Emitter {
  // A particle fountain. Options are documented on Stage#emit.
  constructor(stage, options) {
    this.stage = stage;
    this.o = options;
    this.age = 0;
    this.carry = 0;
    this.particles = [];
    this.container = new PIXI.Container();
    stage.layer(options.layer).addChild(this.container);
    this.alive = true;
    if (options.burst) for (let i = 0; i < options.burst; i++) this.spawn(i / options.burst);
  }

  position(t) {
    const o = this.o;
    if (typeof o.at === "function") return o.at(t, this);
    return o.at;
  }

  spawn(fraction = Math.random(), between = null) {
    if (this.stage.particleCount >= this.stage.maxParticles) return;
    const o = this.o;
    const scale = this.stage.scale;
    const current = this.position(clamp01(this.age / (o.duration || 1)));
    if (!current) return;
    // Spread a frame's worth of spawns along the path the emitter moved, so
    // trails behind fast projectiles stay continuous instead of clumping.
    const origin = between ? { x: lerp(between.x, current.x, fraction), y: lerp(between.y, current.y, fraction) } : current;
    let x = origin.x, y = origin.y;
    if (o.spawnRadius) {
      const a = rand(0, TAU);
      const r = (o.spawnRing ? 1 : Math.sqrt(Math.random())) * o.spawnRadius * scale;
      x += Math.cos(a) * r;
      y += Math.sin(a) * r * (o.flatten ?? 1);
    }
    if (o.spawnLine) {
      const t = Math.random();
      x = lerp(o.spawnLine[0].x, o.spawnLine[1].x, t);
      y = lerp(o.spawnLine[0].y, o.spawnLine[1].y, t);
    }
    if (o.spawnCone) {
      const { origin: c, direction, angle, length } = o.spawnCone;
      const a = direction + rand(-angle / 2, angle / 2);
      const r = Math.sqrt(Math.random()) * length;
      x = c.x + Math.cos(a) * r;
      y = c.y + Math.sin(a) * r;
    }
    const baseAngle = typeof o.angle === "function" ? o.angle(x, y, origin) : (o.angle ?? 0);
    let angle = baseAngle + rand(-(o.spread ?? TAU) / 2, (o.spread ?? TAU) / 2);
    if (o.radialFrom) angle = Math.atan2(y - o.radialFrom.y, x - o.radialFrom.x) + rand(-(o.spread ?? 0) / 2, (o.spread ?? 0) / 2);
    if (o.radialTo) angle = Math.atan2(o.radialTo.y - y, o.radialTo.x - x) + rand(-(o.spread ?? 0) / 2, (o.spread ?? 0) / 2);
    const speed = rand(...(Array.isArray(o.speed) ? o.speed : [o.speed ?? 0, o.speed ?? 0])) * scale;
    const sprite = new PIXI.Sprite(texture(Array.isArray(o.texture) ? pick(o.texture) : o.texture ?? "dot"));
    sprite.anchor.set(0.5);
    sprite.blendMode = o.blend === "normal" ? NORMAL() : ADD();
    sprite.position.set(x, y);
    const p = new Particle(sprite);
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.life = rand(...(Array.isArray(o.life) ? o.life : [o.life ?? 0.6, o.life ?? 0.6]));
    p.age = 0;
    p.size = rand(...(Array.isArray(o.size) ? o.size : [o.size ?? 16, o.size ?? 16])) * scale * this.stage.particleScale;
    p.spin = rand(...(Array.isArray(o.spin) ? o.spin : [o.spin ?? 0, o.spin ?? 0]));
    sprite.rotation = o.alignToVelocity ? angle : o.rotation === "random" ? rand(0, TAU) : (o.rotation ?? 0);
    p.palette = o.paletteChoices ? pick(o.paletteChoices) : o.color;
    p.orbit = o.orbit ? { center: origin, radius: Math.hypot(x - origin.x, y - origin.y), angle: Math.atan2(y - origin.y, x - origin.x), speed: rand(...o.orbit.speed), rise: (o.orbit.rise ?? 0) * scale } : null;
    p.stretch = o.stretch ?? 1;
    this.container.addChild(sprite);
    this.particles.push(p);
    this.stage.particleCount++;
    this.applyStyle(p, 0);
  }

  applyStyle(p, t) {
    const o = this.o;
    const sprite = p.sprite;
    const scale = curve(o.scale ?? [1, 0.2], t);
    const tex = sprite.texture;
    const base = p.size / Math.max(tex.width, 1);
    sprite.scale.set(base * scale * p.stretch, base * scale);
    sprite.alpha = curve(o.alpha ?? [1, 0], t) * (o.opacity ?? 1);
    sprite.tint = gradient(p.palette ?? 0xffffff, t);
  }

  update(dt) {
    const o = this.o;
    this.age += dt;
    if (o.rate && this.age <= (o.duration ?? 0)) {
      this.carry += o.rate * dt * this.stage.density;
      const count = Math.floor(this.carry);
      const previous = this.lastOrigin;
      for (let i = 0; i < count; i++) this.spawn((i + 1) / count, previous);
      this.carry -= count;
    }
    const now = this.position(clamp01(this.age / (o.duration || 1)));
    if (now) this.lastOrigin = { x: now.x, y: now.y };
    const gravity = (o.gravity ?? 0) * this.stage.scale;
    const drag = o.drag ?? 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.sprite.destroy();
        this.particles.splice(i, 1);
        this.stage.particleCount--;
        continue;
      }
      if (p.orbit) {
        p.orbit.angle += p.orbit.speed * dt;
        p.orbit.radius = Math.max(0, p.orbit.radius + (o.orbit.pull ?? 0) * this.stage.scale * dt);
        p.sprite.x = p.orbit.center.x + Math.cos(p.orbit.angle) * p.orbit.radius;
        p.sprite.y = p.orbit.center.y + Math.sin(p.orbit.angle) * p.orbit.radius * (o.flatten ?? 1) + p.orbit.rise * p.age;
        if (o.alignToVelocity) p.sprite.rotation = p.orbit.angle + Math.PI / 2 * Math.sign(p.orbit.speed);
      } else {
        p.vy += gravity * dt;
        if (drag) { const k = Math.max(0, 1 - drag * dt); p.vx *= k; p.vy *= k; }
        if (o.turbulence) { p.vx += rand(-1, 1) * o.turbulence * this.stage.scale * dt; p.vy += rand(-1, 1) * o.turbulence * this.stage.scale * dt; }
        p.sprite.x += p.vx * dt;
        p.sprite.y += p.vy * dt;
        if (o.alignToVelocity) p.sprite.rotation = Math.atan2(p.vy, p.vx);
      }
      if (p.spin) p.sprite.rotation += p.spin * dt;
      this.applyStyle(p, t);
    }
    return this.age <= (o.duration ?? 0) || this.particles.length > 0;
  }

  destroy() {
    for (const p of this.particles) p.sprite.destroy();
    this.stage.particleCount -= this.particles.length;
    this.particles = [];
    this.container.destroy({ children: true });
  }
}

class Tween {
  // A display object animated over time by a callback.
  constructor(stage, display, duration, onUpdate, layer) {
    this.stage = stage;
    this.display = display;
    this.duration = duration;
    this.onUpdate = onUpdate;
    this.age = 0;
    if (display) stage.layer(layer).addChild(display);
    onUpdate(0, display, 0);
  }

  update(dt) {
    this.age += dt;
    const t = clamp01(this.age / this.duration);
    this.onUpdate(t, this.display, dt);
    return this.age < this.duration;
  }

  destroy() { this.display?.destroy({ children: true }); }
}

// ---------------------------------------------------------------------------

export class Stage {
  // parent: a PIXI container in world coordinates. gridSize: pixels per square.
  constructor(parent, { gridSize = 100, density = 1, maxParticles = 1400, ticker = PIXI.Ticker.shared, onShake = null, particleScale = 1.3 } = {}) {
    this.particleScale = particleScale;
    this.parent = parent;
    this.gridSize = gridSize;
    this.scale = gridSize / 100;
    this.density = density;
    this.maxParticles = maxParticles;
    this.particleCount = 0;
    this.effects = new Set();
    this.root = new PIXI.Container();
    this.root.eventMode = "none";
    this.ground = new PIXI.Container();
    this.top = new PIXI.Container();
    this.root.addChild(this.ground, this.top);
    parent.addChild(this.root);
    this.onShake = onShake;
    this.ticker = ticker;
    this.tick = () => this.update(Math.min(0.05, this.ticker.deltaMS / 1000));
    this.manual = !ticker;
    if (ticker) ticker.add(this.tick);
  }

  layer(name) { return name === "ground" ? this.ground : this.top; }

  add(effect) {
    this.effects.add(effect);
    return new Promise(resolve => { effect.resolve = resolve; });
  }

  update(dt) {
    for (const effect of [...this.effects]) {
      let alive = false;
      try { alive = effect.update(dt); } catch (error) { console.error("Last Arc VFX |", error); }
      if (!alive) {
        this.effects.delete(effect);
        effect.destroy();
        effect.resolve?.();
      }
    }
  }

  clear() {
    for (const effect of this.effects) { effect.destroy(); effect.resolve?.(); }
    this.effects.clear();
  }

  destroy() {
    this.clear();
    if (this.ticker) this.ticker.remove(this.tick);
    this.root.destroy({ children: true });
  }

  px(squares) { return squares * this.gridSize; }

  wait(seconds) {
    return this.add({ age: 0, update(dt) { this.age += dt; return this.age < seconds; }, destroy() {} });
  }

  // Particles. Options:
  //  at {x,y} or fn(t) => point; duration (s) for continuous rate (per second)
  //  burst count; spawnRadius (px at 100px grid), spawnRing, spawnLine [a,b], spawnCone
  //  angle, spread (radians), radialFrom / radialTo point, speed [min,max] (px/s at 100px grid)
  //  life [min,max] s, size [min,max] px, scale curve, alpha curve, color gradient / paletteChoices
  //  gravity, drag, turbulence, spin, texture, blend "add"|"normal", alignToVelocity, stretch, orbit
  emit(options) { return this.add(new Emitter(this, options)); }

  tween(display, duration, onUpdate, layer) { return this.add(new Tween(this, display, duration, onUpdate, layer)); }

  // A soft glow sprite that swells and fades.
  flash({ at, radius = 60, color: tint = 0xffffff, duration = 0.35, alpha = 1, layer, grow = [0.6, 1.2], blend = "add", texture: tex = "glow" }) {
    const sprite = new PIXI.Sprite(texture(tex));
    sprite.anchor.set(0.5);
    sprite.position.set(at.x, at.y);
    sprite.tint = tint;
    sprite.blendMode = blend === "normal" ? NORMAL() : ADD();
    const size = radius * 2 * this.scale;
    return this.tween(sprite, duration, t => {
      const s = (size / sprite.texture.width) * curve(grow, easeOut(t));
      sprite.scale.set(s);
      sprite.alpha = alpha * (t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8);
    }, layer);
  }

  // An expanding ring (shockwave).
  ring({ at, from = 10, to = 100, width = 8, color: tint = 0xffffff, duration = 0.5, alpha = 1, layer = "ground", flatten = 1, ease = easeOut, fill = 0 }) {
    const g = new PIXI.Graphics();
    g.position.set(at.x, at.y);
    g.blendMode = ADD();
    const s = this.scale;
    return this.tween(g, duration, t => {
      const e = ease(t);
      const r = lerp(from, to, e) * s;
      g.clear();
      if (fill) g.beginFill(tint, fill * (1 - t)).drawEllipse(0, 0, r, r * flatten).endFill();
      g.lineStyle({ width: Math.max(0.5, width * s * (1 - t * 0.7)), color: tint, alpha: alpha * (1 - t) });
      g.drawEllipse(0, 0, r, r * flatten);
    }, layer);
  }

  // A magic circle: concentric rings, rotating runic ticks and a polygon.
  sigil({ at, radius = 60, color: tint = 0xffffff, duration = 1, sides = 6, spin = 1, layer = "ground", alpha = 0.9, flatten = 1 }) {
    const c = new PIXI.Container();
    c.position.set(at.x, at.y);
    c.scale.y = flatten;
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    c.addChild(g);
    const r = radius * this.scale;
    const draw = () => {
      g.clear();
      g.lineStyle({ width: 2 * this.scale, color: tint, alpha: 1 });
      g.drawCircle(0, 0, r);
      g.lineStyle({ width: 1.2 * this.scale, color: tint, alpha: 0.8 });
      g.drawCircle(0, 0, r * 0.82);
      g.drawCircle(0, 0, r * 0.42);
      const points = [];
      for (let i = 0; i < sides; i++) points.push(polar({ x: 0, y: 0 }, (i / sides) * TAU - Math.PI / 2, r * 0.82));
      for (let i = 0; i < sides; i++) {
        const a = points[i], b = points[(i + 2) % sides];
        g.moveTo(a.x, a.y).lineTo(b.x, b.y);
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        const p0 = polar({ x: 0, y: 0 }, a, r * 0.86), p1 = polar({ x: 0, y: 0 }, a, r * (i % 3 ? 0.93 : 0.98));
        g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y);
      }
    };
    draw();
    return this.tween(c, duration, (t, display, dt) => {
      g.rotation += spin * dt;
      const appear = easeOut(clamp01(t / 0.2));
      g.scale.set(lerp(0.4, 1, appear));
      display.alpha = alpha * (t < 0.2 ? appear : 1 - easeIn(clamp01((t - 0.65) / 0.35)));
    }, layer);
  }

  // A jagged lightning bolt between two points, flickering.
  bolt({ from, to, color: tint = 0xbfe8ff, core = 0xffffff, width = 5, duration = 0.4, segments = 0, jitter = 0.09, branches = 2, layer }) {
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    const length = dist(from, to);
    const count = segments || Math.max(6, Math.round(length / (24 * this.scale)));
    const s = this.scale;
    let timer = 0;
    const build = () => {
      const angle = angleTo(from, to);
      const normal = angle + Math.PI / 2;
      const path = [from];
      for (let i = 1; i < count; i++) {
        const base = along(from, to, i / count);
        const off = rand(-1, 1) * length * jitter * Math.sin((i / count) * Math.PI);
        path.push(polar(base, normal, off));
      }
      path.push(to);
      const forks = [];
      for (let b = 0; b < branches; b++) {
        const start = path[Math.floor(rand(1, path.length - 1))];
        const forkAngle = angle + rand(-1.1, 1.1);
        const forkPath = [start];
        let point = start;
        for (let i = 0; i < 4; i++) { point = polar(point, forkAngle + rand(-0.5, 0.5), length * rand(0.05, 0.1)); forkPath.push(point); }
        forks.push(forkPath);
      }
      return { path, forks };
    };
    let shape = build();
    const stroke = (path, w, c, a) => {
      g.lineStyle({ width: w, color: c, alpha: a, join: "round", cap: "round" });
      g.moveTo(path[0].x, path[0].y);
      for (const p of path.slice(1)) g.lineTo(p.x, p.y);
    };
    return this.tween(g, duration, (t, display, dt) => {
      timer += dt;
      if (timer > 0.05) { timer = 0; shape = build(); }
      const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      const flicker = rand(0.6, 1);
      g.clear();
      stroke(shape.path, width * 4 * s, tint, 0.18 * fade * flicker);
      stroke(shape.path, width * 1.6 * s, tint, 0.7 * fade * flicker);
      stroke(shape.path, width * 0.6 * s, core, fade);
      for (const fork of shape.forks) stroke(fork, width * 0.5 * s, tint, 0.6 * fade * flicker);
    }, layer);
  }

  // A straight beam with a bright core.
  beam({ from, to, color: tint = 0xffffff, width = 14, duration = 0.6, layer, grow = 0.15 }) {
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    const s = this.scale;
    return this.tween(g, duration, t => {
      const reach = easeOut(clamp01(t / grow));
      const end = along(from, to, reach);
      const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      const pulse = 0.85 + Math.sin(t * 40) * 0.15;
      g.clear();
      g.lineStyle({ width: width * 2.6 * s * pulse, color: tint, alpha: 0.18 * fade, cap: "round" }).moveTo(from.x, from.y).lineTo(end.x, end.y);
      g.lineStyle({ width: width * s * pulse, color: tint, alpha: 0.65 * fade, cap: "round" }).moveTo(from.x, from.y).lineTo(end.x, end.y);
      g.lineStyle({ width: width * 0.35 * s, color: 0xffffff, alpha: fade, cap: "round" }).moveTo(from.x, from.y).lineTo(end.x, end.y);
    }, layer);
  }

  // A crescent sweep (sword arc). angle is the facing; sweep in radians.
  slash({ at, radius = 70, angle = 0, sweep = 2.2, width = 18, color: tint = 0xffffff, core = 0xffffff, duration = 0.3, reverse = false, layer, flatten = 1, tilt = 0 }) {
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    g.position.set(at.x, at.y);
    g.rotation = tilt;
    g.scale.y = flatten;
    const s = this.scale;
    const r = radius * s;
    const start = angle - sweep / 2, end = angle + sweep / 2;
    return this.tween(g, duration, t => {
      const head = easeOut(clamp01(t / 0.55));
      const tail = easeIn(clamp01((t - 0.15) / 0.85));
      const a0 = reverse ? lerp(end, start, tail) : lerp(start, end, tail);
      const a1 = reverse ? lerp(end, start, head) : lerp(start, end, head);
      g.clear();
      const steps = 18;
      for (let i = 0; i < steps; i++) {
        const u0 = i / steps, u1 = (i + 1) / steps;
        const thickness = Math.sin(u1 * Math.PI) ** 0.8;
        const p = lerp(a0, a1, u0), q = lerp(a0, a1, u1);
        g.lineStyle({ width: width * s * thickness * 1.8, color: tint, alpha: 0.35 * thickness, cap: "round" });
        g.moveTo(Math.cos(p) * r, Math.sin(p) * r).lineTo(Math.cos(q) * r, Math.sin(q) * r);
        g.lineStyle({ width: width * s * thickness * 0.45, color: core, alpha: 0.95 * thickness, cap: "round" });
        g.moveTo(Math.cos(p) * r, Math.sin(p) * r).lineTo(Math.cos(q) * r, Math.sin(q) * r);
      }
    }, layer);
  }

  // A weapon silhouette swinging around a pivot (grip end), from one angle to
  // another, fading in and out. thrust moves it along its facing instead.
  swing({ at, texture: tex = "sword", length = 110, from = -1, to = 1, duration = 0.4, thrust = 0, layer, tint: colour = 0xffffff }) {
    const sprite = new PIXI.Sprite(texture(tex));
    sprite.anchor.set(0.04, 0.5);
    sprite.tint = colour;
    const k = (length * this.scale) / sprite.texture.width;
    sprite.scale.set(k);
    sprite.position.set(at.x, at.y);
    return this.tween(sprite, duration, t => {
      const e = easeInOut(t);
      sprite.rotation = lerp(from, to, e);
      const push = thrust ? Math.sin(Math.PI * Math.min(1, t * 1.3)) * thrust * this.scale : 0;
      sprite.position.set(at.x + Math.cos(sprite.rotation) * push, at.y + Math.sin(sprite.rotation) * push);
      sprite.alpha = t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1;
    }, layer);
  }

  // A fast straight streak (thrust, arrow trail, speed line).
  streak({ from, to, color: tint = 0xffffff, width = 8, duration = 0.25, layer, trail = 0.6 }) {
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    const s = this.scale;
    return this.tween(g, duration, t => {
      const head = easeOut(clamp01(t / 0.6));
      const tail = clamp01(head - trail + easeIn(clamp01((t - 0.4) / 0.6)) * trail);
      const a = along(from, to, tail), b = along(from, to, head);
      g.clear();
      g.lineStyle({ width: width * s * 2.2, color: tint, alpha: 0.3, cap: "round" }).moveTo(a.x, a.y).lineTo(b.x, b.y);
      g.lineStyle({ width: width * s * 0.6, color: 0xffffff, alpha: 0.95, cap: "round" }).moveTo(a.x, a.y).lineTo(b.x, b.y);
    }, layer);
  }

  // A sprite flying from one point to another, optionally arcing, with a trail.
  async projectile({ from, to, speed = 900, duration = null, texture: tex = "glow", size = 40, color: tint = 0xffffff, arc = 0, spin = 0, trail = null, align = true, layer, stretch = 1 }) {
    const length = dist(from, to);
    const time = duration ?? Math.max(0.18, length / (speed * this.scale));
    const sprite = new PIXI.Sprite(texture(tex));
    sprite.anchor.set(0.5);
    sprite.tint = tint;
    sprite.blendMode = ADD();
    const base = (size * this.scale) / sprite.texture.width;
    sprite.scale.set(base * stretch, base);
    // A wide halo and a white-hot core make the projectile read at any zoom.
    const halo = new PIXI.Sprite(texture("glow"));
    halo.anchor.set(0.5);
    halo.tint = tint;
    halo.blendMode = ADD();
    halo.alpha = 0.55;
    halo.scale.set((size * 2.4 * this.scale) / halo.texture.width);
    const core = new PIXI.Sprite(texture(tex === "glow" ? "dot" : tex));
    core.anchor.set(0.5);
    core.blendMode = ADD();
    core.scale.set(base * stretch * 0.5 * (sprite.texture.width / core.texture.width), base * 0.5 * (sprite.texture.width / core.texture.width));
    const holder = new PIXI.Container();
    holder.addChild(halo, sprite, core);
    let current = { ...from };
    const position = t => {
      const p = along(from, to, t);
      p.y -= Math.sin(t * Math.PI) * arc * this.scale;
      return p;
    };
    let trailEmitter = null;
    if (trail) {
      trailEmitter = this.emit({ ...trail, at: () => current, duration: time, layer });
    }
    await this.tween(holder, time, (t, display) => {
      const p = position(t);
      const next = position(Math.min(1, t + 0.02));
      if (align) { sprite.rotation = core.rotation = Math.atan2(next.y - p.y, next.x - p.x); }
      if (spin) { sprite.rotation = spin * t * time; core.rotation = sprite.rotation; }
      halo.scale.set(((size * 2.4 * this.scale) / halo.texture.width) * (0.9 + Math.sin(t * 30) * 0.1));
      display.position.set(p.x, p.y);
      current = p;
      display.alpha = t > 0.97 ? 0 : 1;
    }, layer);
    return trailEmitter;
  }

  // Floating text or glyph.
  text({ at, text, color: tint = 0xffffff, size = 28, duration = 1, rise = 40, layer, stroke = 0x000000, italic = false }) {
    const label = new PIXI.Text(text, {
      fontFamily: "Signika, 'Palatino Linotype', serif", fontSize: size * this.scale, fontWeight: "bold", fontStyle: italic ? "italic" : "normal",
      fill: tint, stroke, strokeThickness: 4 * this.scale, dropShadow: true, dropShadowColor: tint, dropShadowBlur: 8, dropShadowDistance: 0
    });
    label.anchor.set(0.5);
    return this.tween(label, duration, t => {
      label.position.set(at.x, at.y - rise * this.scale * easeOut(t));
      const pop = t < 0.15 ? lerp(0.4, 1.15, t / 0.15) : t < 0.25 ? lerp(1.15, 1, (t - 0.15) / 0.1) : 1;
      label.scale.set(pop);
      label.alpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    }, layer);
  }

  // Vertical column of light.
  pillar({ at, width = 50, height = 260, color: tint = 0xffffff, duration = 0.9, layer, alpha = 0.9 }) {
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    g.position.set(at.x, at.y);
    const s = this.scale;
    return this.tween(g, duration, t => {
      const open = easeOut(clamp01(t / 0.25));
      const fade = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
      g.clear();
      const w = width * s * open;
      const h = height * s;
      for (let i = 0; i < 6; i++) {
        const k = 1 - i / 6;
        g.beginFill(i === 5 ? 0xffffff : tint, (0.1 + (i === 5 ? 0.6 : 0)) * fade * alpha);
        g.drawRoundedRect(-w * k / 2, -h, w * k, h + w * k * 0.2, w * k / 2);
        g.endFill();
      }
      g.beginFill(tint, 0.35 * fade * alpha).drawEllipse(0, 0, w * 1.1, w * 0.35).endFill();
    }, layer);
  }

  // A translucent dome/bubble (shields).
  dome({ at, radius = 55, color: tint = 0x88ccff, duration = 1.2, layer, hex = true, alpha = 0.9 }) {
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    g.position.set(at.x, at.y);
    const s = this.scale;
    const r = radius * s;
    return this.tween(g, duration, t => {
      const open = easeOut(clamp01(t / 0.3));
      const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      const rr = r * lerp(0.3, 1, open);
      g.clear();
      g.beginFill(tint, 0.12 * fade * alpha).drawCircle(0, 0, rr).endFill();
      g.lineStyle({ width: 3 * s, color: tint, alpha: 0.9 * fade * alpha }).drawCircle(0, 0, rr);
      if (hex) {
        g.lineStyle({ width: 1.2 * s, color: tint, alpha: 0.45 * fade * alpha });
        const step = rr / 2.6;
        for (let gx = -3; gx <= 3; gx++) for (let gy = -3; gy <= 3; gy++) {
          const cx = gx * step * 1.5, cy = gy * step * 1.732 + (gx % 2 ? step * 0.866 : 0);
          if (Math.hypot(cx, cy) > rr - step * 0.6) continue;
          const pts = [];
          for (let i = 0; i < 6; i++) pts.push(cx + Math.cos(i * Math.PI / 3) * step * 0.95, cy + Math.sin(i * Math.PI / 3) * step * 0.95);
          g.drawPolygon(pts);
        }
      }
      g.lineStyle(0);
      g.beginFill(0xffffff, 0.35 * fade * alpha).drawEllipse(-rr * 0.35, -rr * 0.45, rr * 0.25, rr * 0.12).endFill();
    }, layer);
  }

  // A filled cone (flame/frost sheet) growing from origin.
  coneSheet({ origin, direction, length, angle = 0.92, color: tint = 0xff8833, duration = 0.8, layer, alpha = 0.35 }) {
    const g = new PIXI.Graphics();
    g.blendMode = ADD();
    g.position.set(origin.x, origin.y);
    return this.tween(g, duration, t => {
      const reach = easeOut(clamp01(t / 0.35)) * length;
      const fade = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
      g.clear();
      for (let i = 0; i < 3; i++) {
        const k = 1 - i * 0.28;
        g.beginFill(tint, alpha * fade * 0.3);
        g.moveTo(0, 0);
        const steps = 12;
        for (let j = 0; j <= steps; j++) {
          const a = direction - (angle * k) / 2 + (angle * k) * (j / steps);
          g.lineTo(Math.cos(a) * reach * k, Math.sin(a) * reach * k);
        }
        g.closePath().endFill();
      }
    }, layer);
  }

  // Ground cracks radiating out from a point.
  cracks({ at, radius = 120, count = 7, color: tint = 0x3a2a1a, glow = 0xff9944, duration = 1.4, layer = "ground" }) {
    const g = new PIXI.Graphics();
    g.position.set(at.x, at.y);
    const s = this.scale;
    const lines = [];
    for (let i = 0; i < count; i++) {
      let a = (i / count) * TAU + rand(-0.3, 0.3);
      const pts = [{ x: 0, y: 0 }];
      let p = { x: 0, y: 0 };
      const segs = 5;
      for (let j = 0; j < segs; j++) { a += rand(-0.45, 0.45); p = polar(p, a, (radius * s * rand(0.7, 1.1)) / segs); pts.push(p); }
      lines.push(pts);
    }
    return this.tween(g, duration, t => {
      const grow = easeOut(clamp01(t / 0.3));
      const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      g.clear();
      for (const pts of lines) {
        const n = Math.max(2, Math.ceil(pts.length * grow));
        for (const [w, c, a] of [[7, glow, 0.35], [3, tint, 0.95]]) {
          g.lineStyle({ width: w * s, color: c, alpha: a * fade, cap: "round", join: "round" });
          g.moveTo(pts[0].x, pts[0].y);
          for (const p of pts.slice(1, n)) g.lineTo(p.x, p.y);
        }
      }
    }, layer);
  }

  // Curling vines growing out from a point.
  vines({ at, radius = 50, count = 6, color: tint = 0x3f8f3a, duration = 1.4, layer, thorns = true, inward = false }) {
    const g = new PIXI.Graphics();
    g.position.set(at.x, at.y);
    const s = this.scale;
    const paths = [];
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * TAU + rand(-0.2, 0.2);
      const pts = [];
      const curl = rand(0.8, 1.6) * (i % 2 ? 1 : -1);
      for (let j = 0; j <= 16; j++) {
        const u = j / 16;
        const r = inward ? radius * s * (1.3 - u * 0.8) : radius * s * u * 1.1;
        const a = a0 + curl * u * 2;
        pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.75 - u * 10 * s });
      }
      paths.push(pts);
    }
    return this.tween(g, duration, t => {
      const grow = easeOut(clamp01(t / 0.45));
      const fade = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      g.clear();
      for (const pts of paths) {
        const n = Math.max(2, Math.ceil(pts.length * grow));
        for (let j = 1; j < n; j++) {
          const w = (1 - j / pts.length) * 7 * s + 1.5 * s;
          g.lineStyle({ width: w, color: tint, alpha: fade, cap: "round" });
          g.moveTo(pts[j - 1].x, pts[j - 1].y).lineTo(pts[j].x, pts[j].y);
          if (thorns && j % 4 === 2) {
            const nx = pts[j].y - pts[j - 1].y, ny = pts[j - 1].x - pts[j].x;
            const len = Math.hypot(nx, ny) || 1;
            g.lineStyle({ width: 2 * s, color: mixColor(tint, 0xffffff, 0.3), alpha: fade });
            g.moveTo(pts[j].x, pts[j].y).lineTo(pts[j].x + (nx / len) * 7 * s, pts[j].y + (ny / len) * 7 * s);
          }
        }
      }
    }, layer);
  }

  // Shake the view. Local to each client and gentle by default.
  shake(intensity = 6, duration = 0.3) {
    if (!this.onShake) return Promise.resolve();
    const self = this;
    return this.add({
      age: 0,
      update(dt) {
        this.age += dt;
        const k = Math.max(0, 1 - this.age / duration);
        self.onShake(rand(-1, 1) * intensity * k * self.scale, rand(-1, 1) * intensity * k * self.scale);
        return this.age < duration;
      },
      destroy() { self.onShake(0, 0); }
    });
  }
}
