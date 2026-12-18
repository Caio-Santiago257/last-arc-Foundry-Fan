/**
 * Monster and Aeon sheet ("Bestiary scan").
 *
 * buildCreatureContext() turns an NPC or Aeon actor into the flat view model
 * that templates/creature-sheet.hbs renders: portrait with HP/MP gauges,
 * attributes with modifiers, defences, protections, attacks, abilities,
 * spells, gear and loot, all on one page.
 *
 * registerBossBar() draws the boss HP bar across the top of the screen for
 * every client while a token of an actor marked as a boss is on the viewed
 * scene.
 */
import { DAMAGE_TYPES } from "./damage-chat.mjs";
import { resolveItemIcon } from "./item-icons.mjs";
import { RULE_STATUS_EFFECTS } from "./status-effects.mjs";

const SYSTEM_ID = "last-arc-analogue";
const ATTRIBUTE_KEYS = ["str", "vit", "agi", "int", "mnd", "cha"];
const ATTRIBUTE_NAMES = { str: "Strength", vit: "Vitality", agi: "Agility", int: "Intelligence", mnd: "Mind", cha: "Charisma" };
const ATTRIBUTE_ABBR = { str: "FOR", vit: "VIT", agi: "AGI", int: "INT", mnd: "MEN", cha: "CAR" };
/** Every Aeon is immune to these (Rules Cyclopedia, chapter 13 "Summoning Aeons"). */
export const AEON_UNIVERSAL_IMMUNITIES = ["confusion", "curse", "death effects", "disease", "fear effects", "mind effects", "paralysis", "poison", "silence", "sleep", "stuns", "toad"];
const PROTECTION_LABELS = {
  blind: "Blind", charm: "Charm", confusion: "Confusion", curse: "Curse", curses: "Curse", "death effects": "DeathEffects",
  disease: "Disease", drench: "Drench", fear: "Fear", "fear effects": "Fear", "mind effects": "MindEffects", oil: "Oil",
  paralysis: "Paralysis", petrify: "Petrify", poison: "Poison", silence: "Silence", sleep: "Sleep", slow: "Slow",
  stuns: "Stun", stun: "Stun", toad: "Toad", zombify: "Zombify", all: "All", physical: "Physical", elemental: "Elemental"
};

const n = (value, fallback = 0) => { const number = Number(value); return Number.isFinite(number) ? number : fallback; };
const signed = value => `${value >= 0 ? "+" : ""}${value}`;
const t = key => game.i18n.localize(`LA.Creature.${key}`);
const L = key => game.i18n.localize(key);

/** Gauge colour: above 70% green, 31–70% yellow, 30% or less red. */
export function hpState(percent) {
  return percent > 70 ? "high" : percent > 30 ? "mid" : "low";
}

function percentOf(resource) {
  const max = n(resource?.max);
  return max > 0 ? Math.max(0, Math.min(100, n(resource.value) / max * 100)) : 0;
}

function damageTypeLabel(type) {
  const key = String(type ?? "").toLowerCase();
  const entry = DAMAGE_TYPES.find(candidate => candidate.value === key);
  return entry ? L(entry.label) : (type || L("LA.DamageUnaspected"));
}

function protectionEntries(values) {
  const list = Array.isArray(values) ? values : String(values ?? "").split(/[,;\n]+/);
  const seen = new Set();
  const entries = [];
  for (const raw of list) {
    const text = String(raw ?? "").trim();
    if (!text) continue;
    const conditional = text.endsWith("*");
    const key = text.replace(/\*+$/, "").trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const damage = DAMAGE_TYPES.find(candidate => candidate.value === key);
    const statusKey = PROTECTION_LABELS[key];
    entries.push({
      label: damage ? L(damage.label) : statusKey ? t(`Prot.${statusKey}`) : text.replace(/\*+$/, ""),
      kind: damage ? "damage" : "status", type: damage ? key : "status", conditional
    });
  }
  return entries;
}

function parseDrops(text) {
  return String(text ?? "").split(/,(?![^()]*\))/).map(entry => entry.trim()).filter(Boolean).map(entry => {
    const match = entry.match(/^(.*?)\s*\((\d+)%\)\s*$/);
    const chance = match ? n(match[2]) : null;
    return { name: match ? match[1] : entry, chance, rarity: chance === null ? "" : chance <= 5 ? "rare" : chance <= 20 ? "uncommon" : "common" };
  });
}

const plain = html => String(html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/**
 * @param {ActorSheet} sheet
 * @param {object} deps  helpers owned by last-arc.mjs
 */
export function buildCreatureContext(sheet, { skillLabels, weaponSkillKey, weaponModeOf }) {
  const actor = sheet.actor;
  const system = actor.system;
  const isAeon = Boolean(system.aeon?.isAeon);
  const adversary = system.adversary ?? {};
  const aeon = system.aeon ?? {};
  const aeonLevel = Math.max(1, Math.min(10, n(aeon.summonerClassLevel, 1)));
  const aeonRow = isAeon ? (aeon.levels?.[aeonLevel - 1] ?? {}) : null;
  const isGM = game.user.isGM;
  const editable = sheet.isEditable;

  const hp = system.resources?.hp ?? {};
  const mp = system.resources?.mp ?? {};
  const hpPercent = percentOf(hp);
  const mpPercent = percentOf(mp);
  const isBoss = Boolean(actor.getFlag(SYSTEM_ID, "boss"));

  const tags = isAeon
    ? [L("LA.Aeon"), aeon.epithet, `${L("LA.Size")}: ${aeon.size}`, `${L("LA.Affinity")}: ${damageTypeLabel(aeon.affinity)}`].filter(Boolean)
    : [adversary.category || adversary.species, adversary.size, adversary.alignment, adversary.temperament].filter(Boolean);

  const speedParts = isAeon
    ? [aeon.speed?.land ? `${aeon.speed.land}` : "", aeon.speed?.fly ? `${t("Fly")} ${aeon.speed.fly}` : "", aeon.speed?.swim ? `${t("Swim")} ${aeon.speed.swim}` : ""].filter(Boolean)
    : [String(adversary.speedText || system.combat?.speed || "—")];

  const quickStats = [
    { key: "init", label: L("LA.Initiative"), value: system.combat?.initiativeDie || adversary.initiativeDie || "—", icon: "fa-bolt", roll: true },
    { key: "speed", label: L("LA.Speed"), value: speedParts.join(" · ") || "—", icon: "fa-shoe-prints" },
    { key: "dr", label: t("DR"), value: n(system.combat?.damageReduction), icon: "fa-shield-alt", hint: t("DRHint") },
    { key: "threshold", label: L("LA.BreakThreshold"), value: n(system.combat?.breakThreshold), icon: "fa-heart-broken", hint: t("ThresholdHint") }
  ];
  if (isAeon) quickStats.push({ key: "reach", label: L("LA.Reach"), value: aeon.reach ?? 1, icon: "fa-expand-arrows-alt" });

  const attributes = isAeon ? [] : ATTRIBUTE_KEYS.map(key => {
    const score = n(system.attributes?.[key]?.score, 10);
    const modifier = Math.floor((score - 10) / 2);
    return {
      key, score, modifier, modifierLabel: signed(modifier), abbr: ATTRIBUTE_ABBR[key],
      label: L(`LA.${ATTRIBUTE_NAMES[key]}`), hint: t(`AttrHint.${key}`),
      tone: modifier >= 3 ? "strong" : modifier <= -1 ? "weak" : "even"
    };
  });

  const flatFooted = isAeon ? n(aeonRow?.flatFootedRef, n(aeonRow?.ref)) : n(adversary.defences?.flatFootedRef, n(system.defences?.ref?.total));
  const defences = [
    { key: "ref", label: L("LA.Reflex"), value: n(system.defences?.ref?.total), sub: `${L("LA.FlatFooted")} ${flatFooted}` },
    { key: "fort", label: L("LA.Fortitude"), value: n(system.defences?.fort?.total), sub: "" },
    { key: "will", label: L("LA.Will"), value: n(system.defences?.will?.total), sub: "" }
  ];

  const gauge = n(system.combat?.breakGauge);
  const gaugeSteps = [0, 1, 2, 3, 4, 5].map(step => ({ step, active: step <= gauge && step > 0, current: step === gauge, bottom: step === 5 }));

  const protections = [
    { key: "immunities", label: L("LA.Immunities"), cls: "immune", icon: "fa-ban", entries: protectionEntries(system.combat?.immunities) },
    { key: "resistances", label: L("LA.Resistances"), cls: "resist", icon: "fa-shield-alt", entries: protectionEntries(system.combat?.resistances) },
    { key: "vulnerabilities", label: L("LA.Vulnerabilities"), cls: "weak", icon: "fa-crosshairs", entries: protectionEntries(system.combat?.vulnerabilities) }
  ];

  const skills = isAeon
    ? ["perception", "spellcraft", "unarmed"].map(key => ({ key, label: L(skillLabels[key] ?? key), value: signed(n(system.skills?.[key]?.total)), bonus: n(system.skills?.[key]?.total) }))
    : (adversary.skills ?? []).map(skill => {
      const bonus = n(skill.bonus) + n(system.combat?.breakGaugePenalty);
      return { key: skill.key, label: skill.name, value: signed(bonus), bonus };
    });

  // ── Attacks ────────────────────────────────────────────────────────────
  const weapons = actor.items.filter(item => item.type === "weapon");
  const staticWeapons = weapons.filter(item => item.system.npcStaticAttack || item.system.aeonPrimaryAttack);
  const staticNames = new Set(staticWeapons.map(item => item.name.toLowerCase()));
  const attackItems = staticWeapons.length ? [...staticWeapons, ...weapons.filter(item => !staticWeapons.includes(item) && !staticNames.has(item.name.toLowerCase()) && item.system.equipped)] : weapons;
  const attacks = attackItems.map(item => {
    const mode = weaponModeOf(item);
    let attack;
    let damage = item.system.damage?.formula || "—";
    let type = item.system.damage?.type || "unaspected";
    if (item.system.aeonPrimaryAttack && aeonRow) {
      attack = n(aeonRow.attack);
      damage = aeonRow.damage || damage;
      type = aeonRow.damageType || type;
    } else {
      const skillKey = weaponSkillKey(item);
      const skillTotal = n(system.skills?.[skillKey]?.total);
      const group = String(item.system.weaponGroup ?? "").toLowerCase();
      const unproficient = !item.system.npcStaticAttack && group && !(system.combat?.weaponProficiencies ?? []).includes(group);
      attack = skillTotal + n(item.system.attack?.bonus) + (unproficient ? -5 : 0);
      if (!item.system.npcStaticAttack && damage !== "—") {
        const flat = Math.floor(n(system.details?.level) / 2) + n(system.attributes?.str?.modifier) * (item.system.weaponSkill === "two-handed" ? 2 : mode === "ranged" ? 0 : 1);
        if (flat) damage = `${damage}${flat > 0 ? "+" : ""}${flat}`;
      }
    }
    const key = String(type).toLowerCase();
    return {
      id: item.id, name: item.name, img: resolveItemIcon(item.toObject()) ?? item.img,
      mode, modeLabel: L(mode === "ranged" ? "LA.Ranged" : "LA.Melee"), attack: signed(attack), damage,
      type: DAMAGE_TYPES.some(entry => entry.value === key) ? key : "unaspected", typeLabel: damageTypeLabel(type),
      count: item.system.aeonPrimaryAttack && n(aeonRow?.attacks) > 1 ? `×${n(aeonRow.attacks)}` : ""
    };
  });

  // ── Abilities, spells, technicks ───────────────────────────────────────
  const describe = item => plain(item.system.description) || plain(item.system.specialRules);
  const features = actor.items.filter(item => item.type === "feature");
  const abilityKind = item => item.system.automation?.kind === "aeonUltimate" ? "ultimate"
    : item.system.automation?.kind === "aeonAction" ? "action" : item.system.category === "Class Feature" ? "class" : "trait";
  const abilities = features.map(item => {
    const kind = abilityKind(item);
    const name = isAeon && aeon.name ? item.name.replace(new RegExp(`^${aeon.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\s*`), "") : item.name;
    return {
      id: item.id, name, img: resolveItemIcon(item.toObject()) ?? item.img, description: describe(item), kind,
      kindLabel: t(`AbilityKind.${kind}`), rollable: ["ultimate", "action"].includes(kind) || item.system.automation?.kind === "adversaryAbility"
    };
  }).sort((a, b) => (a.kind === "ultimate") - (b.kind === "ultimate"));

  const spells = actor.items.filter(item => item.type === "spell").map(item => ({
    id: item.id, name: item.name, img: resolveItemIcon(item.toObject()) ?? item.img,
    school: item.system.school || "", action: item.system.action || "", mp: n(item.system.mpCost),
    range: item.system.range || "", description: describe(item)
  })).sort((a, b) => a.mp - b.mp || a.name.localeCompare(b.name));
  const performances = actor.items.filter(item => item.type === "performance").map(item => ({
    id: item.id, name: item.name, img: resolveItemIcon(item.toObject()) ?? item.img, description: describe(item)
  }));
  const spellcraft = n(system.skills?.spellcraft?.total);

  const techniques = actor.items.filter(item => ["technick", "talent"].includes(item.type)).map(item => {
    const choice = item.system.selectedSkill || item.system.selectedWeaponGroup || "";
    const name = choice && !item.name.includes("(") ? `${item.name} (${choice})` : item.name;
    return { id: item.id, name, kind: item.type, description: describe(item) || item.name };
  });

  // ── Gear and drops ─────────────────────────────────────────────────────
  const gearTypes = ["weapon", "armor", "equipment", "other", "relic"];
  const gear = actor.items.filter(item => gearTypes.includes(item.type) && !item.system.npcStaticAttack && !item.system.aeonPrimaryAttack).map(item => {
    const details = [];
    if (item.type === "weapon" && item.system.damage?.formula) details.push(`${item.system.damage.formula} ${damageTypeLabel(item.system.damage.type)}`);
    if (item.type === "armor") {
      if (n(item.system.damageReduction)) details.push(`DR ${n(item.system.damageReduction)}`);
      if (n(item.system.reflexBonus)) details.push(`${L("LA.Reflex")} ${signed(n(item.system.reflexBonus))}`);
    }
    return {
      id: item.id, name: item.name, img: resolveItemIcon(item.toObject()) ?? item.img, type: item.type,
      typeLabel: L(`LA.ItemType.${item.type}`), equipped: Boolean(item.system.equipped), quantity: n(item.system.quantity, 1),
      detail: details.join(" · "), description: describe(item)
    };
  });
  const loot = parseDrops(adversary.loot);
  const steal = parseDrops(adversary.steal);

  const effects = [...actor.effects].map(effect => ({ id: effect.id, name: effect.name, img: effect.img }));

  return {
    isAeon, isGM, editable, isBoss,
    img: actor.img, defaultPortrait: !actor.img || /mystery-man|default/i.test(actor.img),
    name: actor.name, longName: actor.name.length > 20, tags,
    level: isAeon ? aeonLevel : n(adversary.level, n(system.details?.level, 1)),
    cr: isAeon ? null : adversary.cr ?? null,
    xp: isAeon ? null : n(adversary.xp),
    hp: { value: n(hp.value), max: n(hp.max), percent: hpPercent.toFixed(1), state: hpState(hpPercent), maxPath: isAeon ? "" : "system.adversary.hp" },
    mp: { value: n(mp.value), max: n(mp.max), percent: mpPercent.toFixed(1), maxPath: isAeon ? "" : "system.adversary.mp", none: n(mp.max) <= 0 },
    quickStats, attributes, defences, gauge, gaugeSteps,
    gaugePenalty: signed(n(system.combat?.breakGaugePenalty)),
    protections, dr: n(system.combat?.damageReduction),
    block: adversary.block || "", parry: adversary.parry || "",
    senses: isAeon ? "" : adversary.senses || "", languages: isAeon ? "" : adversary.languages || "",
    skills, attacks, abilities, spells, performances, spellcraft: signed(spellcraft), techniques,
    gear, loot, steal, hasDrops: loot.length > 0 || steal.length > 0,
    description: isAeon ? aeon.description || "" : adversary.description || plain(system.details?.biography),
    classLevels: adversary.classLevels || "",
    sourcePage: adversary.sourcePage || "",
    effects, statusOptions: RULE_STATUS_EFFECTS.map(effect => ({ id: effect.id, label: L(`LA.${effect.label}`) })),
    aeon: isAeon ? {
      level: aeonLevel, levels: Array.from({ length: 10 }, (_, index) => ({ level: index + 1, selected: index + 1 === aeonLevel })),
      summonCost: aeonLevel * 5, affinity: damageTypeLabel(aeon.affinity), affinityKey: String(aeon.affinity ?? "").toLowerCase(),
      rows: (aeon.levels ?? []).map((row, index) => ({
        ...row, level: index + 1, current: index + 1 === aeonLevel,
        spells: (aeon.spellProgression ?? []).filter(entry => entry.level === index + 1).flatMap(entry => entry.spells).join(", "),
        technicks: (aeon.technickProgression ?? []).filter(entry => entry.level === index + 1).flatMap(entry => entry.technicks).join(", ")
      }))
    } : null
  };
}

/** Sheet listeners that only the creature sheet has. */
export function activateCreatureListeners(sheet, html) {
  const actor = sheet.actor;
  html.find(".lac-gauge-step").on("click", async event => {
    event.preventDefault();
    if (!sheet.isEditable) return;
    const step = n(event.currentTarget.dataset.step);
    const current = n(actor.system.combat?.breakGauge);
    await actor.update({ "system.combat.breakGauge": step === current ? Math.max(0, step - 1) : step });
  });
  html.find(".lac-aeon-level").on("change", async event => {
    const level = Math.max(1, Math.min(10, n(event.currentTarget.value, 1)));
    await actor.update({ "system.aeon.summonerClassLevel": level });
  });
  html.find(".lac-boss-toggle").on("change", async event => {
    await actor.setFlag(SYSTEM_ID, "boss", event.currentTarget.checked);
  });
  html.find(".lac-expand").on("click", event => {
    if (event.target.closest("button, a, input, select")) return;
    event.currentTarget.classList.toggle("open");
  });
  html.find(".lac-heal-full").on("click", async event => {
    event.preventDefault();
    await actor.update({ "system.resources.hp.value": n(actor.system.resources.hp.max), "system.resources.mp.value": n(actor.system.resources.mp.max), "system.combat.breakGauge": 0, "system.combat.dead": false });
  });
  html.find(".lac-hp-input").on("change", event => {
    // Typing "-12" or "+8" adjusts the current value instead of replacing it.
    const input = event.currentTarget;
    const raw = String(input.value).trim();
    if (/^[+-]\d+$/.test(raw)) input.value = Math.max(0, n(input.dataset.current) + Number(raw));
  });
}

// ══ Boss HP bar ═══════════════════════════════════════════════════════════

let bossRoot = null;
const trail = new Map();

function bossTokens() {
  if (!canvas?.ready || !canvas.scene) return [];
  return canvas.tokens.placeables.filter(token => token.actor?.getFlag(SYSTEM_ID, "boss") && (game.user.isGM || !token.document.hidden)).slice(0, 3);
}

function renderBossBars() {
  if (!game.settings.get(SYSTEM_ID, "bossBar")) { bossRoot?.replaceChildren(); return; }
  if (!bossRoot) {
    bossRoot = document.createElement("div");
    bossRoot.id = "la-boss-bars";
    (document.getElementById("interface") ?? document.body).prepend(bossRoot);
  }
  const tokens = bossTokens();
  const seen = new Set();
  for (const token of tokens) {
    const id = token.document.uuid;
    seen.add(id);
    const actor = token.actor;
    const hp = actor.system.resources?.hp ?? {};
    const mp = actor.system.resources?.mp ?? {};
    const hpPct = percentOf(hp);
    const mpPct = percentOf(mp);
    const defeated = n(hp.value) <= 0 || actor.system.combat?.dead;
    let row = bossRoot.querySelector(`[data-boss="${CSS.escape(id)}"]`);
    if (!row) {
      row = document.createElement("div");
      row.className = "la-boss";
      row.dataset.boss = id;
      row.innerHTML = `<div class="la-boss-portrait"><img alt=""></div><div class="la-boss-body"><div class="la-boss-head"><span class="la-boss-tag"></span><span class="la-boss-name"></span><span class="la-boss-num"></span></div><div class="la-boss-hp"><div class="la-boss-trail"></div><div class="la-boss-fill"></div><div class="la-boss-ticks"></div></div><div class="la-boss-mp"><div class="la-boss-fill"></div></div></div>`;
      row.querySelector(".la-boss-tag").textContent = t("BossTag");
      bossRoot.append(row);
    }
    row.querySelector("img").src = token.document.texture?.src || actor.img;
    row.querySelector(".la-boss-name").textContent = token.document.name || actor.name;
    row.querySelector(".la-boss-num").textContent = game.user.isGM ? `${n(hp.value)} / ${n(hp.max)}` : `${Math.ceil(hpPct)}%`;
    row.dataset.state = hpState(hpPct);
    row.classList.toggle("defeated", Boolean(defeated));
    row.querySelector(".la-boss-hp .la-boss-fill").style.width = `${hpPct}%`;
    const trailEl = row.querySelector(".la-boss-trail");
    const previous = trail.get(id) ?? hpPct;
    // The pale "damage trail" catches up with the bar a moment later, like a JRPG boss gauge.
    if (hpPct < previous) { trailEl.style.transition = "none"; trailEl.style.width = `${previous}%`; void trailEl.offsetWidth; trailEl.style.transition = ""; }
    requestAnimationFrame(() => { trailEl.style.width = `${hpPct}%`; });
    trail.set(id, hpPct);
    const mpBar = row.querySelector(".la-boss-mp");
    mpBar.hidden = n(mp.max) <= 0;
    mpBar.querySelector(".la-boss-fill").style.width = `${mpPct}%`;
  }
  for (const row of [...bossRoot.children]) if (!seen.has(row.dataset.boss)) { trail.delete(row.dataset.boss); row.remove(); }
}

let pending = null;
const scheduleBossBars = () => { clearTimeout(pending); pending = setTimeout(() => { try { renderBossBars(); } catch (error) { console.warn("Last Arc | Boss bar failed", error); } }, 30); };

export function registerBossBar() {
  game.settings.register(SYSTEM_ID, "bossBar", {
    name: "LA.Creature.BossBarSetting", hint: "LA.Creature.BossBarSettingHint",
    scope: "client", config: true, type: Boolean, default: true, onChange: scheduleBossBars
  });
  for (const hook of ["canvasReady", "createToken", "deleteToken", "updateToken", "updateActor", "updateScene"]) Hooks.on(hook, scheduleBossBars);
}
