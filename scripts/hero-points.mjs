/**
 * Hero Points (Rules Cyclopedia, Combat chapter).
 *
 * - Heroic characters (any base or advanced class level) gain 1 hero point per
 *   day, +1 at 6th level and every 5 levels thereafter (max 4 at 16th level).
 *   Technicks such as Heroic add to the daily total.
 * - An 8-hour rest restores the daily total.
 * - Once per turn, a hero point may reroll a d20, add 1d6 to a d20 result, or
 *   add 1d6 to one defence until the start of the character's next turn.
 *   These d6s explode. A hero point may also prevent death (handled in
 *   LastArcActor#applyDamage).
 * - Temporary hero points (Lucky Charm, Magnum Opus, Eternal Sonata) are spent
 *   first and expire on their own schedule.
 * - Refunds and gains: Caliburn, Carnwenhan, Aegis Armour, Tyrfing.
 */
const SYSTEM_ID = "last-arc-analogue";
const num = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const t = key => game.i18n.localize(key);
const tf = (key, data) => game.i18n.format(key, data);

/** Daily hero points granted by character level alone. */
export function heroPointsForLevel(level) {
  const value = Math.max(1, Math.floor(num(level, 1)));
  return Math.min(4, 1 + Math.floor((value - 1) / 5));
}

/** Called from LastArcActor#prepareDerivedData for characters. */
export function prepareHeroPoints(system, { heroic, bonus = 0 } = {}) {
  const heroPoints = system.resources.heroPoints;
  heroPoints.max = heroic ? heroPointsForLevel(system.details?.level) + Math.max(0, num(bonus)) : 0;
  heroPoints.temporary = Array.isArray(heroPoints.temporary) ? heroPoints.temporary : [];
  heroPoints.temp = heroPoints.temporary.length;
  heroPoints.available = Math.max(0, num(heroPoints.value)) + heroPoints.temp;
}

const equippedItem = (actor, name) => actor.items.find(item => item.name.toLowerCase() === name.toLowerCase()
  && (item.system.equipped || !(item.type === "armor" || item.system.equippable)));
const hasTalent = (actor, name) => actor.items.some(item => ["talent", "feature"].includes(item.type) && item.name.toLowerCase() === name.toLowerCase());
const hasFaeLuck = actor => {
  const race = actor.items.find(item => item.type === "race")?.name ?? actor.system.details?.race ?? "";
  return /grassrunner|halfling/i.test(race);
};

function currentTurnKey() {
  const combat = game.combat;
  return combat?.started ? `${combat.id}:${combat.round}:${combat.turn}` : "";
}

function combatantFor(actor) {
  const combat = game.combat;
  if (!combat) return null;
  const token = actor.getActiveTokens(false, false)[0];
  return combat.combatants.find(entry => entry.actorId === actor.id && (!token || entry.tokenId === token.id)) ?? null;
}

/** Grant a temporary hero point. expires: "encounter" | "nextTurnEnd" (of the source). */
export async function grantTemporaryHeroPoint(actor, { source = "", expires = "encounter", sourceActor = null } = {}) {
  if (!actor || actor.type !== "character") return;
  const combat = game.combat;
  const sourceCombatant = sourceActor ? combatantFor(sourceActor) : combatantFor(actor);
  const entry = { id: foundry.utils.randomID(), source, expires, combatId: combat?.id ?? "" };
  if (expires === "nextTurnEnd" && combat && sourceCombatant) Object.assign(entry, { combatantId: sourceCombatant.id, round: combat.round, turn: combat.turn });
  const temporary = [...(actor.system.resources.heroPoints?.temporary ?? []), entry];
  await actor.update({ "system.resources.heroPoints.temporary": temporary });
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="la-hero-card"><h3><i class="fas fa-star"></i> ${t("LA.HeroPointTemporaryGained")}</h3><p>${esc(source)}</p></div>` });
}

/** Grant a regular hero point (e.g. Tyrfing). Not capped: the book grants it outright. */
export async function grantHeroPoint(actor, source) {
  if (!actor || actor.type !== "character") return;
  await actor.update({ "system.resources.heroPoints.value": num(actor.system.resources.heroPoints?.value) + 1 });
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="la-hero-card"><h3><i class="fas fa-star"></i> ${t("LA.HeroPointGained")}</h3><p>${esc(source)}</p></div>` });
}

/** Spend one hero point (temporary first). Returns false if none is available. */
export async function consumeHeroPoint(actor) {
  const heroPoints = actor.system.resources.heroPoints ?? {};
  const temporary = [...(heroPoints.temporary ?? [])];
  const update = {};
  if (temporary.length) {
    temporary.shift();
    update["system.resources.heroPoints.temporary"] = temporary;
  } else if (num(heroPoints.value) > 0) update["system.resources.heroPoints.value"] = num(heroPoints.value) - 1;
  else return false;
  const turnKey = currentTurnKey();
  if (turnKey) update[`flags.${SYSTEM_ID}.heroPointTurn`] = turnKey;
  await actor.update(update);
  return true;
}

/** Restore the daily total after an 8-hour rest. */
export function heroPointRestUpdate(actor) {
  return { "system.resources.heroPoints.value": Math.max(num(actor.system.resources.heroPoints?.value), num(actor.system.resources.heroPoints?.max)) };
}

/** Sheet entry point: choose how to spend a hero point. */
export async function promptSpendHeroPoint(actor) {
  if (!actor || actor.type !== "character") return;
  const heroPoints = actor.system.resources.heroPoints ?? {};
  if (num(heroPoints.available) <= 0) return ui.notifications.warn(t("LA.HeroPointNone"));
  const turnKey = currentTurnKey();
  if (turnKey && actor.getFlag(SYSTEM_ID, "heroPointTurn") === turnKey) return ui.notifications.warn(t("LA.HeroPointOncePerTurn"));
  const refundHints = [
    equippedItem(actor, "Caliburn") && t("LA.HeroPointCaliburnHint"),
    equippedItem(actor, "Carnwenhan") && t("LA.HeroPointCarnwenhanHint"),
    equippedItem(actor, "Aegis Armour") && t("LA.HeroPointAegisHint"),
    hasFaeLuck(actor) && t("LA.HeroPointFaeLuckHint")
  ].filter(Boolean);
  const content = `<form class="la-hero-form">
    <p class="la-hero-available">${tf("LA.HeroPointAvailable", { value: num(heroPoints.value), temp: num(heroPoints.temp), max: num(heroPoints.max) })}</p>
    <fieldset class="la-hero-options">
      <label class="la-hero-option"><input type="radio" name="use" value="add" checked><span><b>${t("LA.HeroPointAddD6")}</b><small>${t("LA.HeroPointAddD6Hint")}</small></span></label>
      <label class="la-hero-option"><input type="radio" name="use" value="reroll"><span><b>${t("LA.HeroPointReroll")}</b><small>${t("LA.HeroPointRerollHint")}</small></span></label>
      <label class="la-hero-option"><input type="radio" name="use" value="defence"><span><b>${t("LA.HeroPointDefence")}</b><small>${t("LA.HeroPointDefenceHint")}</small></span>
        <select name="defence"><option value="fort">${t("LA.Fortitude")}</option><option value="ref">${t("LA.Reflex")}</option><option value="will">${t("LA.Will")}</option></select></label>
      <label class="la-hero-option"><input type="radio" name="use" value="other"><span><b>${t("LA.HeroPointOther")}</b><small>${t("LA.HeroPointOtherHint")}</small></span></label>
    </fieldset>
    <label class="la-hero-attack"><input type="checkbox" name="attack"> ${t("LA.HeroPointOnAttack")}</label>
    ${refundHints.length ? `<ul class="la-hero-hints">${refundHints.map(hint => `<li>${esc(hint)}</li>`).join("")}</ul>` : ""}
  </form>`;
  const choice = await new Promise(resolve => new Dialog({
    title: t("LA.HeroPointSpend"), content,
    buttons: {
      spend: { icon: '<i class="fas fa-star"></i>', label: t("LA.HeroPointSpendButton"), callback: html => resolve({ use: html.find("[name=use]:checked").val(), defence: html.find("[name=defence]").val(), attack: html.find("[name=attack]").prop("checked") }) },
      cancel: { label: t("LA.Cancel"), callback: () => resolve(null) }
    },
    default: "spend", close: () => resolve(null)
  }, { width: 460 }).render(true));
  if (!choice) return;
  if (!await consumeHeroPoint(actor)) return ui.notifications.warn(t("LA.HeroPointNone"));
  const speaker = ChatMessage.getSpeaker({ actor });
  const d6 = hasFaeLuck(actor) ? "1d6rr1x6" : "1d6x6";
  const refunds = [];
  if (choice.attack && ["add", "reroll"].includes(choice.use)) {
    if (equippedItem(actor, "Caliburn")) refunds.push({ key: "caliburn", label: t("LA.HeroPointRefundCaliburn") });
    if (equippedItem(actor, "Carnwenhan")) refunds.push({ key: "carnwenhan", label: t("LA.HeroPointRefundCarnwenhan") });
  }
  if (choice.use === "defence" && equippedItem(actor, "Aegis Armour")) refunds.push({ key: "aegis", label: t("LA.HeroPointRefundAegis") });
  const refundButtons = refunds.map(entry => `<button type="button" class="la-hero-refund" data-actor-uuid="${actor.uuid}" data-refund="${entry.key}"><i class="fas fa-undo"></i> ${esc(entry.label)}</button>`).join("");
  const flags = { [SYSTEM_ID]: { heroPointSpend: { actorUuid: actor.uuid, use: choice.use, refunded: false } } };
  if (choice.use === "add" || choice.use === "reroll" || choice.use === "defence") {
    const roll = await (new Roll(choice.use === "reroll" ? "1d20" : d6)).evaluate();
    let flavor = `<div class="la-hero-card"><h3><i class="fas fa-star"></i> ${t("LA.HeroPoint")}: ${t(choice.use === "reroll" ? "LA.HeroPointReroll" : choice.use === "add" ? "LA.HeroPointAddD6" : "LA.HeroPointDefence")}</h3>`;
    if (choice.use === "defence") {
      const label = t(choice.defence === "fort" ? "LA.Fortitude" : choice.defence === "ref" ? "LA.Reflex" : "LA.Will");
      const combat = game.combat;
      const combatant = combatantFor(actor);
      const expiresAfter = combat?.started && combatant ? { combatId: combat.id, combatantId: combatant.id, round: combat.round, turn: combat.turn } : null;
      await actor.createEmbeddedDocuments("ActiveEffect", [{
        name: `${t("LA.HeroPoint")}: +${roll.total} ${label}`, img: "icons/svg/aura.svg", disabled: false, duration: {}, changes: [],
        flags: { [SYSTEM_ID]: { performanceEffect: { side: "self", defenceBonuses: { [choice.defence]: roll.total }, description: tf("LA.HeroPointDefenceEffect", { value: roll.total, defence: label }), expiresAfter } } }
      }]);
      flavor += `<p>${tf("LA.HeroPointDefenceEffect", { value: roll.total, defence: esc(label) })}</p>`;
    } else flavor += `<p>${t(choice.use === "reroll" ? "LA.HeroPointRerollResult" : "LA.HeroPointAddResult")}</p>`;
    flavor += `${refundButtons}</div>`;
    await roll.toMessage({ speaker, flavor, flags });
  } else {
    await ChatMessage.create({ speaker, flags, content: `<div class="la-hero-card"><h3><i class="fas fa-star"></i> ${t("LA.HeroPoint")}: ${t("LA.HeroPointOther")}</h3>${refundButtons}</div>` });
  }
}

/* ── Chat: refund buttons ────────────────────────────────────────────── */
function bindRefundButtons(message, element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root) return;
  const data = message.getFlag(SYSTEM_ID, "heroPointSpend");
  for (const button of root.querySelectorAll(".la-hero-refund")) {
    if (button.dataset.laBound) continue;
    button.dataset.laBound = "1";
    if (data?.refunded) { button.disabled = true; button.classList.add("used"); continue; }
    button.addEventListener("click", async event => {
      event.preventDefault();
      const actor = await fromUuid(button.dataset.actorUuid);
      if (!actor?.isOwner) return ui.notifications.warn(t("LA.HeroPointRefundOwner"));
      if (message.getFlag(SYSTEM_ID, "heroPointSpend")?.refunded) return;
      button.disabled = true;
      await actor.update({ "system.resources.heroPoints.value": num(actor.system.resources.heroPoints?.value) + 1, [`flags.${SYSTEM_ID}.-=heroPointTurn`]: null });
      if (message.isOwner) await message.setFlag(SYSTEM_ID, "heroPointSpend", { ...data, refunded: true });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="la-hero-card"><h3><i class="fas fa-undo"></i> ${t("LA.HeroPointRefunded")}</h3><p>${esc(button.textContent.trim())}</p></div>` });
    });
  }
}

/* ── Gains from rolls: Lucky Charm and Magnum Opus ─────────────────────── */
function naturalD20Results(message) {
  const results = [];
  for (const roll of message.rolls ?? []) {
    for (const die of roll.dice ?? []) {
      if (die.faces !== 20) continue;
      for (const result of die.results ?? []) if (result.active !== false && !result.discarded) results.push(result.result);
    }
  }
  return results;
}

async function onRollMessage(message) {
  if (message.author?.id !== game.user.id && message.user?.id !== game.user.id) return;
  if (message.getFlag(SYSTEM_ID, "heroPointSpend")) return;
  const naturals = naturalD20Results(message);
  if (!naturals.length) return;
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if (!actor || actor.type !== "character" || !actor.isOwner) return;
  const best = Math.max(...naturals);
  if (best === 20 && equippedItem(actor, "Lucky Charm")) await grantTemporaryHeroPoint(actor, { source: "Lucky Charm", expires: "encounter" });
  const flavor = String(message.flavor ?? "");
  const performCheck = flavor.includes(t("LA.PerformCheck")) || flavor.includes(t("LA.PerformInstrument"));
  if (best >= 19 && performCheck && hasTalent(actor, "Magnum Opus")) await grantTemporaryHeroPoint(actor, { source: "Magnum Opus", expires: "encounter" });
}

/* ── Tyrfing: gain a hero point when you kill a creature ───────────────── */
async function onDamageApplied({ target, payload }) {
  if (!target || !payload?.source?.actorUuid) return;
  const dead = target.system.combat?.dead || num(target.system.resources?.hp?.value) <= 0;
  if (!dead) return;
  const source = await fromUuid(payload.source.actorUuid).catch(() => null);
  if (!source || source === target || !equippedItem(source, "Tyrfing")) return;
  if (!/tyrfing/i.test(String(payload.flavor ?? ""))) return;
  await grantHeroPoint(source, `Tyrfing — ${target.name}`);
  const curse = await (new Roll("1d6")).evaluate();
  await curse.toMessage({ speaker: ChatMessage.getSpeaker({ actor: source }), flavor: `<div class="la-hero-card"><h3>Tyrfing</h3><p>${t(curse.total === 6 ? "LA.TyrfingCurseShift" : "LA.TyrfingCurseSafe")}</p></div>` });
}

/* ── Expiry of temporary hero points ───────────────────────────────────── */
async function expireTemporary(combat, { ended = false } = {}) {
  if (!game.user?.isGM) return;
  const actors = new Set([...(combat?.combatants ?? []).map(entry => entry.actor), ...(game.actors?.contents ?? [])].filter(actor => actor?.type === "character"));
  for (const actor of actors) {
    const temporary = actor.system.resources?.heroPoints?.temporary ?? [];
    if (!temporary.length) continue;
    const keep = temporary.filter(entry => {
      if (entry.combatId && entry.combatId !== combat.id) return true;
      if (ended) return false;
      if (entry.expires !== "nextTurnEnd" || !entry.combatantId) return true;
      // "Until the end of your next turn": expire once the turn order moves past the source's slot in the following round.
      const sourceIndex = combat.turns.findIndex(turn => turn.id === entry.combatantId);
      if (sourceIndex < 0) return false;
      if (combat.round > entry.round + 1) return false;
      return !(combat.round === entry.round + 1 && combat.turn > sourceIndex);
    });
    if (keep.length !== temporary.length) await actor.update({ "system.resources.heroPoints.temporary": keep });
  }
}

/* ── Daily total changes: first class level, level-ups, Heroic ─────────── */
// Character level is derived from class items, so watch those items (and
// technicks such as Heroic) and add any increase of the daily maximum to the
// current pool. The last maximum seen is kept in a flag.
const MAX_FLAG = "heroPointMaxSeen";
const HERO_SOURCES = ["class", "advanced-class", "technick", "talent"];

async function syncHeroPointMax(item, userId) {
  if (userId !== game.user.id || !HERO_SOURCES.includes(item.type)) return;
  const actor = item.parent;
  if (actor?.documentName !== "Actor" || actor.type !== "character") return;
  const max = num(actor.system.resources.heroPoints?.max);
  const value = num(actor.system.resources.heroPoints?.value);
  const seen = actor.getFlag(SYSTEM_ID, MAX_FLAG);
  const classCount = actor.items.filter(entry => ["class", "advanced-class"].includes(entry.type)).length;
  if (seen === undefined || seen === null) {
    // First class: start the day with a full pool.
    const update = { [`flags.${SYSTEM_ID}.${MAX_FLAG}`]: max };
    if (classCount === 1 && ["class", "advanced-class"].includes(item.type) && value < max) update["system.resources.heroPoints.value"] = max;
    return actor.update(update);
  }
  if (max === num(seen)) return;
  const update = { [`flags.${SYSTEM_ID}.${MAX_FLAG}`]: max };
  if (max > num(seen)) update["system.resources.heroPoints.value"] = Math.min(max, value + (max - num(seen)));
  else if (value > max) update["system.resources.heroPoints.value"] = max;
  return actor.update(update);
}

export function registerHeroPoints() {
  for (const hook of ["createItem", "updateItem", "deleteItem"]) {
    Hooks.on(hook, (item, ...rest) => { syncHeroPointMax(item, rest.at(-1)).catch(error => console.error("Last Arc | hero points", error)); });
  }
  Hooks.on("renderChatMessage", bindRefundButtons);
  Hooks.on("renderChatMessageHTML", bindRefundButtons);
  Hooks.on("createChatMessage", message => { onRollMessage(message).catch(error => console.error("Last Arc | hero point roll hook", error)); });
  Hooks.on("lastArcDamageApplied", data => { onDamageApplied(data).catch(error => console.error("Last Arc | Tyrfing hook", error)); });
  Hooks.on("updateCombat", (combat, changed) => { if ("turn" in changed || "round" in changed) expireTemporary(combat); });
  Hooks.on("deleteCombat", combat => expireTemporary(combat, { ended: true }));
}
