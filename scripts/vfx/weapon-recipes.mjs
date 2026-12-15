// Weapon attack animations, one style per weapon group plus natural attacks.
// ctx = { stage, source, targets, hit, damageType, style }. When the attack has
// a target and misses, the swing goes wide and a "miss" label appears.
import { FIRE, ICE, ELEC, DARK, HOLY, STEEL, EARTH, BLOOD, DAMAGE_COLOUR, DAMAGE_RAMP } from "./palettes.mjs";
import { rand, angleTo, dist, along, polar } from "./engine.mjs";

const TAU = Math.PI * 2;

function u(ctx, n) { return n * ctx.stage.scale; }
function rad(ctx, p) { return (p?.r ?? u(ctx, 50)) / ctx.stage.scale; }

function aim(ctx) {
  if (ctx.targets.length) return ctx.targets[0];
  return { ...polar(ctx.source, 0, u(ctx, 110)), r: u(ctx, 50) };
}

// Where the blow lands: on the target, or past its side when it misses.
function strikePoint(ctx, target) {
  if (ctx.hit !== false) return target;
  const a = angleTo(ctx.source, target) + (Math.random() < 0.5 ? 1 : -1) * 0.5;
  return { ...polar(ctx.source, a, dist(ctx.source, target) * 1.05), r: target.r };
}

function tint(ctx) { return DAMAGE_COLOUR[ctx.damageType] ?? 0xffffff; }
function ramp(ctx) { return DAMAGE_RAMP[ctx.damageType] ?? STEEL; }

function sparks(ctx, at, { count = 18, speed = [180, 420], size = [5, 10], colours = null, gravity = 300 } = {}) {
  return ctx.stage.emit({ at, burst: count, speed, size, life: [0.15, 0.4], color: colours ?? [0xffffff, tint(ctx), 0xff9a3a], texture: "spark", alignToVelocity: true, stretch: 2.5, gravity, alpha: [1, 0] });
}

async function impact(ctx, at, { power = 1, angle = null } = {}) {
  const s = ctx.stage;
  if (ctx.hit === false) return miss(ctx, at);
  s.flash({ at, radius: 45 * power, color: tint(ctx), duration: 0.25 });
  s.ring({ at, from: 8, to: 55 * power, width: 5, color: 0xffffff, duration: 0.3, layer: "top" });
  sparks(ctx, at, { count: Math.round(16 * power) });
  if (["fire", "cold", "electric", "dark", "holy"].includes(ctx.damageType)) {
    s.emit({ at, burst: Math.round(20 * power), speed: [80, 260], life: [0.3, 0.6], size: [10, 20], color: ramp(ctx), drag: 2, alpha: [1, 0] });
  }
  if (ctx.critical) {
    s.flash({ at, radius: 110, color: 0xffffff, duration: 0.35 });
    s.text({ at: { x: at.x, y: at.y - u(ctx, rad(ctx, at)) }, text: ctx.labels?.critical ?? "CRITICAL!", color: 0xffd36b, size: 26, duration: 1.1, rise: 30 });
  }
  if (power >= 1.2 || ctx.critical) s.shake(5 * power, 0.25);
  return s.wait(0.3);
}

function miss(ctx, at) {
  const s = ctx.stage;
  s.emit({ at, burst: 8, speed: [40, 100], life: [0.3, 0.5], size: [16, 26], color: [0xdddddd, 0x888888], texture: "smoke", blend: "normal", alpha: [0.5, 0] });
  const target = ctx.targets[0] ?? at;
  return s.text({ at: { x: target.x, y: target.y - u(ctx, rad(ctx, target)) }, text: ctx.labels?.miss ?? "MISS", color: 0xd8d8d8, size: 24, duration: 1, rise: 30, italic: true });
}

function bloodSpray(ctx, at, angle) {
  if (ctx.hit === false || ["fire", "cold", "electric", "dark", "holy"].includes(ctx.damageType)) return null;
  return ctx.stage.emit({ at, burst: 10, angle, spread: 0.9, speed: [120, 260], gravity: 500, life: [0.3, 0.5], size: [4, 8], color: BLOOD, texture: "drop", blend: "normal", alignToVelocity: true, alpha: [1, 0] });
}

// Lunge: a short dash streak from attacker toward target.
function lunge(ctx, target, fraction = 0.35) {
  const from = ctx.source;
  const to = along(from, target, fraction);
  return ctx.stage.streak({ from, to, color: 0xffffff, width: 3, duration: 0.18, trail: 0.8 });
}

// Where the attacker's weapon pivots: at the attacker's edge for adjacent
// foes, or just short of the target for reach and distant swings.
function grip(ctx, target, length) {
  const a = angleTo(ctx.source, target);
  const d = dist(ctx.source, target);
  const L = u(ctx, length);
  const fromSource = u(ctx, rad(ctx, ctx.source) * 0.55);
  const back = Math.max(fromSource, d - L * 0.9);
  return { pivot: polar(ctx.source, a, back), a };
}

async function meleeSwing(ctx, { texture, length = 120, arc = 2.2, duration = 0.42, trail, width = 18, power = 1, blood = true, overhead = false }) {
  const s = ctx.stage;
  const t = aim(ctx);
  const at = strikePoint(ctx, t);
  const { pivot, a } = grip(ctx, at, length);
  const side = Math.cos(a) >= 0 ? 1 : -1;
  const from = overhead ? a - side * arc * 0.7 : a - arc / 2;
  const to = overhead ? a + side * 0.25 : a + arc / 2;
  lunge(ctx, t, 0.25);
  s.swing({ at: pivot, texture, length, from, to, duration });
  s.slash({ at: pivot, radius: length * 0.9, angle: (from + to) / 2, sweep: Math.abs(to - from), width, color: trail, duration: duration * 0.9, reverse: to < from });
  await s.wait(duration * 0.55);
  if (blood) bloodSpray(ctx, at, a);
  await impact(ctx, at, { power });
  return s.wait(duration * 0.3);
}

export const WEAPON_RECIPES = {
  async sword(ctx) {
    await meleeSwing(ctx, { texture: "sword", length: 125, arc: 2.3, trail: tint(ctx) === 0xffffff ? 0xbfe0ff : tint(ctx) });
  },

  async axe(ctx) {
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    await meleeSwing(ctx, { texture: "axeHead", length: 120, arc: 2.0, duration: 0.5, width: 26, trail: tint(ctx) === 0xffffff ? 0xffd2a0 : tint(ctx), power: 1.3, overhead: true });
    if (ctx.hit !== false) ctx.stage.cracks({ at, radius: 45, count: 4, color: 0x3a2a1a, glow: 0xffd2a0, duration: 0.8 });
  },

  async knife(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const a = angleTo(ctx.source, at);
    const r = u(ctx, rad(ctx, t));
    for (let i = 0; i < 2; i++) {
      const offset = polar(at, a + Math.PI / 2, (i ? 1 : -1) * r * 0.3);
      const grip0 = polar(offset, a, -u(ctx, 95));
      s.swing({ at: grip0, texture: "dagger", length: 90, from: a + (i ? -0.15 : 0.15), to: a, duration: 0.24, thrust: 40 });
      s.streak({ from: polar(offset, a, -r * 1.1), to: polar(offset, a, r * 0.2), color: 0xd8e8ff, width: 5, duration: 0.2 });
      await s.wait(0.14);
      sparks(ctx, offset, { count: 6, speed: [100, 250] });
    }
    bloodSpray(ctx, at, a);
    await impact(ctx, at, { power: 0.8 });
  },

  async polearm(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const a = angleTo(ctx.source, at);
    const length = 170;
    const pivot = polar(at, a, -u(ctx, length * 0.95));
    s.swing({ at: pivot, texture: "spear", length, from: a, to: a, duration: 0.4, thrust: 45 });
    s.streak({ from: polar(pivot, a, u(ctx, length * 0.5)), to: polar(at, a, u(ctx, rad(ctx, t) * 0.4)), color: 0xe0ecff, width: 9, duration: 0.3, trail: 0.95 });
    await s.wait(0.22);
    s.ring({ at, from: 5, to: 45, width: 6, color: 0xffffff, duration: 0.25, flatten: 0.4, layer: "top" });
    bloodSpray(ctx, at, a);
    await impact(ctx, at);
  },

  async bludgeon(ctx) {
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const s = ctx.stage;
    const job = meleeSwing(ctx, { texture: "hammer", length: 115, arc: 2.0, duration: 0.5, width: 22, trail: 0xf0e0c8, power: 1.4, overhead: true, blood: false });
    await s.wait(0.28);
    if (ctx.hit !== false) {
      s.ring({ at, from: 10, to: 90, width: 12, color: 0xf0e6d8, duration: 0.4, flatten: 0.55 });
      s.emit({ at, burst: 10, spawnRadius: 25, speed: [30, 80], angle: -Math.PI / 2, spread: 2, life: [0.5, 0.8], size: [30, 50], color: [0xd9c8a8, 0x8a7a6a], texture: "smoke", blend: "normal", alpha: [0, 0.5, 0] });
      s.emit({ at: { x: at.x, y: at.y - u(ctx, rad(ctx, t) * 0.8) }, burst: 4, spawnRadius: rad(ctx, t) * 0.5, spawnRing: true, orbit: { speed: [5, 6] }, flatten: 0.35, life: [0.9, 1], size: [12, 16], color: [0xffe07a, 0xffe07a], texture: "star", alpha: [0, 1, 0] });
    }
    await job;
  },

  async bow(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    s.flash({ at: ctx.source, radius: 30, color: 0xffffff, duration: 0.2 });
    await s.projectile({ from: ctx.source, to: at, speed: 1500, arc: Math.min(60, dist(ctx.source, at) / ctx.stage.scale * 0.08), size: 46, color: tint(ctx) === 0xffffff ? 0xf0f0f0 : tint(ctx), texture: "spark", stretch: 2.5, trail: { rate: 120, life: [0.12, 0.25], size: [6, 10], speed: [0, 10], color: ramp(ctx), alpha: [0.8, 0] } });
    bloodSpray(ctx, at, angleTo(ctx.source, at));
    await impact(ctx, at, { power: 0.8 });
  },

  async crossbow(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const a = angleTo(ctx.source, at);
    s.emit({ at: ctx.source, burst: 8, angle: a, spread: 0.6, speed: [100, 200], life: [0.15, 0.3], size: [6, 10], color: STEEL, texture: "spark", alignToVelocity: true });
    s.streak({ from: ctx.source, to: at, color: 0xffffff, width: 3, duration: 0.18, trail: 0.4 });
    await s.projectile({ from: ctx.source, to: at, speed: 2600, size: 40, color: 0xe6eef8, texture: "spark", stretch: 3 });
    bloodSpray(ctx, at, a);
    await impact(ctx, at, { power: 1 });
  },

  async staff(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const colour = ctx.damageType && !["blunt", "piercing", "slashing", "unaspected"].includes(ctx.damageType) ? tint(ctx) : 0xb8a8ff;
    const r = ctx.damageType && DAMAGE_RAMP[ctx.damageType] && !["blunt", "piercing", "slashing", "unaspected"].includes(ctx.damageType) ? ramp(ctx) : [0xffffff, 0xd4c8ff, 0x8a7cff];
    s.sigil({ at: ctx.source, radius: rad(ctx, ctx.source) * 0.9, color: colour, duration: 0.7, sides: 5, spin: 3 });
    await s.wait(0.15);
    await s.projectile({ from: ctx.source, to: at, speed: 1000, size: 36, color: colour, texture: "glow", trail: { rate: 140, life: [0.2, 0.4], size: [8, 14], speed: [10, 40], color: r, alpha: [1, 0] } });
    if (ctx.hit !== false) s.emit({ at, burst: 24, speed: [80, 260], life: [0.3, 0.6], size: [8, 16], color: r, drag: 2 });
    await impact(ctx, at, { power: 0.9 });
  },

  async claw(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const r = rad(ctx, t);
    lunge(ctx, t, 0.4);
    await s.wait(0.1);
    for (let i = 0; i < 3; i++) {
      s.slash({ at: { x: at.x + u(ctx, (i - 1) * 14), y: at.y }, radius: r * 1.2, angle: 0.3, sweep: 0.9, width: 11, color: 0xffd0d0, core: 0xffffff, duration: 0.36, tilt: -0.9 });
    }
    await s.wait(0.12);
    bloodSpray(ctx, at, Math.PI / 2);
    await impact(ctx, at);
  },

  async bite(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const r = rad(ctx, t);
    lunge(ctx, t, 0.45);
    await s.wait(0.1);
    s.slash({ at: { x: at.x, y: at.y + u(ctx, r * 0.5) }, radius: r * 0.8, angle: -Math.PI / 2, sweep: 1.8, width: 14, color: 0xffffff, duration: 0.32 });
    s.slash({ at: { x: at.x, y: at.y - u(ctx, r * 0.5) }, radius: r * 0.8, angle: Math.PI / 2, sweep: 1.8, width: 14, color: 0xffffff, duration: 0.32, reverse: true });
    await s.wait(0.14);
    bloodSpray(ctx, at, -Math.PI / 2);
    await impact(ctx, at);
  },

  async unarmed(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const at = strikePoint(ctx, t);
    const a = angleTo(ctx.source, at);
    for (let i = 0; i < 2; i++) {
      const hitAt = polar(at, a + Math.PI / 2, u(ctx, (i ? 12 : -12)));
      s.streak({ from: polar(hitAt, a, -u(ctx, 70)), to: hitAt, color: 0xfff0d8, width: 7, duration: 0.14 });
      await s.wait(0.1);
      if (ctx.hit !== false) s.ring({ at: hitAt, from: 5, to: 38, width: 6, color: 0xffffff, duration: 0.22, layer: "top" });
    }
    await impact(ctx, at, { power: 0.9 });
  },

  async breath(ctx) {
    const s = ctx.stage;
    const t = aim(ctx);
    const a = angleTo(ctx.source, t);
    const length = Math.max(dist(ctx.source, t) * 1.1, u(ctx, 250));
    s.emit({ at: ctx.source, rate: 260, duration: 0.8, angle: a, spread: 0.7, speed: [length / ctx.stage.scale * 1.1, length / ctx.stage.scale * 1.5], drag: 0.6, turbulence: 150, life: [0.5, 0.8], size: [18, 32], color: ramp(ctx) === STEEL ? FIRE : ramp(ctx), alpha: [0.2, 1, 0] });
    await s.wait(0.5);
    await impact(ctx, t);
  },

  async shieldBlock(ctx) {
    const s = ctx.stage;
    const c = ctx.source;
    s.dome({ at: c, radius: rad(ctx, c) * 1.2, color: 0xd0e0ff, duration: 0.7, hex: false });
    s.slash({ at: c, radius: rad(ctx, c) * 1.1, angle: 0, sweep: 1.6, width: 14, color: 0xffffff, duration: 0.3 });
    await sparks(ctx, polar(c, 0, u(ctx, rad(ctx, c))), { count: 14, colours: [0xffffff, 0xffe07a] });
  }
};

// Group names used by the Equipage catalogue → recipe.
const GROUP_STYLE = {
  swords: "sword", axes: "axe", knives: "knife", polearms: "polearm", bludgeons: "bludgeon",
  bows: "bow", crossbows: "crossbow", staves: "staff", shields: "shieldBlock"
};

// Name fragments for NPC natural attacks and ungrouped weapons.
const NAME_STYLE = [
  [/claw|talon|rake|scratch|garra/i, "claw"],
  [/bite|fang|jaw|maw|mordida|presa/i, "bite"],
  [/breath|spit|spray|sopro|cuspe/i, "breath"],
  [/fist|punch|kick|slam|tail|unarmed|soco|chute|cauda|pancada|hoof|stomp|headbutt|ram/i, "unarmed"],
  [/horn|gore|sting|stinger|tentacle|tusk|beak|chifre|ferr/i, "polearm"],
  [/bow|arco/i, "bow"],
  [/crossbow|besta|gun|rifle|pistol/i, "crossbow"],
  [/spear|lance|pike|trident|halberd|glaive|javelin|lança/i, "polearm"],
  [/axe|machado|cleaver/i, "axe"],
  [/dagger|knife|kunai|adaga|faca|stiletto/i, "knife"],
  [/hammer|mace|club|maul|flail|martelo|maça|clava|staff|bo\b/i, "bludgeon"],
  [/wand|rod|sceptre|cetro|varinha|orb/i, "staff"],
  [/sword|blade|katana|sabre|saber|espada|lâmina|edge|dao|jian/i, "sword"]
];

export function weaponStyle(item) {
  const explicit = item?.flags?.["last-arc-analogue"]?.animation;
  if (explicit && WEAPON_RECIPES[explicit]) return explicit;
  const group = String(item?.system?.weaponGroup ?? "").toLowerCase();
  if (GROUP_STYLE[group]) return GROUP_STYLE[group];
  if (item?.type === "armor" && item?.system?.armorType === "shield") return "shieldBlock";
  const name = String(item?.name ?? "");
  for (const [pattern, style] of NAME_STYLE) if (pattern.test(name)) return style;
  const skill = String(item?.system?.weaponSkill ?? "");
  if (skill === "ranged") return "bow";
  if (skill === "unarmed") return "unarmed";
  if (skill === "spellcraft") return "staff";
  return "sword";
}
