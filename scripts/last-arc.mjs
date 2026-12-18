import { registerSpellChatControls, rollSpell } from "./spells.mjs";
import { playWeaponAnimation, registerAnimations } from "./animations.mjs";
import { rollPerformance } from "./performances.mjs";
import { promptLastResort, studyLastResortRelic, useLastResort } from "./last-resorts.mjs";
import { DAMAGE_TYPES, postDamageRoll, registerDamageChatControls } from "./damage-chat.mjs";
import { resolveItemIcon } from "./item-icons.mjs";
import { registerIconMigration } from "./icon-migration.mjs";
import { chooseFromGallery, chooseTalentFromTrees, showLevelUpBanner } from "./level-up-ui.mjs";
import { registerUISoundSettings } from "./ui-sounds.mjs";
import { TALENT_TREE_DESCRIPTIONS } from "./talent-tree-catalog.mjs";
import { canUseMancer, offerCharacterMancer, openCharacterMancer, registerCharacterMancer } from "./character-mancer.mjs";
import { heroPointRestUpdate, prepareHeroPoints, promptSpendHeroPoint, registerHeroPoints } from "./hero-points.mjs";
import { activateCreatureListeners, AEON_UNIVERSAL_IMMUNITIES, buildCreatureContext, registerBossBar } from "./creature-sheet.mjs";
import { RULE_STATUS_EFFECTS, actionBlockReason, actorImmuneToStatus, actorHasStatus, breakConfusionOnAllyAttack, createRuleStatus, registerRuleStatusEffects, statusAttackPenalty, statusDefencePenalty, statusHealingCap, statusManaCap, statusRollFormula, statusSkillPenalty, wakeFromDamage } from "./status-effects.mjs";

const ATTRIBUTES = ["str", "vit", "agi", "int", "mnd", "cha"];
/** Break Gauge steps that a recovery action or a short rest cannot remove. */
function persistentBreakFloor(actor) {
  const injuries = (actor.system.combat?.injuries ?? []).filter(injury => injury.type === "injury").length;
  return Math.min(5, injuries + Math.max(0, Math.floor(safeNumber(actor.system.combat?.persistentSteps))));
}
const LEVEL_XP = [0, 0, 1000, 3000, 6000, 10000, 15000, 21000, 28000, 36000, 45000, 55000, 66000, 78000, 91000, 105000, 120000, 136000, 153000, 171000, 190000];
const WEAPON_GROUPS = ["axes", "bludgeons", "bows", "crossbows", "knives", "polearms", "staves", "swords"];
const WEAPON_SKILLS = new Set(["one-handed", "two-handed", "light-weapon", "ranged", "unarmed"]);
const SKILLS = {
  "one-handed": "str", "two-handed": "str", "light-weapon": "agi", ranged: "agi", unarmed: "str",
  acrobatics: "agi", alchemy: "int", athletics: "str", deception: "cha", disable: "agi",
  "lore-terrestrial": "int", "lore-mystic": "int", "lore-occult": "int", medicine: "int", perception: "mnd",
  perform: "cha", persuasion: "cha", pilot: "agi", ride: "agi", smithing: "int", spellcraft: "mnd", stealth: "agi", survival: "mnd"
};
const ITEM_TYPES = ["race", "class", "advanced-class", "spell", "performance", "talent", "technick", "weapon", "armor", "equipment", "feature", "last-resort", "relic", "other"];
const CLASS_TALENT_TREES = {
  Bard: ["Academic", "Dancer", "Mediator", "Minstrel"],
  Initiate: ["Animist", "Cleric", "Devotee", "Occultist"],
  Mage: ["Arcanist", "Conjurer", "Elementalist", "Illusionist"],
  Ranger: ["Archer", "Hunter", "Scout", "Tamer"],
  Rogue: ["Charlatan", "Cutthroat", "Footpad", "Saboteur", "Thief"],
  Warrior: ["Barbarian", "Defender", "Fighter", "Uhlan"]
};
const ATTRIBUTE_LABELS = { str: "LA.Strength", vit: "LA.Vitality", agi: "LA.Agility", int: "LA.Intelligence", mnd: "LA.Mind", cha: "LA.Charisma" };
const SKILL_LABELS = {
  "one-handed": "LA.OneHanded", "two-handed": "LA.TwoHanded", "light-weapon": "LA.LightWeapon", ranged: "LA.Ranged", unarmed: "LA.Unarmed",
  acrobatics: "LA.Acrobatics", alchemy: "LA.Alchemy", athletics: "LA.Athletics", deception: "LA.Deception", disable: "LA.Disable",
  "lore-terrestrial": "LA.LoreTerrestrial", "lore-mystic": "LA.LoreMystic", "lore-occult": "LA.LoreOccult", medicine: "LA.Medicine", perception: "LA.Perception",
  perform: "LA.Perform", persuasion: "LA.Persuasion", pilot: "LA.Pilot", ride: "LA.Ride", smithing: "LA.Smithing", spellcraft: "LA.Spellcraft", stealth: "LA.Stealth", survival: "LA.Survival"
};
const SKILL_ICONS = {
  "one-handed": "fa-hand-paper", "two-handed": "fa-hands", "light-weapon": "fa-feather", ranged: "fa-bullseye", unarmed: "fa-fist-raised",
  acrobatics: "fa-running", alchemy: "fa-flask", athletics: "fa-dumbbell", deception: "fa-mask", disable: "fa-lock",
  "lore-terrestrial": "fa-book-open", "lore-mystic": "fa-book-open", "lore-occult": "fa-book-open", medicine: "fa-medkit", perception: "fa-eye",
  perform: "fa-theater-masks", persuasion: "fa-comments", pilot: "fa-compass", ride: "fa-horse", smithing: "fa-hammer", spellcraft: "fa-magic", stealth: "fa-user-secret", survival: "fa-tree"
};
const CONDITION_IMMUNITY_TYPES = [
  ["blinded", "LA.ConditionBlinded"], ["charmed", "LA.ConditionCharmed"], ["confused", "LA.ConditionConfused"],
  ["cursed", "LA.ConditionCursed"], ["dazed", "LA.ConditionDazed"], ["deafened", "LA.ConditionDeafened"],
  ["diseased", "LA.ConditionDiseased"], ["frightened", "LA.ConditionFrightened"], ["grappled", "LA.ConditionGrappled"],
  ["paralyzed", "LA.ConditionParalyzed"], ["poisoned", "LA.ConditionPoisoned"], ["prone", "LA.ConditionProne"],
  ["restrained", "LA.ConditionRestrained"], ["silenced", "LA.ConditionSilenced"], ["stunned", "LA.ConditionStunned"],
  ["unconscious", "LA.ConditionUnconscious"]
].map(([value, label]) => ({ value, label }));

function safeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function armourPenaltyForSkill(key, attribute, penalty) {
  if (!penalty) return 0;
  return ["str", "agi"].includes(attribute) || ["alchemy", "smithing", "spellcraft", "perform"].includes(key) ? penalty : 0;
}

function signed(value) { return `${value >= 0 ? "+" : ""}${value}`; }

function prepareAeonDerivedData(actor, system) {
  const level = Math.max(1, Math.min(10, Math.floor(safeNumber(system.aeon.summonerClassLevel, 1))));
  const row = system.aeon.levels?.[level - 1] ?? system.aeon.levels?.[0] ?? {};
  system.details.level = Math.max(1, safeNumber(system.aeon.summonerCharacterLevel, level));
  system.details.nextLevel = 0;
  system.details.xp = 0;
  system.details.className = "Aeon";
  system.details.advancedClass = "";
  system.details.aeonClassLevel = level;
  system.halfLevel = Math.floor(system.details.level / 2);
  for (const key of ATTRIBUTES) {
    system.attributes[key] ??= { score: 10 };
    system.attributes[key].modifier = Math.floor((safeNumber(system.attributes[key].score, 10) - 10) / 2);
  }
  const oldHP = system.resources.hp ?? {};
  const oldMP = system.resources.mp ?? {};
  system.resources.hp = { value: Math.min(safeNumber(oldHP.value, row.hp), row.hp), max: row.hp, baseMax: row.hp };
  system.resources.mp = { value: Math.min(safeNumber(oldMP.value, row.mp), row.mp), max: row.mp };
  system.defences = {
    fort: { ...(system.defences?.fort ?? {}), base: 0, attributeMod: 0, classBonus: 0, total: row.fort },
    ref: { ...(system.defences?.ref ?? {}), base: 0, attributeMod: 0, classBonus: 0, total: row.ref },
    will: { ...(system.defences?.will ?? {}), base: 0, attributeMod: 0, classBonus: 0, total: row.will }
  };
  for (const [key, attribute] of Object.entries(SKILLS)) {
    const skill = system.skills[key] ?? {};
    system.skills[key] = { ...skill, attribute, trained: true, halfLevel: 0, attributeMod: 0, misc: 0, total: safeNumber(row.skills?.[key]) };
  }
  system.combat.baseDamageReduction = row.dr;
  system.combat.damageReduction = row.dr;
  system.combat.physicalDamageReduction = 0;
  system.combat.elementalDamageReduction = 0;
  system.combat.creatureSize = system.aeon.size;
  system.combat.speed = safeNumber(system.aeon.speed?.land);
  system.combat.baseSpeed = system.combat.speed;
  system.combat.flightSpeed = safeNumber(system.aeon.speed?.fly);
  system.combat.swimSpeed = safeNumber(system.aeon.speed?.swim);
  system.combat.reach = safeNumber(system.aeon.reach);
  system.combat.initiativeDie = "1d20";
  system.combat.immunities = [...new Set([...AEON_UNIVERSAL_IMMUNITIES, ...(system.aeon.immunities ?? [])])];
  system.combat.resistances = [...new Set([...(system.aeon.resistances ?? []), ...(system.aeon.dragonphaseResistance ? [system.aeon.dragonphaseResistance] : [])])];
  system.combat.vulnerabilities = system.aeon.vulnerabilities ?? [];
  const fomalhautSpellDefence = system.aeon.aeonId === "fomalhaut" ? 5 : 0;
  system.combat.performanceSpellDefenceBonuses = { fort: fomalhautSpellDefence, ref: fomalhautSpellDefence, will: fomalhautSpellDefence };
  system.combat.breakGauge = Math.max(0, Math.min(5, Math.floor(safeNumber(system.combat.breakGauge))));
  system.combat.breakGaugePenalty = [0, -1, -2, -5, -10, -10][system.combat.breakGauge];
  system.combat.breakThreshold = safeNumber(row.fort) + ({ large: 5, huge: 10, gargantuan: 20, colossal: 50 }[system.aeon.size] ?? 0);
  system.initiative = { total: row.attack };
  return system;
}

function prepareAdversaryDerivedData(system, actor) {
  const adversary = system.adversary ??= {};
  adversary.isAdversary = true;
  system.details.level = Math.max(1, safeNumber(adversary.level, safeNumber(system.details.level, 1)));
  system.details.nextLevel = 0;
  system.details.xp = safeNumber(adversary.xp);
  system.combat.initiativeDie = adversary.initiativeDie || system.combat.initiativeDie || "1d10";
  system.combat.speed = safeNumber(adversary.speedText?.match(/\d+/)?.[0], safeNumber(system.combat.speed));
  system.combat.baseSpeed = system.combat.speed;
  if (actorHasStatus(actor, "slowed")) system.combat.speed = Math.max(1, Math.floor(system.combat.speed / 2));
  system.combat.damageReduction = safeNumber(adversary.damageReduction, safeNumber(system.combat.damageReduction));
  system.combat.baseDamageReduction = system.combat.damageReduction;
  system.combat.breakThreshold = safeNumber(adversary.breakThreshold, safeNumber(system.defences?.fort?.total, 10));
  system.combat.immunities = adversary.immunities ?? system.combat.immunities ?? [];
  system.combat.resistances = adversary.resistances ?? system.combat.resistances ?? [];
  system.combat.vulnerabilities = adversary.weaknesses ?? system.combat.vulnerabilities ?? [];
  system.combat.breakGauge = Math.max(0, Math.min(5, Math.floor(safeNumber(system.combat.breakGauge))));
  const gaugePenalty = [0, -1, -2, -5, -10, -10][system.combat.breakGauge];
  system.combat.breakGaugePenalty = gaugePenalty;
  for (const key of ATTRIBUTES) {
    const attribute = system.attributes[key] ??= { score: 10 };
    attribute.score = safeNumber(adversary.attributes?.[key], safeNumber(attribute.score, 10));
    attribute.modifier = Math.floor((attribute.score - 10) / 2);
    attribute.checkModifier = attribute.modifier + gaugePenalty;
  }
  system.defences ??= {};
  const defenceKeys = { ref: "ref", fort: "fort", will: "will" };
  for (const [key, sourceKey] of Object.entries(defenceKeys)) {
    const record = system.defences[key] ??= {};
    const printed = safeNumber(adversary.defences?.[sourceKey], safeNumber(record.total, 10));
    record.base = printed;
    record.attributeMod = 0;
    record.classBonus = 0;
    const flatFooted = key === "ref" && (actorHasStatus(actor, "petrified") || actorHasStatus(actor, "sleeping"));
    record.total = Math.max(0, (flatFooted ? safeNumber(adversary.defences?.flatFootedRef, printed) : printed) + gaugePenalty - statusDefencePenalty(actor));
  }
  const skillValues = new Map((adversary.skills ?? []).filter(skill => skill.key).map(skill => [skill.key, safeNumber(skill.bonus)]));
  for (const [key, attribute] of Object.entries(SKILLS)) {
    const skill = system.skills[key] ?? {};
    const printed = skillValues.get(key);
    system.skills[key] = {
      ...skill, attribute, trained: printed !== undefined || Boolean(skill.trained), halfLevel: 0,
      attributeMod: 0, classSkill: false, total: (printed ?? safeNumber(skill.total)) + gaugePenalty + statusSkillPenalty(actor, key)
    };
  }
  const hp = system.resources.hp ?? {};
  const maxHP = Math.max(1, safeNumber(adversary.hp, safeNumber(hp.max, 1)));
  let effectiveMaxHP = maxHP;
  if (actorHasStatus(actor, "withering")) effectiveMaxHP = Math.min(effectiveMaxHP, Math.floor(maxHP / 2));
  if (actorHasStatus(actor, "diseased")) effectiveMaxHP = Math.min(effectiveMaxHP, safeNumber(hp.value, maxHP));
  system.resources.hp = { ...hp, max: effectiveMaxHP, baseMax: maxHP, value: Math.min(effectiveMaxHP, Math.max(0, safeNumber(hp.value, maxHP))) };
  const mp = system.resources.mp ?? {};
  const maxMP = Math.max(0, safeNumber(adversary.mp, safeNumber(mp.max)));
  const effectiveMaxMP = actorHasStatus(actor, "dim") ? Math.min(maxMP, Math.floor(maxMP / 2)) : maxMP;
  system.resources.mp = { ...mp, max: effectiveMaxMP, baseMax: maxMP, value: Math.min(effectiveMaxMP, Math.max(0, safeNumber(mp.value, maxMP))) };
  system.initiative = { total: 0 };
  system.combat.passivePerception = safeNumber(adversary.passivePerception, 10);
  system.combat.unconscious = system.combat.breakGauge >= 5 || (system.resources.hp.value <= 0 && !system.combat.dead);
  system.inventory ??= {};
}

let aeonSpellDocuments;
let aeonTechnickDocuments;

async function getAeonGrantSource(kind, name) {
  if (kind === "spell") {
    if (!aeonSpellDocuments) {
      const packs = ["magick-black", "magick-blue", "magick-green", "magick-red", "magick-white"].map(id => game.packs.get(`last-arc-analogue.${id}`)).filter(Boolean);
      aeonSpellDocuments = (await Promise.all(packs.map(pack => pack.getDocuments()))).flat();
    }
    return aeonSpellDocuments.find(entry => entry.name.toLowerCase() === name.toLowerCase()) ?? null;
  }
  if (!aeonTechnickDocuments) {
    const pack = game.packs.get("last-arc-analogue.technicks");
    aeonTechnickDocuments = pack ? await pack.getDocuments() : [];
  }
  const match = name.match(/^([^(]+?)(?:\s*\((.+)\))?$/);
  const baseName = match?.[1]?.trim() ?? name;
  const selection = match?.[2]?.trim() ?? "";
  const source = aeonTechnickDocuments.find(entry => entry.name.toLowerCase() === baseName.toLowerCase());
  if (!source) return null;
  const data = source.toObject();
  delete data._id;
  if (/^weapon proficiency$/i.test(baseName)) data.system.selectedWeaponGroup = selection;
  if (/^skill focus$/i.test(baseName)) data.system.selectedSkill = selection;
  data.name = name;
  return data;
}

async function syncAeonProgression(aeonActor, classLevel, characterLevel) {
  if (!aeonActor?.system?.aeon?.isAeon) return;
  const aeon = aeonActor.system.aeon;
  const level = Math.max(1, Math.min(10, Math.floor(safeNumber(classLevel, 1))));
  const row = aeon.levels[level - 1];
  const oldHP = aeonActor.system.resources.hp;
  const oldMP = aeonActor.system.resources.mp;
  const hpIncrease = Math.max(0, row.hp - safeNumber(oldHP.max));
  const mpIncrease = Math.max(0, row.mp - safeNumber(oldMP.max));
  await aeonActor.update({
    "system.aeon.summonerClassLevel": level,
    "system.aeon.summonerCharacterLevel": Math.max(1, safeNumber(characterLevel, level)),
    "system.details.level": Math.max(1, safeNumber(characterLevel, level)),
    "system.resources.hp.max": row.hp,
    "system.resources.hp.baseMax": row.hp,
    "system.resources.hp.value": Math.min(row.hp, safeNumber(oldHP.value) + hpIncrease),
    "system.resources.mp.max": row.mp,
    "system.resources.mp.value": Math.min(row.mp, safeNumber(oldMP.value) + mpIncrease),
    "system.combat.damageReduction": row.dr,
    "system.combat.baseDamageReduction": row.dr,
    "system.combat.creatureSize": aeon.size,
    "system.combat.baseSpeed": safeNumber(aeon.speed?.land),
    "system.combat.immunities": aeon.immunities ?? [],
    "system.combat.resistances": aeon.resistances ?? [],
    "system.combat.vulnerabilities": aeon.vulnerabilities ?? []
  });
  const attack = aeonActor.items.find(item => item.type === "weapon" && item.system.aeonPrimaryAttack);
  if (attack) await attack.update({ name: `${aeon.name} Natural Attack`, "system.damage.formula": row.damage, "system.damage.type": row.damageType });
  const wanted = new Map();
  for (const unlock of aeon.spellProgression ?? []) if (unlock.level <= level) for (const name of unlock.spells) wanted.set(`spell:${name}`, { kind: "spell", name, level: unlock.level });
  for (const unlock of aeon.technickProgression ?? []) if (unlock.level <= level) for (const name of unlock.technicks) wanted.set(`technick:${name}`, { kind: "technick", name, level: unlock.level });
  const existingGranted = aeonActor.items.filter(item => item.flags?.["last-arc-analogue"]?.aeonGranted);
  const keep = new Set(wanted.keys());
  const stale = existingGranted.filter(item => !keep.has(`${item.flags["last-arc-analogue"].aeonGranted.kind}:${item.flags["last-arc-analogue"].aeonGranted.name}`));
  if (stale.length) await aeonActor.deleteEmbeddedDocuments("Item", stale.map(item => item.id));
  const existingKeys = new Set(aeonActor.items.filter(item => item.flags?.["last-arc-analogue"]?.aeonGranted).map(item => `${item.flags["last-arc-analogue"].aeonGranted.kind}:${item.flags["last-arc-analogue"].aeonGranted.name}`));
  const additions = [];
  for (const [key, metadata] of wanted) {
    if (existingKeys.has(key)) continue;
    const source = await getAeonGrantSource(metadata.kind, metadata.name);
    if (!source) { console.warn(`Last Arc | Aeon progression references missing ${metadata.kind}: ${metadata.name}`); continue; }
    const data = source.toObject ? source.toObject() : source;
    delete data._id;
    delete data.folder;
    data.flags ??= {};
    data.flags["last-arc-analogue"] = { ...(data.flags["last-arc-analogue"] ?? {}), aeonGranted: metadata };
    if (metadata.kind === "spell") data.system.aeonEntity = aeon.spellOwners?.[metadata.name] ?? "";
    additions.push(data);
  }
  if (additions.length) await aeonActor.createEmbeddedDocuments("Item", additions);
}

async function clearAeonSummonTokens(effect) {
  const summon = effect.getFlag("last-arc-analogue", "aeonSummon");
  if (!summon) return;
  const activeGM = game.users?.activeGM ?? game.users?.find(user => user.isGM && user.active);
  if (activeGM && activeGM.id !== game.user?.id) return;
  const scene = game.scenes.get(summon.sceneId);
  if (scene && summon.tokenIds?.length) await scene.deleteEmbeddedDocuments("Token", summon.tokenIds).catch(error => console.warn("Last Arc | Could not remove expired Aeon tokens", error));
}

async function rollAeonBasicAttack(item, actor) {
  const aeon = actor.system.aeon;
  const row = aeon.levels[Math.max(0, safeNumber(aeon.summonerClassLevel, 1) - 1)];
  const targets = [...(game.user?.targets ?? [])].filter(token => token.actor);
  if (!targets.length) return ui.notifications.warn(game.i18n.localize("LA.SelectAeonActionTarget"));
  let lastRoll;
  for (let index = 0; index < Math.max(1, safeNumber(row.attacks, 1)); index++) {
    const attack = await (new Roll(`1d20 + ${safeNumber(row.attack)}`, actor.getRollData())).evaluate();
    await attack.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${game.i18n.localize("LA.AttackRoll")}: ${foundry.utils.escapeHTML(aeon.name)} (${index + 1}/${Math.max(1, safeNumber(row.attacks, 1))})` });
    const damage = await (new Roll(row.damage, { ...actor.getRollData(), level: safeNumber(aeon.summonerClassLevel) })).evaluate();
    const hits = targets.filter(token => attack.total > safeNumber(token.actor.system.defences?.ref?.total, 10));
    playWeaponAnimation(item, actor, { total: attack.total, targets }).catch(() => {});
    if (hits.length) await postDamageRoll(damage, { speaker: ChatMessage.getSpeaker({ actor }), flavor: `${foundry.utils.escapeHTML(aeon.name)} — ${game.i18n.localize("LA.Attack")} ${index + 1}`, type: row.damageType, targetTokens: hits });
    else await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${foundry.utils.escapeHTML(aeon.name)}: ${game.i18n.localize("LA.AeonUltimateMiss")}</p>` });
    lastRoll = damage;
  }
  return lastRoll;
}

async function rollAeonAction(item, actor) {
  const aeon = actor.system.aeon;
  const actionId = item.system.automation?.actionId;
  const row = aeon.levels[Math.max(0, safeNumber(aeon.summonerClassLevel, 1) - 1)];
  let targets = [...(game.user?.targets ?? [])].filter(token => token.actor);
  if (!targets.length) return ui.notifications.warn(game.i18n.localize("LA.SelectAeonActionTarget"));
  if (actionId !== "swarmAttack") targets = targets.slice(0, 1);
  if (actionId === "gnawxiousBite" && !targets.some(token => token.actor.effects.some(effect => effect.statuses?.has?.("pinned") || effect.name.toLowerCase().includes("pin")))) {
    return ui.notifications.warn(game.i18n.localize("LA.GnawxiousBiteRequiresPin"));
  }
  const addDamageDie = formula => formula.replace(/(\d*)d(\d+)/i, (_match, count, die) => `${Math.max(1, Number(count || 1) + 1)}d${die}`);
  const baseFormula = actionId === "gnawxiousBite" ? "1d8" : actionId === "razorGale" ? addDamageDie(row.damage) : row.damage;
  const attack = await (new Roll(`1d20 + ${safeNumber(row.attack)}`, actor.getRollData())).evaluate();
  await attack.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${game.i18n.localize("LA.AttackRoll")}: ${foundry.utils.escapeHTML(item.name)}` });
  const outcomes = [];
  for (const token of targets) {
    const defence = safeNumber(token.actor.system.defences?.ref?.total, 10);
    const success = attack.total > defence;
    const targetSize = String(token.actor.system.combat?.creatureSize ?? token.actor.system.details?.raceSize ?? "medium").toLowerCase();
    const formula = actionId === "swarmAttack" && ["large", "huge", "gargantuan", "colossal"].includes(targetSize) ? addDamageDie(baseFormula) : baseFormula;
    const damage = success ? await (new Roll(formula, { ...actor.getRollData(), level: safeNumber(aeon.summonerClassLevel) })).evaluate() : null;
    if (success) {
      await postDamageRoll(damage, {
        speaker: ChatMessage.getSpeaker({ actor }), flavor: `${foundry.utils.escapeHTML(item.name)} — ${foundry.utils.escapeHTML(token.actor.name)}`,
        type: actionId === "gnawxiousBite" ? "piercing" : row.damageType, targetTokens: [token]
      });
      if (actionId === "gnawxiousBite") {
        const chance = safeNumber(aeon.summonerClassLevel) >= 6 ? 100 : safeNumber(aeon.summonerClassLevel) >= 2 ? 75 : 50;
        if (Math.random() * 100 < chance) await applyAeonCondition(token.actor, actor, "poisoned");
      }
    }
    outcomes.push(`${foundry.utils.escapeHTML(token.actor.name)}: ${success ? game.i18n.localize("LA.Hit") : game.i18n.localize("LA.AeonUltimateMiss")}${success ? ` (${damage.total} ${game.i18n.localize("LA.Damage")})` : ""}`);
  }
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${foundry.utils.escapeHTML(item.name)}:</strong></p><ul>${outcomes.map(outcome => `<li>${outcome}</li>`).join("")}</ul>` });
  return attack;
}

async function applyAeonCondition(target, source, condition) {
  const immunityValues = [target.system.combat?.immunities, target.system.combat?.equipmentImmunities]
    .flatMap(value => Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]+/))
    .map(value => String(value).trim().toLowerCase().replace(/[ _-]/g, ""));
  const normalized = condition.toLowerCase().replace(/[ _-]/g, "");
  if (immunityValues.includes("all") || immunityValues.includes(normalized)) return false;
  if (target.effects.some(effect => effect.getFlag("last-arc-analogue", "aeonCondition") === condition)) return true;
  await target.createEmbeddedDocuments("ActiveEffect", [{
    name: `${source.system.aeon.name}: ${condition}`, img: "icons/svg/aura.svg", origin: source.uuid, changes: [],
    statuses: [condition], flags: { "last-arc-analogue": { aeonCondition: condition, aeonSource: source.system.aeon.aeonId } }
  }]);
  return true;
}

async function unsummonAeon(actor) {
  const effects = actor.effects.filter(effect => effect.getFlag("last-arc-analogue", "aeonSummon"));
  if (effects.length) await actor.deleteEmbeddedDocuments("ActiveEffect", effects.map(effect => effect.id));
  const companions = canvas.tokens.placeables.filter(token => token.actor?.id === actor.id);
  if (companions.length) await canvas.scene.deleteEmbeddedDocuments("Token", companions.map(token => token.id));
}

async function rollAeonUltimate(item, actor) {
  const aeon = actor.system.aeon;
  const row = aeon.levels[Math.max(0, safeNumber(aeon.summonerClassLevel, 1) - 1)];
  const defence = item.system.automation.attackDefence ?? "ref";
  const aeonTokens = actor.getActiveTokens(true, true).filter(token => token.scene?.id === canvas?.scene?.id);
  const maxDistance = 6 * safeNumber(canvas.grid?.size, 100);
  let targets = [...(game.user?.targets ?? [])].filter(token => token.actor && token.scene?.id === canvas?.scene?.id);
  if (!targets.length) {
    targets = canvas.tokens.placeables.filter(token => token.actor && token.document.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY
      && aeonTokens.some(origin => {
        const ax = origin.document.x + origin.w / 2, ay = origin.document.y + origin.h / 2;
        const tx = token.document.x + token.w / 2, ty = token.document.y + token.h / 2;
        return Math.hypot(tx - ax, ty - ay) <= maxDistance;
      }));
  }
  if (!targets.length) return ui.notifications.warn(game.i18n.localize("LA.SelectAeonUltimateTargets"));
  const attack = await (new Roll(`1d20 + ${safeNumber(row.attack)}`, actor.getRollData())).evaluate();
  await attack.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${game.i18n.localize("LA.AeonUltimate")}: ${foundry.utils.escapeHTML(item.name)}` });
  const level = safeNumber(aeon.summonerClassLevel, 1);
  const dice = level >= 10 ? 10 : level >= 6 ? 8 : 6;
  const isCesspool = aeon.aeonId === "betelgeuse";
  const formula = `${dice}d6 + ${level}`;
  let damageRoll = null;
  if (!isCesspool) damageRoll = await (new Roll(formula, { ...actor.getRollData(), level })).evaluate();
  if (damageRoll) await damageRoll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${foundry.utils.escapeHTML(aeon.name)} — ${game.i18n.localize("LA.AeonUltimateDamage")} (${formula}; ${item.system.automation.damageType})` });
  const outcomes = [];
  for (const token of targets) {
    const total = safeNumber(token.actor.system.defences?.[defence]?.total, 10);
    const success = attack.total > total;
    if (isCesspool && success) {
      const conditions = ["slowed", "poisoned", "diseased", "blinded"];
      if (level >= 6) conditions.push("silenced");
      if (level >= 10) conditions.push("paralysed");
      for (const condition of conditions) await applyAeonCondition(token.actor, actor, condition);
      outcomes.push(`${foundry.utils.escapeHTML(token.actor.name)}: ${conditions.join(", ")}`);
      continue;
    }
    if (!damageRoll) { outcomes.push(`${foundry.utils.escapeHTML(token.actor.name)}: ${game.i18n.localize("LA.AeonUltimateMiss")}`); continue; }
    const amount = success ? damageRoll.total : Math.floor(damageRoll.total / 2);
    await postDamageRoll(damageRoll, {
      speaker: ChatMessage.getSpeaker({ actor }), amount, type: item.system.automation.damageType,
      flavor: `${foundry.utils.escapeHTML(aeon.name)} — ${foundry.utils.escapeHTML(token.actor.name)} (${success ? game.i18n.localize("LA.Hit") : game.i18n.localize("LA.HalfDamage")})`,
      targetTokens: [token]
    });
    outcomes.push(`${foundry.utils.escapeHTML(token.actor.name)}: ${amount} ${game.i18n.localize("LA.Damage")}`);
  }
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${game.i18n.localize("LA.AeonUltimate")}:</strong></p><ul>${outcomes.map(outcome => `<li>${outcome}</li>`).join("")}</ul>` });
  await unsummonAeon(actor);
  return damageRoll ?? attack;
}

function weaponSkillKey(item) {
  const weaponGroup = String(item.system.weaponGroup ?? "").toLowerCase();
  return item.system.weaponSkill || (weaponGroup === "bows" || weaponGroup === "crossbows" ? "ranged" : weaponGroup === "staves" ? "spellcraft" : "one-handed");
}

function weaponModeOf(item) {
  const weaponGroup = String(item.system.weaponGroup ?? "").toLowerCase();
  return ["bows", "crossbows"].includes(weaponGroup) || /ranged|range|distance/i.test(String(item.system.range ?? "")) ? "ranged" : "melee";
}

/**
 * Weapon chat card: a short description with Attack and Damage buttons, so
 * the hit is rolled first and the damage only when the attack lands.
 */
async function postItemCard(item, actor) {
  const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
  const t = key => game.i18n.localize(key);
  const skillKey = weaponSkillKey(item);
  const subtitle = [item.system.category || item.system.weaponGroup, t(SKILL_LABELS[skillKey] ?? skillKey), item.system.range].filter(Boolean).map(esc).join(" · ");
  const description = item.system.specialRules || item.system.description || "";
  const damage = item.system.damage?.formula || item.system.roll?.formula || "";
  const damageType = itemDamageType(item);
  const proficient = actor.type === "npc" || !item.system.weaponGroup || actor.system.combat.weaponProficiencies?.includes(String(item.system.weaponGroup).toLowerCase());
  const tags = [
    damage && `${esc(damage)} ${esc(damageType)}`,
    item.system.attack?.bonus ? `${t("LA.WeaponBonus")} ${signed(safeNumber(item.system.attack.bonus))}` : "",
    item.system.weaponSize,
    item.system.equipped ? t("LA.Equipped") : t("LA.NotEquipped"),
    proficient ? t("LA.Proficient") : t("LA.UnproficientPenalty")
  ].filter(Boolean).map(tag => `<span class="la-card-tag">${esc(tag)}</span>`).join("");
  const content = `<div class="la-item-card" data-item-uuid="${esc(item.uuid)}" data-actor-uuid="${esc(actor.uuid)}">
    <header class="la-card-header"><img src="${esc(resolveItemIcon(item.toObject()))}" alt=""><div><h3>${esc(item.name)}</h3><span class="la-card-sub">${subtitle}</span></div></header>
    ${description ? `<details class="la-card-desc"><summary>${t("LA.Description")}</summary><p>${esc(description)}</p></details>` : ""}
    <div class="la-card-buttons">
      <button type="button" data-la-card="attack"><i class="fas fa-dice-d20"></i> ${t("LA.Attack")}</button>
      ${damage ? `<button type="button" data-la-card="damage"><i class="fas fa-droplet"></i> ${t("LA.Damage")}</button>` : ""}
    </div>
    <footer class="la-card-tags">${tags}</footer>
  </div>`;
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { "last-arc-analogue": { itemCard: true } } });
}

function bindItemCard(message, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const card = root?.querySelector?.(".la-item-card");
  if (!card || card.dataset.laBound) return;
  card.dataset.laBound = "1";
  for (const button of card.querySelectorAll("[data-la-card]")) {
    button.addEventListener("click", async event => {
      event.preventDefault();
      const item = await fromUuid(card.dataset.itemUuid);
      if (!item?.isOwner) return ui.notifications.warn(game.i18n.localize("LA.ItemCardNotOwner"));
      button.disabled = true;
      try {
        if (button.dataset.laCard === "attack") {
          const result = await item.rollAttack();
          if (result && message.isOwner) await message.setFlag("last-arc-analogue", "naturalTwenty", result.naturalTwenty);
        } else {
          await item.rollDamage({ naturalTwenty: !!message.getFlag("last-arc-analogue", "naturalTwenty") });
        }
      } catch (error) {
        console.error(`Last Arc | Item card ${button.dataset.laCard} failed`, error);
        ui.notifications.error(game.i18n.localize("LA.ItemRollFailed"));
      } finally { button.disabled = false; }
    });
  }
}

function itemDamageType(item) {
  const type = String(item.system.damage?.type ?? item.system.damageType ?? "unaspected");
  if (!/^see text$/i.test(type)) return type;
  const choice = String(item.system.specialRules ?? "").match(/your choice of ([^.]+?)(?: damage|\.|$)/i)?.[1] ?? "";
  const options = DAMAGE_TYPES.map(entry => entry.value).filter(value => new RegExp(`\\b${value}\\b`, "i").test(choice));
  return options.length ? options.join(" or ") : "unaspected";
}

function activeMeleeStrike(actor) {
  const types = { "Scorching Strike": "fire", "Gelid Strike": "cold", "Galvanic Strike": "electric" };
  const diceCount = value => {
    if (Number.isFinite(Number(value))) return Math.max(0, Math.floor(Number(value)));
    const match = String(value ?? "").match(/(?:\+\s*)?(\d*)\s*d\s*6\b/i);
    return match ? Math.max(1, Number(match[1]) || 1) : 0;
  };
  const effects = [...(actor?.effects ?? [])].filter(effect => !effect.disabled).reverse();
  for (const effect of effects) {
    const metadata = effect.getFlag("last-arc-analogue", "spellChange");
    const legacyChange = effect.changes?.find(change => change.key === "system.combat.meleeDamageBonus");
    const spellName = effect.getFlag("last-arc-analogue", "spellName") ?? Object.keys(types).find(name => effect.name?.startsWith(`${name}:`));
    if (!spellName || !types[spellName]) continue;
    const change = legacyChange?.value ?? effect.changes?.find(entry => entry.key === "system.combat.meleeDamageBonus")?.value;
    if (metadata?.key && metadata.key !== "system.combat.meleeDamageBonus" && !legacyChange) continue;
    const dice = diceCount(metadata?.value ?? change ?? effect.name?.match(/\+(\d+d6)/i)?.[1]);
    if (dice) return { name: spellName, dice, type: metadata?.damageType ?? types[spellName] };
  }
  return null;
}

function formatTechnickPrerequisites(system = {}) {
  const requirements = system.prerequisites ?? {};
  const parts = [];
  for (const [key, minimum] of Object.entries(requirements.attributes ?? {})) parts.push(`${game.i18n.localize(ATTRIBUTE_LABELS[key] ?? key)} ${minimum}+`);
  if (requirements.characterLevel) parts.push(`${game.i18n.localize("LA.CharacterLevel")} ${requirements.characterLevel}+`);
  for (const key of requirements.skills ?? []) parts.push(`${game.i18n.localize(SKILL_LABELS[key] ?? key)} (${game.i18n.localize("LA.Trained")})`);
  if (requirements.anySkills?.length) parts.push(game.i18n.localize("LA.AnyPerformanceTrained"));
  if (requirements.technicks?.length) parts.push(requirements.technicks.join(", "));
  return parts.join("; ");
}

function describePerformanceEffect(effect = {}) {
  if (effect.type === "damage") return `${effect.formula} ${game.i18n.localize("LA.Damage")} (${game.i18n.localize("LA.Unaspected")})`;
  if (effect.type === "mpDamage") return `${effect.formula} MP ${game.i18n.localize("LA.Lost")}`;
  if (effect.type === "debuff") return effect.defence === "all" ? game.i18n.localize("LA.PerformanceAllDefencesMinusTwo")
    : effect.defence === "attacksAndSkills" ? game.i18n.localize("LA.PerformanceAttacksSkillsMinusTwo")
      : `${game.i18n.localize(`LA.${effect.defence === "fort" ? "Fortitude" : "Will"}`)} ${signed(effect.value)}`;
  const bonuses = effect.bonuses ?? {};
  if (bonuses.damageDice) {
    const modeLabel = bonuses.damageDice.weaponMode === "ranged" ? "LA.Ranged" : "LA.Melee";
    return `+1d${bonuses.damageDice.die} ${game.i18n.localize("LA.Damage")} (${game.i18n.localize(modeLabel)})`;
  }
  if (bonuses.weaponSkillBonus) return `${signed(bonuses.weaponSkillBonus)} ${game.i18n.localize("LA.WeaponSkills")}`;
  if (bonuses.skillBonus?.value) return `${signed(bonuses.skillBonus.value)} ${game.i18n.localize("LA.EligibleSkillChecks")}`;
  if (bonuses.skillBonuses?.spellcraft) return `${signed(bonuses.skillBonuses.spellcraft)} ${game.i18n.localize("LA.Spellcraft")}`;
  if (bonuses.spellDefenceBonuses?.ref) return `${signed(bonuses.spellDefenceBonuses.ref)} ${game.i18n.localize("LA.Reflex")} ${game.i18n.localize("LA.AgainstSpells")}`;
  if (bonuses.defenceBonuses?.ref) return `${signed(bonuses.defenceBonuses.ref)} ${game.i18n.localize("LA.Reflex")} ${game.i18n.localize("LA.Defence")}`;
  if (bonuses.substituteDefence?.will) return `${game.i18n.localize("LA.UsePerformAsWill")}`;
  if (bonuses.substituteDefence?.fort) return `${game.i18n.localize("LA.UsePerformAsFort")}`;
  return game.i18n.localize("LA.PerformanceEffectSummary");
}

Hooks.once("init", () => {
  // Every Dialog opened in a Last Arc world (rest, damage, protections, choices,
  // confirmations) uses the system's Crystal Twilight dialog theme. Foundry
  // fires render hooks per class name, so listen for Dialog and DialogV2.
  const themeDialog = (_application, html) => {
    const element = html instanceof HTMLElement ? html : html?.[0];
    const app = element?.closest?.(".window-app, .application") ?? element;
    app?.classList.add("last-arc-dialog", "la-jrpg-dialog");
    element?.classList.add("last-arc-dialog-content");
    // The theme adds padding after Foundry measured the auto height, so
    // re-measure or the buttons get clipped below the window.
    if (typeof Dialog !== "undefined" && _application instanceof Dialog && typeof _application.options?.height !== "number") {
      requestAnimationFrame(() => { if (_application.rendered) _application.setPosition({ height: "auto" }); });
    }
  };
  Hooks.on("renderDialog", themeDialog);
  Hooks.on("renderDialogV2", themeDialog);
  registerHeroPoints();
  registerAnimations();
  registerUISoundSettings();
  registerIconMigration();
  registerCharacterMancer();
  // Game paused banner: Last Arc emblem instead of Foundry's spinning clockwork.
  const themePause = (_app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const pause = root?.id === "pause" ? root : root?.querySelector?.("#pause") ?? document.getElementById("pause");
    if (!pause) return;
    pause.classList.add("la-pause");
    const img = pause.querySelector("img");
    if (img) { img.src = "systems/last-arc-analogue/assets/ui/pause-emblem.png?v=2"; img.classList.remove("fa-spin"); }
  };
  Hooks.on("renderGamePause", themePause);
  Hooks.on("renderPause", themePause);
  Hooks.on("renderChatMessage", bindItemCard);
  Hooks.on("renderChatMessageHTML", bindItemCard);
  registerDamageChatControls();
  registerSpellChatControls();
  registerRuleStatusEffects();
  registerBossBar();
  Hooks.on("renderChatMessage", (_message, html) => applyImageFallbacks(html));
  Hooks.on("renderChatMessage", (message, html) => applyRollAuthor(message, html));
  CONFIG.Actor.documentClass = LastArcActor;
  CONFIG.Item.documentClass = LastArcItem;
  CONFIG.Combatant.documentClass = LastArcCombatant;
  CONFIG.Combat.documentClass = LastArcCombat;
  CONFIG.Actor.trackableAttributes = {
    character: { bar: ["resources.hp", "resources.mp"], value: ["details.level"] },
    npc: { bar: ["resources.hp", "resources.mp"], value: ["details.level"] }
  };
  Hooks.on("updateCombat", (combat, changes) => {
    if (changes.turn === undefined && changes.round === undefined) return;
    const activeActor = combat.combatants.get(combat.combatantId)?.actor;
    if (!activeActor) return;
    if (safeNumber(activeActor.system.combat?.shieldBlocksThisTurn)) activeActor.update({ "system.combat.shieldBlocksThisTurn": 0 });
    const expiredStrikes = activeActor.effects.filter(effect => effect.getFlag("last-arc-analogue", "spellChange")?.expiresAtNextTurnFor === activeActor.id);
    const activeGM = game.users?.activeGM ?? game.users?.find(user => user.isGM && user.active);
    if (expiredStrikes.length && (activeActor.isOwner || !activeGM || activeGM.id === game.user?.id)) activeActor.deleteEmbeddedDocuments("ActiveEffect", expiredStrikes.map(effect => effect.id));
  });
  Hooks.on("deleteActiveEffect", effect => clearAeonSummonTokens(effect).catch(error => console.error("Last Arc | Failed to clear an expired Aeon summon", error)));
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("last-arc-analogue", LastArcActorSheet, { types: ["character"], makeDefault: true, label: "LA.CharacterSheet" });
  Actors.registerSheet("last-arc-analogue", LastArcNPCSheet, { types: ["npc"], makeDefault: true, label: "LA.NPCSheet" });
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("last-arc-analogue", LastArcItemSheet, { makeDefault: true, label: "LA.ItemSheet" });
  loadTemplates(["systems/last-arc-analogue/templates/item-list.hbs"]);
});

class LastArcActor extends Actor {
  prepareDerivedData() {
    super.prepareDerivedData();
    const system = this.system;
    if (system.aeon?.isAeon) {
      prepareAeonDerivedData(this, system);
      return;
    }
    system.attributes ??= {};
    system.skills ??= {};
    system.defences ??= {};
    system.resources ??= {};
    system.details ??= {};
    system.combat ??= {};
    system.combat.conditionImmunities ??= [];
    // Fresh Actors can have an empty system object because the document type
    // schemas are intentionally permissive. Existing sheets already carry
    // these nested values, so initialize them before any derived calculations
    // access hp.baseMax, mp.max, or heroPoints.value.
    system.resources.hp = { value: 0, max: 0, ...(system.resources.hp ?? {}) };
    system.resources.mp = { value: 0, max: 0, ...(system.resources.mp ?? {}) };
    system.resources.heroPoints = { value: 0, max: 0, ...(system.resources.heroPoints ?? {}) };
    system.details.racialEffects ??= {};
    system.inventory ??= {};
    if (this.type === "npc") {
      prepareAdversaryDerivedData(system, this);
      return;
    }
    system.combat.baseDamageReduction ??= safeNumber(system.combat.damageReduction);
    system.combat.baseSpeed ??= safeNumber(system.combat.speed);
    system.combat.basePhysicalDamageReduction ??= safeNumber(system.combat.physicalDamageReduction);
    system.combat.baseElementalDamageReduction ??= safeNumber(system.combat.elementalDamageReduction);
    system.combat.physicalDamageReduction ??= 0;
    system.combat.elementalDamageReduction ??= 0;
    system.combat.breakGauge = Math.max(0, Math.min(5, Math.floor(safeNumber(system.combat.breakGauge))));
    system.combat.injuries ??= [];
    system.combat.recoveryMinorActions = Math.max(0, Math.min(2, Math.floor(safeNumber(system.combat.recoveryMinorActions))));
    system.combat.persistentHpRecovery ??= false;
    system.combat.lastResortUsed ??= false;
    system.combat.persistentSteps = Math.max(0, Math.min(5, Math.floor(safeNumber(system.combat.persistentSteps))));
    for (const key of ATTRIBUTES) system.attributes[key] ??= { score: 10 };
    const classItems = this.items.filter(item => ["class", "advanced-class"].includes(item.type));
    const raceItem = this.items.find(item => item.type === "race");
    const technicks = this.items.filter(item => item.type === "technick");
    const toadTransformed = actorHasStatus(this, "toad");
    const effectiveRacialEffects = toadTransformed ? {} : system.details.racialEffects;
    const effectiveClassItems = toadTransformed ? [] : classItems;
    const effectiveTechnicks = toadTransformed ? [] : technicks;
    const effectiveGear = toadTransformed ? [] : this.items.filter(item => item.system.equipped);
    const equippedGear = effectiveGear;
    const gearSkillBonuses = equippedGear.reduce((result, item) => {
      const bonus = item.system.itemEffects?.skillBonus;
      if (bonus) {
        const scope = String(bonus.scope ?? "").toLowerCase();
        const keys = scope.includes("lore") ? ["lore-terrestrial", "lore-mystic", "lore-occult"]
          : ["perform", "spellcraft", "acrobatics", "athletics", "stealth"].filter(key => scope.includes(key.replace("-", " ")) || (key === "perform" && scope.includes("dance")));
        for (const key of keys) result[key] = safeNumber(result[key]) + safeNumber(bonus.value);
      }
      return result;
    }, {});
    const relicSpellcraftBonus = this.items.filter(item => item.type === "relic").reduce((sum, item) => sum + safeNumber(item.system.itemEffects?.skillBonus?.scope === "spellcraft" ? item.system.itemEffects.skillBonus.value : 0), 0);
    const gearDefenceBonuses = equippedGear.reduce((result, item) => {
      for (const [key, value] of Object.entries(item.system.itemEffects?.defenceBonuses ?? {})) result[key] += safeNumber(value);
      return result;
    }, { fort: 0, ref: 0, will: 0 });
    const gearHpBonus = equippedGear.reduce((sum, item) => sum + safeNumber(item.system.itemEffects?.hpMaxBonus), 0);
    const gearBreakBonus = equippedGear.reduce((sum, item) => sum + safeNumber(item.system.itemEffects?.breakThresholdBonus), 0);
    const gearSpeedBonus = equippedGear.reduce((sum, item) => sum + safeNumber(item.system.itemEffects?.speedBonus), 0);
    const armourPenalty = equippedGear.filter(item => item.type === "armor" && item.system.armorType !== "shield")
      .filter(item => !effectiveTechnicks.some(tech => tech.name.toLowerCase() === `armour proficiency (${String(item.system.armorType).toLowerCase()})`))
      .reduce((penalty, item) => Math.min(penalty, safeNumber(item.system.armorCheckPenalty)), 0);
    system.combat.equipmentResistances = [...new Set(equippedGear.flatMap(item => item.system.itemEffects?.resistances ?? []))];
    system.combat.equipmentImmunities = [...new Set(equippedGear.flatMap(item => item.system.itemEffects?.immunities ?? []))];
    system.combat.equipmentAllStatusImmunities = equippedGear.some(item => item.system.itemEffects?.allStatusImmunities);
    system.combat.equipmentMindEffectImmunity = equippedGear.some(item => item.system.itemEffects?.mindEffectImmunity);
    const technickEffects = effectiveTechnicks.map(item => item.system.effects ?? {});
    const activePerformances = toadTransformed ? [] : [...(this.effects ?? [])].map(effect => effect.getFlag("last-arc-analogue", "performanceEffect")).filter(effect => effect && !effect.immunity);
    const technickDefences = technickEffects.reduce((result, effect) => {
      for (const key of ["fort", "ref", "will"]) result[key] += safeNumber(effect.defenceBonuses?.[key]);
      return result;
    }, { fort: 0, ref: 0, will: 0 });
    const brawlerBonus = Math.max(0, ...effectiveTechnicks.filter(item => /^Brawler [I]+$/.test(item.name)).map(item => safeNumber(item.system.effects?.conditional?.defenceBonuses?.ref)));
    const technickSkillBonuses = technickEffects.reduce((result, effect) => {
      for (const [key, value] of Object.entries(effect.skillBonuses ?? {})) result[key] = safeNumber(result[key]) + safeNumber(value);
      return result;
    }, {});
    const countTechnickEffect = key => technickEffects.reduce((sum, effect) => sum + safeNumber(effect[key]), 0);
    const performanceSkillBonus = key => activePerformances.reduce((sum, effect) => {
      const scoped = effect.skillBonus;
      const all = scoped && (scoped.allExcept ?? []).includes(key) ? 0 : safeNumber(scoped?.value);
      return sum + all + safeNumber(effect.skillBonuses?.[key]);
    }, 0);
    const performanceDefenceBonuses = activePerformances.reduce((result, effect) => {
      for (const [key, value] of Object.entries(effect.defenceBonuses ?? {})) result[key] += safeNumber(value);
      return result;
    }, { fort: 0, ref: 0, will: 0 });
    const activeClasses = classItems.filter(item => safeNumber(item.system.classLevel) > 0);
    const equippedArmours = this.items.filter(item => item.type === "armor" && item.system.equipped);
    const armourTotals = equippedArmours.reduce((result, item) => {
      result.damageReduction += safeNumber(item.system.damageReduction);
      result.reflexBonus += safeNumber(item.system.reflexBonus);
      result.physicalDamageReduction += safeNumber(item.system.physicalDamageReduction);
      result.elementalDamageReduction += safeNumber(item.system.elementalDamageReduction);
      result.maxAgilityBonus = Math.min(result.maxAgilityBonus, safeNumber(item.system.maxAgilityBonus, 99));
      return result;
    }, { damageReduction: 0, reflexBonus: 0, physicalDamageReduction: 0, elementalDamageReduction: 0, maxAgilityBonus: 99 });
    system.combat.damageReduction = safeNumber(system.combat.baseDamageReduction) + armourTotals.damageReduction;
    system.combat.physicalDamageReduction = safeNumber(system.combat.basePhysicalDamageReduction) + armourTotals.physicalDamageReduction;
    system.combat.elementalDamageReduction = safeNumber(system.combat.baseElementalDamageReduction) + armourTotals.elementalDamageReduction;
    system.combat.equippedArmour = equippedArmours.map(item => item.name);
    system.details.className = activeClasses.filter(item => item.type === "class").map(item => item.name).join(", ");
    system.details.advancedClass = activeClasses.filter(item => item.type === "advanced-class").map(item => item.name).join(", ");
    const classLevels = classItems.reduce((sum, item) => sum + Math.max(0, safeNumber(item.system.classLevel)), 0);
    const level = Math.max(1, classLevels || safeNumber(system.details?.level, 1));
    system.details.level = level;
    system.details.xp = Math.max(0, safeNumber(system.details.xp));
    system.details.nextLevel = level < LEVEL_XP.length - 1 ? LEVEL_XP[level + 1] : 0;
    for (const key of ATTRIBUTES) {
      const score = safeNumber(system.attributes?.[key]?.score, 10);
      system.attributes[key] ??= {};
      system.attributes[key].modifier = Math.floor((score - 10) / 2);
    }
    const injuryPenalties = { str: 0, agi: 0 };
    for (const injury of system.combat.injuries) {
      if (injury.type === "severed-arm") { injuryPenalties.str -= 5; injuryPenalties.agi -= 5; }
      if (injury.type === "severed-leg") injuryPenalties.agi -= 5;
    }
    system.combat.injuryAttributePenalties = injuryPenalties;
    const gaugePenalty = [0, -1, -2, -5, -10, -10][system.combat.breakGauge];
    system.combat.breakGaugePenalty = gaugePenalty;
    system.combat.unconscious = system.combat.breakGauge >= 5 || (safeNumber(system.resources?.hp?.max) > 0 && safeNumber(system.resources?.hp?.value) <= 0 && !system.combat.dead);
    for (const key of ATTRIBUTES) system.attributes[key].checkModifier = system.attributes[key].modifier + safeNumber(injuryPenalties[key]) + gaugePenalty;
    const halfLevel = Math.floor(level / 2);
    system.halfLevel = halfLevel;
    system.initiative = { total: 0 };
    for (const [key, attribute] of Object.entries(SKILLS)) {
      const skill = system.skills?.[key] ?? {};
      system.skills ??= {};
      system.skills[key] = {
        ...skill,
        attribute,
        halfLevel,
        attributeMod: system.attributes[attribute].modifier,
        classSkill: WEAPON_SKILLS.has(key) || effectiveClassItems.some(item => item.system.classSkills?.includes(key)) || raceItem?.system.classSkills?.includes(key) || false,
        total: halfLevel + (skill.trained ? 5 : 0) + safeNumber(skill.classBonus) + effectiveClassItems.reduce((sum, item) => sum + safeNumber(item.system.skillBonuses?.[key]) + safeNumber(item.system.selectedEffects?.skillBonuses?.[key]), 0) + safeNumber(effectiveRacialEffects.skillBonuses?.[key]) + safeNumber(technickSkillBonuses[key]) + performanceSkillBonus(key) + safeNumber(gearSkillBonuses[key]) + (key === "spellcraft" ? relicSpellcraftBonus : 0) + armourPenaltyForSkill(key, attribute, armourPenalty) + safeNumber(skill.misc) + system.attributes[attribute].modifier + safeNumber(injuryPenalties[attribute]) + gaugePenalty + statusSkillPenalty(this, key)
      };
    }
    for (const defence of ["fort", "ref", "will"]) {
      const attribute = { fort: "vit", ref: "agi", will: "mnd" }[defence];
      const record = system.defences?.[defence] ?? {};
      const classBonus = Math.max(0, ...effectiveClassItems.map(item => safeNumber(item.system.defenceBonuses?.[defence]) + safeNumber(item.system.selectedEffects?.defenceBonuses?.[defence])));
      const attributeModifier = defence === "ref" && !toadTransformed && activeClasses.some(item => ["Divine Benison", "Dark Pact"].some(name => item.system.classFeatures?.some(feature => feature.name === name)))
        ? Math.max(system.attributes.agi.modifier, system.attributes.mnd.modifier)
        : system.attributes[attribute].modifier;
      system.defences ??= {};
      system.defences[defence] = {
        ...record,
        base: 10,
        attributeMod: attributeModifier,
        classBonus,
        total: 10 + (defence === "ref" ? ((system.combat.flatFooted || actorHasStatus(this, "petrified") || actorHasStatus(this, "sleeping")) ? 0 : Math.min(attributeModifier, armourTotals.maxAgilityBonus)) : attributeModifier) + classBonus + (defence === "ref" ? armourTotals.reflexBonus : 0) + safeNumber(effectiveRacialEffects.defenceBonuses?.[defence]) + technickDefences[defence] + performanceDefenceBonuses[defence] + gearDefenceBonuses[defence] + (defence === "ref" && system.combat.emptyHands && !system.combat.flatFooted ? brawlerBonus : 0) + level + safeNumber(record.misc) + gaugePenalty + safeNumber(injuryPenalties[attribute]) - statusDefencePenalty(this)
      };
    }
    const hp = system.resources?.hp ?? {};
    const mp = system.resources?.mp ?? {};
    const classHpMax = classItems.reduce((sum, item) => {
      const levels = Math.max(0, safeNumber(item.system.classLevel));
      if (!levels) return sum;
      const initial = item.system.isStartingClass ? safeNumber(item.system.hpAtFirstLevel) : 0;
      return sum + initial + Math.max(0, levels - (item.system.isStartingClass ? 1 : 0)) * Math.max(1, safeNumber(item.system.hpPerLevel) + system.attributes.vit.modifier) + (item.system.isStartingClass ? system.attributes.vit.modifier : 0);
    }, 0);
    const classMpMax = classItems.reduce((sum, item) => {
      const levels = Math.max(0, safeNumber(item.system.classLevel));
      if (!levels) return sum;
      const initial = item.system.isStartingClass ? safeNumber(item.system.mpAtFirstLevel) : 0;
      return sum + initial + Math.max(0, levels - (item.system.isStartingClass ? 1 : 0)) * Math.max(1, safeNumber(item.system.mpPerLevel) + system.attributes.mnd.modifier) + (item.system.isStartingClass ? system.attributes.mnd.modifier : 0);
    }, 0);
    const technickResourceMax = effectiveTechnicks.reduce((totals, item) => {
      const resources = item.system.effects?.resources ?? {};
      totals.hp += safeNumber(resources.hpMaxFlat) + safeNumber(resources.hpMaxPerLevel) * level;
      totals.mp += safeNumber(resources.mpMaxFlat) + safeNumber(resources.mpMaxPerLevel) * level;
      return totals;
    }, { hp: 0, mp: 0 });
    // Older character records may have hp.max but no hp.baseMax. The old
    // initialization inserted baseMax: 0 first, masking the saved max and
    // making a healthy character display as 78/0. Recover from the saved max,
    // or rebuild it from class progression and resource Technicks if both
    // legacy values are empty.
    const savedBaseHp = safeNumber(hp.baseMax);
    const savedHpMax = safeNumber(hp.max);
    const baseHpMax = savedBaseHp > 0 ? savedBaseHp : savedHpMax > 0 ? savedHpMax : classHpMax + technickResourceMax.hp;
    const savedMpMax = safeNumber(mp.max);
    const baseMpMax = savedMpMax > 0 ? savedMpMax : classMpMax + technickResourceMax.mp;
    let hpMax = baseHpMax + gearHpBonus;
    if (actorHasStatus(this, "withering")) hpMax = Math.min(hpMax, Math.floor(baseHpMax / 2));
    if (actorHasStatus(this, "diseased")) hpMax = Math.min(hpMax, safeNumber(hp.value));
    const mpMax = actorHasStatus(this, "dim") ? Math.min(baseMpMax, Math.floor(baseMpMax / 2)) : baseMpMax;
    system.resources.hp = { value: Math.min(safeNumber(hp.value), hpMax), max: hpMax, baseMax: baseHpMax };
    system.resources.mp = { value: Math.min(safeNumber(mp.value), mpMax), max: mpMax, baseMax: baseMpMax };
    system.combat.breakThresholdBonus = countTechnickEffect("breakThresholdBonus") + gearBreakBonus;
    const size = String(raceItem?.system.size ?? system.combat.creatureSize ?? "medium").toLowerCase();
    const sizeBonus = ({ large: 5, huge: 10, gargantuan: 20, colossal: 50 })[size] ?? 0;
    system.combat.breakThresholdSizeBonus = sizeBonus;
    system.combat.breakThreshold = Math.max(0, safeNumber(system.defences.fort.total) + safeNumber(system.combat.breakThresholdBonus) + safeNumber(system.combat.damageThreshold) + sizeBonus);
    const legPenalty = system.combat.injuries.some(injury => injury.type === "severed-leg");
    system.combat.speed = Math.floor((safeNumber(system.combat.baseSpeed, safeNumber(system.combat.speed)) + gearSpeedBonus) / (legPenalty ? 2 : 1));
    if (actorHasStatus(this, "slowed")) system.combat.speed = Math.max(1, Math.floor(system.combat.speed / 2));
    system.combat.passivePerception = 10 + safeNumber(system.skills.perception?.total);
    const classInitiative = classItems.map(item => item.system.initiativeDie).filter(Boolean).sort((a, b) => Number((b.match(/d(\d+)/i) ?? [0, 0])[1]) - Number((a.match(/d(\d+)/i) ?? [0, 0])[1]))[0];
    const initiativeSteps = Math.min(effectiveTechnicks.filter(item => item.name === "Improved Initiative").length, 5);
    const initiativeSizes = [12, 10, 8, 6, 4, 3];
    const baseDie = classInitiative || system.combat.initiativeDie || "1d20";
    const baseDieSize = Number((baseDie.match(/d(\d+)/i) ?? [0, 20])[1]);
    const dieIndex = initiativeSizes.findIndex(size => size <= baseDieSize);
    system.combat.initiativeDie = initiativeSteps ? `1d${initiativeSizes[Math.min(initiativeSizes.length - 1, Math.max(0, dieIndex) + initiativeSteps)]}` : baseDie;
    system.combat.heroPointsPerDayBonus = countTechnickEffect("heroPointsPerDay");
    prepareHeroPoints(system, { heroic: classItems.some(item => safeNumber(item.system.classLevel) > 0), bonus: system.combat.heroPointsPerDayBonus });
    system.combat.extraSecondWinds = countTechnickEffect("extraSecondWinds");
    system.combat.additionalCounterattacks = effectiveTechnicks.some(item => item.system.effects?.counterattacksPerTurnFromAgi) ? Math.max(0, system.attributes.agi.modifier) : 0;
    system.combat.performanceWeaponSkillBonus = activePerformances.reduce((sum, effect) => sum + safeNumber(effect.weaponSkillBonus), 0);
    system.combat.performanceAttackBonus = activePerformances.reduce((sum, effect) => sum + safeNumber(effect.attackBonus), 0);
    system.combat.performanceDamageDice = activePerformances.map(effect => effect.damageDice).filter(Boolean);
    system.combat.performanceSpellDefenceBonuses = activePerformances.reduce((result, effect) => {
      for (const [key, value] of Object.entries(effect.spellDefenceBonuses ?? {})) result[key] += safeNumber(value);
      return result;
    }, { fort: 0, ref: 0, will: 0 });
    system.combat.performanceDefenceSubstitutions = activePerformances.reduce((result, effect) => {
      for (const [key, value] of Object.entries(effect.substituteDefence ?? {})) if (value) result[key] = Math.max(safeNumber(result[key]), safeNumber(effect.performTotal));
      return result;
    }, {});
    system.combat.rangedCriticalMultiplier = effectiveTechnicks.some(item => item.system.effects?.rangedCriticalMultiplier) ? 3 : 2;
    system.combat.weaponProficiencies = [...new Set(effectiveTechnicks.map(item => item.system.selectedWeaponGroup).filter(Boolean))];
    system.details.additionalLanguages = effectiveTechnicks.reduce((sum, item) => sum + (item.system.effects?.languages ? (item.system.selectedLanguages?.length ?? Math.max(1, 1 + system.attributes.int.modifier)) : 0), 0);
    system.details.additionalSpellSlots = effectiveTechnicks.reduce((sum, item) => sum + safeNumber(item.system.effects?.spellSlotsPerCopy) * Math.max(1, 1 + system.attributes.int.modifier), 0);
    system.details.additionalPerformanceSlots = effectiveTechnicks.reduce((sum, item) => sum + safeNumber(item.system.effects?.performanceSlotsPerCopy) * Math.max(0, 1 + system.attributes.int.modifier), 0);
    system.inventory ??= {};
    system.inventoryBulk = this.items.reduce((sum, item) => sum + safeNumber(item.system.quantity, 1) * safeNumber(item.system.bulk), 0);
    system.inventory.maxBulk = Math.floor((5 + safeNumber(system.attributes.str.score)) / (legPenalty ? 2 : 1));
    system.inventory.overBulk = Math.floor((10 + safeNumber(system.attributes.str.score)) / (legPenalty ? 2 : 1));
  }

  async applyDamage(amount, { type = "unaspected", bypassDR = false, aeonEntity = "", quiet = false } = {}) {
    let damage = Math.max(0, Math.floor(safeNumber(amount)));
    const kind = String(type).toLowerCase();
    const kindGroup = ["blunt", "piercing", "slashing"].includes(kind) ? "physical" : ["cold", "dark", "electric", "fire", "holy"].includes(kind) ? "elemental" : kind;
    const parseTypes = value => Array.isArray(value) ? value.map(entry => String(entry).trim().toLowerCase()) : String(value ?? "").split(/[,;\n]+/).map(entry => entry.trim().toLowerCase()).filter(Boolean);
    const immunities = [...parseTypes(this.system.combat?.immunities), ...parseTypes(this.system.combat?.equipmentImmunities)];
    const resistances = [...parseTypes(this.system.combat?.resistances), ...parseTypes(this.system.combat?.equipmentResistances)];
    const vulnerabilities = parseTypes(this.system.combat?.vulnerabilities);
    if (this.system.aeon?.aeonId === "pleiades") {
      const entity = String(aeonEntity).toLowerCase();
      if (entity === "maiden" && kind === "dark" || entity === "pythoness" && kind === "fire") vulnerabilities.push(kind);
    }
    const matches = values => values.some(entry => [kind, kindGroup, "all"].includes(entry));
    const agony = actorHasStatus(this, "agony");
    if (!agony && matches(immunities)) damage = 0;
    else if (agony || matches(vulnerabilities)) damage *= 2;
    else if (!agony && matches(resistances)) damage = Math.floor(damage / 2);
    const physicalDR = ["physical", "blunt", "piercing", "slashing"].includes(kind) ? safeNumber(this.system.combat?.physicalDamageReduction) : 0;
    const elementalDR = ["fire", "cold", "electric"].includes(kind) ? safeNumber(this.system.combat?.elementalDamageReduction) : 0;
    const dr = bypassDR ? 0 : Math.max(0, safeNumber(this.system.combat?.damageReduction) + physicalDR + elementalDR);
    const applied = Math.max(0, damage - dr);
    const hp = this.system.resources.hp;
    const oldHp = safeNumber(hp.value);
    const newHp = Math.max(0, oldHp - applied);
    const threshold = safeNumber(this.system.combat.breakThreshold);
    const beatsThreshold = applied > threshold;
    let gauge = safeNumber(this.system.combat.breakGauge);
    const update = { "system.resources.hp.value": newHp, "system.combat.recoveryMinorActions": 0 };
    if (applied > 0 && beatsThreshold) gauge = Math.min(5, gauge + 1);
    if (newHp <= 0 && oldHp > 0) gauge = 5;
    const lethal = beatsThreshold && newHp <= 0;
    let savedByHeroPoint = false;
    if (lethal && this.type === "character" && safeNumber(this.system.resources.heroPoints?.value) > 0) {
      const spend = await Dialog.confirm({
        lastArcTheme: true,
        title: game.i18n.localize("LA.DeathPrevented"),
        content: `<p>${game.i18n.localize("LA.SpendHeroPointForDeath")}</p>`,
        yes: () => true, no: () => false, defaultYes: false
      });
      if (spend) {
        update["system.resources.heroPoints.value"] = safeNumber(this.system.resources.heroPoints.value) - 1;
        savedByHeroPoint = true;
      } else update["system.combat.dead"] = true;
    } else if (lethal) update["system.combat.dead"] = true;
    if (newHp <= 0 || gauge >= 5) gauge = 5;
    update["system.combat.breakGauge"] = gauge;
    if (savedByHeroPoint) {
      const injury = await this._rollInjuryAndDismemberment();
      if (injury) {
        const injuries = [...(this.system.combat.injuries ?? []), injury];
        update["system.combat.injuries"] = injuries;
      }
    }
    await this.update(update);
    if (applied > 0) await wakeFromDamage(this, kind);
    const outcome = update["system.combat.dead"] ? `<strong>${game.i18n.localize("LA.Dead")}</strong>` : gauge >= 5 ? `<strong>${game.i18n.localize("LA.Unconscious")}</strong>` : `${game.i18n.localize("LA.BreakGauge")}: ${gauge}/5`;
    // HP and Break Threshold are GM information: the line is whispered to the
    // GM, and skipped entirely when the chat "Apply damage" button already
    // posts its own compact summary.
    if (!quiet) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), whisper: ChatMessage.getWhisperRecipients("GM").map(user => user.id), content: `<p><strong>${game.i18n.localize("LA.ApplyDamage")}:</strong> ${applied} (${foundry.utils.escapeHTML(type)}). ${game.i18n.localize("LA.Health")}: ${newHp}/${hp.max}. ${game.i18n.localize("LA.BreakThreshold")}: ${threshold}; ${outcome}.</p>` });
    return applied;
  }

  async _rollInjuryAndDismemberment() {
    const roll = await (new Roll("1d100")).evaluate();
    const result = roll.total <= 5 ? { type: "severed-arm", name: game.i18n.localize("LA.SeveredArm"), description: game.i18n.localize("LA.SeveredArmEffect") }
      : roll.total <= 10 ? { type: "severed-leg", name: game.i18n.localize("LA.SeveredLeg"), description: game.i18n.localize("LA.SeveredLegEffect") }
        : roll.total <= 90 ? { type: "injury", name: game.i18n.localize("LA.Injury"), description: game.i18n.localize("LA.InjuryEffect") }
          : null;
    const text = result ? `<p><strong>${result.name}:</strong> ${result.description}</p>` : `<p>${game.i18n.localize("LA.NoInjury")}</p>`;
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this }), flavor: `${game.i18n.localize("LA.InjuryAndDismemberment")} — ${text}` });
    return result ? { ...result, id: foundry.utils.randomID(), date: Date.now() } : null;
  }

  async useSecondWind() {
    if (this.type !== "character") return ui.notifications.warn(game.i18n.localize("LA.SecondWindHeroicOnly"));
    if (this.system.combat.secondWindUsed) return ui.notifications.warn(game.i18n.localize("LA.SecondWindUsed"));
    if (actorHasStatus(this, "diseased")) return ui.notifications.warn(game.i18n.localize("LA.StatusDiseaseBlocksRecovery"));
    const hp = this.system.resources.hp;
    if (safeNumber(hp.value) > safeNumber(hp.max) / 2) return ui.notifications.warn(game.i18n.localize("LA.SecondWindHalfHp"));
    if (this.system.combat.unconscious || this.system.combat.dead) return ui.notifications.warn(game.i18n.localize("LA.CannotActUnconscious"));
    const healed = Math.max(Math.floor(safeNumber(hp.max) / 4), safeNumber(this.system.attributes.vit.score));
    const actual = await this.applyHealing(healed);
    await this.update({ "system.combat.secondWindUsed": true, "system.combat.recoveryMinorActions": 0 });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<p><strong>${game.i18n.localize("LA.SecondWind")}:</strong> ${actual} HP.</p>` });
  }

  async rest(hours, comfortable) {
    const duration = Math.max(0, Math.min(24, Math.floor(safeNumber(hours))));
    if (duration <= 0) return;
    if (!comfortable) return ui.notifications.warn(game.i18n.localize("LA.RestNeedsComfort"));
    const now = Date.now();
    const periodStart = safeNumber(this.system.combat.restPeriodStartedAt);
    const previousHours = periodStart && now - periodStart < 24 * 60 * 60 * 1000 ? safeNumber(this.system.combat.restHoursInPeriod) : 0;
    const effectiveHours = Math.min(duration, Math.max(0, 8 - previousHours));
    const level = safeNumber(this.system.details.level, 1);
    const hp = this.system.resources.hp;
    const mp = this.system.resources.mp;
    const restCanHealHp = !this.system.combat.persistentHpRecovery && !actorHasStatus(this, "diseased") && !actorHasStatus(this, "zombified") && ![...this.effects].some(effect => /poison|disease|zombif/i.test(`${effect.name} ${effect.description ?? ""}`));
    const hpRecovery = restCanHealHp ? Math.max(0, (safeNumber(this.system.attributes.vit.modifier) + level) * effectiveHours) : 0;
    const mpRecovery = Math.max(0, (safeNumber(this.system.attributes.mnd.modifier) + level) * effectiveHours);
    const totalHours = previousHours + effectiveHours;
    const update = {
      "system.resources.hp.value": Math.min(safeNumber(hp.max), safeNumber(hp.value) + hpRecovery),
      "system.resources.mp.value": Math.min(statusManaCap(this), safeNumber(mp.value) + mpRecovery),
      "system.combat.restHoursInPeriod": totalHours,
      "system.combat.restPeriodStartedAt": previousHours ? periodStart : now,
      "system.combat.recoveryMinorActions": 0
    };
    if (totalHours >= 8) update["system.combat.secondWindUsed"] = false;
    if (totalHours >= 8) update["system.combat.lastResortUsed"] = false;
    // Break Gauge: resting removes every step that a recovery action could
    // remove. Persistent steps from abilities ("until you complete an 8-hour
    // rest") clear after a full rest; injuries stay until treated.
    const gaugeBefore = safeNumber(this.system.combat.breakGauge);
    if (totalHours >= 8) update["system.combat.persistentSteps"] = 0;
    const injuryFloor = (this.system.combat.injuries ?? []).filter(injury => injury.type === "injury").length;
    const floor = totalHours >= 8 ? injuryFloor : persistentBreakFloor(this);
    const gaugeAfter = this.system.combat.dead ? gaugeBefore : Math.min(gaugeBefore, Math.max(floor, safeNumber(update["system.resources.hp.value"]) > 0 ? floor : gaugeBefore));
    update["system.combat.breakGauge"] = gaugeAfter;
    if (totalHours >= 8 && this.type === "character") Object.assign(update, heroPointRestUpdate(this), { "system.resources.heroPoints.temporary": [] });
    if (totalHours >= 8 && this.items.some(item => item.type === "advanced-class" && item.name === "Summoner")) {
      update["system.combat.aeonSummons"] = { day: Math.floor(safeNumber(game.time?.worldTime) / 86400), usedAeonIds: [], astralUsesSpent: 0 };
    }
    await this.update(update);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<p><strong>${game.i18n.localize("LA.RestAndRecovery")} (${duration} ${game.i18n.localize("LA.Hours")}):</strong> +${hpRecovery} HP, +${mpRecovery} MP${gaugeAfter < gaugeBefore ? `; ${game.i18n.localize("LA.BreakGauge")} ${gaugeBefore} → ${gaugeAfter}` : ""}${totalHours >= 8 ? `; ${game.i18n.localize("LA.DailyAbilitiesRestored")}` : ""}${totalHours >= 8 && this.type === "character" ? `; ${game.i18n.format("LA.HeroPointsRestored", { value: safeNumber(this.system.resources.heroPoints?.max) })}` : ""}.</p>` });
  }

  async takeRecoveryAction() {
    if (actorHasStatus(this, "diseased")) return ui.notifications.warn(game.i18n.localize("LA.StatusDiseaseBlocksRecovery"));
    if (this.system.combat.unconscious || this.system.combat.dead) return ui.notifications.warn(game.i18n.localize("LA.CannotActUnconscious"));
    const gauge = safeNumber(this.system.combat.breakGauge);
    const persistent = persistentBreakFloor(this);
    if (gauge <= persistent) return ui.notifications.info(game.i18n.localize("LA.NoRemovableBreakPenalty"));
    const next = safeNumber(this.system.combat.recoveryMinorActions) + 1;
    if (next < 3) {
      await this.update({ "system.combat.recoveryMinorActions": next });
      return ui.notifications.info(game.i18n.format("LA.RecoveryActionsProgress", { count: next }));
    }
    await this.update({ "system.combat.breakGauge": Math.max(persistent, gauge - 1), "system.combat.recoveryMinorActions": 0 });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<p>${game.i18n.localize("LA.RecoveryStepRemoved")}</p>` });
  }

  async applyHealing(amount) {
    if (actorHasStatus(this, "zombified")) {
      const damage = Math.max(0, Math.floor(safeNumber(amount)));
      if (damage) await this.applyDamage(damage, { type: "unaspected", bypassDR: true });
      return -damage;
    }
    const hp = this.system.resources.hp;
    const healed = Math.max(0, Math.floor(safeNumber(amount)));
    const actual = Math.min(healed, Math.max(0, statusHealingCap(this) - safeNumber(hp.value)));
    if (!actual) return 0;
    await this.update({ "system.resources.hp.value": safeNumber(hp.value) + actual, "system.combat.persistentHpRecovery": false });
    return actual;
  }
}

class LastArcItem extends Item {
  async roll() {
    const actor = this.parent;
    if (actor?.system.combat.dead || actor?.system.combat.unconscious) {
      ui.notifications.warn(game.i18n.localize(actor.system.combat.dead ? "LA.Dead" : "LA.CannotActUnconscious"));
      return null;
    }
    const blocked = actionBlockReason(actor, { item: this });
    if (blocked) { ui.notifications.warn(blocked); return null; }
    if (actor && safeNumber(actor.system.combat.recoveryMinorActions) > 0) await actor.update({ "system.combat.recoveryMinorActions": 0 });
    if (this.type === "spell") return rollSpell(this);
    if (this.type === "performance") return rollPerformance(this);
    if (this.type === "relic") return studyLastResortRelic(this, actor);
    if (this.type === "last-resort" && actor) return useLastResort(actor, this);
    if (this.type === "talent" && actor) return this.rollTalent(actor);
    if (actor?.system.aeon?.isAeon && this.type === "weapon" && this.system.aeonPrimaryAttack) return rollAeonBasicAttack(this, actor);
    if (actor?.system.aeon?.isAeon && this.type === "feature" && this.system.automation?.kind === "aeonUltimate") return rollAeonUltimate(this, actor);
    if (actor?.system.aeon?.isAeon && this.type === "feature" && this.system.automation?.kind === "aeonAction") return rollAeonAction(this, actor);
    let formula = this.system.damage?.formula || this.system.roll?.formula;
    const title = this.name;
    let damageTitle = title;
    if (this.type === "armor" && this.system.armorType === "shield" && actor) {
      const skillKey = this.system.weaponSkill || "one-handed";
      const skillBonus = safeNumber(actor.system.skills?.[skillKey]?.total);
      const proficient = actor.items.some(item => item.type === "technick" && item.name === "Shield Proficiency");
      const proficiencyPenalty = proficient ? 0 : -5;
      const blockPenalty = -Math.max(0, safeNumber(actor.system.combat.shieldBlocksThisTurn)) * (proficient ? 5 : 10);
      const bonus = skillBonus + safeNumber(this.system.attack?.bonus) + proficiencyPenalty + blockPenalty;
      const block = await (new Roll(statusRollFormula(actor, `1d20 + (${bonus})`), actor.getRollData())).evaluate();
      const specialNote = this.system.specialRules ? `<br><small>${foundry.utils.escapeHTML(this.system.specialRules)}</small>` : "";
      await block.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${game.i18n.localize("LA.ShieldBlock")}: ${foundry.utils.escapeHTML(title)} (${game.i18n.localize(SKILL_LABELS[skillKey] ?? skillKey)} ${signed(skillBonus)}; ${game.i18n.localize("LA.WeaponBonus")} ${signed(safeNumber(this.system.attack?.bonus))}${proficiencyPenalty ? `; ${game.i18n.localize("LA.UnproficientPenalty")}` : ""}${blockPenalty ? `; ${game.i18n.localize("LA.BlockPenalty")} ${signed(blockPenalty)}` : ""})${specialNote}` });
      if (game.combat) await actor.update({ "system.combat.shieldBlocksThisTurn": safeNumber(actor.system.combat.shieldBlocksThisTurn) + 1 });
      return block;
    }
    if (this.type === "weapon" && actor) return postItemCard(this, actor);
    if (formula) {
      const roll = await (new Roll(formula, actor?.getRollData?.() ?? {})).evaluate();
      await postDamageRoll(roll, { speaker: ChatMessage.getSpeaker({ actor }), flavor: damageTitle, type: itemDamageType(this) });
      return roll;
    }
    const details = [this.system.description, this.system.specialRules].filter(Boolean).map(text => `<p>${foundry.utils.escapeHTML(text)}</p>`).join("");
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<h3>${foundry.utils.escapeHTML(title)}</h3>${details}` });
    return null;
  }

  /** Rolls a weapon's attack (the "Attack" button of its chat card). */
  async rollAttack() {
    const actor = this.parent;
    if (!actor || this.type !== "weapon") return null;
    if (actor.system.combat.dead || actor.system.combat.unconscious) {
      ui.notifications.warn(game.i18n.localize(actor.system.combat.dead ? "LA.Dead" : "LA.CannotActUnconscious"));
      return null;
    }
    const blocked = actionBlockReason(actor, { item: this });
    if (blocked) { ui.notifications.warn(blocked); return null; }
    if (actor.system.combat.injuries?.some(injury => injury.type === "severed-arm") && (this.system.weaponSkill === "two-handed" || safeNumber(this.system.hands) >= 2)) {
      ui.notifications.warn(game.i18n.localize("LA.CannotUseTwoHandedSeveredArm"));
      return null;
    }
    const title = this.name;
    const weaponGroup = String(this.system.weaponGroup ?? "").toLowerCase();
    const staticAdversaryAttack = actor.type === "npc" && this.system.npcStaticAttack;
    const proficiencyPenalty = !staticAdversaryAttack && weaponGroup && !actor.system.combat.weaponProficiencies?.includes(weaponGroup) ? -5 : 0;
    const performanceAttackBonus = safeNumber(actor.system.combat.performanceWeaponSkillBonus) + safeNumber(actor.system.combat.performanceAttackBonus);
    const skillKey = weaponSkillKey(this);
    const skillBonus = safeNumber(actor.system.skills?.[skillKey]?.total);
    const bonus = skillBonus + safeNumber(this.system.attack?.bonus) + proficiencyPenalty + performanceAttackBonus;
    const attack = await (new Roll(statusRollFormula(actor, `1d20 + (${bonus})`), actor.getRollData())).evaluate();
    const blindHint = actorHasStatus(actor, "blinded") ? `<br><small>${game.i18n.localize("LA.StatusBlindAttackHint")}</small>` : "";
    await attack.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${game.i18n.localize("LA.AttackRoll")}: ${foundry.utils.escapeHTML(title)} (${game.i18n.localize(SKILL_LABELS[skillKey] ?? skillKey)} ${signed(skillBonus)}; ${game.i18n.localize("LA.WeaponBonus")} ${signed(safeNumber(this.system.attack?.bonus))}${proficiencyPenalty ? `; ${game.i18n.localize("LA.UnproficientPenalty")}` : ""})${blindHint}` });
    for (const token of game.user?.targets ?? []) await breakConfusionOnAllyAttack(actor, token.actor, attack.total);
    const naturalTwenty = attack.dice.some(die => die.results?.some(result => result.result === 20 && result.active !== false));
    playWeaponAnimation(this, actor, { total: attack.total, critical: naturalTwenty }).catch(error => console.warn("Last Arc | Attack animation failed", error));
    return { roll: attack, naturalTwenty };
  }

  /** Rolls a weapon's damage (the "Damage" button of its chat card). */
  async rollDamage({ naturalTwenty = false } = {}) {
    const actor = this.parent;
    if (!actor || this.type !== "weapon") return null;
    let formula = this.system.damage?.formula || this.system.roll?.formula;
    if (!formula) { ui.notifications.warn(game.i18n.localize("LA.NoDamageFormula")); return null; }
    const title = this.name;
    let damageTitle = title;
    const weaponGroup = String(this.system.weaponGroup ?? "").toLowerCase();
    const staticAdversaryAttack = actor.type === "npc" && this.system.npcStaticAttack;
    const weaponMode = weaponModeOf(this);
    const levelBonus = staticAdversaryAttack ? 0 : Math.floor(safeNumber(actor.system.details.level) / 2);
    const strengthMultiplier = weaponGroup === "staves" || weaponGroup === "crossbows" || weaponMode === "ranged" && weaponGroup !== "bows" ? 0 : this.system.weaponSkill === "two-handed" ? 2 : 1;
    const strengthBonus = staticAdversaryAttack ? 0 : safeNumber(actor.system.attributes.str?.modifier) * strengthMultiplier;
    const flatBonus = levelBonus + strengthBonus;
    if (flatBonus) formula = `(${formula}) + (${flatBonus})`;
    const damageBonuses = (actor.system.combat.performanceDamageDice ?? []).filter(entry => entry.weaponMode === weaponMode);
    if (damageBonuses.length) formula = `${formula} + ${damageBonuses.map(entry => `1d${safeNumber(entry.die)}`).join(" + ")}`;
    const meleeStrike = weaponMode === "melee" ? activeMeleeStrike(actor) : null;
    if (["bows", "crossbows"].includes(weaponGroup) && naturalTwenty && safeNumber(actor.system.combat.rangedCriticalMultiplier) > 2) {
      const multiplier = safeNumber(actor.system.combat.rangedCriticalMultiplier);
      formula = `(${formula}) * ${multiplier}`;
      damageTitle = `${title} — Critical ×${multiplier}`;
    }
    const roll = await (new Roll(formula, actor.getRollData())).evaluate();
    await postDamageRoll(roll, { speaker: ChatMessage.getSpeaker({ actor }), flavor: damageTitle, type: itemDamageType(this) });
    if (meleeStrike) {
      const strikeRoll = await (new Roll(`${meleeStrike.dice}d6`, actor.getRollData())).evaluate();
      await postDamageRoll(strikeRoll, { speaker: ChatMessage.getSpeaker({ actor }), flavor: `${foundry.utils.escapeHTML(meleeStrike.name)} — ${foundry.utils.escapeHTML(title)}`, type: meleeStrike.type });
    }
    return roll;
  }

  async rollTalent(actor) {
    const targetToken = [...(game.user?.targets ?? [])][0] ?? null;
    const target = targetToken?.actor;
    const name = this.name.toLowerCase();
    if (/^abyssal drain [i]+$/.test(name) || name === "mana tap") {
      if (!target) { ui.notifications.warn(game.i18n.localize("LA.SelectTalentTarget")); return null; }
      const skill = safeNumber(actor.system.skills?.spellcraft?.total);
      const check = await (new Roll(`1d20 + (${skill})`, actor.getRollData())).evaluate();
      const defence = name === "mana tap" ? "will" : "fort";
      const defenceTotal = safeNumber(target.system.defences?.[defence]?.total, 10);
      const success = check.total > defenceTotal;
      const cost = name.startsWith("abyssal drain") ? Math.ceil(safeNumber(actor.system.resources.mp.max) / 4) : 0;
      if (cost && safeNumber(actor.system.resources.mp.value) < cost) { ui.notifications.warn(game.i18n.localize("LA.NotEnoughMana")); return null; }
      if (cost) await actor.update({ "system.resources.mp.value": safeNumber(actor.system.resources.mp.value) - cost });
      await check.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${foundry.utils.escapeHTML(this.name)} — Spellcraft vs ${game.i18n.localize(defence === "fort" ? "LA.Fortitude" : "LA.Will")} ${defenceTotal}` });
      if (name.startsWith("abyssal drain")) {
        const formula = name.endsWith("ii") ? "8d6" : "4d6";
        const damage = await (new Roll(formula, actor.getRollData())).evaluate();
        const rolledDamage = Math.floor(damage.total);
        const amount = success ? rolledDamage : Math.floor(rolledDamage / 2);
        await postDamageRoll(damage, {
          speaker: ChatMessage.getSpeaker({ actor }),
          flavor: `${foundry.utils.escapeHTML(this.name)} — ${foundry.utils.escapeHTML(target.name)} (${success ? rolledDamage : `${game.i18n.localize("LA.HalfDamage")}: ${amount}`})`,
          amount,
          type: "dark",
          targetTokens: [targetToken],
          onApply: { healActorUuid: actor.uuid, healMultiplier: 1 }
        });
        return damage;
      }
      if (success) {
        const drain = await (new Roll("4d6", actor.getRollData())).evaluate();
        const lost = Math.min(safeNumber(target.system.resources.mp.value), drain.total);
        await postDamageRoll(drain, { speaker: ChatMessage.getSpeaker({ actor }), flavor: `${foundry.utils.escapeHTML(this.name)} — MP drained`, amount: lost, resource: "mp", targetTokens: [targetToken], onApply: { restoreMPActorUuid: actor.uuid, mpMultiplier: 1 } });
        return drain;
      }
      return check;
    }
    const detail = [this.system.description, this.system.prerequisites ? `${game.i18n.localize("LA.Requirements")}: ${this.system.prerequisites}` : ""].filter(Boolean).map(text => `<p>${foundry.utils.escapeHTML(text)}</p>`).join("");
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<h3>${foundry.utils.escapeHTML(this.name)}</h3>${detail}` });
  }
}

class LastArcActorSheet extends ActorSheet {
  constructor(object, options = {}) {
    // The player-character sheet uses the wide portrait layout with ribbon tabs outside the right edge.
    if (object?.type === "character" && !object.system?.aeon?.isAeon) options = foundry.utils.mergeObject({ width: 1000, height: 860 }, options);
    // Monsters and Aeons use the one-page "bestiary scan" sheet.
    else if (object?.type === "npc") options = foundry.utils.mergeObject({ width: 920, height: 900 }, options);
    super(object, options);
  }

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["last-arc", "sheet", "actor"], template: "systems/last-arc-analogue/templates/actor-sheet.hbs",
      width: 1050, height: 820, resizable: true, tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "overview" }],
      // Keep the scroll position of these panes when the sheet re-renders
      // after any update (HP/MP, rest, casting a spell, ...).
      scrollY: [".la-body", ".la-sidebar", ".sheet-body", ".tab.active", ".la-npc-body", ".items-list"],
      dragDrop: [{ dragSelector: ".item-list .item", dropSelector: null }]
    });
  }

  _getHeaderButtons() {
    const buttons = super._getHeaderButtons();
    if (this.isEditable && canUseMancer(this.actor)) {
      buttons.unshift({ label: game.i18n.localize("LA.Mancer.HeaderButton"), class: "la-mancer-header", icon: "fas fa-hat-wizard", onclick: () => openCharacterMancer(this.actor) });
    }
    return buttons;
  }

  async close(options) {
    this._mancerOffered = false;
    return super.close(options);
  }

  get template() {
    if (this.actor.type === "npc") return "systems/last-arc-analogue/templates/creature-sheet.hbs";
    return "systems/last-arc-analogue/templates/actor-sheet.hbs";
  }
  async getData(options) {
    const context = await super.getData(options);
    context.system = this.actor.system;
    context.isCharacter = this.actor.type === "character";
    context.isAeon = Boolean(this.actor.system.aeon?.isAeon);
    context.portraitIsDefault = !this.actor.img || /mystery-man|default/i.test(this.actor.img);
    context.isAdversary = this.actor.type === "npc";
    if (context.isAeon) {
      const aeon = this.actor.system.aeon;
      context.aeon = aeon;
      context.aeonSummonCost = Math.max(1, safeNumber(aeon.summonerClassLevel, 1)) * 5;
      context.aeonAffinityLabel = game.i18n.localize(DAMAGE_TYPES.find(type => type.value === aeon.affinity)?.label ?? "LA.DamageUnaspected");
      context.aeonCurrent = aeon.levels?.[Math.max(0, safeNumber(aeon.summonerClassLevel, 1) - 1)] ?? {};
      context.aeonRows = (aeon.levels ?? []).map((row, index) => ({
        ...row, level: index + 1,
        spells: aeon.spellProgression.filter(entry => entry.level <= index + 1).flatMap(entry => entry.spells).join(", "),
        technicks: aeon.technickProgression.filter(entry => entry.level <= index + 1).flatMap(entry => entry.technicks).join(", ")
      }));
      context.aeonSpeedText = [aeon.speed?.land ? `${aeon.speed.land} sq` : "", aeon.speed?.fly ? `${aeon.speed.fly} fly` : "", aeon.speed?.swim ? `${aeon.speed.swim} swim` : ""].filter(Boolean).join(" · ");
    }
    context.attributeList = ATTRIBUTES.map(key => ({ key, label: ATTRIBUTE_LABELS[key], abbr: `LA.${key.charAt(0).toUpperCase()}${key.slice(1)}`, ...this.actor.system.attributes[key] }));
    const currentXp = safeNumber(this.actor.system.details?.xp);
    const previousXp = safeNumber(LEVEL_XP[Math.max(0, Math.min(LEVEL_XP.length - 1, safeNumber(this.actor.system.details?.level, 1)))]);
    const nextXp = safeNumber(this.actor.system.details?.nextLevel);
    context.xpPercent = nextXp > previousXp ? Math.max(0, Math.min(100, (currentXp - previousXp) / (nextXp - previousXp) * 100)) : 100;
    context.classSummary = this.actor.items.filter(item => ["class", "advanced-class"].includes(item.type))
      .sort((a, b) => (a.type === b.type ? 0 : a.type === "class" ? -1 : 1))
      .map(item => ({ name: item.name, level: safeNumber(item.system.classLevel), advanced: item.type === "advanced-class" }));
    context.talentTreeClasses = this.actor.items.filter(item => ["class", "advanced-class"].includes(item.type) && (item.system.talentTrees?.length || CLASS_TALENT_TREES[item.name]))
      .sort((a, b) => (a.type === b.type ? 0 : a.type === "class" ? -1 : 1))
      .map(item => ({ id: item.id, name: item.name, img: item.img, level: safeNumber(item.system.classLevel), advanced: item.type === "advanced-class" }));
    context.skills = Object.entries(SKILLS).map(([key, attribute]) => ({ key, label: SKILL_LABELS[key], icon: SKILL_ICONS[key], attribute, attributeLabel: ATTRIBUTE_LABELS[attribute], ...this.actor.system.skills[key] }));
    context.defenceList = ["fort", "ref", "will"].map(key => ({ key, label: `LA.${key === "fort" ? "Fortitude" : key === "ref" ? "Reflex" : "Will"}`, ...this.actor.system.defences[key] }));
    context.itemGroups = ITEM_TYPES.map(type => ({
      type,
      label: game.i18n.localize(`LA.ItemType.${type}`),
      items: this.actor.items.filter(item => item.type === type).map(item => ({
        ...item.toObject(), id: item.id, displayImg: resolveItemIcon(item.toObject())
      }))
    }));
    context.lastResortItems = this.actor.items.filter(item => item.type === "last-resort").map(item => {
      const source = item.toObject();
      const tiers = Object.entries(source.system.damageByLevel ?? {}).filter(([, formula]) => formula);
      return { ...source, id: item.id, displayImg: resolveItemIcon(source), damageProgressionLabel: tiers.map(([level, formula]) => `${level === "base" ? game.i18n.localize("LA.LastResortBase") : `${game.i18n.localize("LA.Level")} ${level}`}: ${formula}`).join(" · ") };
    });
    const currentHp = safeNumber(this.actor.system.resources?.hp?.value);
    const maximumHp = safeNumber(this.actor.system.resources?.hp?.max);
    context.canUseLastResort = context.isCharacter && context.lastResortItems.length > 0 && maximumHp > 0 && currentHp <= maximumHp / 4
      && !this.actor.system.combat.lastResortUsed && !this.actor.system.combat.dead && !this.actor.system.combat.unconscious;
    context.lastResortDisabledReason = this.actor.system.combat.lastResortUsed ? game.i18n.localize("LA.LastResortAlreadyUsed")
      : maximumHp > 0 && currentHp > maximumHp / 4 ? game.i18n.localize("LA.LastResortQuarterHp") : game.i18n.localize("LA.LastResortUseHint");
    const resourcePercent = resource => {
      const max = safeNumber(resource?.max);
      return max > 0 ? Math.max(0, Math.min(100, safeNumber(resource.value) / max * 100)) : 0;
    };
    context.hpPercent = resourcePercent(this.actor.system.resources.hp);
    context.mpPercent = resourcePercent(this.actor.system.resources.mp);
    context.hpState = context.hpPercent <= 25 ? "critical" : context.hpPercent <= 50 ? "wounded" : "healthy";
    const protectionValues = value => (Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]+/))
      .map(entry => String(entry).trim().toLowerCase()).filter(Boolean);
    const protectionLabels = values => values.map(value => {
      const damageType = DAMAGE_TYPES.find(type => type.value === value);
      const conditionType = CONDITION_IMMUNITY_TYPES.find(type => type.value === value);
      return damageType || conditionType ? game.i18n.localize(damageType?.label ?? conditionType.label) : value;
    });
    context.protectionSummary = {
      resistances: protectionLabels(protectionValues(this.actor.system.combat.resistances)),
      immunities: protectionLabels(protectionValues(this.actor.system.combat.immunities)),
      vulnerabilities: protectionLabels(protectionValues(this.actor.system.combat.vulnerabilities)),
      conditionImmunities: protectionLabels(protectionValues(this.actor.system.combat.conditionImmunities))
    };
    const npcGaugePenalty = safeNumber(this.actor.system.combat.breakGaugePenalty);
    context.npcSkills = (this.actor.system.adversary?.skills ?? []).map(skill => ({ ...skill, label: skill.name, value: signed(safeNumber(skill.bonus) + npcGaugePenalty) }));
    context.npcAttributes = ATTRIBUTES.map(key => ({ key, label: game.i18n.localize(ATTRIBUTE_LABELS[key]), score: safeNumber(this.actor.system.adversary?.attributes?.[key], this.actor.system.attributes[key]?.score) }));
    context.activeEffects = [...this.actor.effects].map(effect => {
      const performance = effect.getFlag("last-arc-analogue", "performanceEffect");
      const duration = performance?.expiresAfter ? game.i18n.localize("LA.UntilPerformersNextTurn")
        : effect.duration?.rounds ? `${effect.duration.rounds} ${game.i18n.localize("LA.Rounds")}` : game.i18n.localize("LA.UntilRemoved");
      return { id: effect.id, name: effect.name, img: effect.img, description: performance?.description ?? effect.description ?? "", duration };
    });
    context.ruleStatusOptions = RULE_STATUS_EFFECTS.map(effect => ({ id: effect.id, label: game.i18n.localize(`LA.${effect.label}`) }));
    context.canLevelUp = this.actor.type === "character" && this.actor.system.details.level < LEVEL_XP.length - 1
      && this.actor.system.details.xp >= this.actor.system.details.nextLevel
      && this.actor.items.some(item => ["class", "advanced-class"].includes(item.type) && safeNumber(item.system.classLevel) > 0);
    context.gaugeSteps = [0, 1, 2, 3, 4, 5].map(step => ({ step, current: safeNumber(this.actor.system.combat.breakGauge) === step, bottom: step === 5, label: game.i18n.localize(["LA.BreakGaugeNormal", "LA.BreakGaugeMinusOne", "LA.BreakGaugeMinusTwo", "LA.BreakGaugeMinusFive", "LA.BreakGaugeMinusTen", "LA.BreakGaugeBottom"][step]) }));
    context.canSecondWind = this.actor.type === "character" && !actorHasStatus(this.actor, "diseased") && !this.actor.system.combat.secondWindUsed && !this.actor.system.combat.unconscious && !this.actor.system.combat.dead && safeNumber(this.actor.system.resources.hp.value) <= safeNumber(this.actor.system.resources.hp.max) / 2;
    context.canWakeCheck = this.actor.system.combat.unconscious && !this.actor.system.combat.dead && !this.actor.system.combat.persistentHpRecovery;
    context.injuries = this.actor.system.combat.injuries ?? [];
    context.recoveryActions = safeNumber(this.actor.system.combat.recoveryMinorActions);
    context.breakGaugePenaltyLabel = signed(this.actor.system.combat.breakGaugePenalty);
    context.isGM = game.user.isGM;
    context.atMaxLevel = this.actor.system.details.level >= LEVEL_XP.length - 1;
    context.showTripleCrit = this.actor.system.combat.rangedCriticalMultiplier > 2;
    context.hasWeaponProficiencies = Boolean(this.actor.system.combat.weaponProficiencies?.length);
    context.mancerAvailable = context.isCharacter && !context.isAeon && this.isEditable && canUseMancer(this.actor);
    // The 2d6 attribute generator only belongs to a sheet that is still being
    // created: once the character has a class (or already rolled its
    // attributes) the button is hidden so it cannot be clicked by accident.
    context.canRollAttributes = this.isEditable && !context.isAeon
      && !this.actor.items.some(item => ["class", "advanced-class"].includes(item.type))
      && !this.actor.getFlag("last-arc-analogue", "attributesRolled");
    context.weaponProficiencyList = (this.actor.system.combat.weaponProficiencies ?? []).map(group => game.i18n.localize(`LA.WeaponGroup.${group}`));
    if (this.actor.type === "npc") context.c = buildCreatureContext(this, { skillLabels: SKILL_LABELS, weaponSkillKey, weaponModeOf });
    return context;
  }

  activateListeners(html) {
    super.activateListeners(html);
    applyImageFallbacks(html);
    html.find(".rollable").on("click", this._onRoll.bind(this));
    html.find(".item-create").on("click", this._onItemCreate.bind(this));
    html.find(".item-edit").on("click", this._onItemEdit.bind(this));
    html.find(".item-delete").on("click", this._onItemDelete.bind(this));
    html.find(".item-roll").on("click", this._onItemRoll.bind(this));
    html.find(".la-use-last-resort").on("click", async event => { event.preventDefault(); await promptLastResort(this.actor); });
    html.find(".la-aeon-open").on("click", this._onAeonOpen.bind(this));
    html.find(".la-aeon-add").on("click", this._onAeonAdd.bind(this));
    html.find(".la-aeon-summon").on("click", this._onAeonSummon.bind(this));
    html.find("input[data-item-equipped]").on("change", async event => {
      const item = this.actor.items.get(event.currentTarget.dataset.itemId);
      if (item) await item.update({ "system.equipped": event.currentTarget.checked });
    });
    html.find(".apply-damage").on("click", this._onApplyDamage.bind(this));
    html.find(".la-open-protection-config").on("click", this._onProtectionConfig.bind(this));
    html.find(".la-second-wind").on("click", async event => { event.preventDefault(); await this.actor.useSecondWind(); });
    html.find(".la-rest").on("click", this._onRest.bind(this));
    html.find(".la-recovery-action").on("click", async event => { event.preventDefault(); await this.actor.takeRecoveryAction(); });
    html.find(".la-wake-check").on("click", this._onWakeCheck.bind(this));
    html.find(".la-injury-delete").on("click", this._onInjuryDelete.bind(this));
    html.find(".resource-control").on("click", this._onResourceControl.bind(this));
    html.find(".roll-attributes").on("click", this._onRollAttributes.bind(this));
    html.find(".la-hero-spend").on("click", async event => { event.preventDefault(); await promptSpendHeroPoint(this.actor); });
    html.find(".la-level-up").on("click", this._onLevelUp.bind(this));
    html.find(".la-open-mancer").on("click", event => { event.preventDefault(); openCharacterMancer(this.actor); });
    // A brand-new character sheet asks once per opening whether to use the Character Mancer.
    if (!this._mancerOffered && this.isEditable && this.actor.type === "character") {
      this._mancerOffered = true;
      setTimeout(() => offerCharacterMancer(this.actor).catch(error => console.error("Last Arc | Character Mancer prompt failed", error)), 200);
    }
    html.find(".la-view-tree").on("click", event => {
      event.preventDefault();
      const item = this.actor.items.get(event.currentTarget.dataset.itemId);
      if (item) this._viewTalentTrees(item);
    });
    html.find(".active-effect-delete").on("click", this._onActiveEffectDelete.bind(this));
    html.find(".la-apply-status").on("click", async event => {
      event.preventDefault();
      const status = html.find("[name='ruleStatus']").val();
      if (!status) return;
      if (actorImmuneToStatus(this.actor, status)) return ui.notifications.warn(game.i18n.format("LA.Creature.ImmuneToStatus", { name: this.actor.name }));
      await createRuleStatus(this.actor, status);
    });
    if (this.actor.type === "npc") activateCreatureListeners(this, html);
  }

  async _onLevelUp(event) {
    event.preventDefault();
    const level = safeNumber(this.actor.system.details.level, 1);
    const nextLevel = level + 1;
    const xpRequired = LEVEL_XP[nextLevel];
    if (!xpRequired || safeNumber(this.actor.system.details.xp) < xpRequired) return;

    const ownedClasses = this.actor.items.filter(item => ["class", "advanced-class"].includes(item.type) && safeNumber(item.system.classLevel) > 0);
    const classes = ownedClasses.filter(item => ["class", "advanced-class"].includes(item.type)
      && (item.type !== "advanced-class" || safeNumber(item.system.classLevel) < 10));
    if (!ownedClasses.length) return ui.notifications.error(game.i18n.localize("LA.NoLevelClass"));
    const classPack = game.packs.get("last-arc-analogue.classes");
    const ownedClassNames = new Set(classes.filter(item => item.type === "class").map(item => item.name));
    const advancedPack = game.packs.get("last-arc-analogue.advanced-classes");
    const baseAvailable = classPack ? (await classPack.getDocuments()).filter(item => !ownedClassNames.has(item.name)) : [];
    // From the first level an advanced class can be taken, every advanced class
    // is shown: the ones whose requirements are not met yet appear locked, with
    // the list of what is still missing.
    const advancedCandidates = nextLevel >= 8 && advancedPack ? (await advancedPack.getDocuments()).filter(item =>
      !this.actor.items.some(owned => owned.type === "advanced-class" && owned.name === item.name)
      && nextLevel >= safeNumber(item.system.minimumCharacterLevel, 7) + 1
    ) : [];
    const advancedAvailable = advancedCandidates.filter(item => this._meetsAdvancedClassPrerequisites(item, nextLevel));
    const advancedLocked = advancedCandidates.filter(item => !advancedAvailable.includes(item));
    const availableClasses = [...baseAvailable, ...advancedAvailable];
    const classChoices = [...classes.map(item => ({ item, isNew: false })), ...availableClasses.map(item => ({ item, isNew: true }))];
    const selectedClass = classChoices.length === 1 && !advancedLocked.length ? classChoices[0] : await this._chooseLevelClass(classes, availableClasses, advancedLocked, nextLevel);
    if (!selectedClass) return;

    let attributeIncreases = null;
    if (nextLevel % 4 === 0) {
      attributeIncreases = await this._chooseAttributeIncreases();
      if (!attributeIncreases) return;
    }

    const projectedAttributes = {};
    for (const key of ATTRIBUTES) projectedAttributes[key] = safeNumber(this.actor.system.attributes[key].score, 10);
    for (const key of attributeIncreases ?? []) projectedAttributes[key] += 1;
    const nextClassLevel = selectedClass.isNew ? Math.max(1, safeNumber(selectedClass.item.system.classLevel, 1)) : safeNumber(selectedClass.item.system.classLevel) + 1;
    const newTechnicks = [];
    if (selectedClass.isNew && selectedClass.item.system.startingTechnicks?.length) {
      const startingTechnick = await this._chooseTechnick({ bonusTechnicks: selectedClass.item.system.startingTechnicks, classItem: selectedClass.item, characterLevel: nextLevel, projectedAttributes, priorSelections: newTechnicks });
      if (!startingTechnick) return;
      newTechnicks.push(startingTechnick);
    }
    const bonusLevels = selectedClass.item.system.bonusTechnickLevels ?? [];
    const hasClassBonus = !selectedClass.isNew
      && selectedClass.item.type === "class"
      && bonusLevels.map(Number).includes(nextClassLevel);
    if (hasClassBonus) {
      const technick = await this._chooseTechnick({
        bonusTechnicks: selectedClass.item.system.bonusTechnicks ?? [],
        classItem: selectedClass.item,
        characterLevel: nextLevel,
        projectedAttributes,
        priorSelections: newTechnicks
      });
      if (!technick) return;
      newTechnicks.push(technick);
    }

    const result = await this._applyClassDrop(selectedClass.item.toObject(), { levelUp: true });
    if (!result) return;

    if (attributeIncreases?.length) {
      const oldMaxHP = safeNumber(this.actor.system.resources.hp.max);
      const oldMaxMP = safeNumber(this.actor.system.resources.mp.max);
      const update = {};
      for (const key of attributeIncreases) update[`system.attributes.${key}.score`] = safeNumber(this.actor.system.attributes[key].score, 10) + 1;
      await this.actor.update(update);
      await this._recalculateClassResources(oldMaxHP, oldMaxMP);
    }
    for (const technick of newTechnicks) await this._grantTechnick(technick);
    if (attributeIncreases?.includes("int")) await this._learnOpenPerformanceSlots();
    ui.notifications.info(game.i18n.format("LA.LevelUpComplete", { level: nextLevel }));
    showLevelUpBanner({ level: nextLevel, name: this.actor.name, img: this.actor.img });
  }

  _meetsAdvancedClassPrerequisites(item, characterLevel = safeNumber(this.actor.system.details.level, 1)) {
    return this._advancedClassRequirements(item, characterLevel).every(requirement => requirement.met);
  }

  /**
   * Itemised advanced-class requirements, each {label, met}, so the level-up
   * window can show a locked class together with what is still missing.
   */
  _advancedClassRequirements(item, characterLevel = safeNumber(this.actor.system.details.level, 1)) {
    const requirements = item.system ?? {};
    const L = key => game.i18n.localize(key);
    const F = (key, data) => game.i18n.format(key, data);
    const list = [];
    const minimumLevel = safeNumber(requirements.minimumCharacterLevel, 7) + 1;
    list.push({ label: F("LA.AdvReqLevel", { level: minimumLevel, current: characterLevel }), met: characterLevel >= minimumLevel });
    for (const key of requirements.trainedSkills ?? []) {
      list.push({ label: F("LA.AdvReqTrained", { skill: L(SKILL_LABELS[key] ?? key) }), met: Boolean(this.actor.system.skills[key]?.trained) });
    }
    const known = values => new Set(values.map(value => String(value).normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim()));
    const techItems = this.actor.items.filter(entry => entry.type === "technick");
    const technicks = known(techItems.flatMap(entry => [entry.name, ...(entry.system.selectedWeaponGroup ? [`Weapon Proficiency (${entry.system.selectedWeaponGroup})`] : []), ...(entry.system.selectedSkill ? [`Skill Focus (${entry.system.selectedSkill})`] : [])]));
    for (const group of requirements.requiredTechnickGroups ?? []) {
      list.push({ label: F("LA.AdvReqTechnick", { names: group.join(L("LA.AdvReqOr")) }), met: group.some(name => technicks.has(name.toLowerCase())) });
    }
    const talents = this.actor.items.filter(entry => entry.type === "talent");
    const talentNames = known(talents.map(entry => entry.name));
    const usedTalents = new Set();
    for (const rule of requirements.requiredTalentGroups ?? []) {
      const candidates = talents.filter(talent => !usedTalents.has(talent.id) && (rule.trees?.includes(talent.system.tree) || rule.names?.some(name => talentNames.has(name.toLowerCase()) && name.toLowerCase() === talent.name.toLowerCase())));
      const needed = safeNumber(rule.count, 1);
      const met = candidates.length >= needed;
      for (const talent of candidates.slice(0, needed)) usedTalents.add(talent.id);
      const label = rule.trees?.length
        ? F("LA.AdvReqTalentTrees", { count: needed, trees: rule.trees.join(L("LA.AdvReqOr")), have: Math.min(candidates.length, needed) })
        : F("LA.AdvReqTalentNames", { names: (rule.names ?? []).join(L("LA.AdvReqOr")) });
      list.push({ label, met });
    }
    return list;
  }

    async _chooseLevelClass(classes, availableClasses, lockedClasses = [], characterLevel = safeNumber(this.actor.system.details.level, 1) + 1) {
    const plain = value => String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const blurb = item => {
      const text = plain(item.system.description);
      return text.length > 190 ? `${text.slice(0, 187).trim()}…` : text;
    };
    const stats = item => [
      safeNumber(item.system.hpPerLevel) ? `HP +${safeNumber(item.system.hpPerLevel)}` : "",
      safeNumber(item.system.mpPerLevel) ? `MP +${safeNumber(item.system.mpPerLevel)}` : "",
      item.system.initiativeDie ? `${game.i18n.localize("LA.Initiative")} ${item.system.initiativeDie}` : ""
    ].filter(Boolean);
    const entries = [
      ...classes.map((item, index) => ({
        id: `owned-${index}`, name: item.name, img: item.img,
        subtitle: game.i18n.format("LA.ClassLevelArrow", { from: safeNumber(item.system.classLevel), to: safeNumber(item.system.classLevel) + 1 }),
        badge: game.i18n.localize(item.type === "advanced-class" ? "LA.AdvancedClassBadge" : "LA.ContinueClassBadge"),
        group: "owned", stats: stats(item), blurb: blurb(item), description: plain(item.system.description),
        accent: item.type === "advanced-class" ? "#e7c97f" : "#59c3ff"
      })),
      ...availableClasses.map((item, index) => ({
        id: `new-${index}`, name: item.name, img: item.img,
        subtitle: game.i18n.localize("LA.NewClassLevelOne"),
        badge: game.i18n.localize(item.type === "advanced-class" ? "LA.AdvancedClassBadge" : "LA.NewClassBadge"),
        group: item.type === "advanced-class" ? "advanced" : "new", stats: stats(item), blurb: blurb(item), description: plain(item.system.description),
        requirements: item.type === "advanced-class" ? this._advancedClassRequirements(item, characterLevel) : [],
        accent: item.type === "advanced-class" ? "#e7c97f" : "#3fe0b5"
      })),
      ...lockedClasses.map((item, index) => {
        const requirements = this._advancedClassRequirements(item, characterLevel);
        const missing = requirements.filter(requirement => !requirement.met).length;
        return {
          id: `locked-${index}`, name: item.name, img: item.img,
          subtitle: game.i18n.format("LA.AdvReqMissing", { count: missing }),
          badge: game.i18n.localize("LA.AdvancedClassBadge"),
          group: "advanced", stats: stats(item), blurb: blurb(item), description: plain(item.system.description),
          locked: true, requirements, accent: "#8a7f9e"
        };
      })
    ];
    const groups = [{ key: "owned", label: game.i18n.localize("LA.ClassGroupOwned") }, { key: "new", label: game.i18n.localize("LA.ClassGroupNew") }, { key: "advanced", label: game.i18n.localize("LA.ClassGroupAdvanced") }]
      .filter(group => entries.some(entry => entry.group === group.key));
    const nextLevel = safeNumber(this.actor.system.details.level, 1) + 1;
    const picked = await chooseFromGallery({
      title: game.i18n.localize("LA.SelectLevelClass"),
      kicker: game.i18n.format("LA.LevelUpKicker", { level: nextLevel }),
      hint: game.i18n.localize("LA.SelectLevelClassHint"),
      entries, groups, layout: "cards", search: false,
      confirmLabel: game.i18n.localize("LA.AdvanceConfirm")
    });
    const [kind, rawIndex] = String(picked?.[0] ?? "").split("-");
    const index = Number(rawIndex);
    return kind === "owned" ? { item: classes[index], isNew: false } : kind === "new" ? { item: availableClasses[index], isNew: true } : null;
  }

    async _chooseAeonName(excluded = []) {
    const pack = game.packs.get("last-arc-analogue.aeons");
    if (!pack) { ui.notifications.error(game.i18n.localize("LA.AeonPackUnavailable")); return null; }
    const documents = (await pack.getDocuments()).filter(entry => !excluded.includes(entry.system.aeon?.aeonId));
    if (!documents.length) { ui.notifications.warn(game.i18n.localize("LA.NoMoreAeons")); return null; }
    const picked = await chooseFromGallery({
      title: game.i18n.localize("LA.SelectAeon"),
      hint: game.i18n.localize("LA.SelectAeonHint"),
      layout: "cards", search: false,
      entries: documents.map(entry => ({ id: entry.system.aeon.aeonId, name: entry.system.aeon.name, img: entry.img, subtitle: entry.system.aeon.epithet, description: String(entry.system.details?.biography ?? entry.system.description ?? "").replace(/<[^>]*>/g, " ").trim() }))
    });
    return picked?.[0] ? String(picked[0]) : null;
  }

  async _createSummonerAeon(aeonId, classItem) {
    const pack = game.packs.get("last-arc-analogue.aeons");
    const sourceActor = pack && (await pack.getDocuments()).find(entry => entry.system.aeon?.aeonId === aeonId);
    if (!sourceActor) return ui.notifications.error(game.i18n.localize("LA.AeonPackUnavailable"));
    try {
      const source = sourceActor.toObject();
      delete source._id;
      for (const item of source.items ?? []) delete item._id;
      source.name = `${source.system.aeon.name} — ${this.actor.name}`;
      const ownership = { default: 0 };
      for (const user of game.users) if (!user.isGM && this.actor.testUserPermission(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)) ownership[user.id] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
      source.ownership = ownership;
      source.flags ??= {};
      source.flags["last-arc-analogue"] = { ...(source.flags["last-arc-analogue"] ?? {}), aeonCompanion: { ownerSummonerUuid: this.actor.uuid, aeonId } };
      source.system.aeon.ownerSummonerUuid = this.actor.uuid;
      const aeonActor = await Actor.create(source, { keepId: false });
      await syncAeonProgression(aeonActor, safeNumber(classItem.system.classLevel, 1), safeNumber(this.actor.system.details.level, 1));
      await this.actor.createEmbeddedDocuments("Item", [{
        name: `${aeonActor.system.aeon.name} · ${game.i18n.localize("LA.Aeon")}`,
        type: "feature", img: aeonActor.img,
        system: { category: "Aeon", description: game.i18n.format("LA.AeonRosterDescription", { level: classItem.system.classLevel, cost: safeNumber(classItem.system.classLevel) * 5 }), automation: { kind: "aeonRoster", actorUuid: aeonActor.uuid, aeonId } },
        flags: { "last-arc-analogue": { aeonRoster: true, summonerActorUuid: this.actor.uuid, aeonActorUuid: aeonActor.uuid } }
      }]);
      ui.notifications.info(game.i18n.format("LA.AeonAdded", { name: aeonActor.system.aeon.name }));
      return aeonActor;
    } catch (error) {
      console.error("Last Arc | Could not create Summoner Aeon actor", error);
      ui.notifications.error(game.i18n.localize("LA.AeonCreateFailed"));
      return null;
    }
  }

  async _syncSummonerAeons(classItem) {
    const entries = this.actor.items.filter(item => item.type === "feature" && item.system.automation?.kind === "aeonRoster");
    for (const entry of entries) {
      const companion = await fromUuid(entry.system.automation.actorUuid).catch(() => null);
      if (companion) await syncAeonProgression(companion, safeNumber(classItem.system.classLevel, 1), safeNumber(this.actor.system.details.level, 1));
    }
  }

  async _onAeonOpen(event) {
    event.preventDefault();
    const aeon = await fromUuid(event.currentTarget.dataset.actorUuid).catch(() => null);
    if (!aeon) return ui.notifications.warn(game.i18n.localize("LA.AeonActorMissing"));
    aeon.sheet.render(true);
  }

  async _onAeonAdd(event) {
    event.preventDefault();
    const known = this.actor.items.filter(item => item.type === "feature" && item.system.automation?.kind === "aeonRoster").map(item => item.system.automation.aeonId);
    const choice = await this._chooseAeonName(known);
    if (!choice) return;
    const summoner = this.actor.items.find(item => item.type === "advanced-class" && item.name === "Summoner");
    if (summoner) await this._createSummonerAeon(choice, summoner);
  }

  async _onAeonSummon(event) {
    event.preventDefault();
    const row = event.currentTarget.closest("[data-item-id]");
    const entry = this.actor.items.get(row?.dataset.itemId);
    const aeon = await fromUuid(entry?.system.automation?.actorUuid ?? "").catch(() => null);
    if (!aeon) return ui.notifications.warn(game.i18n.localize("LA.AeonActorMissing"));
    await this._summonAeon(aeon);
  }

  async _summonAeon(aeonActor) {
    const classItem = this.actor.items.find(item => item.type === "advanced-class" && item.name === "Summoner");
    if (!classItem) return ui.notifications.warn(game.i18n.localize("LA.SummonerClassRequired"));
    const scene = canvas?.scene;
    const summonerToken = this.actor.getActiveTokens(true, true).find(token => token.scene?.id === scene?.id);
    if (!scene || !summonerToken) return ui.notifications.warn(game.i18n.localize("LA.PlaceSummonerToken"));
    const classLevel = Math.max(1, safeNumber(classItem.system.classLevel, 1));
    const mpCost = 5 * classLevel;
    if (safeNumber(this.actor.system.resources.mp.value) < mpCost) return ui.notifications.warn(game.i18n.format("LA.AeonNotEnoughMP", { cost: mpCost }));
    const day = Math.floor(safeNumber(game.time?.worldTime) / 86400);
    let daily = this.actor.system.combat.aeonSummons ?? { day, usedAeonIds: [], astralUsesSpent: 0 };
    if (safeNumber(daily.day, -1) !== day) daily = { day, usedAeonIds: [], astralUsesSpent: 0 };
    const alreadyUsed = (daily.usedAeonIds ?? []).includes(aeonActor.system.aeon.aeonId);
    const extraUses = Math.floor(classLevel / 2);
    if (alreadyUsed && safeNumber(daily.astralUsesSpent) >= extraUses) return ui.notifications.warn(game.i18n.localize("LA.AeonDailyUseSpent"));
    await syncAeonProgression(aeonActor, classLevel, safeNumber(this.actor.system.details.level, 1));
    const previousSummons = canvas.tokens.placeables.filter(token => token.actor?.flags?.["last-arc-analogue"]?.aeonCompanion?.ownerSummonerUuid === this.actor.uuid);
    const oldIds = previousSummons.map(token => token.id);
    const oldEffects = aeonActor.effects.filter(effect => effect.getFlag("last-arc-analogue", "aeonSummon"));
    if (oldIds.length) await scene.deleteEmbeddedDocuments("Token", oldIds);
    if (oldEffects.length) await aeonActor.deleteEmbeddedDocuments("ActiveEffect", oldEffects.map(effect => effect.id));
    const grid = safeNumber(canvas.grid?.size, 100);
    const positions = [{ x: summonerToken.document.x + summonerToken.document.width * grid, y: summonerToken.document.y }];
    if (aeonActor.system.aeon.aeonId === "pleiades") positions.push({ x: positions[0].x + grid, y: positions[0].y });
    const tokenData = [];
    for (const position of positions) {
      const doc = await aeonActor.getTokenDocument({ ...position, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY, actorLink: true });
      const data = doc.toObject();
      delete data._id;
      data.actorId = aeonActor.id;
      data.actorLink = true;
      data.flags ??= {};
      data.flags["last-arc-analogue"] = { ...(data.flags["last-arc-analogue"] ?? {}), aeonEntity: positions.length > 1 ? (tokenData.length ? "Pythoness" : "Maiden") : "" };
      tokenData.push(data);
    }
    const tokens = await scene.createEmbeddedDocuments("Token", tokenData);
    const turns = Math.max(1, 5 + safeNumber(this.actor.system.attributes.mnd.modifier));
    await aeonActor.createEmbeddedDocuments("ActiveEffect", [{
      name: `${aeonActor.system.aeon.name} · ${game.i18n.localize("LA.Summoned")}`,
      img: aeonActor.img, origin: this.actor.uuid, duration: { rounds: turns }, changes: [],
      flags: { "last-arc-analogue": { aeonSummon: { ownerSummonerUuid: this.actor.uuid, sceneId: scene.id, tokenIds: tokens.map(token => token.id) } } }
    }]);
    const nextDaily = { ...daily, usedAeonIds: [...new Set([...(daily.usedAeonIds ?? []), aeonActor.system.aeon.aeonId])], astralUsesSpent: safeNumber(daily.astralUsesSpent) + (alreadyUsed ? 1 : 0) };
    await this.actor.update({ "system.resources.mp.value": safeNumber(this.actor.system.resources.mp.value) - mpCost, "system.combat.aeonSummons": nextDaily });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), content: `<p><strong>${game.i18n.localize("LA.SummonAeon")}:</strong> ${foundry.utils.escapeHTML(aeonActor.system.aeon.name)} (${game.i18n.format("LA.AeonCostTurns", { cost: mpCost, turns })}).</p>` });
  }

    async _chooseAttributeIncreases() {
    const icons = { str: "fas fa-fist-raised", vit: "fas fa-heart", agi: "fas fa-wind", int: "fas fa-book", mnd: "fas fa-eye", cha: "fas fa-crown" };
    const colors = { str: "#ff7a59", vit: "#22c38a", agi: "#59c3ff", int: "#8f7bff", mnd: "#3fe0b5", cha: "#e7c97f" };
    const picked = await chooseFromGallery({
      title: game.i18n.localize("LA.SelectAttributeIncrease"),
      kicker: game.i18n.format("LA.LevelUpKicker", { level: safeNumber(this.actor.system.details.level, 1) + 1 }),
      hint: game.i18n.localize("LA.AttributeIncreasePickerHint"),
      count: 2, repeat: true, search: false, width: 860, height: 560,
      entries: ATTRIBUTES.map(key => ({
        id: key, name: game.i18n.localize(ATTRIBUTE_LABELS[key]), icon: icons[key], accent: colors[key],
        subtitle: `${safeNumber(this.actor.system.attributes[key]?.score, 10)}`,
        description: game.i18n.localize("LA.AttributeIncreaseHint")
      }))
    });
    return picked?.length === 2 ? picked : null;
  }

    async _chooseTechnick({ bonusTechnicks = null, classItem = null, characterLevel, projectedAttributes = {}, projectedTrainedSkills = [], priorSelections = [] } = {}) {
    const pack = game.packs.get("last-arc-analogue.technicks");
    if (!pack) {
      ui.notifications.error(game.i18n.localize("LA.TechnickPackUnavailable"));
      return null;
    }
    const all = await pack.getDocuments();
    const normalize = name => String(name ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
    const bonusNames = bonusTechnicks?.map(normalize) ?? null;
    const bonusWeaponGroups = (bonusTechnicks ?? []).map(name => String(name).match(/^Weapon Proficiency \((.+)\)$/i)?.[1]?.toLowerCase()).filter(Boolean);
    const owned = new Set([...this.actor.items.filter(entry => entry.type === "technick").map(entry => normalize(entry.name)), ...priorSelections.map(entry => normalize(entry.name))]);
    const candidates = all.filter(item => {
      const isWeaponChoice = item.name === "Weapon Proficiency" && bonusWeaponGroups.length > 0;
      return !bonusNames || bonusNames.includes(normalize(item.name)) || isWeaponChoice;
    });
    const docs = candidates.filter(item => this._meetsTechnickPrerequisites(item, { characterLevel, projectedAttributes, projectedTrainedSkills, priorSelections, classItem, allowedWeaponGroups: bonusNames ? bonusWeaponGroups : WEAPON_GROUPS }));
    if (!docs.length) {
      ui.notifications.error(game.i18n.localize("LA.NoEligibleTechnicks"));
      return null;
    }
    const locked = candidates.filter(item => !docs.includes(item) && (item.system.repeatable || !owned.has(normalize(item.name))));
    const entry = (item, isLocked) => {
      const requirements = this._technickPrerequisiteText(item);
      return {
        id: item.id, name: item.name, img: item.img, locked: isLocked,
        subtitle: requirements ? `${game.i18n.localize("LA.Requirements")}: ${requirements}` : game.i18n.localize("LA.NoRequirements"),
        description: item.system.description ?? "",
        meta: [item.system.repeatable ? game.i18n.localize("LA.Repeatable") : "", owned.has(normalize(item.name)) ? game.i18n.localize("LA.AlreadyKnown") : ""],
        lockReason: isLocked ? `${game.i18n.localize("LA.Requirements")}: ${requirements || "—"}` : ""
      };
    };
    const entries = [...docs.map(item => entry(item, false)), ...locked.map(item => entry(item, true))];
    const picked = await chooseFromGallery({
      title: game.i18n.localize("LA.SelectTechnick"),
      kicker: characterLevel ? game.i18n.format("LA.LevelUpKicker", { level: characterLevel }) : "",
      hint: game.i18n.localize(bonusNames ? "LA.SelectClassBonusTechnickHint" : "LA.SelectTechnickHint"),
      entries, showLockedToggle: true
    });
    const selection = picked?.[0] ? all.find(item => item.id === picked[0]) : null;
    if (!selection) return null;

    return this._configureTechnick(selection.toObject(), { classItem, projectedAttributes, projectedTrainedSkills, priorSelections, weaponGroups: bonusNames ? bonusWeaponGroups : null });
  }

    async _choosePerformances(count) {
    const required = Math.max(0, Math.floor(safeNumber(count)));
    if (!required) return [];
    const pack = game.packs.get("last-arc-analogue.performances");
    if (!pack) {
      ui.notifications.error(game.i18n.localize("LA.PerformancePackUnavailable"));
      return null;
    }
    const learned = new Set(this.actor.items.filter(item => item.type === "performance").map(item => item.name));
    const choices = (await pack.getDocuments()).filter(item => !learned.has(item.name));
    if (choices.length < required) {
      ui.notifications.error(game.i18n.format("LA.NotEnoughUnlearnedPerformances", { required, available: choices.length }));
      return null;
    }
    const picked = await chooseFromGallery({
      title: game.i18n.localize("LA.LearnPerformances"),
      hint: game.i18n.format("LA.SelectPerformancesHint", { count: required }),
      count: required,
      entries: choices.map(item => ({ id: item.id, name: item.name, img: item.img, subtitle: item.system.skill ? game.i18n.localize(SKILL_LABELS[item.system.skill] ?? item.system.skill) : "", description: item.system.description ?? "" }))
    });
    return picked ? picked.map(id => choices.find(item => item.id === id)).filter(Boolean) : null;
  }

  async _learnOpenPerformanceSlots() {
    const copies = this.actor.items.filter(item => item.type === "technick" && item.name === "Bardic Study").length;
    const slots = copies * Math.max(0, 1 + safeNumber(this.actor.system.attributes.int?.modifier));
    const missing = Math.max(0, slots - this.actor.items.filter(item => item.type === "performance").length);
    if (!missing) return [];
    const selections = await this._choosePerformances(missing);
    if (!selections) return null;
    return this.actor.createEmbeddedDocuments("Item", selections.map(item => item.toObject()));
  }

  async _configureTechnick(itemData, { classItem = null, projectedAttributes = {}, projectedTrainedSkills = [], priorSelections = [], weaponGroups = null } = {}) {
    const choiceType = itemData.system.choice?.type;
    if (!choiceType) return itemData;
    let choices = [];
    if (choiceType === "trainedSkill") {
      choices = Object.keys(SKILLS).filter(key => (this.actor.system.skills[key]?.trained || projectedTrainedSkills.includes(key)) && !this.actor.items.some(item => item.type === "technick" && item.system.selectedSkill === key) && !priorSelections.some(item => item.system.choice?.type === "trainedSkill" && item.system.selectedSkill === key));
    } else if (choiceType === "classSkillTraining") {
      const classSkills = new Set([...this.actor.items.filter(item => ["class", "advanced-class"].includes(item.type)).flatMap(item => item.system.classSkills ?? []), ...(classItem?.system.classSkills ?? []), ...WEAPON_SKILLS]);
      choices = [...classSkills].filter(key => SKILLS[key] && !this.actor.system.skills[key]?.trained && !projectedTrainedSkills.includes(key) && !priorSelections.some(item => item.system.selectedSkill === key && item.system.choice?.type === "classSkillTraining"));
    } else if (choiceType === "weaponGroup") {
      choices = (weaponGroups ?? itemData.system.choice.options ?? WEAPON_GROUPS).filter(group => !this.actor.items.some(item => item.type === "technick" && item.system.selectedWeaponGroup === group) && !priorSelections.some(item => item.system.selectedWeaponGroup === group));
    }
    if (["trainedSkill", "classSkillTraining", "weaponGroup"].includes(choiceType)) {
      if (!choices.length) {
        ui.notifications.error(game.i18n.localize("LA.NoTechnickChoices"));
        return null;
      }
      const weaponIcons = { axes: "fas fa-gavel", bludgeons: "fas fa-hammer", bows: "fas fa-bullseye", crossbows: "fas fa-crosshairs", knives: "fas fa-utensils", polearms: "fas fa-grip-lines-vertical", staves: "fas fa-magic", swords: "fas fa-khanda" };
      const picked = await chooseFromGallery({
        title: game.i18n.format("LA.TechnickChoiceOf", { name: itemData.name }),
        hint: game.i18n.localize(choiceType === "weaponGroup" ? "LA.WeaponGroupChoice" : "LA.SkillChoice"),
        search: false, width: 860, height: 600,
        entries: choices.map(key => ({
          id: key,
          name: game.i18n.localize(SKILL_LABELS[key] ?? `LA.WeaponGroup.${key}`),
          icon: choiceType === "weaponGroup" ? weaponIcons[key] ?? "fas fa-khanda" : `fas ${SKILL_ICONS[key] ?? "fa-star"}`,
          subtitle: SKILLS[key] ? game.i18n.localize(ATTRIBUTE_LABELS[SKILLS[key]]) : "",
          description: itemData.system.description ?? ""
        }))
      });
      const chosen = picked?.[0] ?? null;
      if (!chosen) return null;
      if (choiceType === "weaponGroup") {
        itemData.system.selectedWeaponGroup = chosen;
        itemData.system.selectedWeaponGroupLabel = game.i18n.localize(`LA.WeaponGroup.${chosen}`);
      } else {
        itemData.system.selectedSkill = chosen;
        itemData.system.selectedSkillLabel = game.i18n.localize(SKILL_LABELS[chosen] ?? chosen);
      }
      if (choiceType === "trainedSkill") itemData.system.effects.skillBonuses = { [chosen]: 5 };
    } else if (choiceType === "languages") {
      const intelligence = safeNumber(projectedAttributes.int, this.actor.system.attributes.int.score);
      const count = Math.max(1, 1 + Math.floor((intelligence - 10) / 2));
      const names = await new Promise(resolve => new Dialog({
      lastArcTheme: true,
        title: game.i18n.localize("LA.TechnickChoice"),
        content: `<form><p>${game.i18n.format("LA.EnterLanguagesHint", { count })}</p><input name="languages" type="text"></form>`,
        buttons: {
          choose: { label: game.i18n.localize("LA.Choose"), callback: html => resolve(String(html.find("[name=languages]").val() ?? "").split(",").map(value => value.trim()).filter(Boolean)) },
          cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) }
        },
        default: "choose", close: () => resolve(null)
      }).render(true));
      if (!names || names.length !== count) {
        ui.notifications.warn(game.i18n.format("LA.EnterLanguagesError", { count }));
        return null;
      }
      itemData.system.selectedLanguages = names;
    }
    return itemData;
  }

  _meetsTechnickPrerequisites(item, { characterLevel, projectedAttributes = {}, projectedTrainedSkills = [], priorSelections = [], classItem = null, allowedWeaponGroups = WEAPON_GROUPS } = {}) {
    const requirements = item.system.prerequisites ?? {};
    const score = key => safeNumber(projectedAttributes[key], this.actor.system.attributes[key]?.score);
    if (safeNumber(characterLevel, this.actor.system.details.level) < safeNumber(requirements.characterLevel)) return false;
    for (const [key, minimum] of Object.entries(requirements.attributes ?? {})) if (score(key) < safeNumber(minimum)) return false;
    const trained = key => this.actor.system.skills[key]?.trained || projectedTrainedSkills.includes(key);
    if ((requirements.skills ?? []).some(key => !trained(key))) return false;
    if ((requirements.anySkills ?? []).length && !requirements.anySkills.some(trained)) return false;
    const normalize = name => String(name ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
    const owned = new Set([...this.actor.items.filter(entry => entry.type === "technick").map(entry => normalize(entry.name)), ...priorSelections.map(entry => normalize(entry.name))]);
    if (requirements.technicks?.some(name => !owned.has(normalize(name)))) return false;
    if (!item.system.repeatable && owned.has(normalize(item.name))) return false;
    if (item.system.choice?.type === "classSkillTraining") {
      const classSkills = new Set([...this.actor.items.filter(entry => ["class", "advanced-class"].includes(entry.type)).flatMap(entry => entry.system.classSkills ?? []), ...(classItem?.system.classSkills ?? []), ...WEAPON_SKILLS]);
      if (![...classSkills].some(key => SKILLS[key] && !trained(key) && !priorSelections.some(entry => entry.system.choice?.type === "classSkillTraining" && entry.system.selectedSkill === key))) return false;
    }
    if (item.system.choice?.type === "weaponGroup") {
      const choices = allowedWeaponGroups ?? item.system.choice.options ?? WEAPON_GROUPS;
      if (!choices.some(group => !this.actor.items.some(entry => entry.type === "technick" && entry.system.selectedWeaponGroup === group) && !priorSelections.some(entry => entry.system.selectedWeaponGroup === group))) return false;
    }
    if (item.system.choice?.type === "trainedSkill" && !Object.keys(SKILLS).some(key => trained(key) && !this.actor.items.some(entry => entry.type === "technick" && entry.system.selectedSkill === key) && !priorSelections.some(entry => entry.system.choice?.type === "trainedSkill" && entry.system.selectedSkill === key))) return false;
    return true;
  }

  _technickPrerequisiteText(item) {
    return formatTechnickPrerequisites(item.system);
  }

  async _grantTechnick(itemData) {
    let performances = [];
    let spells = [];
    if (itemData.name === "Bardic Study") {
      const slots = Math.max(0, safeNumber(itemData.system.effects?.performanceSlotsPerCopy) * (1 + safeNumber(this.actor.system.attributes.int?.modifier)));
      performances = await this._choosePerformances(slots);
      if (!performances) return null;
    }
    if (itemData.name === "Arcane Study") {
      const slots = Math.max(1, safeNumber(itemData.system.effects?.spellSlotsPerCopy, 1) * (1 + safeNumber(this.actor.system.attributes.int?.modifier)));
      spells = await this._chooseSpells(slots);
      if (!spells) return null;
    }
    const oldMaxHP = safeNumber(this.actor.system.resources.hp.max);
    const oldMaxMP = safeNumber(this.actor.system.resources.mp.max);
    const [created] = await this.actor.createEmbeddedDocuments("Item", [itemData]);
    if (performances.length) await this.actor.createEmbeddedDocuments("Item", performances.map(item => item.toObject()));
    if (spells.length) await this.actor.createEmbeddedDocuments("Item", spells.map(item => item.toObject()));
    if (itemData.system.selectedSkill && itemData.system.choice?.type === "classSkillTraining") {
      await this.actor.update({ [`system.skills.${itemData.system.selectedSkill}.trained`]: true });
    }
    if (itemData.system.selectedLanguages?.length) {
      const current = String(this.actor.system.details.languages ?? "").split(",").map(name => name.trim()).filter(Boolean);
      await this.actor.update({ "system.details.languages": [...new Set([...current, ...itemData.system.selectedLanguages])].join(", ") });
    }
    await this._recalculateClassResources(oldMaxHP, oldMaxMP);
    return created;
  }

  _meetsSpellLearningPrerequisites(spell) {
    const requirements = spell.system.prerequisites ?? {};
    const level = safeNumber(this.actor.system.details.level, 1);
    if (level < safeNumber(requirements.characterLevel)) return false;
    for (const [attribute, minimum] of Object.entries(requirements.attributes ?? {})) {
      if (safeNumber(this.actor.system.attributes[attribute]?.score) < safeNumber(minimum)) return false;
    }
    for (const skill of requirements.skills ?? []) if (!this.actor.system.skills[skill]?.trained) return false;
    const known = new Set(this.actor.items.filter(item => ["technick", "spell"].includes(item.type)).map(item => item.name.toLowerCase()));
    for (const technick of requirements.technicks ?? []) if (!known.has(String(technick).toLowerCase())) return false;
    if (requirements.classes?.length) {
      const classNames = new Set(this.actor.items.filter(item => ["class", "advanced-class"].includes(item.type)).map(item => item.name.toLowerCase()));
      if (!requirements.classes.some(name => classNames.has(String(name).toLowerCase()))) return false;
    }
    if (requirements.schools?.length && !requirements.schools.some(school => String(school).toLowerCase() === String(spell.system.school ?? "").toLowerCase())) return false;
    return true;
  }

    async _chooseSpells(count) {
    const required = Math.max(1, Math.floor(safeNumber(count, 1)));
    const packColors = { "magick-black": ["LA.MagickBlack", "#8f7bff"], "magick-blue": ["LA.MagickBlue", "#59c3ff"], "magick-green": ["LA.MagickGreen", "#3fe0b5"], "magick-red": ["LA.MagickRed", "#ff6a6a"], "magick-white": ["LA.MagickWhite", "#f4f1ff"] };
    const packs = Object.keys(packColors).map(name => [name, game.packs.get(`last-arc-analogue.${name}`)]).filter(([, pack]) => pack);
    if (!packs.length) {
      ui.notifications.error(game.i18n.localize("LA.MagickPacksUnavailable"));
      return null;
    }
    const documents = (await Promise.all(packs.map(async ([name, pack]) => (await pack.getDocuments()).map(item => ({ item, packName: name }))))).flat();
    const known = new Set(this.actor.items.filter(item => item.type === "spell").map(item => item.name.toLowerCase()));
    const choices = documents.filter(({ item }) => !known.has(item.name.toLowerCase()) && this._meetsSpellLearningPrerequisites(item));
    if (choices.length < required) {
      ui.notifications.error(game.i18n.format("LA.NotEnoughLearnableSpells", { required, available: choices.length }));
      return null;
    }
    const lockedSpells = documents.filter(({ item }) => !known.has(item.name.toLowerCase()) && !this._meetsSpellLearningPrerequisites(item));
    const entry = ({ item, packName }, locked) => ({
      id: item.uuid, name: item.name, img: item.img, group: packName, accent: packColors[packName][1], locked,
      subtitle: `${item.system.school ?? ""} · ${safeNumber(item.system.mpCost)} MP`,
      meta: [item.system.school, `${safeNumber(item.system.mpCost)} MP`, item.system.damageType ?? ""],
      description: item.system.description ?? "",
      lockReason: locked ? `${game.i18n.localize("LA.Requirements")}: ${item.system.prerequisites?.summary ?? "—"}` : "",
      requirements: item.system.prerequisites?.summary ? [{ label: item.system.prerequisites.summary, met: !locked }] : []
    });
    const groups = packs.map(([name]) => ({ key: name, label: game.i18n.localize(packColors[name][0]), color: packColors[name][1] }));
    const picked = await chooseFromGallery({
      title: game.i18n.localize("LA.LearnMagicks"),
      hint: game.i18n.format("LA.SelectMagicksHint", { count: required }),
      count: required, groups, showLockedToggle: true,
      entries: [...choices.map(choice => entry(choice, false)), ...lockedSpells.map(choice => entry(choice, true))]
    });
    return picked ? picked.map(id => choices.find(({ item }) => item.uuid === id)?.item).filter(Boolean) : null;
  }

  async _startingTechnickData(names = [], classItem, projectedTrainedSkills = []) {
    const pack = game.packs.get("last-arc-analogue.technicks");
    if (!pack) return [];
    const documents = await pack.getDocuments();
    const normalize = name => String(name ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
    const granted = [];
    for (const sourceName of names) {
      const group = String(sourceName).match(/^Weapon Proficiency \((.+)\)$/i)?.[1]?.toLowerCase();
      const lookupName = group ? "Weapon Proficiency" : sourceName;
      const document = documents.find(item => normalize(item.name) === normalize(lookupName));
      if (!document) continue;
      const data = document.toObject();
      if (group) {
        data.system.selectedWeaponGroup = group;
        data.system.selectedWeaponGroupLabel = game.i18n.localize(`LA.WeaponGroup.${group}`);
      }
      if (!this._meetsTechnickPrerequisites(data, { characterLevel: 1, projectedTrainedSkills, priorSelections: granted, classItem })) continue;
      granted.push(data);
    }
    return granted;
  }

  async _onDropItem(event, data) {
    const dropped = await Item.implementation.fromDropData(data);
    if (dropped.type === "feature" && dropped.system.category === "High Arcana") {
      ui.notifications.warn(game.i18n.localize("LA.HighArcanaLevelOnly"));
      return false;
    }
    if (dropped.type === "technick") return this._applyTechnickDrop(dropped.toObject());
    if (dropped.type === "performance") return this._applyPerformanceDrop(dropped.toObject());
    if (!["race", "class", "advanced-class"].includes(dropped.type)) return super._onDropItem(event, data);
    const itemData = dropped.toObject();
    if (dropped.type === "race") return this._applyRaceDrop(itemData);
    return this._applyClassDrop(itemData);
  }

  async _applyTechnickDrop(itemData) {
    const classItem = this.actor.items.find(item => ["class", "advanced-class"].includes(item.type));
    if (!this._meetsTechnickPrerequisites(itemData, { characterLevel: this.actor.system.details.level, classItem })) {
      ui.notifications.warn(game.i18n.format("LA.TechnickPrerequisiteFailed", { requirements: foundry.utils.escapeHTML(this._technickPrerequisiteText(itemData) || game.i18n.localize("LA.NoPrerequisites")) }));
      return false;
    }
    const configured = await this._configureTechnick(itemData, { classItem });
    if (!configured) return false;
    return this._grantTechnick(configured);
  }

  async _applyPerformanceDrop(itemData) {
    const capacity = this.actor.items.filter(item => item.type === "technick" && item.name === "Bardic Study").length
      * Math.max(0, 1 + safeNumber(this.actor.system.attributes.int?.modifier));
    const learned = this.actor.items.filter(item => item.type === "performance");
    if (!capacity || learned.length >= capacity) {
      ui.notifications.warn(game.i18n.localize("LA.NoPerformanceSlots"));
      return false;
    }
    if (learned.some(item => item.name === itemData.name)) {
      ui.notifications.warn(game.i18n.localize("LA.PerformanceAlreadyKnown"));
      return false;
    }
    const [created] = await this.actor.createEmbeddedDocuments("Item", [itemData]);
    return created;
  }

  async _applyRaceDrop(itemData, { preset = null } = {}) {
    const previousIntelligenceModifier = safeNumber(this.actor.system.attributes.int?.modifier);
    const currentRace = this.actor.items.find(item => item.type === "race");
    const oldRaceFeatures = this.actor.items.filter(item => item.type === "feature" && item.flags?.["last-arc-analogue"]?.racialFeature);
    const prior = this.actor.system.details.raceAdjustments ?? {};
    if (currentRace && !preset && !(await Dialog.confirm({ lastArcTheme: true, title: game.i18n.localize("LA.ReplaceRace"), content: game.i18n.localize("LA.ReplaceRacePrompt") }))) return false;
    const update = {};
    const oldHP = safeNumber(this.actor.system.resources.hp.max);
    const oldMP = safeNumber(this.actor.system.resources.mp.max);
    const choices = preset ?? await this._chooseItemOption(itemData, "race");
    if (choices === null) return false;
    const baseAdjustments = itemData.system.attributeAdjustments ?? {};
    const choiceAdjustments = choices.effects?.attributeAdjustments ?? {};
    const appliedAdjustments = {};
    for (const key of ATTRIBUTES) {
      const oldAdjustment = safeNumber(prior[key]);
      const newAdjustment = safeNumber(baseAdjustments[key]) + safeNumber(choiceAdjustments[key]);
      appliedAdjustments[key] = newAdjustment;
      const score = safeNumber(this.actor.system.attributes[key].score, 10) - oldAdjustment + newAdjustment;
      update[`system.attributes.${key}.score`] = score;
    }
    const racialEffects = foundry.utils.mergeObject(foundry.utils.deepClone(itemData.system.effects ?? {}), choices.effects ?? {}, { inplace: false });
    update["system.details.race"] = itemData.name;
    update["system.details.raceSize"] = itemData.system.size ?? "";
    update["system.details.raceAdjustments"] = appliedAdjustments;
    update["system.details.racialEffects"] = racialEffects;
    update["system.details.attributeCaps"] = itemData.system.attributeCaps ?? {};
    update["system.combat.speed"] = safeNumber(itemData.system.speed, this.actor.system.combat.speed);
    update["system.combat.specialSenses"] = choices.effects.specialSenses ?? itemData.system.specialSenses ?? "";
    update["system.details.languages"] = itemData.system.languages ?? "";
    itemData.system.selectedChoices = choices.selectedChoices;
    itemData.system.selectedEffects = choices.effects;
    if (currentRace) await currentRace.delete();
    if (oldRaceFeatures.length) await this.actor.deleteEmbeddedDocuments("Item", oldRaceFeatures.map(item => item.id));
    await this.actor.update(update);
    const [created] = await this.actor.createEmbeddedDocuments("Item", [itemData]);
    const features = (itemData.system.traits ?? []).map((trait, index) => {
      const [rawName, ...detail] = String(trait).split(":");
      const hasTitle = detail.length > 0;
      return {
        name: hasTitle ? rawName.trim() : `${itemData.name}: ${rawName.trim()}`,
        type: "feature",
        img: itemData.img || "icons/svg/item-bag.svg",
        system: { category: "Racial Trait", sourceRace: itemData.name, description: hasTitle ? detail.join(":").trim() : rawName.trim(), sort: index },
        flags: { "last-arc-analogue": { racialFeature: true, raceItemId: created.id } }
      };
    });
    if (features.length) await this.actor.createEmbeddedDocuments("Item", features);
    await this._recalculateClassResources(oldHP, oldMP);
    if (safeNumber(this.actor.system.attributes.int?.modifier) > previousIntelligenceModifier) await this._learnOpenPerformanceSlots();
    return created;
  }

  /**
   * @param {object} [options.preset] answers collected by the Character Mancer:
   *   { choices, trainedSkills, talent: {tree, talent}, technicks: [itemData] }.
   *   With a preset no choice dialog opens (only Magick/Performance pickers).
   */
  async _applyClassDrop(itemData, { levelUp = false, preset = null } = {}) {
    if (itemData.system.needsRuleData) {
      ui.notifications.warn(`${itemData.name}: add its progression, defence, HP/MP, and skills to the compendium item before applying it.`);
      return false;
    }
    // Advanced-class compendium entries are canonical. Resolve them before any
    // prerequisite or talent-tree choice so stale world copies cannot leak a
    // base-class tree into the advanced-class selection flow.
    if (itemData.type === "advanced-class") {
      const pack = game.packs.get("last-arc-analogue.advanced-classes");
      const canonical = pack && (await pack.getDocuments()).find(entry => entry.name === itemData.name);
      if (canonical) {
        itemData.system = { ...itemData.system, ...foundry.utils.deepClone(canonical.system) };
        itemData.name = canonical.name;
        itemData.img = canonical.img;
      }
      // Tree names may be shared with a base class (for example, Mage and
      // Archmage both list Arcanist). Keep only trees with talents authored
      // for this advanced class, or the selector will offer Mage talents.
      const talentPack = game.packs.get("last-arc-analogue.talents");
      if (talentPack) {
        const talents = await talentPack.getDocuments();
        const classTrees = new Set(talents.filter(talent => talent.system.className === itemData.name).map(talent => talent.system.tree));
        itemData.system.talentTrees = (itemData.system.talentTrees ?? []).filter(tree => classTrees.has(tree));
      }
    }
    if (itemData.type === "advanced-class") {
      const effectiveLevel = levelUp ? safeNumber(this.actor.system.details.level, 1) + 1 : safeNumber(this.actor.system.details.level, 1);
      if (!this._meetsAdvancedClassPrerequisites(itemData, effectiveLevel)) {
        ui.notifications.warn(game.i18n.format("LA.AdvancedClassPrerequisiteFailed", { name: foundry.utils.escapeHTML(itemData.name), requirements: foundry.utils.escapeHTML(itemData.system.prerequisiteSummary ?? "See the class entry for its requirements.") }));
        return false;
      }
    }
    const choices = preset?.choices ?? (levelUp
      ? { selectedChoices: itemData.system.selectedChoices ?? [], effects: itemData.system.selectedEffects ?? {} }
      : await this._chooseItemOption(itemData, itemData.type));
    if (choices === null) return false;
    const selectedSubclass = choices.selectedChoices?.[0]?.value ?? itemData.system.selectedSubclass ?? "";
    itemData.system.talentTrees ??= CLASS_TALENT_TREES[itemData.name] ?? [];
    const existing = this.actor.items.find(item => item.type === itemData.type && item.name === itemData.name && (item.system.selectedSubclass ?? "") === selectedSubclass);
    const initialAeon = !existing && itemData.type === "advanced-class" && itemData.name === "Summoner" ? await this._chooseAeonName() : null;
    if (!existing && itemData.type === "advanced-class" && itemData.name === "Summoner" && !initialAeon) return false;
    const oldMaxHP = safeNumber(this.actor.system.resources.hp.max);
    const oldMaxMP = safeNumber(this.actor.system.resources.mp.max);
    if (existing) {
      const nextLevel = safeNumber(existing.system.classLevel, 1) + 1;
      const classTrees = existing.type === "advanced-class"
        ? itemData.system.talentTrees ?? []
        : existing.system.talentTrees?.length ? existing.system.talentTrees : itemData.system.talentTrees?.length ? itemData.system.talentTrees : CLASS_TALENT_TREES[existing.name] ?? [];
      const talentLevels = existing.type === "advanced-class" ? itemData.system.talentLevels ?? [] : existing.system.talentLevels?.length ? existing.system.talentLevels : itemData.system.talentLevels ?? [];
      const priorTrees = existing.system.selectedTalentTrees ?? [];
      const validPriorTrees = priorTrees.filter(tree => classTrees.includes(tree));
      const legacyTreeMismatch = existing.type === "advanced-class" && (priorTrees.length !== validPriorTrees.length || !priorTrees.length);
      const obsoleteTalents = existing.type === "advanced-class" ? this.actor.items.filter(entry => entry.type === "talent"
        && entry.flags?.["last-arc-analogue"]?.classItemId === existing.id
        && !classTrees.includes(entry.system.sourceTree ?? entry.system.tree)) : [];
      let talentSelection = null;
      if (talentLevels.includes(nextLevel) || legacyTreeMismatch) talentSelection = await this._chooseClassTalent({ name: existing.name, type: existing.type, img: existing.img, system: { ...existing.system, talentTrees: classTrees } }, { classLevel: nextLevel });
      if ((talentLevels.includes(nextLevel) || legacyTreeMismatch) && classTrees.length && !talentSelection) return false;
      const highArcanaSelections = [];
      if (existing.type === "advanced-class" && ["Archmage", "Summoner"].includes(existing.name)) {
        const earnedLevels = new Set(this.actor.items.filter(entry => entry.type === "feature"
          && (entry.flags?.["last-arc-analogue"]?.classHighArcana?.classItemId === existing.id || entry.flags?.["last-arc-analogue"]?.archmageHighArcana?.classItemId === existing.id))
          .map(entry => safeNumber(entry.flags["last-arc-analogue"].classHighArcana?.classLevel ?? entry.flags["last-arc-analogue"].archmageHighArcana?.classLevel)));
        for (let classLevel = 6; classLevel <= Math.min(10, nextLevel); classLevel++) {
          if (earnedLevels.has(classLevel)) continue;
          const choice = await this._chooseHighArcana([...highArcanaSelections.map(entry => entry.item.name)]);
          if (!choice) return false;
          highArcanaSelections.push({ item: choice, classLevel });
        }
      }
      if (obsoleteTalents.length) await this.actor.deleteEmbeddedDocuments("Item", obsoleteTalents.map(entry => entry.id));
      const selectedTrees = [...new Set([...validPriorTrees, ...(talentSelection ? [talentSelection.tree] : [])])];
      await existing.update({
        "system.classLevel": nextLevel,
        "system.talentTrees": classTrees,
        "system.talentLevels": talentLevels,
        "system.classFeatures": existing.type === "advanced-class" ? itemData.system.classFeatures ?? [] : existing.system.classFeatures?.length ? existing.system.classFeatures : itemData.system.classFeatures ?? [],
        "system.levelProgression": existing.type === "advanced-class" ? itemData.system.levelProgression ?? [] : existing.system.levelProgression ?? itemData.system.levelProgression ?? [],
        "system.featureReference": existing.type === "advanced-class" ? itemData.system.featureReference ?? "" : existing.system.featureReference ?? itemData.system.featureReference ?? "",
        "system.hpPerLevel": existing.type === "advanced-class" ? safeNumber(itemData.system.hpPerLevel) : safeNumber(existing.system.hpPerLevel) || safeNumber(itemData.system.hpPerLevel),
        "system.mpPerLevel": existing.type === "advanced-class" ? safeNumber(itemData.system.mpPerLevel) : safeNumber(existing.system.mpPerLevel) || safeNumber(itemData.system.mpPerLevel),
        "system.defenceBonuses": existing.type === "advanced-class" ? itemData.system.defenceBonuses ?? {} : Object.keys(existing.system.defenceBonuses ?? {}).length ? existing.system.defenceBonuses : itemData.system.defenceBonuses ?? {},
        "system.selectedTalentTrees": selectedTrees
      });
      if (talentSelection) await this._createTalentItem(talentSelection.talent, existing);
      for (const selection of highArcanaSelections) await this._createHighArcanaItem(selection.item, existing, selection.classLevel);
      await this._grantClassFeatures(existing, nextLevel);
      await this._recalculateClassResources(oldMaxHP, oldMaxMP);
      if (existing.type === "advanced-class" && existing.name === "Summoner") await this._syncSummonerAeons(existing);
      return existing;
    }
    itemData.system.classLevel = Math.max(1, safeNumber(itemData.system.classLevel, 1));
    itemData.system.selectedSubclass = selectedSubclass ?? "";
    itemData.system.selectedChoices = choices.selectedChoices;
    itemData.system.selectedEffects = choices.effects;
    const classes = this.actor.items.filter(item => ["class", "advanced-class"].includes(item.type));
    itemData.system.isStartingClass = classes.length === 0;
    let trainedSkills = [];
    if (preset) {
      trainedSkills = [...(preset.trainedSkills ?? [])];
      if (trainedSkills.length) itemData.system.trainedSkills = trainedSkills;
    } else if (!classes.length && itemData.system.trainedSkillCount && itemData.system.classSkills?.length) {
      const count = Math.max(0, safeNumber(itemData.system.trainedSkillCount) + this.actor.system.attributes.int.modifier + safeNumber(this.actor.system.details.racialEffects?.bonusTrainedSkills));
      trainedSkills = await this._chooseClassSkills(itemData, count);
      if (trainedSkills === null) return false;
      itemData.system.trainedSkills = trainedSkills;
    }
    const talentSelection = preset ? preset.talent ?? null : itemData.system.talentTrees.length ? await this._chooseClassTalent(itemData, { classLevel: Math.max(1, safeNumber(itemData.system.classLevel, 1)) }) : null;
    if (itemData.system.talentTrees.length && !talentSelection && !preset) return false;
    if (talentSelection) itemData.system.selectedTalentTrees = [talentSelection.tree];
    const awardedTechnicks = [];
    if (preset) {
      if (!classes.length) awardedTechnicks.push(...await this._startingTechnickData(itemData.system.startingTechnicks ?? [], itemData, trainedSkills));
      awardedTechnicks.push(...(preset.technicks ?? []));
    } else if (!levelUp) {
      const newCharacterLevel = safeNumber(this.actor.system.details.level, 1) + (classes.length ? 1 : 0);
      const startingTechnicks = classes.length === 0
        ? await this._startingTechnickData(itemData.system.startingTechnicks ?? [], itemData, trainedSkills)
        : [];
      awardedTechnicks.push(...startingTechnicks);
      if (classes.length > 0 && itemData.type === "class" && itemData.system.startingTechnicks?.length) {
        const startingChoice = await this._chooseTechnick({ bonusTechnicks: itemData.system.startingTechnicks, classItem: itemData, characterLevel: newCharacterLevel, projectedTrainedSkills: trainedSkills, priorSelections: awardedTechnicks });
        if (!startingChoice) return false;
        awardedTechnicks.push(startingChoice);
      }
      if (newCharacterLevel === 1 || newCharacterLevel % 2 === 0) {
        const generalChoice = await this._chooseTechnick({ classItem: itemData, characterLevel: newCharacterLevel, projectedTrainedSkills: trainedSkills, priorSelections: awardedTechnicks });
        if (!generalChoice) return false;
        awardedTechnicks.push(generalChoice);
      }
    }
    const created = await this.actor.createEmbeddedDocuments("Item", [itemData]);
    if (trainedSkills.length) await this.actor.update(Object.fromEntries(trainedSkills.map(key => [`system.skills.${key}.trained`, true])));
    if (talentSelection) await this._createTalentItem(talentSelection.talent, created[0]);
    await this._grantClassFeatures(created[0], safeNumber(itemData.system.classLevel, 1));
    if (created[0].type === "advanced-class" && created[0].name === "Summoner" && initialAeon) await this._createSummonerAeon(initialAeon, created[0]);
    await this._recalculateClassResources(oldMaxHP, oldMaxMP);
    for (const technick of awardedTechnicks) await this._grantTechnick(technick);
    return created;
  }

    /**
   * Build the talent trees of a class for the tree picker: one panel per tree,
   * nodes linked by in-tree prerequisites, state derived live from the actor.
   */
  async _talentTreeData(classItem) {
    const pack = game.packs.get("last-arc-analogue.talents");
    if (!pack) {
      ui.notifications.error(game.i18n.localize("LA.TalentPackUnavailable"));
      return null;
    }
    const documents = await pack.getDocuments();
    const normalize = value => String(value ?? "").normalize("NFKC").replace(/[’‘]/g, "'").toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ").trim();
    const ownedNames = new Set(this.actor.items.filter(item => item.type === "talent").map(item => normalize(item.name)));
    const classTalents = item => classItem.type !== "advanced-class" || item.system.className === classItem.name;
    const allTrees = classItem.system.talentTrees?.length ? classItem.system.talentTrees : CLASS_TALENT_TREES[classItem.name] ?? [];
    const trees = allTrees.map(tree => {
      const docs = documents.filter(item => classTalents(item) && item.system.tree === tree);
      const ids = new Map(docs.map(doc => [normalize(doc.name), doc.id]));
      const nodes = docs.map(doc => {
        const requirements = this._talentRequirements(doc);
        const parents = requirements.filter(req => req.kind === "name" && ids.has(normalize(req.name))).map(req => ids.get(normalize(req.name)));
        const owned = ownedNames.has(normalize(doc.name));
        const met = requirements.every(req => req.met);
        const state = owned && !doc.system.repeatable ? "owned" : met ? "available" : "locked";
        return {
          id: doc.id, name: doc.name, img: doc.img, description: doc.system.description ?? "", requirements, parents, state, document: doc,
          meta: [doc.system.repeatable ? game.i18n.localize("LA.Repeatable") : "", owned && doc.system.repeatable ? game.i18n.localize("LA.AlreadyKnown") : ""]
        };
      });
      return { name: tree, description: TALENT_TREE_DESCRIPTIONS[tree] ?? "", nodes };
    }).filter(tree => tree.nodes.length);
    return trees;
  }

  async _chooseClassTalent(classItem, { classLevel = null } = {}) {
    const trees = await this._talentTreeData(classItem);
    if (!trees) return null;
    if (!trees.some(tree => tree.nodes.some(node => node.state === "available"))) {
      ui.notifications.warn(game.i18n.localize("LA.NoEligibleClassTalents"));
      return null;
    }
    const picked = await chooseTalentFromTrees({
      title: game.i18n.localize("LA.ChooseTalentTitle"),
      kicker: game.i18n.format("LA.TalentPickKicker", { className: classItem.name }),
      hint: game.i18n.localize("LA.ChooseTalentHint"),
      className: classItem.name, classImg: classItem.img, classLevel,
      trees
    });
    if (!picked) return null;
    const node = trees.flatMap(tree => tree.nodes).find(entry => entry.id === picked.id);
    return node ? { tree: picked.tree, talent: node.document.toObject() } : null;
  }

  /** Read-only view of a class's talent trees, opened from the character sheet. */
  async _viewTalentTrees(classItem) {
    const trees = await this._talentTreeData(classItem);
    if (!trees?.length) return ui.notifications.info(game.i18n.localize("LA.NoTalentTrees"));
    return chooseTalentFromTrees({
      title: game.i18n.format("LA.TalentTreesOf", { className: classItem.name }),
      kicker: game.i18n.localize("LA.TalentTrees"),
      hint: game.i18n.localize("LA.ViewTalentTreesHint"),
      className: classItem.name, classImg: classItem.img, classLevel: safeNumber(classItem.system.classLevel) || null,
      trees, mode: "view"
    });
  }

  async _createHighArcanaItem(source, classItem, classLevel) {
    const data = source.toObject();
    delete data._id;
    delete data.folder;
    data.system.category = "High Arcana";
    data.system.sourceClass = classItem.name;
    data.flags ??= {};
    data.flags["last-arc-analogue"] ??= {};
    data.flags["last-arc-analogue"].classHighArcana = { classItemId: classItem.id, classLevel };
    if (classItem.name === "Archmage") data.flags["last-arc-analogue"].archmageHighArcana = { classItemId: classItem.id, classLevel };
    return this.actor.createEmbeddedDocuments("Item", [data]);
  }

  /** Each prerequisite of a talent as {label, met, kind, name}. */
  /**
   * @param {object} [projection] Character Mancer preview of a sheet that is
   *   not built yet: { attributes: {key: score}, trained: Set, known: Set }.
   */
  _talentRequirements(item, projection = null) {
    const raw = String(item.system?.prerequisites ?? "").trim();
    if (!raw || /^(?:see the rulebook|see page)\b/i.test(raw) || /^none\.?$/i.test(raw)) return [];
    const normalize = value => String(value ?? "").normalize("NFKC").replace(/[’‘]/g, "'").toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ").trim();
    const known = new Set(this.actor.items.filter(entry => ["talent", "technick"].includes(entry.type)).flatMap(entry => [entry.name, ...(entry.system.selectedWeaponGroup ? [`Weapon Proficiency (${entry.system.selectedWeaponGroup})`] : []), ...(entry.system.selectedSkill ? [`Skill Focus (${entry.system.selectedSkill})`] : [])]).map(normalize));
    for (const name of projection?.known ?? []) known.add(normalize(name));
    const score = key => projection?.attributes?.[key] ?? safeNumber(this.actor.system.attributes[key]?.score, 10);
    const isTrained = key => Boolean(projection?.trained?.has(key) || this.actor.system.skills[key]?.trained);
    const skillAliases = { "perform dance": "perform", "perform oratory": "perform", "perform instrument": "perform", "lore arcane": "lore-mystic", "lore mystic": "lore-mystic", "lore occult": "lore-occult", "lore terrestrial": "lore-terrestrial" };
    const attributeKeys = { str: "str", vit: "vit", agi: "agi", int: "int", mnd: "mnd", chr: "cha", cha: "cha" };
    return raw.split(",").map(part => part.trim()).filter(Boolean).map(part => {
      const attribute = part.match(/^(Str|Vit|Agi|Int|Mnd|Chr|Cha)\s+(\d+)\+?$/i);
      if (attribute) {
        const key = attributeKeys[attribute[1].toLowerCase()];
        const minimum = Number(attribute[2]);
        return { kind: "attribute", label: `${game.i18n.localize(ATTRIBUTE_LABELS[key])} ${minimum}`, met: score(key) >= minimum };
      }
      const trained = part.match(/^Trained in\s+(.+)$/i);
      if (trained) {
        const name = normalize(trained[1].replace(/[()]/g, ""));
        const key = skillAliases[name] ?? (SKILLS[name.replace(/\s+/g, "-")] ? name.replace(/\s+/g, "-") : null);
        return { kind: "skill", label: part, met: Boolean(key && isTrained(key)) };
      }
      return { kind: "name", name: part, label: part, met: known.has(normalize(part)) };
    });
  }

  _meetsTalentPrerequisites(item) {
    return this._talentRequirements(item).every(requirement => requirement.met);
  }

  async _createTalentItem(itemData, classItem) {
    delete itemData._id;
    delete itemData.folder;
    itemData.system ??= {};
    itemData.system.sourceClass = classItem.name;
    itemData.system.sourceTree = itemData.system.tree;
    itemData.flags ??= {};
    itemData.flags["last-arc-analogue"] ??= {};
    itemData.flags["last-arc-analogue"].classItemId = classItem.id;
    return this.actor.createEmbeddedDocuments("Item", [itemData]);
  }

  async _grantClassFeatures(classItem, classLevel) {
    const features = (classItem.system.classFeatures ?? []).filter(feature => safeNumber(feature.level, 1) <= classLevel);
    const owned = this.actor.items.filter(item => item.type === "feature" && item.flags?.["last-arc-analogue"]?.classItemId === classItem.id);
    const desired = new Map(features.map(feature => [`${feature.level}:${feature.name}`, feature]));
    const byKey = new Map();
    const staleIds = [];
    for (const item of owned) {
      const key = item.flags["last-arc-analogue"].featureKey;
      if (!desired.has(key) || byKey.has(key)) staleIds.push(item.id);
      else byKey.set(key, item);
    }
    if (staleIds.length) await this.actor.deleteEmbeddedDocuments("Item", staleIds);
    const rows = [];
    for (const [key, feature] of desired) {
      const existing = byKey.get(key);
      const description = feature.description ?? "";
      if (existing) {
        if (existing.name !== `${classItem.name}: ${feature.name}` || existing.system.description !== description || JSON.stringify(existing.system.automation ?? {}) !== JSON.stringify(feature.automation ?? {})) {
          await existing.update({ name: `${classItem.name}: ${feature.name}`, "system.category": "Class Feature", "system.sourceClass": classItem.name, "system.classLevel": feature.level, "system.description": description, "system.automation": feature.automation ?? {} });
        }
        continue;
      }
      rows.push({
        name: `${classItem.name}: ${feature.name}`,
        type: "feature",
        img: resolveItemIcon({ name: feature.name, type: "feature", system: { sourceClass: classItem.name, className: classItem.name, classLevel: feature.level, description } }),
        system: { category: "Class Feature", sourceClass: classItem.name, classLevel: feature.level, description, automation: feature.automation ?? {} },
        flags: { "last-arc-analogue": { classItemId: classItem.id, featureKey: key, advancedClassFeature: true } }
      });
    }
    if (rows.length) await this.actor.createEmbeddedDocuments("Item", rows);
  }

  async _recalculateClassResources(oldMaxHP, oldMaxMP) {
    const classes = this.actor.items.filter(item => ["class", "advanced-class"].includes(item.type));
    const hpMax = classes.reduce((sum, item) => {
      const levels = Math.max(0, safeNumber(item.system.classLevel));
      if (!levels) return sum;
      const initial = item.system.isStartingClass ? safeNumber(item.system.hpAtFirstLevel) : 0;
      return sum + initial + Math.max(0, levels - (item.system.isStartingClass ? 1 : 0)) * Math.max(1, safeNumber(item.system.hpPerLevel) + this.actor.system.attributes.vit.modifier) + (item.system.isStartingClass ? this.actor.system.attributes.vit.modifier : 0);
    }, 0);
    const mpMax = classes.reduce((sum, item) => {
      const levels = Math.max(0, safeNumber(item.system.classLevel));
      if (!levels) return sum;
      const initial = item.system.isStartingClass ? safeNumber(item.system.mpAtFirstLevel) : 0;
      return sum + initial + Math.max(0, levels - (item.system.isStartingClass ? 1 : 0)) * Math.max(1, safeNumber(item.system.mpPerLevel) + this.actor.system.attributes.mnd.modifier) + (item.system.isStartingClass ? this.actor.system.attributes.mnd.modifier : 0);
    }, 0);
    const technickResources = this.actor.items.filter(item => item.type === "technick").reduce((totals, item) => {
      const resources = item.system.effects?.resources ?? {};
      totals.hp += safeNumber(resources.hpMaxFlat) + safeNumber(resources.hpMaxPerLevel) * safeNumber(this.actor.system.details.level, 1);
      totals.mp += safeNumber(resources.mpMaxFlat) + safeNumber(resources.mpMaxPerLevel) * safeNumber(this.actor.system.details.level, 1);
      return totals;
    }, { hp: 0, mp: 0 });
    const finalHPMax = hpMax + technickResources.hp;
    const finalMPMax = mpMax + technickResources.mp;
    if (!classes.length && !this.actor.items.some(item => item.type === "technick")) return;
    const hpGain = finalHPMax - oldMaxHP;
    const mpGain = finalMPMax - oldMaxMP;
    await this.actor.update({
      "system.resources.hp.max": finalHPMax,
      "system.resources.hp.value": Math.max(0, Math.min(finalHPMax, safeNumber(this.actor.system.resources.hp.value) + hpGain)),
      "system.resources.mp.max": finalMPMax,
      "system.resources.mp.value": Math.max(0, Math.min(finalMPMax, safeNumber(this.actor.system.resources.mp.value) + mpGain))
    });
  }

    async _chooseClassSkills(itemData, count) {
    const available = [...new Set([...(itemData.system.classSkills ?? []), ...WEAPON_SKILLS])].filter(key => SKILLS[key]);
    const required = Math.min(count, available.length);
    if (!required) return [];
    if (count > available.length) {
      ui.notifications.error(game.i18n.format("LA.NotEnoughClassSkills", { required: count, available: available.length }));
      return null;
    }
    return chooseFromGallery({
      title: game.i18n.localize("LA.SelectTrainedSkills"),
      hint: game.i18n.format("LA.SelectTrainedSkillsHint", { count: required }),
      count: required, search: false, width: 900, height: 640,
      entries: available.map(key => ({ id: key, name: game.i18n.localize(SKILL_LABELS[key]), icon: `fas ${SKILL_ICONS[key] ?? "fa-star"}`, subtitle: game.i18n.localize(ATTRIBUTE_LABELS[SKILLS[key]]) }))
    });
  }

  async _chooseItemOption(itemData, kind) {
    let groups = itemData.system.choiceGroups ?? [];
    if (typeof groups === "string") {
      try { groups = JSON.parse(groups); } catch { groups = []; }
    }
    if (!groups.length) return { selectedChoices: [], effects: {} };
    const selectedChoices = [];
    const effects = {};
    for (const group of groups) {
      const answer = await new Promise(resolve => {
        const options = (group.options ?? []).map((option, index) => `<option value="${index}">${foundry.utils.escapeHTML(option.name ?? option)}</option>`).join("");
        new Dialog({
      lastArcTheme: true,
          title: group.label ?? game.i18n.localize(kind === "race" ? "LA.ChooseTraitOption" : "LA.ChooseSubclass"),
          content: `<form><label>${foundry.utils.escapeHTML(group.label ?? "") }<select name="choice">${options}</select></label></form>`,
          buttons: {
            choose: { label: game.i18n.localize("LA.Choose"), callback: html => resolve(group.options[Number(html.find("[name=choice]").val())]) },
            cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) }
          },
          default: "choose", close: () => resolve(null)
        }).render(true);
      });
      if (!answer) return null;
      selectedChoices.push({ group: group.key ?? group.label, value: answer.name ?? answer });
      this._mergeEffects(effects, answer.effects ?? {});
    }
    return { selectedChoices, effects };
  }

  _mergeEffects(target, source) {
    for (const [key, value] of Object.entries(source)) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        target[key] ??= {};
        this._mergeEffects(target[key], value);
      } else if (typeof value === "number") target[key] = safeNumber(target[key]) + value;
      else target[key] = value;
    }
  }

  async _onRoll(event) {
    event.preventDefault();
    const target = event.currentTarget;
    const kind = target.dataset.roll;
    const key = target.dataset.key;
    const actor = this.actor;
    const blocked = actionBlockReason(actor, { kind, skillKey: key });
    if (blocked) return ui.notifications.warn(blocked);
    if (safeNumber(actor.system.combat.recoveryMinorActions) > 0) await actor.update({ "system.combat.recoveryMinorActions": 0 });
    if (actor.system.combat.dead || actor.system.combat.unconscious) return ui.notifications.warn(game.i18n.localize(actor.system.combat.dead ? "LA.Dead" : "LA.CannotActUnconscious"));
    let label = target.dataset.label || game.i18n.localize("LA.Roll");
    let bonus = safeNumber(target.dataset.bonus);
    if (kind === "skill") { label = game.i18n.localize(SKILL_LABELS[key] ?? label); bonus = actor.system.skills[key]?.total ?? bonus; }
    if (kind === "npc-skill") { label = target.dataset.label || label; bonus = safeNumber(target.dataset.bonus); }
    if (kind === "attribute") { label = game.i18n.localize(ATTRIBUTE_LABELS[key] ?? label); bonus = actor.system.attributes[key]?.modifier ?? bonus; }
    if (kind === "attack") label = game.i18n.localize("LA.AttackRoll");
    if (kind === "initiative") label = game.i18n.localize("LA.Initiative");
    const formula = kind === "initiative" ? (actor.system.combat.initiativeDie || "1d20") : `1d20 + (${bonus + (kind === "attack" ? statusAttackPenalty(actor) : 0)})`;
    const roll = await (new Roll(statusRollFormula(actor, formula, { eligible: ["attack", "skill", "npc-skill"].includes(kind) }), actor.getRollData())).evaluate();
    const dcField = kind === "skill" ? target.closest(".skill-row")?.querySelector("[name='dc']") : null;
    const dc = dcField && dcField.value !== "" ? safeNumber(dcField.value) : null;
    const result = dc === null ? "" : `<p class="la-result ${roll.total >= dc ? "success" : "failure"}">${game.i18n.localize(roll.total >= dc ? "LA.Success" : "LA.Failure")} (CD ${dc})</p>`;
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<strong>${foundry.utils.escapeHTML(label)}</strong> ${signed(bonus)}${result}` });
  }

  async _updateObject(event, formData) {
    const previousIntelligenceModifier = safeNumber(this.actor.system.attributes.int?.modifier);
    await super._updateObject(event, formData);
    const currentIntelligenceModifier = safeNumber(this.actor.system.attributes.int?.modifier);
    if (currentIntelligenceModifier > previousIntelligenceModifier) await this._learnOpenPerformanceSlots();
  }

  async _onActiveEffectDelete(event) {
    event.preventDefault();
    const id = event.currentTarget.closest("[data-effect-id]").dataset.effectId;
    if (this.actor.effects.has(id)) await this.actor.deleteEmbeddedDocuments("ActiveEffect", [id]);
  }

  async _onItemCreate(event) {
    event.preventDefault();
    const type = event.currentTarget.dataset.type || "other";
    const item = await Item.create({ name: game.i18n.localize(`LA.ItemType.${type}`), type }, { parent: this.actor });
    item.sheet.render(true);
  }
  _onItemEdit(event) { this.actor.items.get(event.currentTarget.closest(".item").dataset.itemId)?.sheet.render(true); }
  async _onItemDelete(event) {
    const row = event.currentTarget.closest(".item");
    const item = this.actor.items.get(row.dataset.itemId);
    if (item && await Dialog.confirm({ lastArcTheme: true, title: game.i18n.localize("LA.Delete"), content: game.i18n.localize("LA.ConfirmDelete") })) {
      const oldMaxHP = safeNumber(this.actor.system.resources.hp.max);
      const oldMaxMP = safeNumber(this.actor.system.resources.mp.max);
      await item.delete();
      if (item.type === "technick") await this._recalculateClassResources(oldMaxHP, oldMaxMP);
    }
  }
  async _onItemRoll(event) {
    event.preventDefault();
    const item = this.actor.items.get(event.currentTarget.closest(".item").dataset.itemId);
    const blocked = actionBlockReason(this.actor, { item });
    if (blocked) return ui.notifications.warn(blocked);
    try { await item?.roll(); }
    catch (error) {
      console.error(`Last Arc | Failed to roll item ${item?.name ?? "unknown"}`, error);
      ui.notifications.error(game.i18n.localize("LA.ItemRollFailed"));
    }
  }
  async _onApplyDamage(event) {
    event.preventDefault();
    const damageTypes = DAMAGE_TYPES.map(type => `<option value="${type.value}" ${type.value === "unaspected" ? "selected" : ""}>${game.i18n.localize(type.label)}</option>`).join("");
    const amount = await new Promise(resolve => new Dialog({
      lastArcTheme: true,
      title: game.i18n.localize("LA.ApplyDamage"),
      content: `<form class="la-apply-damage-dialog"><label>${game.i18n.localize("LA.Damage")}<input type="number" name="damage" min="0" value="0"></label><label>${game.i18n.localize("LA.DamageType")}<select name="damageType">${damageTypes}</select></label></form>`,
      buttons: { apply: { label: game.i18n.localize("LA.ApplyDamage"), callback: html => resolve({ amount: html.find("[name=damage]").val(), type: html.find("[name=damageType]").val() }) }, cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) } },
      default: "apply", close: () => resolve(null)
    }).render(true));
    if (amount) await this.actor.applyDamage(amount.amount, { type: amount.type });
  }
  async _onProtectionConfig(event) {
    event.preventDefault();
    const readValues = value => (Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]+/))
      .map(entry => String(entry).trim().toLowerCase()).filter(Boolean);
    const damageKeys = DAMAGE_TYPES.map(type => type.value);
    const conditionKeys = CONDITION_IMMUNITY_TYPES.map(type => type.value);
    const makeOptions = (name, options, selected) => options.map(option => {
      const value = typeof option === "string" ? option : option.value;
      const label = typeof option === "string" ? option : game.i18n.localize(option.label);
      return `<label class="la-protection-option"><span>${foundry.utils.escapeHTML(label)}</span><input type="checkbox" name="${name}" value="${foundry.utils.escapeHTML(value)}" ${selected.has(value) ? "checked" : ""}></label>`;
    }).join("");
    const categories = [
      { key: "resistances", label: game.i18n.localize("LA.Resistances"), types: DAMAGE_TYPES, known: damageKeys },
      { key: "immunities", label: game.i18n.localize("LA.DamageImmunities"), types: DAMAGE_TYPES, known: damageKeys },
      { key: "vulnerabilities", label: game.i18n.localize("LA.Vulnerabilities"), types: DAMAGE_TYPES, known: damageKeys },
      { key: "conditionImmunities", label: game.i18n.localize("LA.ConditionImmunities"), types: CONDITION_IMMUNITY_TYPES, known: conditionKeys }
    ];
    const fields = categories.map(category => {
      const values = readValues(this.actor.system.combat[category.key]);
      const selected = new Set(values.filter(value => category.known.includes(value)));
      const custom = values.filter(value => !category.known.includes(value)).join("; ");
      return `<fieldset class="la-protection-config-group"><legend>${foundry.utils.escapeHTML(category.label)}</legend><div class="la-protection-options">${makeOptions(category.key, category.types, selected)}</div><label class="la-protection-special">${game.i18n.localize("LA.SpecialValues")}<input type="text" name="${category.key}-special" value="${foundry.utils.escapeHTML(custom)}" placeholder="${game.i18n.localize("LA.SpecialValuesHint")}"><small>${game.i18n.localize("LA.SpecialValuesHint")}</small></label></fieldset>`;
    }).join("");
    const result = await new Promise(resolve => new Dialog({
      lastArcTheme: true,
      title: game.i18n.localize("LA.ConfigureProtections"),
      content: `<form class="la-protection-config"><p>${game.i18n.localize("LA.ConfigureProtectionsHint")}</p><div class="la-protection-config-grid">${fields}</div></form>`,
      buttons: {
        save: { label: game.i18n.localize("LA.SaveChanges"), callback: html => {
          const update = {};
          for (const category of categories) {
            const chosen = html.find(`input[name="${category.key}"]:checked`).map((_, input) => input.value).get();
            const special = String(html.find(`[name="${category.key}-special"]`).val() ?? "").split(/[;,\n]+/).map(value => value.trim().toLowerCase()).filter(Boolean);
            update[`system.combat.${category.key}`] = [...new Set([...chosen, ...special])];
          }
          resolve(update);
        } },
        cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) }
      },
      default: "save", close: () => resolve(null)
    }, { width: 760 }).render(true));
    if (result) await this.actor.update(result);
  }
  async _onRest(event) {
    event.preventDefault();
    const result = await new Promise(resolve => new Dialog({
      lastArcTheme: true,
      title: game.i18n.localize("LA.RestAndRecovery"),
      content: `<form><label>${game.i18n.localize("LA.HoursRested")}<input type="number" name="hours" min="1" max="24" value="8"></label><label class="checkbox"><input type="checkbox" name="comfortable"> ${game.i18n.localize("LA.RestComfortHint")}</label></form>`,
      buttons: { rest: { label: game.i18n.localize("LA.Rest"), callback: html => resolve({ hours: html.find('[name="hours"]').val(), comfortable: html.find('[name="comfortable"]').prop("checked") }) }, cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) } },
      default: "rest", close: () => resolve(null)
    }).render(true));
    if (result) await this.actor.rest(result.hours, result.comfortable);
  }
  async _onWakeCheck(event) {
    event.preventDefault();
    if (!await Dialog.confirm({ lastArcTheme: true, title: game.i18n.localize("LA.RegainConsciousness"), content: `<p>${game.i18n.localize("LA.RegainConsciousnessHint")}</p>` })) return;
    const roll = await (new Roll(`1d20 + (${safeNumber(this.actor.system.attributes.vit.modifier)})`, this.actor.getRollData())).evaluate();
    const natural = roll.dice[0]?.results?.[0]?.result;
    const success = roll.total >= 10;
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: `${game.i18n.localize("LA.RegainConsciousness")} — DC 10` });
    if (success) {
      const gauge = safeNumber(this.actor.system.combat.breakGauge);
      const persistent = persistentBreakFloor(this.actor);
      const hp = this.actor.system.resources.hp;
      await this.actor.update({ "system.combat.breakGauge": Math.max(persistent, gauge - 1), "system.resources.hp.value": Math.min(safeNumber(hp.max), safeNumber(this.actor.system.details.level, 1)), "system.combat.prone": true, "system.combat.persistentHpRecovery": false });
      return;
    }
    if (natural === 1 || roll.total <= 5) await this.actor.update({ "system.combat.dead": true });
    else await this.actor.update({ "system.combat.persistentHpRecovery": true });
  }
  async _onInjuryDelete(event) {
    event.preventDefault();
    if (!game.user.isGM) return ui.notifications.warn(game.i18n.localize("LA.GMOnlyInjuryCare"));
    const id = event.currentTarget.closest("[data-injury-id]")?.dataset.injuryId;
    const injuries = (this.actor.system.combat.injuries ?? []).filter(injury => injury.id !== id);
    if (injuries.length === (this.actor.system.combat.injuries ?? []).length) return;
    if (await Dialog.confirm({ lastArcTheme: true, title: game.i18n.localize("LA.ResolveInjury"), content: `<p>${game.i18n.localize("LA.ResolveInjuryHint")}</p>` })) await this.actor.update({ "system.combat.injuries": injuries });
  }
  async _onResourceControl(event) {
    const el = event.currentTarget;
    const resource = el.dataset.resource;
    const delta = safeNumber(el.dataset.delta);
    const current = safeNumber(foundry.utils.getProperty(this.actor.system, `${resource}.value`));
    const max = safeNumber(foundry.utils.getProperty(this.actor.system, `${resource}.max`));
    await this.actor.update({ [`system.${resource}.value`]: Math.min(max || Number.MAX_SAFE_INTEGER, Math.max(0, current + delta)) });
  }
  async _onRollAttributes(event) {
    event.preventDefault();
    const values = [];
    const rolls = [];
    for (let i = 0; i < 3; i++) {
      const roll = await (new Roll("2d6")).evaluate();
      rolls.push(roll);
      values.push(6 + roll.total, 19 - roll.total);
    }
    for (let index = 0; index < rolls.length; index++) {
      await rolls[index].toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: `${game.i18n.localize("LA.AttributeGeneration")} — ${values[index * 2]} / ${values[index * 2 + 1]}`
      });
    }
    const choices = ATTRIBUTES.map(key => `<label class="la-attribute-assignment-choice"><span>${game.i18n.localize(ATTRIBUTE_LABELS[key])}</span><select name="attribute-${key}" required><option value="" selected disabled>—</option>${values.map((value, valueIndex) => `<option value="${valueIndex}">${valueIndex + 1}. ${value}</option>`).join("")}</select></label>`).join("");
    const assignment = await new Promise(resolve => new Dialog({
      lastArcTheme: true,
      title: game.i18n.localize("LA.AssignAttributes"),
      content: `<form class="la-attribute-assignment-form"><p>${game.i18n.localize("LA.AssignAttributesHint")}</p><fieldset>${choices}</fieldset></form>`,
      buttons: {
        choose: { label: game.i18n.localize("LA.Choose"), callback: html => {
          const selections = ATTRIBUTES.map(key => html.find(`[name="attribute-${key}"]`).val());
          const indices = selections.map(Number);
          if (selections.some(value => value === null || value === "") || new Set(indices).size !== ATTRIBUTES.length || indices.some(index => !Number.isInteger(index) || index < 0 || index >= values.length)) {
            ui.notifications.warn(game.i18n.localize("LA.AssignAttributesUnique"));
            resolve(null);
            return;
          }
          resolve(indices);
        } },
        cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) }
      },
      default: "choose", close: () => resolve(null),
      render: html => {
        const selects = html.find(".la-attribute-assignment-form select");
        const updateOptions = () => {
          const selected = new Set(selects.map((_, select) => select.value).get());
          selects.each(function() {
            const current = this.value;
            [...this.options].forEach(option => { option.disabled = selected.has(option.value) && option.value !== current; });
          });
        };
        selects.on("change", updateOptions);
        updateOptions();
      }
    }).render(true));
    if (!assignment) return;
    const update = {};
    ATTRIBUTES.forEach((key, index) => { update[`system.attributes.${key}.score`] = values[assignment[index]]; });
    update["flags.last-arc-analogue.attributesRolled"] = true;
    await this.actor.update(update);
    const summary = ATTRIBUTES.map((key, index) => `<li>${foundry.utils.escapeHTML(game.i18n.localize(ATTRIBUTE_LABELS[key]))}: <strong>${values[assignment[index]]}</strong></li>`).join("");
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), content: `<p><strong>${game.i18n.localize("LA.AttributeAssignments")}</strong></p><ul>${summary}</ul>` });
  }
}

function applyImageFallbacks(html) {
  html.find("img").each((_index, image) => {
    if (image.dataset.laFallbackReady) return;
    image.dataset.laFallbackReady = "true";
    image.addEventListener("error", () => {
      if (image.dataset.laFallbackApplied) return;
      image.dataset.laFallbackApplied = "true";
      image.src = "icons/svg/aura.svg";
    }, { once: true });
  });
}

function applyRollAuthor(message, html) {
  if (!message.isRoll && !message.rolls?.length) return;
  const root = html instanceof HTMLElement ? $(html) : html;
  const content = root.find(".message-content");
  if (!content.length || content.find(".la-chat-roll-author").length) return;
  const speaker = message.speaker ?? {};
  const token = speaker.token ? (canvas?.tokens?.get(speaker.token) ?? null) : null;
  const actor = (speaker.actor ? game.actors?.get(speaker.actor) : null) ?? token?.actor ?? null;
  const name = actor?.name ?? speaker.alias ?? message.user?.name ?? "";
  const image = actor?.img ?? message.user?.avatar ?? "icons/svg/mystery-man.svg";
  const author = $(`<div class="la-chat-roll-author"><img alt=""><strong></strong></div>`);
  author.find("img").attr("src", image).attr("alt", name);
  author.find("strong").text(name);
  content.prepend(author);
  applyImageFallbacks(root);
}

class LastArcNPCSheet extends LastArcActorSheet {}

// Use the actor's class-derived die in the combat tracker as well as on the sheet.
class LastArcCombatant extends Combatant {
  _getInitiativeFormula() {
    return this.actor?.system?.combat?.initiativeDie || super._getInitiativeFormula();
  }
}

// Last Arc resolves turns from the lowest initiative result to the highest.
// Keep the tracker and the actual turn sequence on the same ordering rule.
class LastArcCombat extends Combat {
  _sortCombatants(a, b) {
    return compareInitiativeAscending(a, b);
  }

  setupTurns() {
    return super.setupTurns().sort(compareInitiativeAscending);
  }
}

function compareInitiativeAscending(a, b) {
  const aInitiative = a.initiative;
  const bInitiative = b.initiative;
  const aUnrolled = aInitiative === null || aInitiative === undefined;
  const bUnrolled = bInitiative === null || bInitiative === undefined;
  if (aUnrolled !== bUnrolled) return aUnrolled ? 1 : -1;
  if (!aUnrolled) {
    const difference = Number(aInitiative) - Number(bInitiative);
    if (Number.isFinite(difference) && difference !== 0) return difference;
  }
  const nameOrder = String(a.name ?? "").localeCompare(String(b.name ?? ""));
  return nameOrder || String(a.id ?? "").localeCompare(String(b.id ?? ""));
}

class LastArcItemSheet extends ItemSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["last-arc", "sheet", "item"], template: "systems/last-arc-analogue/templates/item-sheet.hbs",
      width: 540, height: 610, resizable: true,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "description" }]
    });
  }
  get template() { return "systems/last-arc-analogue/templates/item-sheet.hbs"; }
  getData(options) {
    const context = super.getData(options);
    context.itemIcon = resolveItemIcon(this.item.toObject());
    context.system = foundry.utils.deepClone(this.item.system);
    context.system.classSkillsText = Array.isArray(context.system.classSkills) ? context.system.classSkills.join("\n") : "";
    context.system.traitsText = Array.isArray(context.system.traits) ? context.system.traits.join("\n") : "";
    context.system.choiceGroupsText = JSON.stringify(context.system.choiceGroups ?? [], null, 2);
    context.system.automationText = JSON.stringify(context.system.automation ?? {}, null, 2);
    context.raceTraits = (context.system.traits ?? []).map(trait => {
      const [name, ...detail] = String(trait).split(":");
      return { name: detail.length ? name.trim() : "", description: detail.length ? detail.join(":").trim() : name.trim() };
    });
    context.itemTypeLabel = `LA.ItemType.${this.item.type}`;
    context.isClass = ["class", "advanced-class"].includes(this.item.type);
    context.isRace = this.item.type === "race";
    context.isTechnick = this.item.type === "technick";
    context.isWeapon = this.item.type === "weapon";
    context.isArmor = this.item.type === "armor";
    context.isEquippable = this.item.type === "armor" || Boolean(context.system.equippable);
    context.weaponGroups = WEAPON_GROUPS.map(key => ({ key, label: `LA.WeaponGroup.${key}` }));
    context.weaponSkills = ["one-handed", "two-handed", "light-weapon", "ranged", "unarmed", "spellcraft"].map(key => ({ key, label: SKILL_LABELS[key] ?? "LA.Spellcraft" }));
    context.system.selectedSkillLabel ??= SKILL_LABELS[context.system.selectedSkill] ? game.i18n.localize(SKILL_LABELS[context.system.selectedSkill]) : context.system.selectedSkill;
    context.system.selectedWeaponGroupLabel ??= context.system.selectedWeaponGroup ? game.i18n.localize(`LA.WeaponGroup.${context.system.selectedWeaponGroup}`) : "";
    context.technickPrerequisiteText = formatTechnickPrerequisites(context.system);
    context.isTalent = this.item.type === "talent";
    context.isSpell = this.item.type === "spell";
    context.isPerformance = this.item.type === "performance";
    context.performanceTiers = (context.system.automation?.tiers ?? []).map(tier => ({ dc: tier.dc, summary: (tier.effects ?? []).map(describePerformanceEffect).join("; ") }));
    context.descriptionTiers = (context.system.automation?.tiers ?? []).map(tier => ({
      dc: tier.dc,
      effects: (tier.effects ?? []).map(effect => {
        if (effect.type === "damage") return `${effect.formula ?? ""} ${effect.damageType ?? "damage"}${effect.defence ? ` · ${effect.defence.toUpperCase()}` : ""}`.trim();
        if (effect.type === "condition") return `${effect.status ?? "Condition"}${effect.defence ? ` · ${effect.defence.toUpperCase()}` : ""}`;
        if (effect.type === "heal") return `${effect.formula ?? ""} healing`;
        if (effect.type === "buff" || effect.type === "debuff") return describePerformanceEffect(effect);
        return effect.type ?? "Special effect";
      }).join("; ")
    }));
    context.isNonRollable = ["race", "class", "advanced-class", "feature", "talent", "technick"].includes(this.item.type);
    return context;
  }
  activateListeners(html) {
    super.activateListeners(html);
    applyImageFallbacks(html);
    html.find(".item-roll").on("click", async event => {
      event.preventDefault();
      try { await this.item.roll(); }
      catch (error) {
        console.error(`Last Arc | Failed to roll item ${this.item.name}`, error);
        ui.notifications.error(game.i18n.localize("LA.ItemRollFailed"));
      }
    });
  }
  async _updateObject(event, formData) {
    const data = foundry.utils.expandObject(formData);
    const itemSystem = data.system ?? {};
    const skillsText = itemSystem.classSkillsText ?? "";
    const traitsText = itemSystem.traitsText ?? "";
    const choicesText = itemSystem.choiceGroupsText ?? "[]";
    const automationText = itemSystem.automationText;
    delete itemSystem.classSkillsText;
    delete itemSystem.traitsText;
    delete itemSystem.choiceGroupsText;
    delete itemSystem.automationText;
    if (skillsText) itemSystem.classSkills = skillsText.split(/[,\n]/).map(key => key.trim()).filter(key => SKILLS[key]);
    itemSystem.traits = traitsText.split(/\n/).map(line => line.trim()).filter(Boolean);
    try { itemSystem.choiceGroups = JSON.parse(choicesText || "[]"); }
    catch { return ui.notifications.error(game.i18n.localize("LA.InvalidChoiceJSON")); }
    if (automationText !== undefined) {
      try { itemSystem.automation = JSON.parse(automationText || "{}"); }
      catch { return ui.notifications.error(game.i18n.localize("LA.InvalidSpellAutomationJSON")); }
    }
    return this.item.update(data);
  }
}
