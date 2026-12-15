// Foundry glue for the Last Arc combat animations.
//
// The client that casts a spell or rolls an attack builds a small payload
// (token ids and positions, template geometry, hit/miss) and plays it; the
// same payload goes over the system socket so every connected client viewing
// that scene plays it too. Each player can switch animations off in the
// system settings ("Combat animations").
import { Stage } from "./vfx/engine.mjs";
import { spellRecipe, playSpellFizzle, SPELL_RECIPES } from "./vfx/spell-recipes.mjs";
import { WEAPON_RECIPES, weaponStyle } from "./vfx/weapon-recipes.mjs";

const SYSTEM_ID = "last-arc-analogue";
const SOCKET = `system.${SYSTEM_ID}`;
let stage = null;

function enabled() {
  try { return game.settings.get(SYSTEM_ID, "combatAnimations") !== false; } catch { return true; }
}

function intensity() {
  try { return Number(game.settings.get(SYSTEM_ID, "combatAnimationDensity")) || 1; } catch { return 1; }
}

function ensureStage() {
  if (!canvas?.ready) return null;
  const parent = canvas.interface ?? canvas.stage;
  if (stage && stage.parent === parent && !stage.root.destroyed) {
    stage.gridSize = canvas.grid?.size ?? stage.gridSize;
    stage.scale = stage.gridSize / 100;
    stage.density = intensity();
    return stage;
  }
  stage?.destroy();
  const view = canvas.app.view;
  stage = new Stage(parent, {
    gridSize: canvas.grid?.size ?? 100,
    density: intensity(),
    ticker: canvas.app.ticker,
    onShake: (x, y) => { view.style.transform = x || y ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` : ""; }
  });
  stage.root.zIndex = 1000;
  return stage;
}

function tokenPoint(token) {
  if (!token) return null;
  const object = token.object ?? token;
  const center = object.center ?? { x: object.x + object.w / 2, y: object.y + object.h / 2 };
  const radius = Math.max(20, Math.min(object.w ?? 100, object.h ?? 100) / 2);
  return { id: object.document?.id ?? object.id, x: center.x, y: center.y, r: radius };
}

// Live positions on the receiving client, falling back to the sender's.
function resolvePoint(entry) {
  if (!entry) return null;
  const token = entry.id ? canvas.tokens?.get(entry.id) : null;
  return token ? { ...tokenPoint(token), hit: entry.hit } : { ...entry };
}

function casterToken(actor) {
  const speakerToken = ChatMessage.getSpeaker({ actor })?.token;
  return (speakerToken && canvas.tokens?.get(speakerToken)) || actor?.getActiveTokens?.(false, false)?.find(token => token.scene?.id === canvas.scene?.id) || null;
}

async function playPayload(payload) {
  if (!enabled() || !payload || payload.sceneId !== canvas?.scene?.id) return;
  const s = ensureStage();
  if (!s) return;
  const source = resolvePoint(payload.source);
  if (!source) return;
  const targets = (payload.targets ?? []).map(resolvePoint).filter(Boolean);
  const ctx = {
    stage: s, source, targets, area: payload.area ?? null, destination: payload.destination ?? null,
    success: payload.success !== false, hit: payload.hit, critical: Boolean(payload.critical),
    damageType: String(payload.damageType ?? "").toLowerCase(),
    labels: { miss: game.i18n.localize("LA.AnimMiss"), critical: game.i18n.localize("LA.AnimCritical") }
  };
  try {
    if (payload.kind === "spell") {
      if (!ctx.success) return await playSpellFizzle(ctx, payload.school);
      return await spellRecipe(payload.name, payload)(ctx);
    }
    if (payload.kind === "weapon") return await (WEAPON_RECIPES[payload.style] ?? WEAPON_RECIPES.sword)(ctx);
  } catch (error) {
    console.error("Last Arc | Animation failed", error);
  }
}

function broadcast(payload) {
  try { game.socket?.emit(SOCKET, { type: "animation", payload }); } catch (error) { console.warn("Last Arc | Could not share animation", error); }
  return playPayload(payload);
}

/**
 * Animate a spell cast. targets: [{ token }] entries from the spell resolver.
 * area: template geometry from placeSpellAreaTemplate, in pixels.
 */
export function playSpellAnimation(item, actor, { targets = [], area = null, success = true } = {}) {
  if (!canvas?.ready || !item) return Promise.resolve();
  const source = tokenPoint(casterToken(actor));
  if (!source) return Promise.resolve();
  const damage = [...(item.system.automation?.effects ?? []), ...(item.system.automation?.tiers ?? []).flatMap(tier => tier.effects ?? [])].find(effect => effect?.type === "damage");
  let targetPoints = targets.map(entry => tokenPoint(entry.token ?? entry.actor?.getActiveTokens?.(false, false)?.[0])).filter(Boolean);
  if (!targetPoints.length && /self/.test(String(item.system.targetMode ?? ""))) targetPoints = [source];
  return broadcast({
    kind: "spell", sceneId: canvas.scene.id, name: item.name, school: item.system.school ?? "", targetMode: item.system.targetMode ?? "",
    damageType: damage?.damageType ?? "", source, targets: targetPoints, area, success
  });
}

/** Animate a weapon attack. total: the attack roll, compared to each target's Reflex. */
export function playWeaponAnimation(item, actor, { total = null, critical = false, targets = null } = {}) {
  if (!canvas?.ready || !item) return Promise.resolve();
  const source = tokenPoint(casterToken(actor));
  if (!source) return Promise.resolve();
  const tokens = (targets ?? [...(game.user?.targets ?? [])]).filter(token => token?.actor && token.scene?.id === canvas.scene.id).slice(0, 1);
  const targetPoints = tokens.map(token => {
    const defence = Number(token.actor.system.defences?.ref?.total ?? 10);
    return { ...tokenPoint(token), hit: total === null ? true : total > defence };
  });
  const damageType = String(item.system.damage?.type ?? "").toLowerCase().split(/\s+or\s+/)[0].trim();
  return broadcast({
    kind: "weapon", sceneId: canvas.scene.id, style: weaponStyle(item), damageType,
    source, targets: targetPoints, hit: targetPoints.length ? targetPoints[0].hit : true, critical
  });
}

/** Play any recipe by name from a macro: game.lastArc.animations.preview("Fireball"). */
async function preview(name) {
  const controlled = canvas.tokens?.controlled?.[0];
  const source = tokenPoint(controlled);
  if (!source) return ui.notifications.warn(game.i18n.localize("LA.AnimPreviewNeedsToken"));
  const targets = [...(game.user?.targets ?? [])].map(token => ({ ...tokenPoint(token), hit: true }));
  if (WEAPON_RECIPES[name]) return broadcast({ kind: "weapon", sceneId: canvas.scene.id, style: name, source, targets, hit: true });
  return broadcast({ kind: "spell", sceneId: canvas.scene.id, name, source, targets: targets.length ? targets : [source], success: true });
}

export function registerAnimations() {
  game.settings.register(SYSTEM_ID, "combatAnimations", {
    name: "LA.SettingCombatAnimations", hint: "LA.SettingCombatAnimationsHint",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(SYSTEM_ID, "combatAnimationDensity", {
    name: "LA.SettingAnimationDensity", hint: "LA.SettingAnimationDensityHint",
    scope: "client", config: true, type: Number, default: 1,
    choices: { 0.5: "LA.AnimDensityLow", 1: "LA.AnimDensityNormal", 1.5: "LA.AnimDensityHigh" }
  });
  Hooks.on("canvasTearDown", () => { stage?.destroy(); stage = null; });
  Hooks.once("ready", () => {
    game.socket?.on(SOCKET, message => {
      if (message?.type === "animation") playPayload(message.payload);
    });
    game.lastArc ??= {};
    game.lastArc.animations = { preview, spells: Object.keys(SPELL_RECIPES), weapons: Object.keys(WEAPON_RECIPES), playSpellAnimation, playWeaponAnimation };
  });
}
