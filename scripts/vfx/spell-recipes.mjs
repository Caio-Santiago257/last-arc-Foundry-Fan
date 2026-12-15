// One animation per Magick in the Last Arc catalogue.
//
// A recipe receives ctx = { stage, source, targets, area, success } where
// source/targets are { x, y, r } token centres in world pixels (r = token
// radius), and area (cone / circle templates) is { type, x, y, direction,
// distance, angle } in pixels and radians. Sizes passed to stage primitives are
// written for a 100 px grid and scaled by the stage; raw offsets go through u().
import { DARK, SHADOW, FIRE, EMBER, ICE, ELEC, HOLY, NATURE, WATER, EARTH, WIND, ARCANE, POISON, HEAL, PINK, SCHOOL_COLOUR } from "./palettes.mjs";
import { rand, pick, angleTo, dist, along, polar, lerp } from "./engine.mjs";

const TAU = Math.PI * 2;
const all = list => Promise.all(list);

// ---------------------------------------------------------------- helpers

function u(ctx, n) { return n * ctx.stage.scale; }

// Primary point the spell resolves on.
export function aimPoint(ctx) {
  if (ctx.targets.length) return ctx.targets[0];
  if (ctx.area) {
    if (ctx.area.type === "cone") return polar(ctx.area, ctx.area.direction, ctx.area.distance * 0.6);
    return { x: ctx.area.x, y: ctx.area.y, r: ctx.area.distance };
  }
  return { ...polar(ctx.source, 0, u(ctx, 200)), r: u(ctx, 50) };
}

function points(ctx) {
  return ctx.targets.length ? ctx.targets : [aimPoint(ctx)];
}

function areaCircle(ctx, fallbackSquares = 2) {
  if (ctx.area && ctx.area.type !== "cone") return { x: ctx.area.x, y: ctx.area.y, radius: ctx.area.distance };
  const p = aimPoint(ctx);
  return { x: p.x, y: p.y, radius: u(ctx, fallbackSquares * 100) };
}

function cone(ctx) {
  if (ctx.area?.type === "cone") return { origin: { x: ctx.area.x, y: ctx.area.y }, direction: ctx.area.direction, length: ctx.area.distance, angle: ctx.area.angle ?? 0.925 };
  const target = aimPoint(ctx);
  return { origin: { x: ctx.source.x, y: ctx.source.y }, direction: angleTo(ctx.source, target), length: Math.max(u(ctx, 300), dist(ctx.source, target) * 1.1), angle: 0.925 };
}

function rad(ctx, p, fallback = 50) { return (p?.r ?? u(ctx, fallback)) / ctx.stage.scale; }

// Each target in turn, a short beat apart.
async function each(ctx, fn, gap = 0.08) {
  const jobs = [];
  for (const [index, target] of points(ctx).entries()) {
    jobs.push(fn(target, index));
    if (gap) await ctx.stage.wait(gap);
  }
  return all(jobs);
}

// Casting flourish under the caster, coloured by school.
function castCircle(ctx, tint, { sides = 6, duration = 1.1 } = {}) {
  const s = ctx.stage;
  s.sigil({ at: ctx.source, radius: rad(ctx, ctx.source) * 1.25, color: tint, duration, sides, spin: 1.6, flatten: 1 });
  s.emit({ at: ctx.source, duration: 0.45, rate: 70, spawnRadius: rad(ctx, ctx.source), spawnRing: true, angle: -Math.PI / 2, spread: 0.4, speed: [40, 90], life: [0.4, 0.7], size: [6, 12], color: [0xffffff, tint], alpha: [0.9, 0] });
  return s.wait(0.35);
}

function burst(ctx, at, ramp, { count = 40, speed = [120, 320], size = [14, 30], life = [0.3, 0.7], texture = "dot", gravity = 0, drag = 2, blend = texture === "rock" ? "normal" : "add" } = {}) {
  return ctx.stage.emit({ at, burst: count, speed, size: size.map(v => v * 1.3), life, color: ramp, texture, gravity, drag, blend, alpha: [1, 0], scale: [1, 0.3], alignToVelocity: texture === "spark" || texture === "shard", stretch: texture === "spark" ? 2.5 : 1 });
}

function orb(ctx, from, to, { ramp, size = 46, speed = 800, arc = 0, trailRate = 140, trailTexture = "dot", trailSize = [10, 20] }) {
  return ctx.stage.projectile({
    from, to, speed, arc, size, color: ramp[1], texture: "glow",
    trail: { rate: trailRate, life: [0.2, 0.45], size: trailSize, speed: [10, 50], color: ramp, texture: trailTexture, alpha: [0.9, 0], scale: [1, 0.2] }
  });
}

function smokeCloud(ctx, at, { radius = 60, tint = SHADOW, duration = 1.2, count = 18, rise = -10 } = {}) {
  return ctx.stage.emit({ at, burst: count, rate: count, duration: duration * 0.5, spawnRadius: radius, speed: [5, 25], angle: -Math.PI / 2, spread: TAU, gravity: rise, life: [duration * 0.6, duration], size: [radius * 0.9, radius * 1.6], color: tint, texture: "smoke", blend: "normal", alpha: [0, 0.85, 0.8, 0], scale: [0.6, 1.1], spin: [-0.6, 0.6] });
}

function glyphs(ctx, at, texture, { tint = 0xffffff, count = 3, duration = 1.4, radius = 30, rise = -40, size = [22, 32] } = {}) {
  return ctx.stage.emit({ at: { x: at.x, y: at.y - u(ctx, rad(ctx, at) * 0.7) }, rate: count / (duration * 0.5), duration: duration * 0.5, burst: 1, spawnRadius: radius, speed: [0, 10], angle: -Math.PI / 2, spread: 0.6, gravity: rise, life: [duration * 0.6, duration * 0.8], size, color: [tint, tint], texture, blend: "normal", alpha: [0, 1, 1, 0], scale: [0.6, 1.1, 1], spin: [-0.5, 0.5] });
}

function circleAround(ctx, at, texture, { tint, count = 6, radius = 45, duration = 1.4, size = [18, 26], speed = [2.5, 3.5], blend = "normal", flatten = 0.4, lift = 0.75 } = {}) {
  const center = { x: at.x, y: at.y - u(ctx, rad(ctx, at) * lift) };
  return ctx.stage.emit({ at: center, burst: count, spawnRadius: radius, spawnRing: true, orbit: { speed }, flatten, life: [duration, duration], size, color: [tint, tint], texture, blend, alpha: [0, 1, 1, 1, 0], scale: [0.6, 1, 1] });
}

function rain(ctx, circle, { ramp, texture = "drop", count = 40, duration = 1.2, speed = [600, 900], size = [14, 24], angle = Math.PI / 2 + 0.25, height = 300, onLand = null }) {
  const s = ctx.stage;
  const start = { x: circle.x - Math.cos(angle) * u(ctx, height), y: circle.y - Math.sin(angle) * u(ctx, height) };
  return s.emit({ at: start, rate: count / duration, duration, spawnRadius: circle.radius / s.scale, angle, spread: 0.08, speed, life: [height / 900, height / 650], size, color: ramp, texture, alignToVelocity: true, stretch: 2, alpha: [0, 1, 1, 0.4] });
}

function fizzle(ctx, tint) {
  const s = ctx.stage;
  s.emit({ at: { x: ctx.source.x, y: ctx.source.y - u(ctx, 20) }, burst: 14, speed: [20, 70], angle: -Math.PI / 2, spread: 1.4, life: [0.5, 0.9], size: [20, 34], color: [0x888888, 0x333333], texture: "smoke", blend: "normal", alpha: [0.7, 0] });
  s.emit({ at: ctx.source, burst: 10, speed: [40, 120], life: [0.2, 0.4], size: [4, 8], color: [0xffffff, tint] });
  return s.wait(0.8);
}

// Shared shapes used by several spells, each still tuned per spell.
async function fireExplosion(ctx, at, scale = 1) {
  const s = ctx.stage;
  s.flash({ at, radius: 90 * scale, color: 0xffb347, duration: 0.45 });
  s.ring({ at, from: 10, to: 110 * scale, width: 10, color: 0xff8c3a, duration: 0.5 });
  burst(ctx, at, FIRE, { count: Math.round(60 * scale), speed: [80, 380 * scale], size: [18, 40], life: [0.35, 0.9], drag: 3 });
  burst(ctx, at, EMBER, { count: Math.round(30 * scale), speed: [200, 500], size: [4, 8], life: [0.4, 0.9], texture: "spark", gravity: 300 });
  s.emit({ at, burst: Math.round(10 * scale), spawnRadius: 30 * scale, speed: [10, 40], angle: -Math.PI / 2, spread: 1, life: [0.8, 1.4], size: [50, 90], color: [0x553322, 0x221111], texture: "smoke", blend: "normal", alpha: [0, 0.55, 0], gravity: -40 });
  return s.wait(0.6);
}

async function iceShatter(ctx, at, scale = 1) {
  const s = ctx.stage;
  s.flash({ at, radius: 70 * scale, color: 0xaee9ff, duration: 0.35 });
  burst(ctx, at, ICE, { count: Math.round(28 * scale), speed: [150, 420], size: [12, 26], life: [0.3, 0.7], texture: "shard", gravity: 250 });
  s.emit({ at, burst: Math.round(14 * scale), spawnRadius: 30 * scale, speed: [5, 30], life: [0.6, 1.1], size: [40, 70], color: [0xdff6ff, 0x7fc8ff], texture: "smoke", alpha: [0, 0.5, 0] });
  return s.wait(0.45);
}

async function zap(ctx, from, to, { width = 5, duration = 0.45 } = {}) {
  const s = ctx.stage;
  s.bolt({ from, to, width, duration });
  s.flash({ at: to, radius: 55, color: 0xfff27a, duration: 0.3 });
  burst(ctx, to, ELEC, { count: 18, speed: [200, 450], size: [6, 12], life: [0.15, 0.35], texture: "spark" });
  return s.wait(duration * 0.6);
}

async function skyStrike(ctx, at, { width = 7 } = {}) {
  const s = ctx.stage;
  const top = { x: at.x + u(ctx, rand(-40, 40)), y: at.y - u(ctx, 520) };
  s.bolt({ from: top, to: at, width, duration: 0.5, branches: 3, jitter: 0.08 });
  s.flash({ at, radius: 110, color: 0xfff6a0, duration: 0.35 });
  s.ring({ at, from: 5, to: 80, width: 6, color: 0xbfe8ff, duration: 0.4, flatten: 0.5 });
  burst(ctx, at, ELEC, { count: 24, speed: [200, 500], size: [6, 12], life: [0.15, 0.4], texture: "spark" });
  s.shake(5, 0.25);
  return s.wait(0.35);
}

async function waterSplash(ctx, at, scale = 1) {
  const s = ctx.stage;
  s.ring({ at, from: 10, to: 80 * scale, width: 6, color: 0x9fe6ff, duration: 0.5, flatten: 0.55 });
  burst(ctx, at, WATER, { count: Math.round(36 * scale), speed: [120, 360], size: [8, 16], life: [0.4, 0.8], texture: "drop", gravity: 600 });
  s.emit({ at, burst: Math.round(10 * scale), spawnRadius: 25 * scale, speed: [20, 60], life: [0.5, 0.9], size: [40, 60], color: [0xe6f8ff, 0x6fbfff], texture: "smoke", alpha: [0, 0.45, 0] });
  return s.wait(0.5);
}

async function rockImpact(ctx, at, scale = 1) {
  const s = ctx.stage;
  s.ring({ at, from: 10, to: 100 * scale, width: 10, color: 0xd9b98a, duration: 0.5, flatten: 0.55 });
  burst(ctx, at, EARTH, { count: Math.round(22 * scale), speed: [150, 400], size: [10, 22], life: [0.4, 0.8], texture: "rock", gravity: 700 });
  s.emit({ at, burst: Math.round(14 * scale), spawnRadius: 35 * scale, speed: [20, 80], angle: -Math.PI / 2, spread: 2, life: [0.7, 1.3], size: [50, 90], color: [0xc8a77a, 0x7a5a3a], texture: "smoke", blend: "normal", alpha: [0, 0.6, 0] });
  s.shake(7 * scale, 0.3);
  return s.wait(0.5);
}

function windSpiral(ctx, at, { radius = 50, duration = 1.4, rise = -60, count = 40, ramp = WIND } = {}) {
  return ctx.stage.emit({ at, rate: count / duration, duration: duration * 0.8, burst: 6, spawnRadius: radius, spawnRing: true, orbit: { speed: [7, 10], rise, pull: -10 }, flatten: 0.45, life: [0.5, 0.9], size: [14, 26], color: ramp, texture: "spark", alignToVelocity: true, stretch: 2.5, alpha: [0, 0.9, 0], scale: [0.6, 1, 0.5] });
}

function heal(ctx, at, { ramp = HEAL, cross = true, count = 26, duration = 1.1 } = {}) {
  const s = ctx.stage;
  const r = rad(ctx, at);
  s.flash({ at, radius: r * 1.3, color: ramp[2], duration: duration * 0.7, alpha: 0.6 });
  s.emit({ at: { x: at.x, y: at.y + u(ctx, r * 0.4) }, rate: count / duration, duration: duration * 0.7, spawnRadius: r * 0.9, flatten: 0.4, angle: -Math.PI / 2, spread: 0.3, speed: [40, 90], life: [0.6, 1], size: [6, 12], color: ramp, alpha: [0, 1, 0] });
  if (cross) s.emit({ at: { x: at.x, y: at.y }, rate: 6 / duration, duration: duration * 0.6, burst: 1, spawnRadius: r * 0.7, angle: -Math.PI / 2, spread: 0.2, speed: [30, 60], life: [0.7, 1], size: [16, 22], color: [0xffffff, ramp[2]], texture: "cross", alpha: [0, 1, 0], scale: [0.6, 1, 0.8] });
  return s.wait(duration);
}

// ---------------------------------------------------------------- recipes

export const SPELL_RECIPES = {
  // ======================== Black Magick
  async "Aphasia"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      await orb(ctx, ctx.source, t, { ramp: DARK, size: 30, speed: 900 });
      s.ring({ at: { x: t.x, y: t.y - u(ctx, rad(ctx, t) * 0.6) }, from: 60, to: 12, width: 5, color: 0xb070ff, duration: 0.6, ease: x => x, flatten: 0.5, layer: "top" });
      await s.text({ at: { x: t.x, y: t.y - u(ctx, rad(ctx, t) * 0.9) }, text: "· · ·", color: 0xd7b0ff, size: 30, duration: 1.1, rise: 25 });
    });
  },

  async "Black Hole"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black, { sides: 7 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.sigil({ at: c, radius: R, color: 0x7a3cff, duration: 2.2, sides: 7, spin: -1 });
    s.emit({ at: c, rate: 160, duration: 1.4, spawnRadius: R, spawnRing: true, orbit: { speed: [3, 5], pull: -R * 0.8 }, life: [1, 1.3], size: [8, 16], color: DARK, texture: "spark", alignToVelocity: true, stretch: 2.5, alpha: [0, 1, 0.6] });
    s.emit({ at: c, rate: 22, duration: 1.4, spawnRadius: R * 0.8, orbit: { speed: [2, 3], pull: -R * 0.5 }, life: [1, 1.4], size: [60, 100], color: SHADOW, texture: "smoke", blend: "normal", alpha: [0, 0.7, 0] });
    s.flash({ at: c, radius: R * 0.55, color: 0x8a3cff, duration: 1.8, grow: [0.2, 1.1, 0.3], alpha: 0.8 });
    s.flash({ at: c, radius: R * 0.4, color: 0x000000, duration: 1.8, blend: "normal", grow: [0.2, 1, 0.2] });
    await s.wait(1.5);
    s.ring({ at: c, from: 5, to: R * 1.1, width: 14, color: 0xb070ff, duration: 0.5 });
    burst(ctx, c, DARK, { count: 50, speed: [200, 500], size: [8, 16], texture: "spark" });
    s.shake(8, 0.35);
    await s.wait(0.5);
  },

  async "Corrode"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    const t = aimPoint(ctx);
    await orb(ctx, ctx.source, t, { ramp: POISON, size: 30, speed: 700, arc: 40, trailTexture: "drop" });
    s.flash({ at: t, radius: 50, color: 0x9ad04a, duration: 0.4 });
    s.emit({ at: t, rate: 30, duration: 1, spawnRadius: 30, angle: -Math.PI / 2, spread: 0.5, speed: [20, 50], life: [0.6, 1], size: [10, 18], color: [0xd9ff9a, 0x6a8f2a], texture: "bubble", alpha: [0, 1, 0], scale: [0.4, 1, 1.2] });
    await s.emit({ at: t, rate: 30, duration: 1, spawnRadius: 30, angle: Math.PI / 2, spread: 0.2, speed: [10, 30], gravity: 200, life: [0.5, 0.8], size: [8, 12], color: POISON, texture: "drop", alignToVelocity: true });
  },

  async "Darkness"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      await orb(ctx, ctx.source, t, { ramp: DARK, size: 26, speed: 1000 });
      smokeCloud(ctx, t, { radius: rad(ctx, t) * 0.9, duration: 1.8, count: 22 });
      await circleAround(ctx, t, "eye", { tint: 0xc690ff, count: 3, radius: rad(ctx, t) * 0.7, duration: 1.6, speed: [1.5, 2] });
    });
  },

  async "Entomb"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.cracks({ at: t, radius: r * 1.4, color: 0x2a2a2a, glow: 0xa070ff, duration: 1.6 });
      s.emit({ at: t, burst: 16, spawnRadius: r * 1.2, spawnRing: true, radialTo: t, speed: [r * 1.4, r * 1.8], life: [0.55, 0.6], size: [22, 34], color: [0xb8b0a8, 0x6a6460], texture: "rock", blend: "normal", spin: [-3, 3], alpha: [1, 1, 0.8], scale: [1, 1] });
      await s.wait(0.55);
      s.flash({ at: t, radius: r * 1.4, color: 0xcfc8c0, duration: 0.5 });
      rockImpact(ctx, t, 0.7);
      await s.emit({ at: t, burst: 10, spawnRadius: r * 0.5, speed: [0, 10], life: [1, 1.2], size: [r * 0.9, r * 1.2], color: [0x8a8480, 0x5a5450], texture: "rock", blend: "normal", alpha: [1, 1, 0], scale: [1, 1], rotation: "random" });
    });
  },

  async "Expiry"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black, { sides: 5 });
    await each(ctx, async t => {
      s.sigil({ at: t, radius: rad(ctx, t) * 1.2, color: 0x7aff9a, duration: 1.6, sides: 5, spin: -2 });
      s.emit({ at: t, rate: 30, duration: 1, spawnRadius: rad(ctx, t), angle: -Math.PI / 2, spread: 0.3, speed: [30, 70], life: [0.6, 1], size: [8, 14], color: [0xc8ffd0, 0x3a9a5a, 0x0a2a10], alpha: [0, 1, 0] });
      await glyphs(ctx, t, "skull", { tint: 0xc8ffd0, count: 1, duration: 1.6, radius: 0, size: [38, 38] });
    });
  },

  async "Infest"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      const from = ctx.source;
      const swarm = s.emit({ at: tt => along(from, t, Math.min(1, tt * 1.6)), rate: 120, duration: 0.8, spawnRadius: 18, speed: [20, 60], turbulence: 900, life: [0.4, 0.7], size: [4, 7], color: [0x2a0f40, 0x5a1f99], texture: "hard", blend: "normal", alpha: [1, 0] });
      await s.wait(0.6);
      s.emit({ at: t, rate: 80, duration: 1.1, spawnRadius: rad(ctx, t) * 0.9, speed: [10, 40], turbulence: 600, life: [0.5, 0.8], size: [4, 7], color: [0x1c0633, 0x5a1f99], texture: "hard", blend: "normal", alpha: [1, 0] });
      s.flash({ at: t, radius: rad(ctx, t), color: 0x7a2fd0, duration: 0.6, alpha: 0.7 });
      await swarm;
    });
  },

  async "Maim"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      for (let i = 0; i < 3; i++) {
        const off = (i - 1) * 16;
        s.slash({ at: { x: t.x + u(ctx, off), y: t.y }, radius: r * 1.4, angle: 0.4, sweep: 0.8, width: 10, color: 0xb03aff, core: 0xffd6ff, duration: 0.28, tilt: -0.9 });
        await s.wait(0.07);
      }
      s.flash({ at: t, radius: r * 1.4, color: 0x9a1f6a, duration: 0.4 });
      burst(ctx, t, [0xffc4ff, 0xc23aff, 0x5a0f40], { count: 30, speed: [150, 380], size: [6, 12], texture: "spark" });
      s.shake(5, 0.2);
      await s.wait(0.45);
    });
  },

  async "Miasma"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    const t = aimPoint(ctx);
    await orb(ctx, ctx.source, t, { ramp: POISON, size: 34, speed: 700, trailTexture: "smoke", trailSize: [20, 30] });
    const c = areaCircle(ctx, 1.5);
    const R = c.radius / s.scale;
    s.ring({ at: c, from: 10, to: R, width: 6, color: 0x9ad04a, duration: 0.7, flatten: 0.6 });
    await s.emit({ at: c, burst: 14, rate: 26, duration: 1, spawnRadius: R * 0.8, speed: [10, 40], turbulence: 50, life: [1, 1.6], size: [R * 0.6, R * 1.0], color: [0x9ab84a, 0x4a3a6a, 0x2a1f30], texture: "smoke", blend: "normal", alpha: [0, 0.65, 0], spin: [-0.4, 0.4] });
  },

  async "Mire"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.flash({ at: t, radius: r * 1.3, color: 0x3a4a10, duration: 1.4, blend: "normal", alpha: 0.6, grow: [1, 1.1] });
      s.emit({ at: { x: t.x, y: t.y + u(ctx, r * 0.4) }, rate: 26, duration: 1.1, spawnRadius: r, flatten: 0.4, angle: -Math.PI / 2, spread: 0.3, speed: [20, 50], life: [0.6, 1.1], size: [10, 20], color: [0xc8d87a, 0x6a7a2a], texture: "bubble", alpha: [0, 1, 0], scale: [0.4, 1, 1.3] });
      await s.emit({ at: t, rate: 14, duration: 1, spawnRadius: r * 0.8, speed: [5, 20], gravity: -30, life: [0.9, 1.3], size: [40, 60], color: [0x7a8a3a, 0x3a3a1a], texture: "smoke", blend: "normal", alpha: [0, 0.5, 0] });
    });
  },

  async "Sap"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      s.flash({ at: t, radius: rad(ctx, t) * 1.2, color: 0xff3a5a, duration: 1.2, alpha: 0.5 });
      await s.emit({ at: t, rate: 110, duration: 1, spawnRadius: rad(ctx, t) * 0.6, radialTo: ctx.source, spread: 0.5, speed: [dist(t, ctx.source) / s.scale * 0.9, dist(t, ctx.source) / s.scale * 1.2], life: [0.8, 0.9], size: [6, 12], color: [0xff8aa0, 0xd0204a, 0x6a0a2a], alpha: [0.2, 1, 1, 0], turbulence: 150 });
      s.flash({ at: ctx.source, radius: rad(ctx, ctx.source), color: 0xff3a5a, duration: 0.4 });
    });
  },

  async "Torpor"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      await orb(ctx, ctx.source, t, { ramp: DARK, size: 28, speed: 800 });
      const r = rad(ctx, t);
      s.ring({ at: t, from: r * 1.4, to: r * 0.5, width: 4, color: 0x8a5cff, duration: 1.2, flatten: 0.45, ease: x => x });
      circleAround(ctx, t, "chain", { tint: 0xc0a0ff, count: 4, radius: r * 0.9, duration: 1.5, speed: [0.8, 1.2], lift: 0.2 });
      await s.emit({ at: t, rate: 30, duration: 1.2, spawnRadius: r, angle: Math.PI / 2, spread: 0.2, speed: [10, 25], life: [0.8, 1.2], size: [8, 12], color: DARK, alpha: [0, 0.9, 0] });
    });
  },

  async "Void"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.black);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.flash({ at: t, radius: r * 1.6, color: 0x05000a, duration: 1, blend: "normal", grow: [1.4, 0.5], alpha: 0.85 });
      s.ring({ at: t, from: r * 2, to: r * 0.2, width: 8, color: 0x9a5cff, duration: 0.8, ease: x => x * x });
      s.emit({ at: t, burst: 40, spawnRadius: r * 1.8, spawnRing: true, radialTo: t, speed: [r * 1.8, r * 2.2], life: [0.75, 0.8], size: [6, 10], color: DARK, texture: "spark", alignToVelocity: true, stretch: 2.5 });
      await s.wait(0.8);
      burst(ctx, t, DARK, { count: 36, speed: [150, 400], size: [10, 20] });
      s.shake(6, 0.3);
      await s.wait(0.4);
    });
  },

  // ======================== Blue Magick
  async "Charm"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      await orb(ctx, ctx.source, t, { ramp: PINK, size: 30, speed: 600, arc: 50, trailTexture: "heart", trailSize: [10, 14], trailRate: 40 });
      s.flash({ at: t, radius: rad(ctx, t) * 1.3, color: 0xff6fb8, duration: 0.6, alpha: 0.7 });
      circleAround(ctx, t, "heart", { tint: 0xff7ac0, count: 5, radius: rad(ctx, t) * 0.8, duration: 1.6 });
      await glyphs(ctx, t, "heart", { tint: 0xff9ad0, count: 4, duration: 1.4 });
    });
  },

  async "Fear"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      for (let i = 0; i < 3; i++) {
        s.ring({ at: t, from: r * 1.6, to: r * 0.6, width: 5, color: 0xc02a5a, duration: 0.45, ease: x => x });
        await s.wait(0.15);
      }
      s.emit({ at: t, burst: 3, spawnRadius: r * 0.9, speed: [0, 5], life: [1, 1.1], size: [26, 30], color: [0xff5a7a, 0xff5a7a], texture: "eye", blend: "normal", alpha: [0, 1, 0] });
      await s.text({ at: { x: t.x, y: t.y - u(ctx, r) }, text: "!!", color: 0xff6a8a, size: 34, duration: 1, rise: 20 });
    });
  },

  async "Gravity"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      for (let i = 0; i < 3; i++) {
        s.ring({ at: { x: t.x, y: t.y - u(ctx, r * 1.2) + u(ctx, i * 10) }, from: r * 1.3, to: r * 0.9, width: 5, color: 0x8a6aff, duration: 0.6, flatten: 0.35 });
      }
      s.emit({ at: { x: t.x, y: t.y - u(ctx, r * 1.6) }, rate: 80, duration: 0.8, spawnRadius: r, flatten: 0.3, angle: Math.PI / 2, spread: 0.05, speed: [300, 400], life: [0.3, 0.4], size: [8, 14], color: ARCANE, texture: "spark", alignToVelocity: true, stretch: 3 });
      await s.wait(0.6);
      s.ring({ at: t, from: r * 0.6, to: r * 1.8, width: 8, color: 0x6a5aff, duration: 0.5, flatten: 0.5 });
      s.shake(6, 0.3);
      await s.wait(0.5);
    });
  },

  async "Haste"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.sigil({ at: t, radius: r * 1.1, color: 0x7ad8ff, duration: 1.2, sides: 12, spin: 8 });
      s.emit({ at: t, rate: 60, duration: 0.9, spawnRadius: r * 1.2, angle: Math.PI, spread: 0.05, speed: [500, 700], life: [0.15, 0.25], size: [20, 40], color: [0xffffff, 0x7ad8ff], texture: "spark", alignToVelocity: true, stretch: 3 });
      await s.text({ at: { x: t.x, y: t.y - u(ctx, r) }, text: "»»", color: 0x9ae8ff, size: 32, duration: 1, rise: 30 });
    });
  },

  async "Inertia"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      await orb(ctx, ctx.source, t, { ramp: ARCANE, size: 28, speed: 450 });
      const r = rad(ctx, t);
      s.sigil({ at: t, radius: r * 1.1, color: 0x8a8acf, duration: 1.8, sides: 12, spin: 0.4 });
      glyphs(ctx, t, "hourglass", { tint: 0xc8c8ff, count: 1, duration: 1.6, radius: 0, size: [32, 32], rise: -10 });
      await s.emit({ at: t, rate: 20, duration: 1.2, spawnRadius: r, angle: Math.PI / 2, spread: 0.2, speed: [8, 18], life: [1, 1.4], size: [10, 16], color: [0xd0d0ff, 0x6a6a9a], alpha: [0, 0.8, 0] });
    });
  },

  async "Invisibility"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.ring({ at: t, from: r * 0.4, to: r * 1.5, width: 4, color: 0xc8e8ff, duration: 0.9 });
      await s.emit({ at: t, rate: 90, duration: 0.9, spawnRadius: r * 0.8, angle: -Math.PI / 2, spread: 0.4, speed: [30, 80], life: [0.6, 1], size: [6, 14], color: [0xffffff, 0xaad8ff, 0x6a8aff], texture: "star", alpha: [1, 0], scale: [1, 0.2], spin: [-3, 3] });
    });
  },

  async "Levitation"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      const feet = { x: t.x, y: t.y + u(ctx, r * 0.6) };
      s.ring({ at: feet, from: r * 0.4, to: r * 1.2, width: 5, color: 0xaad8ff, duration: 0.8, flatten: 0.3 });
      s.ring({ at: feet, from: r * 0.3, to: r * 1, width: 3, color: 0xffffff, duration: 1, flatten: 0.3 });
      await s.emit({ at: feet, rate: 60, duration: 1, spawnRadius: r * 0.9, flatten: 0.3, angle: -Math.PI / 2, spread: 0.1, speed: [80, 140], life: [0.5, 0.8], size: [8, 16], color: WIND, texture: "feather", alpha: [0, 1, 0], spin: [-2, 2] });
    });
  },

  async "Metamorphosis"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.emit({ at: t, burst: 30, spawnRadius: r * 1.1, spawnRing: true, orbit: { speed: [5, 7], pull: -r * 0.6 }, flatten: 0.6, life: [1, 1.2], size: [10, 16], paletteChoices: [[0xffffff, 0xff7ac0], [0xffffff, 0x7ad8ff], [0xffffff, 0xffe07a], [0xffffff, 0x9aff8a]], texture: "star", alpha: [0, 1, 0.6] });
      await s.wait(0.9);
      s.flash({ at: t, radius: r * 1.5, color: 0xffffff, duration: 0.4 });
      await smokeCloud(ctx, t, { radius: r * 0.7, tint: [0xffffff, 0xd8c8ff], duration: 0.8, count: 12 });
    });
  },

  async "Muddle"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      await orb(ctx, ctx.source, t, { ramp: ARCANE, size: 26, speed: 700, arc: 60 });
      circleAround(ctx, t, "question", { tint: 0xc8b8ff, count: 3, radius: rad(ctx, t) * 0.7, duration: 1.8, speed: [3, 3.5] });
      await circleAround(ctx, t, "star", { tint: 0xffe07a, count: 4, radius: rad(ctx, t) * 0.55, duration: 1.8, speed: [-4, -3], blend: "add", size: [12, 16] });
    });
  },

  async "Phase"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      for (let i = 0; i < 3; i++) { s.ring({ at: t, from: r * 0.3, to: r * 1.6, width: 3, color: 0xb0c8ff, duration: 0.9 }); await s.wait(0.18); }
      await s.emit({ at: t, rate: 40, duration: 0.8, spawnRadius: r * 0.9, speed: [5, 20], turbulence: 80, life: [0.6, 1], size: [30, 50], color: [0xd8e4ff, 0x6a7aff], texture: "smoke", alpha: [0, 0.4, 0] });
    });
  },

  async "Polymorph"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      await orb(ctx, ctx.source, t, { ramp: PINK, size: 34, speed: 600, arc: 60, trailTexture: "star", trailRate: 60 });
      const r = rad(ctx, t);
      s.flash({ at: t, radius: r * 1.6, color: 0xffb8ff, duration: 0.4 });
      smokeCloud(ctx, t, { radius: r * 0.8, tint: [0xffe0ff, 0xc8a0e0], duration: 1, count: 16 });
      await burst(ctx, t, [0xffffff, 0xffe07a, 0xff7ac0], { count: 24, speed: [100, 260], texture: "star", size: [10, 18], life: [0.5, 0.9] });
    });
  },

  async "Repose"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue);
    await each(ctx, async t => {
      s.emit({ at: { x: ctx.source.x, y: ctx.source.y }, rate: 40, duration: 0.6, radialTo: t, spread: 0.3, speed: [dist(ctx.source, t) / s.scale * 1.2, dist(ctx.source, t) / s.scale * 1.5], life: [0.7, 0.8], size: [6, 10], color: [0xffffff, 0xc8b8ff], alpha: [0, 1, 0], turbulence: 120 });
      await s.wait(0.6);
      s.flash({ at: t, radius: rad(ctx, t) * 1.3, color: 0x8a7aff, duration: 1, alpha: 0.4 });
      await glyphs(ctx, t, "zzz", { tint: 0xd8d0ff, count: 4, duration: 1.8, radius: 10, size: [18, 30] });
    });
  },

  async "Teleport"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.blue, { sides: 8 });
    const subject = ctx.targets[0] ?? ctx.source;
    const r = rad(ctx, subject);
    s.pillar({ at: { x: subject.x, y: subject.y + u(ctx, r * 0.5) }, width: r * 1.6, height: 300, color: 0x7aa8ff, duration: 0.9 });
    s.emit({ at: subject, rate: 120, duration: 0.6, spawnRadius: r, angle: -Math.PI / 2, spread: 0.1, speed: [200, 400], life: [0.3, 0.6], size: [6, 12], color: ARCANE, texture: "spark", alignToVelocity: true, stretch: 3 });
    await s.wait(0.6);
    const destination = ctx.destination;
    if (destination) {
      s.pillar({ at: { x: destination.x, y: destination.y + u(ctx, r * 0.5) }, width: r * 1.6, height: 300, color: 0x7aa8ff, duration: 0.8 });
      burst(ctx, destination, ARCANE, { count: 30, texture: "star" });
    } else {
      s.ring({ at: subject, from: r * 0.2, to: r * 2, width: 6, color: 0xaad0ff, duration: 0.5 });
    }
    await s.wait(0.6);
  },

  // ======================== Green Magick
  async "Aqua Blast"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    await each(ctx, async t => {
      await s.projectile({ from: ctx.source, to: t, speed: 1100, size: 50, color: 0x6ac8ff, texture: "drop", stretch: 1.6, trail: { rate: 160, life: [0.2, 0.4], size: [8, 16], speed: [20, 80], color: WATER, texture: "drop", gravity: 300, alpha: [1, 0] } });
      await waterSplash(ctx, t, 1);
    });
  },

  async "Boulder"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    await each(ctx, async t => {
      s.emit({ at: ctx.source, burst: 12, spawnRadius: 30, speed: [40, 100], angle: -Math.PI / 2, spread: 1.4, gravity: 400, life: [0.4, 0.6], size: [6, 10], color: EARTH, texture: "rock", blend: "normal" });
      await s.projectile({ from: ctx.source, to: t, speed: 650, arc: 120, size: 60, color: 0x9a7a5a, texture: "rock", align: false, spin: 10, trail: { rate: 50, life: [0.3, 0.5], size: [20, 30], speed: [0, 20], color: [0xc8a77a, 0x7a5a3a], texture: "smoke", blend: "normal", alpha: [0.5, 0] } });
      await rockImpact(ctx, t, 1);
    });
  },

  async "Cataclysm"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.cracks({ at: c, radius: R, count: 9, duration: 2 });
    s.shake(12, 1.2);
    s.ring({ at: c, from: 10, to: R * 1.1, width: 16, color: 0xd9b98a, duration: 0.8, flatten: 0.6 });
    s.emit({ at: c, rate: 40, duration: 1, spawnRadius: R * 0.9, angle: -Math.PI / 2, spread: 0.8, speed: [200, 380], gravity: 700, life: [0.6, 1], size: [14, 30], color: EARTH, texture: "rock", blend: "normal", spin: [-6, 6], alpha: [1, 1, 0] });
    s.emit({ at: c, rate: 20, duration: 1.2, spawnRadius: R * 0.9, speed: [10, 40], gravity: -20, life: [1, 1.6], size: [R * 0.5, R * 0.8], color: [0xc8a77a, 0x7a5a3a], texture: "smoke", blend: "normal", alpha: [0, 0.55, 0] });
    await s.wait(0.3);
    await each(ctx, t => rockImpact(ctx, t, 0.6), 0.1);
    await s.wait(0.6);
  },

  async "Entangle"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.emit({ at: t, burst: 20, spawnRadius: r, flatten: 0.4, angle: -Math.PI / 2, spread: 1, speed: [60, 140], gravity: 300, life: [0.6, 1], size: [10, 16], color: NATURE, texture: "leaf", blend: "normal", spin: [-4, 4] });
      await s.vines({ at: { x: t.x, y: t.y + u(ctx, r * 0.4) }, radius: r * 1.1, count: 7, duration: 1.6, inward: true });
    });
  },

  async "Overgrowth"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    const c = ctx.area && ctx.area.type !== "cone" ? areaCircle(ctx) : { x: ctx.source.x, y: ctx.source.y, radius: u(ctx, 250) };
    const R = c.radius / s.scale;
    const jobs = [];
    for (let i = 0; i < 7; i++) {
      const a = rand(0, TAU), d = rand(0.25, 0.9) * c.radius;
      jobs.push(s.vines({ at: polar(c, a, d), radius: rand(30, 50), count: 5, duration: 1.8, color: pick([0x3f8f3a, 0x2f6f2a, 0x5a9a3a]) }));
      await s.wait(0.06);
    }
    s.emit({ at: c, burst: 40, spawnRadius: R * 0.9, angle: -Math.PI / 2, spread: 1.2, speed: [40, 120], gravity: 120, life: [0.8, 1.3], size: [10, 16], color: NATURE, texture: "leaf", blend: "normal", spin: [-4, 4] });
    await all(jobs);
  },

  async "Quake"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    const c = areaCircle(ctx, 1.5);
    const R = c.radius / s.scale;
    s.cracks({ at: c, radius: R, count: 7 });
    s.shake(10, 0.8);
    for (let i = 0; i < 3; i++) { s.ring({ at: c, from: 10, to: R, width: 10, color: 0xc8a77a, duration: 0.5, flatten: 0.55 }); await s.wait(0.18); }
    await each(ctx, t => rockImpact(ctx, t, 0.6), 0.05);
  },

  async "Shockwave"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    const k = cone(ctx);
    const L = k.length / s.scale;
    s.shake(7, 0.6);
    for (let i = 0; i < 3; i++) {
      s.slash({ at: k.origin, radius: L * 0.35 * (i + 1) * 0.9, angle: k.direction, sweep: k.angle, width: 14, color: 0xd9b98a, core: 0xfff0d0, duration: 0.35 });
      await s.wait(0.12);
    }
    await s.emit({ at: k.origin, burst: 40, spawnCone: k, angle: -Math.PI / 2, spread: 1, speed: [100, 260], gravity: 600, life: [0.5, 0.9], size: [10, 20], color: EARTH, texture: "rock", blend: "normal", spin: [-5, 5] });
  },

  async "Succession"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.ring({ at: c, from: 10, to: R, width: 8, color: 0x6fd36a, duration: 0.7, flatten: 0.6 });
    s.emit({ at: c, burst: 60, spawnRadius: R * 0.3, speed: [100, 300], drag: 1.5, gravity: 60, life: [0.9, 1.4], size: [10, 18], color: NATURE, texture: "leaf", blend: "normal", spin: [-5, 5] });
    await each(ctx, t => s.vines({ at: { x: t.x, y: t.y + u(ctx, rad(ctx, t) * 0.4) }, radius: rad(ctx, t) * 1.2, count: 8, duration: 1.6, color: 0x2f6f2a }), 0.08);
  },

  async "Tempest"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    const r = rad(ctx, ctx.source);
    s.ring({ at: ctx.source, from: r, to: r * 2.6, width: 5, color: 0xc8fff0, duration: 0.7, flatten: 0.6 });
    windSpiral(ctx, ctx.source, { radius: r * 1.8, duration: 1.6, rise: -10, count: 90 });
    await s.emit({ at: ctx.source, rate: 30, duration: 1.2, spawnRadius: r * 1.8, spawnRing: true, orbit: { speed: [6, 8] }, flatten: 0.6, life: [0.6, 0.9], size: [10, 14], color: NATURE, texture: "leaf", blend: "normal" });
  },

  async "Tidal Wave"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    const k = cone(ctx);
    const L = k.length / s.scale;
    s.emit({ at: k.origin, rate: 260, duration: 0.6, angle: k.direction, spread: k.angle * 0.9, speed: [L * 1.2, L * 1.6], drag: 0.5, life: [0.6, 0.8], size: [24, 44], color: WATER, texture: "smoke", alpha: [0.9, 0.6, 0] });
    s.emit({ at: k.origin, rate: 200, duration: 0.6, angle: k.direction, spread: k.angle * 0.9, speed: [L * 1.2, L * 1.7], gravity: 200, life: [0.5, 0.8], size: [8, 14], color: [0xffffff, 0x9fe6ff], texture: "drop", alignToVelocity: true });
    await s.wait(0.6);
    await each(ctx, t => waterSplash(ctx, t, 0.7), 0.03);
  },

  async "Torrent"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.flash({ at: c, radius: R, color: 0x2a6aff, duration: 1.6, alpha: 0.35, grow: [0.5, 1] });
    s.emit({ at: c, rate: 200, duration: 1.1, spawnRadius: R, spawnRing: true, orbit: { speed: [3, 4.5], pull: -R * 0.3 }, life: [0.6, 0.9], size: [20, 36], color: WATER, texture: "smoke", alpha: [0, 0.8, 0] });
    s.emit({ at: c, rate: 120, duration: 1.1, spawnRadius: R * 0.9, angle: -Math.PI / 2, spread: 1.2, speed: [100, 250], gravity: 600, life: [0.4, 0.7], size: [6, 12], color: [0xffffff, 0x9fe6ff], texture: "drop", alignToVelocity: true });
    await s.wait(0.9);
    await each(ctx, t => waterSplash(ctx, t, 0.6), 0.03);
  },

  async "Whirlwind"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.ring({ at: { x: t.x, y: t.y + u(ctx, r * 0.5) }, from: r * 0.5, to: r * 1.4, width: 5, color: 0xd8fff2, duration: 1.2, flatten: 0.35 });
      for (let i = 0; i < 4; i++) windSpiral(ctx, { x: t.x, y: t.y + u(ctx, r * 0.5 - i * 22) }, { radius: r * (0.5 + i * 0.25), duration: 1.4, rise: -40, count: 30 });
      await s.emit({ at: t, rate: 20, duration: 1.2, spawnRadius: r, spawnRing: true, orbit: { speed: [8, 10], rise: -50 }, flatten: 0.4, life: [0.6, 0.9], size: [12, 18], color: EARTH, texture: "rock", blend: "normal" });
    });
  },

  async "Windburst"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.flash({ at: c, radius: R * 0.4, color: 0xe2fff6, duration: 0.4 });
    s.ring({ at: c, from: 10, to: R, width: 10, color: 0xc8fff0, duration: 0.6 });
    s.emit({ at: c, burst: 80, spawnRadius: 20, speed: [R * 1.6, R * 2.4], drag: 2, life: [0.4, 0.6], size: [20, 40], color: WIND, texture: "spark", alignToVelocity: true, stretch: 3 });
    await s.wait(0.3);
    await each(ctx, t => s.slash({ at: t, radius: rad(ctx, t) * 1.2, angle: angleTo(c, t), sweep: 1.4, width: 10, color: 0xa8ecd6, duration: 0.3 }), 0.04);
    await s.wait(0.3);
  },

  async "Wind Slash"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.green);
    await each(ctx, async t => {
      const a = angleTo(ctx.source, t);
      const crescent = s.projectile({ from: ctx.source, to: t, speed: 1300, size: 60, color: 0xc8fff0, texture: "spark", stretch: 0.5, trail: { rate: 120, life: [0.15, 0.3], size: [16, 24], speed: [0, 20], color: WIND, texture: "spark", alpha: [0.6, 0] } });
      s.slash({ at: ctx.source, radius: 40, angle: a, sweep: 1.6, width: 10, color: 0xa8ecd6, duration: 0.25 });
      await crescent;
      s.slash({ at: t, radius: rad(ctx, t) * 1.2, angle: a - Math.PI / 2, sweep: 1.4, width: 14, color: 0xd8fff2, duration: 0.3, tilt: 0.4 });
      await burst(ctx, t, WIND, { count: 16, texture: "leaf", speed: [100, 240], size: [8, 14] });
    });
  },

  // ======================== Red Magick
  async "Ark Blast"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.flash({ at: c, radius: R * 0.5, color: 0xfff6a0, duration: 0.8 });
    s.ring({ at: c, from: 10, to: R, width: 8, color: 0x8fe0ff, duration: 0.5 });
    for (let i = 0; i < 6; i++) s.bolt({ from: c, to: polar(c, rand(0, TAU), c.radius * rand(0.6, 1)), width: 3, duration: 0.5, branches: 1 });
    await s.wait(0.2);
    await each(ctx, t => zap(ctx, c, t, { width: 5 }), 0.07);
    await s.wait(0.3);
  },

  async "Blizzard"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const c = areaCircle(ctx, 1.5);
    const R = c.radius / s.scale;
    s.flash({ at: c, radius: R * 1.2, color: 0x7fb8ff, duration: 1.8, alpha: 0.35, grow: [0.8, 1.1] });
    rain(ctx, c, { ramp: ICE, texture: "flake", count: 80, duration: 1.4, speed: [300, 450], size: [10, 18], angle: Math.PI / 2 + 0.5, height: 260 });
    rain(ctx, c, { ramp: ICE, texture: "shard", count: 30, duration: 1.2, speed: [700, 900], size: [16, 26], angle: Math.PI / 2 + 0.4 });
    s.emit({ at: c, rate: 14, duration: 1.4, spawnRadius: R * 0.8, speed: [30, 60], angle: 0.4, spread: 0.4, life: [1, 1.4], size: [R * 0.6, R], color: [0xffffff, 0xaee9ff], texture: "smoke", alpha: [0, 0.45, 0] });
    await s.wait(1.1);
    await each(ctx, t => iceShatter(ctx, t, 0.5), 0.05);
  },

  async "Chain Lightning"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    let from = ctx.source;
    for (const t of points(ctx)) {
      await zap(ctx, from, t, { width: 6, duration: 0.4 });
      from = t;
    }
    await s.wait(0.3);
  },

  async "Ember"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    await each(ctx, async (t, i) => {
      if (i) return fireExplosion(ctx, t, 0.35);
      await orb(ctx, ctx.source, t, { ramp: FIRE, size: 30, speed: 900, trailSize: [8, 14] });
      await fireExplosion(ctx, t, 0.5);
    }, 0);
  },

  async "Fireball"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const [primary, ...rest] = points(ctx);
    await s.projectile({ from: ctx.source, to: primary, speed: 750, arc: 40, size: 70, color: 0xffa03a, texture: "glow", trail: { rate: 220, life: [0.25, 0.5], size: [20, 36], speed: [10, 60], color: FIRE, alpha: [1, 0], scale: [1, 0.2] } });
    fireExplosion(ctx, primary, 1.3);
    for (const t of rest) fireExplosion(ctx, t, 0.5);
    s.shake(9, 0.4);
    await s.wait(0.8);
  },

  async "Firestorm"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const c = areaCircle(ctx, 1.5);
    const R = c.radius;
    s.flash({ at: c, radius: c.radius / s.scale * 1.1, color: 0xff4a1a, duration: 2, alpha: 0.3, grow: [0.7, 1.1] });
    const landing = [...points(ctx)];
    for (let i = 0; i < 7; i++) landing.push(polar(c, rand(0, TAU), R * Math.sqrt(Math.random())));
    const jobs = [];
    for (const point of landing) {
      const start = { x: point.x - u(ctx, 160), y: point.y - u(ctx, 420) };
      jobs.push(s.projectile({ from: start, to: point, speed: 1400, size: 40, color: 0xffa03a, trail: { rate: 120, life: [0.2, 0.4], size: [14, 24], speed: [0, 30], color: FIRE, alpha: [1, 0] } }).then(() => fireExplosion(ctx, point, 0.5)));
      await s.wait(rand(0.06, 0.16));
    }
    s.shake(6, 1);
    await all(jobs);
  },

  async "Flamethrower"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const k = cone(ctx);
    const L = k.length / s.scale;
    s.emit({ at: k.origin, rate: 360, duration: 1.1, angle: k.direction, spread: k.angle * 0.8, speed: [L * 1.5, L * 1.9], drag: 0.7, turbulence: 250, life: [0.6, 0.85], size: [26, 40], color: FIRE, alpha: [0.9, 1, 0.8, 0], scale: [0.5, 1.6, 2.6] });
    s.emit({ at: k.origin, rate: 160, duration: 1.1, angle: k.direction, spread: 0.35, speed: [L * 0.9, L * 1.2], life: [0.15, 0.25], size: [18, 28], color: [0xffffff, 0xfff0a0, 0xffa040], alpha: [1, 0] });
    s.emit({ at: k.origin, rate: 60, duration: 1.1, angle: k.direction, spread: k.angle * 0.8, speed: [L * 1, L * 1.4], drag: 0.5, life: [0.8, 1.1], size: [40, 60], color: [0x442211, 0x221111], texture: "smoke", blend: "normal", alpha: [0, 0.4, 0], gravity: -60 });
    s.emit({ at: k.origin, rate: 80, duration: 1.1, angle: k.direction, spread: k.angle, speed: [L * 1.2, L * 1.8], gravity: 120, life: [0.5, 0.9], size: [4, 7], color: EMBER, texture: "spark", alignToVelocity: true, stretch: 2 });
    await s.wait(0.6);
    await each(ctx, t => s.emit({ at: t, rate: 50, duration: 0.7, spawnRadius: rad(ctx, t) * 0.6, angle: -Math.PI / 2, spread: 0.4, speed: [60, 120], life: [0.4, 0.7], size: [16, 26], color: FIRE, alpha: [1, 0] }), 0.04);
    await s.wait(0.4);
  },

  async "Frost Wave"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const k = cone(ctx);
    const L = k.length / s.scale;
    s.emit({ at: k.origin, rate: 220, duration: 0.9, angle: k.direction, spread: k.angle * 0.85, speed: [L * 1.1, L * 1.5], drag: 0.8, life: [0.6, 0.9], size: [26, 44], color: [0xffffff, 0xbff0ff, 0x6ab8ff], texture: "smoke", alpha: [0.3, 0.8, 0], scale: [0.5, 1.5] });
    s.emit({ at: k.origin, rate: 120, duration: 0.9, angle: k.direction, spread: k.angle * 0.9, speed: [L * 1.3, L * 1.8], drag: 0.6, life: [0.5, 0.8], size: [10, 18], color: ICE, texture: "flake", spin: [-6, 6] });
    await s.wait(0.6);
    await each(ctx, t => iceShatter(ctx, t, 0.5), 0.03);
  },

  async "Galvanic Strike"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const c = ctx.source;
    const r = rad(ctx, c);
    s.flash({ at: c, radius: r * 1.4, color: 0xfff27a, duration: 1.2, alpha: 0.4 });
    for (let i = 0; i < 6; i++) {
      const a = rand(0, TAU);
      s.bolt({ from: polar(c, a, u(ctx, r * 0.3)), to: polar(c, a + rand(-0.6, 0.6), u(ctx, r * 1.3)), width: 2.5, duration: 0.25, branches: 0 });
      await s.wait(0.12);
    }
    await burst(ctx, c, ELEC, { count: 20, texture: "spark", size: [6, 10] });
  },

  async "Gelid Strike"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const c = ctx.source;
    const r = rad(ctx, c);
    s.emit({ at: c, burst: 24, spawnRadius: r * 1.3, spawnRing: true, radialTo: c, speed: [r * 0.6, r * 0.8], life: [0.9, 1.1], size: [12, 20], color: ICE, texture: "shard", alignToVelocity: true, alpha: [0, 1, 0] });
    s.emit({ at: c, rate: 30, duration: 1, spawnRadius: r, speed: [5, 20], life: [0.6, 1], size: [10, 16], color: ICE, texture: "flake", spin: [-3, 3] });
    await s.wait(0.9);
    await s.flash({ at: c, radius: r * 1.2, color: 0xbff0ff, duration: 0.4 });
  },

  async "Ice Blast"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    await each(ctx, async t => {
      await s.projectile({ from: ctx.source, to: t, speed: 800, size: 70, color: 0xbff0ff, texture: "shard", stretch: 1.4, trail: { rate: 140, life: [0.25, 0.5], size: [10, 20], speed: [10, 40], color: ICE, texture: "flake", alpha: [1, 0], spin: [-4, 4] } });
      s.shake(6, 0.25);
      await iceShatter(ctx, t, 1.3);
    });
  },

  async "Icicle"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    await each(ctx, async t => {
      await s.projectile({ from: ctx.source, to: t, speed: 1500, size: 40, color: 0xd2f7ff, texture: "shard", stretch: 2, trail: { rate: 100, life: [0.15, 0.3], size: [6, 10], speed: [0, 20], color: ICE, alpha: [1, 0] } });
      await iceShatter(ctx, t, 0.6);
    });
  },

  async "Inferno"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.flash({ at: c, radius: R, color: 0xff3a0a, duration: 2, alpha: 0.35, grow: [0.3, 1.1] });
    s.ring({ at: c, from: 10, to: R, width: 18, color: 0xff7a2a, duration: 1, fill: 0.2 });
    s.emit({ at: c, rate: 260, duration: 1.3, spawnRadius: R, angle: -Math.PI / 2, spread: 0.4, speed: [80, 200], turbulence: 150, life: [0.5, 0.9], size: [24, 44], color: FIRE, alpha: [0, 1, 0], scale: [0.5, 1.3, 0.6] });
    s.emit({ at: c, rate: 30, duration: 1.3, spawnRadius: R * 0.8, angle: -Math.PI / 2, spread: 0.5, speed: [40, 80], life: [1, 1.5], size: [60, 100], color: [0x442211, 0x110805], texture: "smoke", blend: "normal", alpha: [0, 0.45, 0] });
    s.shake(7, 1);
    await s.wait(0.5);
    await each(ctx, t => fireExplosion(ctx, t, 0.5), 0.06);
    await s.wait(0.6);
  },

  async "Lightning Bolt"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    await each(ctx, async t => {
      s.beam({ from: ctx.source, to: t, color: 0x9ad8ff, width: 10, duration: 0.4, grow: 0.1 });
      s.bolt({ from: ctx.source, to: t, width: 8, duration: 0.5, branches: 4, jitter: 0.1 });
      await s.wait(0.1);
      s.flash({ at: t, radius: 120, color: 0xfff6a0, duration: 0.4 });
      burst(ctx, t, ELEC, { count: 30, speed: [200, 500], size: [6, 12], texture: "spark" });
      s.shake(6, 0.3);
      await s.wait(0.5);
    });
  },

  async "Scorching Strike"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const c = ctx.source;
    const r = rad(ctx, c);
    s.flash({ at: c, radius: r * 1.4, color: 0xff6a1f, duration: 1.2, alpha: 0.4 });
    s.emit({ at: c, rate: 90, duration: 1, spawnRadius: r * 1.1, spawnRing: true, orbit: { speed: [4, 6], rise: -40 }, flatten: 0.5, life: [0.4, 0.7], size: [16, 26], color: FIRE, alpha: [0, 1, 0] });
    await s.emit({ at: c, rate: 40, duration: 1, spawnRadius: r * 0.8, angle: -Math.PI / 2, spread: 0.6, speed: [60, 140], life: [0.4, 0.8], size: [4, 7], color: EMBER, texture: "spark", alignToVelocity: true, stretch: 2 });
  },

  async "Shock"(ctx) {
    await castCircle(ctx, SCHOOL_COLOUR.red);
    await each(ctx, t => zap(ctx, ctx.source, t, { width: 4, duration: 0.4 }));
    await ctx.stage.wait(0.25);
  },

  async "Thunderstorm"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red);
    const c = areaCircle(ctx, 1.5);
    const R = c.radius / s.scale;
    const sky = { x: c.x, y: c.y - u(ctx, 340) };
    s.emit({ at: sky, rate: 30, duration: 1.6, spawnRadius: R * 1.2, flatten: 0.35, speed: [10, 30], life: [1.2, 1.6], size: [R * 0.8, R * 1.2], color: [0x3a3a4a, 0x1a1a24], texture: "smoke", blend: "normal", alpha: [0, 0.7, 0] });
    rain(ctx, c, { ramp: WATER, count: 60, duration: 1.6, speed: [800, 1000], size: [8, 12], angle: Math.PI / 2 + 0.2 });
    await s.wait(0.4);
    const strikes = [...points(ctx)];
    for (let i = 0; i < 3; i++) strikes.push(polar(c, rand(0, TAU), c.radius * Math.sqrt(Math.random())));
    for (const p of strikes.sort(() => Math.random() - 0.5)) { skyStrike(ctx, p, { width: 6 }); await s.wait(rand(0.12, 0.25)); }
    await s.wait(0.5);
  },

  async "Whiteout"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.red, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.flash({ at: c, radius: R * 1.1, color: 0xffffff, duration: 1.8, alpha: 0.55, grow: [0.3, 1.1] });
    s.emit({ at: c, rate: 40, duration: 1.4, spawnRadius: R * 0.9, orbit: { speed: [1.5, 2.5] }, life: [1, 1.5], size: [R * 0.5, R * 0.8], color: [0xffffff, 0xdff6ff], texture: "smoke", alpha: [0, 0.6, 0] });
    s.emit({ at: c, rate: 220, duration: 1.4, spawnRadius: R, spawnRing: true, orbit: { speed: [2, 3.5], pull: -R * 0.3 }, life: [0.8, 1.2], size: [8, 14], color: ICE, texture: "flake", spin: [-5, 5] });
    await s.wait(1.1);
    await each(ctx, t => iceShatter(ctx, t, 0.6), 0.04);
  },

  // ======================== White Magick
  async "Banish"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white, { sides: 8 });
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.sigil({ at: t, radius: r * 1.4, color: 0xffe39a, duration: 1.8, sides: 8, spin: 2 });
      await s.wait(0.4);
      s.pillar({ at: { x: t.x, y: t.y + u(ctx, r * 0.4) }, width: r * 1.8, height: 400, color: 0xffe9a8, duration: 1.2 });
      await s.emit({ at: t, rate: 100, duration: 0.9, spawnRadius: r, angle: -Math.PI / 2, spread: 0.1, speed: [200, 400], life: [0.4, 0.8], size: [6, 12], color: HOLY, texture: "spark", alignToVelocity: true, stretch: 3 });
    });
  },

  async "Barrier"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      s.dome({ at: t, radius: rad(ctx, t) * 1.35, color: 0xffd06a, duration: 1.6 });
      await burst(ctx, t, HOLY, { count: 20, size: [6, 10], speed: [60, 160] });
    });
  },

  async "Cleanse"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.emit({ at: { x: t.x, y: t.y - u(ctx, r * 1.6) }, rate: 80, duration: 0.8, spawnRadius: r * 0.8, flatten: 0.3, angle: Math.PI / 2, spread: 0.1, speed: [180, 260], life: [0.5, 0.6], size: [8, 14], color: [0xffffff, 0xbff0ff], texture: "drop", alignToVelocity: true });
      s.ring({ at: { x: t.x, y: t.y + u(ctx, r * 0.4) }, from: r * 0.4, to: r * 1.4, width: 4, color: 0xdff6ff, duration: 0.8, flatten: 0.35 });
      await s.wait(0.6);
      await s.emit({ at: t, burst: 20, spawnRadius: r * 0.8, angle: -Math.PI / 2, spread: 1, speed: [40, 100], life: [0.5, 0.8], size: [10, 16], color: [0xffffff, 0xc8f0ff], texture: "star", spin: [-3, 3] });
    });
  },

  async "Curatio"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white, { sides: 8 });
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.sigil({ at: t, radius: r * 1.3, color: 0x7ef08a, duration: 1.6, sides: 8, spin: 1.5, flatten: 0.45 });
      s.pillar({ at: { x: t.x, y: t.y + u(ctx, r * 0.4) }, width: r * 1.5, height: 260, color: 0x9affb0, duration: 1.3 });
      await heal(ctx, t, { count: 50, duration: 1.4 });
    });
  },

  async "Cure"(ctx) {
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, t => heal(ctx, t));
  },

  async "Dispel"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.dome({ at: t, radius: r * 1.2, color: 0xd0e8ff, duration: 0.5, hex: true });
      await s.wait(0.45);
      s.flash({ at: t, radius: r * 1.5, color: 0xffffff, duration: 0.3 });
      await burst(ctx, t, [0xffffff, 0xd0e8ff, 0x8ab0ff], { count: 30, speed: [150, 380], size: [10, 20], texture: "shard", gravity: 200 });
    });
  },

  async "Faith"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      const halo = { x: t.x, y: t.y - u(ctx, r * 1.1) };
      s.ring({ at: halo, from: r * 0.45, to: r * 0.55, width: 6, color: 0xffe39a, duration: 1.4, flatten: 0.3, ease: x => x, layer: "top" });
      s.emit({ at: halo, rate: 40, duration: 1.1, spawnRadius: r * 0.5, spawnRing: true, flatten: 0.3, angle: Math.PI / 2, spread: 0.3, speed: [20, 50], life: [0.6, 1], size: [6, 10], color: HOLY, alpha: [0, 1, 0] });
      await s.wait(1.2);
    });
  },

  async "Healing Wind"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.emit({ at: c, rate: 70, duration: 1.4, spawnRadius: R, spawnRing: true, orbit: { speed: [1.5, 2.5], pull: -R * 0.2 }, life: [1, 1.4], size: [10, 16], color: NATURE, texture: "leaf", blend: "normal", alpha: [0, 1, 0] });
    s.emit({ at: c, rate: 80, duration: 1.4, spawnRadius: R, spawnRing: true, orbit: { speed: [2, 3] }, life: [0.6, 0.9], size: [14, 24], color: [0xffffff, 0xc8ffd8], texture: "spark", alignToVelocity: true, stretch: 2.5, alpha: [0, 0.8, 0] });
    await s.wait(0.5);
    await each(ctx, t => heal(ctx, t, { duration: 1 }), 0.06);
  },

  async "Holy"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white, { sides: 8 });
    const [primary, ...rest] = points(ctx);
    const r = rad(ctx, primary);
    s.sigil({ at: primary, radius: r * 1.6, color: 0xffe39a, duration: 1.4, sides: 8, spin: 2, flatten: 0.5 });
    await s.wait(0.4);
    s.pillar({ at: { x: primary.x, y: primary.y + u(ctx, r * 0.4) }, width: r * 2.2, height: 600, color: 0xfff2c4, duration: 1.1 });
    s.flash({ at: primary, radius: r * 2.6, color: 0xffffff, duration: 0.5 });
    s.emit({ at: primary, burst: 4, speed: [0, 0], life: [0.6, 0.6], size: [r * 3, r * 3.4], color: [0xffffff, 0xffe39a], texture: "star", spin: [-1, 1], alpha: [1, 0] });
    burst(ctx, primary, HOLY, { count: 40, texture: "star", speed: [100, 320], size: [8, 16] });
    for (const t of rest) s.flash({ at: t, radius: rad(ctx, t) * 1.6, color: 0xfff2c4, duration: 0.5 });
    s.shake(5, 0.3);
    await s.wait(0.9);
  },

  async "Illuminate"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    const c = ctx.source;
    const r = rad(ctx, c);
    s.flash({ at: c, radius: r * 5, color: 0xfff2c4, duration: 1.8, alpha: 0.45, grow: [0.2, 1] });
    s.emit({ at: { x: c.x, y: c.y - u(ctx, r * 1.2) }, burst: 1, speed: [0, 0], life: [1.6, 1.6], size: [40, 40], color: [0xffffff, 0xffe39a], texture: "star", alpha: [0, 1, 1, 0], spin: [1, 1] });
    await s.emit({ at: c, rate: 50, duration: 1.2, spawnRadius: r * 3, speed: [5, 15], life: [0.6, 1], size: [4, 8], color: HOLY, texture: "star", alpha: [0, 1, 0] });
  },

  async "Luminescence"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white, { sides: 8 });
    const c = areaCircle(ctx, 3);
    const R = c.radius / s.scale;
    s.flash({ at: c, radius: R * 0.6, color: 0xffffff, duration: 0.7 });
    s.ring({ at: c, from: 10, to: R, width: 10, color: 0xfff2c4, duration: 0.6 });
    s.emit({ at: c, burst: 40, spawnRadius: 20, speed: [R * 1.4, R * 2], drag: 2, life: [0.5, 0.8], size: [12, 20], color: HOLY, texture: "star", spin: [-4, 4] });
    await s.wait(0.3);
    await each(ctx, async t => {
      s.flash({ at: t, radius: rad(ctx, t) * 1.8, color: 0xfff6d0, duration: 0.6 });
      await s.emit({ at: t, burst: 3, speed: [0, 0], life: [0.6, 0.6], size: [rad(ctx, t) * 2, rad(ctx, t) * 2.6], color: [0xffffff, 0xffe39a], texture: "star", spin: [-2, 2], alpha: [1, 0] });
    }, 0.06);
  },

  async "Mend"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    const t = aimPoint(ctx);
    s.sigil({ at: t, radius: 45, color: 0xffd06a, duration: 1.4, sides: 4, spin: 3 });
    s.emit({ at: t, burst: 20, spawnRadius: 60, spawnRing: true, radialTo: t, speed: [90, 110], life: [0.55, 0.6], size: [6, 10], color: HOLY, texture: "spark", alignToVelocity: true, stretch: 2 });
    await s.wait(0.6);
    await s.flash({ at: t, radius: 60, color: 0xfff2c4, duration: 0.6 });
  },

  async "Protect"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      s.dome({ at: t, radius: rad(ctx, t) * 1.35, color: 0xffc04a, duration: 1.6 });
      await glyphs(ctx, t, "cross", { tint: 0xffe39a, count: 1, duration: 1.2, radius: 0, size: [26, 26], rise: -20 });
    });
  },

  async "Regen"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.emit({ at: { x: t.x, y: t.y + u(ctx, r * 0.4) }, rate: 50, duration: 1.4, spawnRadius: r, spawnRing: true, orbit: { speed: [3, 4], rise: -50, pull: -r * 0.3 }, flatten: 0.4, life: [1, 1.3], size: [8, 14], color: HEAL, alpha: [0, 1, 0] });
      s.emit({ at: t, rate: 12, duration: 1.2, spawnRadius: r * 0.8, angle: -Math.PI / 2, spread: 0.6, speed: [20, 50], gravity: 30, life: [0.8, 1.2], size: [10, 14], color: NATURE, texture: "leaf", blend: "normal", spin: [-3, 3] });
      await s.wait(1.4);
    });
  },

  async "Revive"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white, { sides: 8 });
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.sigil({ at: t, radius: r * 1.5, color: 0xffd06a, duration: 2, sides: 8, spin: 1.5, flatten: 0.45 });
      s.emit({ at: { x: t.x, y: t.y - u(ctx, 300) }, rate: 30, duration: 1, spawnRadius: r * 1.2, angle: Math.PI / 2, spread: 0.5, speed: [60, 100], gravity: 20, life: [1.4, 1.8], size: [16, 24], color: [0xffffff, 0xffe39a, 0xff9a4a], texture: "feather", spin: [-2, 2], alpha: [0, 1, 0] });
      await s.wait(0.6);
      s.pillar({ at: { x: t.x, y: t.y + u(ctx, r * 0.4) }, width: r * 1.6, height: 360, color: 0xffd98a, duration: 1.2 });
      s.flash({ at: t, radius: r * 2, color: 0xffffff, duration: 0.6 });
      await heal(ctx, t, { ramp: HOLY, count: 40, duration: 1.2 });
    });
  },

  async "Shell"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      s.dome({ at: t, radius: rad(ctx, t) * 1.35, color: 0x9a8aff, duration: 1.6, hex: false });
      await circleAround(ctx, t, "star", { tint: 0xc8b8ff, count: 5, radius: rad(ctx, t) * 1.1, duration: 1.4, blend: "add", size: [10, 14], lift: 0 });
    });
  },

  async "Smite"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      const top = { x: t.x, y: t.y - u(ctx, 320) };
      await s.projectile({ from: top, to: t, speed: 1600, size: 90, color: 0xfff2c4, texture: "spark", stretch: 2.2, trail: { rate: 200, life: [0.2, 0.3], size: [20, 30], speed: [0, 20], color: HOLY, alpha: [1, 0] } });
      s.flash({ at: t, radius: r * 2, color: 0xffffff, duration: 0.4 });
      s.ring({ at: t, from: 10, to: r * 2, width: 8, color: 0xffe39a, duration: 0.45, flatten: 0.5 });
      burst(ctx, t, HOLY, { count: 36, texture: "spark", speed: [200, 450], size: [8, 14] });
      s.shake(6, 0.25);
      await s.wait(0.45);
    });
  },

  async "Ward"(ctx) {
    const s = ctx.stage;
    await castCircle(ctx, SCHOOL_COLOUR.white);
    await each(ctx, async t => {
      const r = rad(ctx, t);
      s.sigil({ at: t, radius: r * 1.3, color: 0xcfe8ff, duration: 1.6, sides: 6, spin: 3, flatten: 0.45 });
      await s.sigil({ at: t, radius: r * 0.9, color: 0xffffff, duration: 1.6, sides: 3, spin: -4, flatten: 0.45, layer: "top" });
    });
  }
};

// Recipes for spells that are not in the catalogue (homebrew, renamed items):
// pick the closest built-in look from the damage type or school.
const DAMAGE_FALLBACK = { fire: "Ember", cold: "Icicle", electric: "Shock", dark: "Maim", holy: "Smite", blunt: "Boulder", slashing: "Wind Slash", piercing: "Icicle" };
const SCHOOL_FALLBACK = { black: "Darkness", blue: "Muddle", green: "Wind Slash", red: "Ember", white: "Cure" };

export function spellRecipe(name, { school = "", damageType = "", targetMode = "" } = {}) {
  if (SPELL_RECIPES[name]) return SPELL_RECIPES[name];
  const key = Object.keys(SPELL_RECIPES).find(entry => entry.toLowerCase() === String(name).toLowerCase());
  if (key) return SPELL_RECIPES[key];
  const byDamage = DAMAGE_FALLBACK[String(damageType).toLowerCase()];
  if (byDamage) return SPELL_RECIPES[byDamage];
  const schoolKey = String(school).toLowerCase().split(" ")[0];
  if (targetMode === "self" || targetMode === "self-or-selected") return schoolKey === "white" ? SPELL_RECIPES.Protect : SPELL_RECIPES.Haste;
  return SPELL_RECIPES[SCHOOL_FALLBACK[schoolKey] ?? "Muddle"];
}

export async function playSpellFizzle(ctx, school = "") {
  return fizzle(ctx, SCHOOL_COLOUR[String(school).toLowerCase().split(" ")[0]] ?? 0xffffff);
}
