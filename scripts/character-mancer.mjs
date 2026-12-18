// Character Mancer: a step-by-step character creation wizard for new
// player-character sheets. It collects every level 1 choice (race, class,
// attributes, trained skills, Technicks, talent and details) in one window,
// explains each option in plain language, and then builds the sheet through
// the same sheet methods used by drag and drop, so all rules automation
// (racial traits, class features, HP/MP, starting Technicks) still applies.

import { playUISound } from "./ui-sounds.mjs";
import { resolveItemIcon } from "./item-icons.mjs";
import { TALENT_TREE_DESCRIPTIONS } from "./talent-tree-catalog.mjs";
import {
  ATTRIBUTE_GUIDE, SKILL_GUIDE, RACE_GUIDE, RACE_CLASS_SKILLS, CLASS_GUIDE, TREE_GUIDE, TALENT_GUIDE,
  TECHNICK_GUIDE, WEAPON_GROUP_PT, STANDARD_ARRAY, POINT_BUY, guideText
} from "./mancer-catalog.mjs";

const SYSTEM_ID = "last-arc-analogue";
const ATTRS = ["str", "vit", "agi", "int", "mnd", "cha"];
const SKILL_ATTRIBUTE = {
  "one-handed": "str", "two-handed": "str", "light-weapon": "agi", ranged: "agi", unarmed: "str",
  acrobatics: "agi", alchemy: "int", athletics: "str", deception: "cha", disable: "agi",
  "lore-terrestrial": "int", "lore-mystic": "int", "lore-occult": "int", medicine: "int", perception: "mnd",
  perform: "cha", persuasion: "cha", pilot: "agi", ride: "agi", smithing: "int", spellcraft: "mnd", stealth: "agi", survival: "mnd"
};
const SKILL_LABEL_KEYS = {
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
const WEAPON_SKILLS = ["one-handed", "two-handed", "light-weapon", "ranged", "unarmed"];
const WEAPON_GROUPS = ["axes", "bludgeons", "bows", "crossbows", "knives", "polearms", "staves", "swords"];
const BASE_CLASSES = ["Bard", "Initiate", "Mage", "Ranger", "Rogue", "Warrior"];
const STEPS = [
  { id: "concept", icon: "fa-feather-alt" },
  { id: "race", icon: "fa-users" },
  { id: "class", icon: "fa-shield-alt" },
  { id: "attributes", icon: "fa-dumbbell" },
  { id: "skills", icon: "fa-tools" },
  { id: "technicks", icon: "fa-fist-raised" },
  { id: "talent", icon: "fa-project-diagram" },
  { id: "details", icon: "fa-scroll" },
  { id: "review", icon: "fa-check-double" }
];

const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const L = (key, data) => data ? game.i18n.format(`LA.Mancer.${key}`, data) : game.i18n.localize(`LA.Mancer.${key}`);
const num = (value, fallback = 0) => { const n = Number(value); return Number.isFinite(n) ? n : fallback; };
const mod = score => Math.floor((num(score, 10) - 10) / 2);
const signed = value => `${value >= 0 ? "+" : ""}${value}`;
const normalize = value => String(value ?? "").normalize("NFKC").replace(/[’‘]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();
const usePortuguese = () => String(game.i18n.lang ?? "").toLowerCase().startsWith("pt");
const stripSummary = text => String(text ?? "").replace(/\s*Summary only:.*$/i, "").trim();
const skillLabel = key => game.i18n.localize(SKILL_LABEL_KEYS[key] ?? key);
const attributeName = key => usePortuguese() ? ATTRIBUTE_GUIDE[key].name : game.i18n.localize({ str: "LA.Strength", vit: "LA.Vitality", agi: "LA.Agility", int: "LA.Intelligence", mnd: "LA.Mind", cha: "LA.Charisma" }[key]);
const weaponGroupLabel = group => usePortuguese() ? WEAPON_GROUP_PT[group] ?? group : game.i18n.localize(`LA.WeaponGroup.${group}`);
const ATTRIBUTE_FROM_NAME = { strength: "str", vitality: "vit", agility: "agi", intelligence: "int", mind: "mnd", charisma: "cha" };

function parseGroups(groups) {
  if (typeof groups === "string") {
    try { return JSON.parse(groups); } catch { return []; }
  }
  return Array.isArray(groups) ? groups : [];
}

function mergeEffects(target, source) {
  for (const [key, value] of Object.entries(source ?? {})) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      target[key] ??= {};
      mergeEffects(target[key], value);
    } else if (typeof value === "number") target[key] = num(target[key]) + value;
    else target[key] = value;
  }
  return target;
}

/** True when the actor is a player character that has not been built yet. */
export function isFreshCharacter(actor) {
  if (!actor || actor.type !== "character" || actor.system?.aeon?.isAeon) return false;
  return !actor.items.some(item => ["class", "advanced-class", "race"].includes(item.type));
}

export function canUseMancer(actor) {
  if (!actor || actor.type !== "character" || actor.system?.aeon?.isAeon) return false;
  return !actor.items.some(item => ["class", "advanced-class"].includes(item.type));
}

export function openCharacterMancer(actor) {
  if (!canUseMancer(actor)) {
    ui.notifications.warn(L("AlreadyBuilt"));
    return null;
  }
  if (!actor.isOwner) {
    ui.notifications.warn(L("NotOwner"));
    return null;
  }
  const existing = Object.values(ui.windows).find(app => app instanceof CharacterMancer && app.actor?.id === actor.id);
  if (existing) { existing.bringToTop(); return existing; }
  const app = new CharacterMancer(actor);
  app.render(true);
  return app;
}

/** Ask once per sheet opening whether a new sheet should be built with the Mancer. */
export async function offerCharacterMancer(actor) {
  if (!isFreshCharacter(actor) || !actor.isOwner) return;
  if (!game.settings.get(SYSTEM_ID, "mancerPrompt")) return;
  const flag = actor.getFlag(SYSTEM_ID, "mancer") ?? {};
  if (flag.completed || flag.dismissed) return;
  if (Object.values(ui.windows).some(app => app instanceof CharacterMancer && app.actor?.id === actor.id)) return;
  const choice = await new Promise(resolve => new Dialog({
    lastArcTheme: true,
    title: L("OfferTitle"),
    content: `<div class="la-mancer-offer">
      <div class="la-mancer-offer-emblem"><i class="fas fa-hat-wizard" aria-hidden="true"></i></div>
      <h3>${esc(L("OfferHeading", { name: actor.name }))}</h3>
      <p>${esc(L("OfferText"))}</p>
      <ul>${STEPS.slice(1, 8).map(step => `<li><i class="fas ${step.icon}" aria-hidden="true"></i>${esc(L(`Step.${step.id}`))}</li>`).join("")}</ul>
    </div>`,
    buttons: {
      open: { icon: '<i class="fas fa-magic"></i>', label: L("OfferOpen"), callback: () => resolve("open") },
      manual: { icon: '<i class="fas fa-pen"></i>', label: L("OfferManual"), callback: () => resolve("manual") },
      never: { icon: '<i class="fas fa-bell-slash"></i>', label: L("OfferNever"), callback: () => resolve("never") }
    },
    default: "open",
    close: () => resolve(null)
  }, { classes: ["dialog", "la-mancer-offer-window"], width: 640 }).render(true));
  if (choice === "open") openCharacterMancer(actor);
  else if (choice === "never") await actor.setFlag(SYSTEM_ID, "mancer", { dismissed: true });
}

export function registerCharacterMancer() {
  game.settings.register(SYSTEM_ID, "mancerPrompt", {
    name: "LA.Mancer.SettingPrompt",
    hint: "LA.Mancer.SettingPromptHint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  // Actors tab: right-click a character to open the Mancer.
  const contextOption = {
    name: "LA.Mancer.Title",
    icon: '<i class="fas fa-hat-wizard"></i>',
    condition: li => {
      const element = li instanceof HTMLElement ? li : li?.[0];
      const actor = game.actors.get(element?.dataset?.documentId ?? element?.dataset?.entryId);
      return Boolean(actor && actor.isOwner && canUseMancer(actor));
    },
    callback: li => {
      const element = li instanceof HTMLElement ? li : li?.[0];
      const actor = game.actors.get(element?.dataset?.documentId ?? element?.dataset?.entryId);
      if (actor) openCharacterMancer(actor);
    }
  };
  const addOption = options => { if (!options.some(option => option.name === contextOption.name)) options.push(contextOption); };
  Hooks.on("getActorDirectoryEntryContext", (_html, options) => addOption(options));
  Hooks.on("getActorContextOptions", (_app, options) => addOption(options));
}

export class CharacterMancer extends Application {
  constructor(actor, options = {}) {
    const width = Math.max(900, Math.min(1260, window.innerWidth - 40));
    const height = Math.max(640, Math.min(860, window.innerHeight - 40));
    super(foundry.utils.mergeObject({ id: `la-mancer-${actor.id}`, width, height }, options));
    this.actor = actor;
    this.data = null;
    this.state = {
      step: 0,
      reached: 0,
      name: actor.name && !/^(new actor|novo ator|actor)/i.test(actor.name) ? actor.name : "",
      img: actor.img && !/mystery-man/i.test(actor.img) ? actor.img : "",
      concept: "",
      raceId: null,
      raceChoices: {},
      classId: null,
      method: "array",
      arrayAssign: {},
      pointBuy: Object.fromEntries(ATTRS.map(key => [key, POINT_BUY.start])),
      rolled: null,
      rollAssign: {},
      skills: new Set(),
      skillsTouched: false,
      technicks: [],
      activeSlot: 0,
      talentTree: null,
      talentId: null,
      gender: actor.system?.details?.gender ?? "",
      alignment: actor.system?.details?.alignment ?? "",
      biography: actor.system?.details?.biography ?? ""
    };
    this._busy = false;
  }

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["la-mancer-window", "la-picker-window"],
      popOut: true,
      resizable: true,
      minimizable: true,
      title: game.i18n.localize("LA.Mancer.Title")
    });
  }

  get title() { return `${L("Title")} · ${this.state?.name || this.actor?.name || ""}`; }

  async _renderInner() {
    return $(`<div class="la-cm"><div class="la-cm-loading"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> ${esc(L("Loading"))}</div></div>`);
  }

  async close(options) {
    this._tip?.remove();
    return super.close(options);
  }

  activateListeners(html) {
    super.activateListeners(html);
    const root = html instanceof HTMLElement ? html : html[0];
    this._root = root.closest(".la-cm") ?? root;
    this._bind();
    playUISound("open");
    this._loadData().then(() => this._paint()).catch(error => {
      console.error("Last Arc | Character Mancer failed to load", error);
      this._root.innerHTML = `<div class="la-cm-loading">${esc(L("LoadFailed"))}</div>`;
    });
  }

  /* ---------------------------------------------------------------------- */
  /*  Data                                                                   */
  /* ---------------------------------------------------------------------- */

  async _loadData() {
    if (this.data) return;
    const docs = async name => (await game.packs.get(`${SYSTEM_ID}.${name}`)?.getDocuments()) ?? [];
    const [races, classes, technicks, talents] = await Promise.all([docs("races"), docs("classes"), docs("technicks"), docs("talents")]);
    this.data = {
      races,
      classes: classes.filter(item => item.type === "class").sort((a, b) => BASE_CLASSES.indexOf(a.name) - BASE_CLASSES.indexOf(b.name)),
      technicks: technicks.sort((a, b) => a.name.localeCompare(b.name)),
      talents: talents.filter(item => BASE_CLASSES.includes(item.system.className))
    };
    if (!races.length || !classes.length) throw new Error("Race or class compendium missing");
  }

  get race() { return this.data?.races.find(item => item.id === this.state.raceId) ?? null; }
  get cls() { return this.data?.classes.find(item => item.id === this.state.classId) ?? null; }

  _raceGroups() { return parseGroups(this.race?.system.choiceGroups); }
  _classGroups() { return parseGroups(this.cls?.system.choiceGroups); }

  _choiceResult(groups, picks) {
    const selectedChoices = [];
    const effects = {};
    groups.forEach((group, index) => {
      const option = group.options?.[picks[index]];
      if (!option) return;
      selectedChoices.push({ group: group.key ?? group.label, value: option.name ?? option });
      mergeEffects(effects, option.effects ?? {});
    });
    return { selectedChoices, effects };
  }

  _raceEffects() {
    const race = this.race;
    if (!race) return {};
    return mergeEffects(foundry.utils.deepClone(race.system.effects ?? {}), this._choiceResult(this._raceGroups(), this.state.raceChoices).effects);
  }

  _racialAdjustments() {
    const race = this.race;
    const result = Object.fromEntries(ATTRS.map(key => [key, 0]));
    if (!race) return result;
    for (const key of ATTRS) result[key] += num(race.system.attributeAdjustments?.[key]);
    const chosen = this._choiceResult(this._raceGroups(), this.state.raceChoices).effects.attributeAdjustments ?? {};
    for (const key of ATTRS) result[key] += num(chosen[key]);
    return result;
  }

  _pool() {
    if (this.state.method === "array") return STANDARD_ARRAY;
    if (this.state.method === "roll") return this.state.rolled ?? [];
    return [];
  }

  /** Base scores before racial adjustments; null for unassigned attributes. */
  _baseScores() {
    const result = {};
    if (this.state.method === "pointbuy") {
      for (const key of ATTRS) result[key] = this.state.pointBuy[key];
      return result;
    }
    const pool = this._pool();
    const assign = this.state.method === "array" ? this.state.arrayAssign : this.state.rollAssign;
    for (const key of ATTRS) result[key] = assign[key] !== undefined && assign[key] !== null && pool[assign[key]] !== undefined ? pool[assign[key]] : null;
    return result;
  }

  _finalScores() {
    const base = this._baseScores();
    const racial = this._racialAdjustments();
    const caps = this.race?.system.attributeCaps ?? {};
    const result = {};
    for (const key of ATTRS) {
      const value = base[key] === null ? 10 : base[key] + racial[key];
      result[key] = caps[key] ? Math.min(num(caps[key], 99), value) : value;
    }
    return result;
  }

  _pointsSpent() { return ATTRS.reduce((sum, key) => sum + num(POINT_BUY.costs[this.state.pointBuy[key]]), 0); }

  _skillCount() {
    const cls = this.cls;
    if (!cls) return 0;
    return Math.max(0, num(cls.system.trainedSkillCount) + mod(this._finalScores().int) + num(this._raceEffects().bonusTrainedSkills));
  }

  _availableSkills() {
    const cls = this.cls;
    if (!cls) return [];
    const racial = RACE_CLASS_SKILLS[this.race?.name] ?? [];
    return [...new Set([...(cls.system.classSkills ?? []), ...racial, ...WEAPON_SKILLS])].filter(key => SKILL_ATTRIBUTE[key]);
  }

  _technickDoc(name) {
    const group = String(name).match(/^Weapon Proficiency \((.+)\)$/i)?.[1]?.toLowerCase();
    const lookup = group ? "Weapon Proficiency" : name;
    const doc = this.data.technicks.find(item => normalize(item.name) === normalize(lookup));
    return doc ? { doc, group } : null;
  }

  /** Starting technicks of the class, with whether the projected sheet meets their prerequisites. */
  _startingTechnicks() {
    const cls = this.cls;
    if (!cls) return [];
    const sheet = this.actor.sheet;
    const granted = [];
    const projectedAttributes = this._finalScores();
    const projectedTrainedSkills = [...this.state.skills];
    return (cls.system.startingTechnicks ?? []).map(name => {
      const found = this._technickDoc(name);
      if (!found) return null;
      const data = found.doc.toObject();
      if (found.group) { data.system.selectedWeaponGroup = found.group; data.system.selectedWeaponGroupLabel = game.i18n.localize(`LA.WeaponGroup.${found.group}`); }
      const met = sheet._meetsTechnickPrerequisites(data, { characterLevel: 1, projectedAttributes, projectedTrainedSkills, priorSelections: granted, classItem: cls });
      if (met) granted.push(data);
      return { name, doc: found.doc, data, group: found.group, met, requirement: sheet._technickPrerequisiteText(data) };
    }).filter(Boolean);
  }

  _technickSlots() {
    const slots = [{ key: "free", label: L("SlotFree"), hint: L("SlotFreeHint") }];
    const bonus = num(this.race?.system.bonusTechnicks);
    for (let index = 0; index < bonus; index++) slots.push({ key: `race${index}`, label: L("SlotRace", { race: this.race.name }), hint: L("SlotRaceHint") });
    return slots;
  }

  /** Item data for every Technick picked in the slots, configured with its sub-choice. */
  _configuredTechnicks({ excludeSlot = -1 } = {}) {
    const result = [];
    this.state.technicks.forEach((pick, index) => {
      if (index === excludeSlot || !pick?.id) return;
      const doc = this.data.technicks.find(item => item.id === pick.id);
      if (!doc) return;
      const data = doc.toObject();
      const type = data.system.choice?.type;
      if (type === "weaponGroup" && pick.sub) { data.system.selectedWeaponGroup = pick.sub; data.system.selectedWeaponGroupLabel = game.i18n.localize(`LA.WeaponGroup.${pick.sub}`); }
      if ((type === "trainedSkill" || type === "classSkillTraining") && pick.sub) {
        data.system.selectedSkill = pick.sub;
        data.system.selectedSkillLabel = skillLabel(pick.sub);
        if (type === "trainedSkill") { data.system.effects ??= {}; data.system.effects.skillBonuses = { [pick.sub]: 5 }; }
      }
      if (type === "languages" && pick.sub) data.system.selectedLanguages = String(pick.sub).split(",").map(value => value.trim()).filter(Boolean);
      result.push(data);
    });
    return result;
  }

  _projectedTrained() {
    const trained = new Set(this.state.skills);
    for (const data of this._configuredTechnicks()) if (data.system.choice?.type === "classSkillTraining" && data.system.selectedSkill) trained.add(data.system.selectedSkill);
    return trained;
  }

  _technickOptions(slotIndex) {
    const cls = this.cls;
    const sheet = this.actor.sheet;
    const starting = this._startingTechnicks().filter(entry => entry.met).map(entry => entry.data);
    const others = this._configuredTechnicks({ excludeSlot: slotIndex });
    const prior = [...starting, ...others];
    const usedGroups = new Set(prior.map(item => item.system.selectedWeaponGroup).filter(Boolean));
    return this.data.technicks.map(doc => {
      const data = doc.toObject();
      const met = sheet._meetsTechnickPrerequisites(data, {
        characterLevel: 1, projectedAttributes: this._finalScores(), projectedTrainedSkills: [...this.state.skills],
        priorSelections: prior, classItem: cls, allowedWeaponGroups: WEAPON_GROUPS.filter(group => !usedGroups.has(group))
      });
      return { doc, met, requirement: sheet._technickPrerequisiteText(data) };
    });
  }

  _subChoices(slotIndex) {
    const pick = this.state.technicks[slotIndex];
    const doc = pick?.id ? this.data.technicks.find(item => item.id === pick.id) : null;
    const type = doc?.system.choice?.type;
    if (!type) return null;
    const prior = [...this._startingTechnicks().filter(entry => entry.met).map(entry => entry.data), ...this._configuredTechnicks({ excludeSlot: slotIndex })];
    if (type === "weaponGroup") {
      const used = new Set(prior.map(item => item.system.selectedWeaponGroup).filter(Boolean));
      return { type, options: WEAPON_GROUPS.filter(group => !used.has(group)).map(group => ({ value: group, label: weaponGroupLabel(group) })) };
    }
    if (type === "trainedSkill") {
      const used = new Set(prior.filter(item => item.system.choice?.type === "trainedSkill").map(item => item.system.selectedSkill));
      const trained = new Set(this.state.skills);
      for (const item of prior) if (item.system.choice?.type === "classSkillTraining" && item.system.selectedSkill) trained.add(item.system.selectedSkill);
      return { type, options: [...trained].filter(key => !used.has(key)).map(key => ({ value: key, label: skillLabel(key) })) };
    }
    if (type === "classSkillTraining") {
      const used = new Set(prior.filter(item => item.system.choice?.type === "classSkillTraining").map(item => item.system.selectedSkill));
      return { type, options: this._availableSkills().filter(key => !this.state.skills.has(key) && !used.has(key)).map(key => ({ value: key, label: skillLabel(key) })) };
    }
    if (type === "languages") return { type, count: Math.max(1, 1 + mod(this._finalScores().int)) };
    return null;
  }

  _talentTrees() {
    const cls = this.cls;
    if (!cls) return [];
    const sheet = this.actor.sheet;
    const known = new Set([...this._startingTechnicks().filter(entry => entry.met).map(entry => entry.name), ...this._configuredTechnicks().map(item => item.name)]);
    for (const item of this._configuredTechnicks()) if (item.system.selectedWeaponGroup) known.add(`Weapon Proficiency (${item.system.selectedWeaponGroup})`);
    for (const entry of this._startingTechnicks()) if (entry.met && entry.group) known.add(`Weapon Proficiency (${entry.group})`);
    const projection = { attributes: this._finalScores(), trained: this._projectedTrained(), known };
    const trees = cls.system.talentTrees ?? [];
    return trees.map(tree => {
      const nodes = this.data.talents.filter(doc => doc.system.className === cls.name && doc.system.tree === tree).map(doc => {
        const requirements = sheet._talentRequirements(doc, projection);
        return { doc, requirements, met: requirements.every(requirement => requirement.met) };
      });
      return { name: tree, nodes };
    }).filter(tree => tree.nodes.length);
  }

  /* ---------------------------------------------------------------------- */
  /*  Validation                                                             */
  /* ---------------------------------------------------------------------- */

  /** Returns a message explaining why the step is not complete, or "" when it is. */
  _blocker(stepId) {
    const state = this.state;
    switch (stepId) {
      case "concept": return state.name.trim() ? "" : L("NeedName");
      case "race": {
        if (!this.race) return L("NeedRace");
        const groups = this._raceGroups();
        return groups.every((_group, index) => state.raceChoices[index] !== undefined) ? "" : L("NeedRaceChoice");
      }
      case "class": return this.cls ? "" : L("NeedClass");
      case "attributes": {
        if (state.method === "pointbuy") return this._pointsSpent() > POINT_BUY.budget ? L("NeedPointBudget") : "";
        if (state.method === "roll" && !state.rolled) return L("NeedRoll");
        return Object.values(this._baseScores()).every(value => value !== null) ? "" : L("NeedAssign");
      }
      case "skills": {
        const required = Math.min(this._skillCount(), this._availableSkills().length);
        return state.skills.size === required ? "" : L("NeedSkills", { count: required, chosen: state.skills.size });
      }
      case "technicks": {
        const slots = this._technickSlots();
        for (let index = 0; index < slots.length; index++) {
          const pick = state.technicks[index];
          if (!pick?.id) return L("NeedTechnick", { slot: slots[index].label });
          const options = this._technickOptions(index);
          if (!options.find(option => option.doc.id === pick.id)?.met) return L("TechnickNoLongerValid");
          const sub = this._subChoices(index);
          if (sub?.type === "languages") {
            const names = String(pick.sub ?? "").split(",").map(value => value.trim()).filter(Boolean);
            if (names.length !== sub.count) return L("NeedLanguages", { count: sub.count });
          } else if (sub && !pick.sub) return L("NeedTechnickChoice");
          else if (sub && !sub.options.some(option => option.value === pick.sub)) return L("NeedTechnickChoice");
        }
        return "";
      }
      case "talent": {
        const trees = this._talentTrees();
        if (!trees.length) return "";
        const node = trees.flatMap(tree => tree.nodes).find(entry => entry.doc.id === state.talentId);
        if (!node) return trees.some(tree => tree.nodes.some(entry => entry.met)) ? L("NeedTalent") : "";
        return node.met ? "" : L("TalentNoLongerValid");
      }
      default: return "";
    }
  }

  _firstBlockedStep() {
    for (let index = 0; index < STEPS.length - 1; index++) if (this._blocker(STEPS[index].id)) return index;
    return STEPS.length - 1;
  }

  /* ---------------------------------------------------------------------- */
  /*  Rendering                                                              */
  /* ---------------------------------------------------------------------- */

  _paint({ keepScroll = true } = {}) {
    if (!this._root || !this.data) return;
    const stage = this._root.querySelector(".la-cm-stage");
    const scroll = keepScroll && stage && stage.dataset.step === String(this.state.step) ? stage.scrollTop : 0;
    const innerScroll = keepScroll ? [...(this._root.querySelectorAll("[data-keep-scroll]") ?? [])].map(element => [element.dataset.keepScroll, element.scrollTop]) : [];
    const step = STEPS[this.state.step];
    const blocker = this._blocker(step.id);
    const isLast = this.state.step === STEPS.length - 1;
    this._root.innerHTML = `
      <header class="la-cm-head">
        <div class="la-cm-brand"><i class="fas fa-hat-wizard" aria-hidden="true"></i><div><span>${esc(L("Kicker"))}</span><h2>${esc(L("Title"))}</h2></div></div>
        <nav class="la-cm-rail" aria-label="${esc(L("Steps"))}">${STEPS.map((entry, index) => {
          const done = index < this.state.step && !this._blocker(entry.id);
          const reachable = index <= this.state.reached;
          return `<button type="button" class="la-cm-rail-step${index === this.state.step ? " is-current" : ""}${done ? " is-done" : ""}${reachable ? "" : " is-locked"}" data-action="goto" data-step="${index}" ${reachable ? "" : "disabled"} title="${esc(L(`Step.${entry.id}`))}">
            <span class="la-cm-rail-dot"><i class="fas ${done ? "fa-check" : entry.icon}" aria-hidden="true"></i></span><span class="la-cm-rail-label">${index + 1}. ${esc(L(`Step.${entry.id}`))}</span></button>`;
        }).join("")}</nav>
      </header>
      <div class="la-cm-main">
        <section class="la-cm-stage" data-step="${this.state.step}">
          <div class="la-cm-step-head"><span class="la-cm-step-num">${esc(L("StepOf", { n: this.state.step + 1, total: STEPS.length }))}</span><h3>${esc(L(`Step.${step.id}`))}</h3><p>${esc(L(`StepIntro.${step.id}`))}</p></div>
          ${this[`_step_${step.id}`]()}
        </section>
        <aside class="la-cm-summary">${this._summary()}</aside>
      </div>
      <footer class="la-cm-foot">
        <button type="button" class="la-cm-btn la-cm-ghost" data-action="cancel"><i class="fas fa-times" aria-hidden="true"></i> ${esc(L("Cancel"))}</button>
        <div class="la-cm-foot-hint${blocker ? " is-blocked" : ""}">${blocker ? `<i class="fas fa-info-circle" aria-hidden="true"></i> ${esc(blocker)}` : `<i class="fas fa-check-circle" aria-hidden="true"></i> ${esc(isLast ? L("ReadyToCreate") : L("StepReady"))}`}</div>
        <button type="button" class="la-cm-btn" data-action="back" ${this.state.step === 0 ? "disabled" : ""}><i class="fas fa-chevron-left" aria-hidden="true"></i> ${esc(L("Back"))}</button>
        ${isLast
          ? `<button type="button" class="la-cm-btn la-cm-primary" data-action="finish" ${this._firstBlockedStep() < STEPS.length - 1 ? "disabled" : ""}><i class="fas fa-magic" aria-hidden="true"></i> ${esc(L("Create"))}</button>`
          : `<button type="button" class="la-cm-btn la-cm-primary${blocker ? "" : " is-ready"}" data-action="next" ${blocker ? "disabled" : ""}>${esc(L("Next"))} <i class="fas fa-chevron-right" aria-hidden="true"></i></button>`}
      </footer>
      ${this._busy ? `<div class="la-cm-busy"><div><i class="fas fa-hat-wizard" aria-hidden="true"></i><p>${esc(L("Forging"))}</p></div></div>` : ""}`;
    const nextStage = this._root.querySelector(".la-cm-stage");
    if (nextStage) nextStage.scrollTop = scroll;
    for (const [key, top] of innerScroll) {
      const element = this._root.querySelector(`[data-keep-scroll="${key}"]`);
      if (element) element.scrollTop = top;
    }
    const app = this.element?.[0];
    const title = app?.querySelector(".window-title");
    if (title) title.textContent = this.title;
  }

  _summary() {
    const race = this.race;
    const cls = this.cls;
    const scores = this._finalScores();
    const base = this._baseScores();
    const hasScores = Object.values(base).some(value => value !== null);
    const effects = this._raceEffects();
    const defences = ["fort", "ref", "will"].map(key => {
      const attribute = { fort: "vit", ref: "agi", will: "mnd" }[key];
      return { key, value: 11 + mod(scores[attribute]) + num(cls?.system.defenceBonuses?.[key]) + num(effects.defenceBonuses?.[key]) };
    });
    const hp = cls ? num(cls.system.hpAtFirstLevel) + mod(scores.vit) : null;
    const mp = cls ? num(cls.system.mpAtFirstLevel) + mod(scores.mnd) : null;
    const talent = this.state.talentId ? this.data.talents.find(item => item.id === this.state.talentId) : null;
    const technicks = this._configuredTechnicks();
    return `<div class="la-cm-card">
      <div class="la-cm-portrait" data-action="portrait" title="${esc(L("ChoosePortrait"))}">
        ${this.state.img ? `<img src="${esc(this.state.img)}" alt="">` : `<i class="fas fa-user-astronaut" aria-hidden="true"></i>`}
        <span><i class="fas fa-camera" aria-hidden="true"></i></span>
      </div>
      <h4>${esc(this.state.name || L("Unnamed"))}</h4>
      <p class="la-cm-card-sub">${race ? esc(race.name) : "—"} · ${cls ? esc(cls.name) : "—"} · ${esc(L("Level1"))}</p>
      ${cls ? `<div class="la-cm-bars"><div class="la-cm-bar is-hp"><b>HP</b><span>${hp}</span></div><div class="la-cm-bar is-mp"><b>MP</b><span>${mp}</span></div></div>` : ""}
      <div class="la-cm-mini-attrs">${ATTRS.map(key => `<div class="${cls && CLASS_GUIDE[cls.name]?.keyAttributes.includes(key) ? "is-key" : ""}"><small>${esc(ATTRIBUTE_GUIDE[key].short)}</small><b>${hasScores && base[key] !== null ? scores[key] : "—"}</b><em>${hasScores && base[key] !== null ? signed(mod(scores[key])) : ""}</em></div>`).join("")}</div>
      ${cls && hasScores ? `<div class="la-cm-defs">${defences.map(def => `<span><small>${esc(L(`Def.${def.key}`))}</small><b>${def.value}</b></span>`).join("")}<span><small>${esc(L("Initiative"))}</small><b>${esc(cls.system.initiativeDie)}</b></span></div>` : ""}
      <ul class="la-cm-checklist">
        ${this.state.skills.size ? `<li><i class="fas fa-tools" aria-hidden="true"></i>${esc([...this.state.skills].map(skillLabel).join(", "))}</li>` : ""}
        ${technicks.length ? `<li><i class="fas fa-fist-raised" aria-hidden="true"></i>${esc(technicks.map(item => item.system.selectedWeaponGroup ? `${item.name} (${weaponGroupLabel(item.system.selectedWeaponGroup)})` : item.system.selectedSkill ? `${item.name} (${skillLabel(item.system.selectedSkill)})` : item.name).join(", "))}</li>` : ""}
        ${talent ? `<li><i class="fas fa-project-diagram" aria-hidden="true"></i>${esc(talent.name)} <small>(${esc(talent.system.tree)})</small></li>` : ""}
        ${cls ? `<li><i class="fas fa-coins" aria-hidden="true"></i>${esc(L("StartingGold", { gold: num(cls.system.startingGold) }))}</li>` : ""}
      </ul>
    </div>`;
  }

  _raceTip(race) {
    const guide = usePortuguese() ? RACE_GUIDE[race.name] : null;
    const adjustments = ATTRS.filter(key => num(race.system.attributeAdjustments?.[key])).map(key => `${signed(num(race.system.attributeAdjustments[key]))} ${ATTRIBUTE_GUIDE[key].short}`);
    if (parseGroups(race.system.choiceGroups).some(group => /attribute/i.test(group.key ?? group.label ?? ""))) adjustments.push(L("FreeAttribute"));
    const traits = guide?.traits ?? (race.system.traits ?? []).map(trait => String(trait).split(":")).map(([name, ...rest]) => [rest.length ? name : "", rest.length ? rest.join(":") : name]);
    return `<div class="la-cm-tip-head"><img src="${esc(resolveItemIcon(race.toObject()))}" alt=""><div><b>${esc(race.name)}</b><small>${esc(guide?.tagline ?? race.system.description ?? "")}</small></div></div>
      ${guide?.role ? `<p class="la-cm-tip-role"><i class="fas fa-crosshairs" aria-hidden="true"></i> ${esc(guide.role)}</p>` : ""}
      <div class="la-cm-tip-stats"><span>${esc(L(`Size.${race.system.size}`))}</span><span>${esc(L("Speed", { speed: race.system.speed }))}</span>${adjustments.map(value => `<span>${esc(value)}</span>`).join("")}</div>
      <ul>${traits.map(([name, text]) => `<li>${name ? `<b>${esc(name.trim())}:</b> ` : ""}${esc(String(text).trim())}</li>`).join("")}</ul>`;
  }

  _classTip(cls) {
    const guide = usePortuguese() ? CLASS_GUIDE[cls.name] : null;
    const defences = Object.entries(cls.system.defenceBonuses ?? {}).filter(([, value]) => num(value)).map(([key, value]) => `${signed(num(value))} ${L(`Def.${key}`)}`).join(", ");
    return `<div class="la-cm-tip-head"><img src="${esc(resolveItemIcon(cls.toObject()))}" alt=""><div><b>${esc(cls.name)}</b><small>${esc(guide?.tagline ?? "")}</small></div></div>
      ${guide ? `<p class="la-cm-tip-role"><i class="fas fa-crosshairs" aria-hidden="true"></i> ${esc(guide.role)} · ${esc(L("Difficulty"))}: ${esc(guide.difficulty)}</p><p>${esc(guide.playstyle)}</p>` : `<p>${esc(cls.system.description)}</p>`}
      <div class="la-cm-tip-stats"><span>HP ${num(cls.system.hpAtFirstLevel)}</span><span>MP ${num(cls.system.mpAtFirstLevel)}</span><span>${esc(L("Initiative"))} ${esc(cls.system.initiativeDie)}</span>${defences ? `<span>${esc(defences)}</span>` : ""}</div>
      ${guide ? `<p class="la-cm-tip-keys">${esc(L("KeyAttributes"))}: ${guide.keyAttributes.map(key => esc(attributeName(key))).join(", ")}</p>` : ""}`;
  }

  _step_concept() {
    return `<div class="la-cm-concept">
      <div class="la-cm-concept-portrait" data-action="portrait">
        ${this.state.img ? `<img src="${esc(this.state.img)}" alt="">` : `<i class="fas fa-user-astronaut" aria-hidden="true"></i>`}
        <span>${esc(L("ChoosePortrait"))}</span>
      </div>
      <div class="la-cm-fields">
        <label class="la-cm-field"><span>${esc(L("Name"))}</span><input type="text" data-field="name" value="${esc(this.state.name)}" placeholder="${esc(L("NamePlaceholder"))}" autocomplete="off"></label>
        <label class="la-cm-field"><span>${esc(L("Concept"))}</span><textarea data-field="concept" rows="3" placeholder="${esc(L("ConceptPlaceholder"))}">${esc(this.state.concept)}</textarea></label>
        <div class="la-cm-roadmap"><h4>${esc(L("Roadmap"))}</h4><ol>${STEPS.slice(1).map(step => `<li><i class="fas ${step.icon}" aria-hidden="true"></i><b>${esc(L(`Step.${step.id}`))}</b><span>${esc(L(`StepIntro.${step.id}`))}</span></li>`).join("")}</ol></div>
      </div>
    </div>`;
  }

  _step_race() {
    const race = this.race;
    const cards = this.data.races.map((entry, index) => {
      const guide = usePortuguese() ? RACE_GUIDE[entry.name] : null;
      return `<button type="button" class="la-cm-pick${entry.id === this.state.raceId ? " is-selected" : ""}" data-action="pick-race" data-id="${entry.id}" data-tip="race" style="--i:${index}">
        <span class="la-cm-pick-art"><img src="${esc(resolveItemIcon(entry.toObject()))}" alt="" draggable="false"></span>
        <span class="la-cm-pick-name">${esc(entry.name)}</span>
        <span class="la-cm-pick-sub">${esc(guide?.role ?? `${entry.system.size} · ${entry.system.speed}`)}</span>
      </button>`;
    }).join("");
    return `<div class="la-cm-split">
      <div class="la-cm-grid la-cm-grid-races" data-keep-scroll="races">${cards}</div>
      <div class="la-cm-detail">${race ? this._raceDetail(race) : this._emptyDetail(L("HoverRace"))}</div>
    </div>`;
  }

  _emptyDetail(text) {
    return `<div class="la-cm-empty"><i class="fas fa-hand-pointer" aria-hidden="true"></i><p>${esc(text)}</p></div>`;
  }

  _raceDetail(race) {
    const guide = usePortuguese() ? RACE_GUIDE[race.name] : null;
    const groups = this._raceGroups();
    const choices = groups.map((group, groupIndex) => `<div class="la-cm-choice-group">
      <h5>${esc(this._groupLabel(group))}</h5>
      <div class="la-cm-chips">${(group.options ?? []).map((option, optionIndex) => `<button type="button" class="la-cm-chip${this.state.raceChoices[groupIndex] === optionIndex ? " is-selected" : ""}" data-action="race-choice" data-group="${groupIndex}" data-option="${optionIndex}">${esc(this._optionLabel(option))}</button>`).join("")}</div>
    </div>`).join("");
    const adjustments = this._racialAdjustments();
    const caps = race.system.attributeCaps ?? {};
    return `<div class="la-cm-detail-card">
      ${this._raceTip(race)}
      ${choices ? `<div class="la-cm-choices"><h4><i class="fas fa-star" aria-hidden="true"></i> ${esc(L("RaceChoices"))}</h4>${choices}</div>` : ""}
      <h4>${esc(L("AttributeAdjustments"))}</h4>
      <div class="la-cm-adjust">${ATTRS.map(key => `<span class="${adjustments[key] > 0 ? "is-up" : adjustments[key] < 0 ? "is-down" : ""}"><small>${esc(ATTRIBUTE_GUIDE[key].short)}</small><b>${adjustments[key] ? signed(adjustments[key]) : "0"}</b><em>${esc(L("Cap", { cap: caps[key] ?? 20 }))}</em></span>`).join("")}</div>
      <dl class="la-cm-facts">
        <dt>${esc(L("Languages"))}</dt><dd>${esc(race.system.languages || "—")}</dd>
        <dt>${esc(L("Senses"))}</dt><dd>${esc(!race.system.specialSenses || /^none$/i.test(race.system.specialSenses) ? "—" : race.system.specialSenses)}</dd>
        ${guide?.goodFor ? `<dt>${esc(L("GoodFor"))}</dt><dd>${esc(guide.goodFor.join(", "))}</dd>` : ""}
      </dl>
    </div>`;
  }

  _groupLabel(group) {
    if (!usePortuguese()) return group.label ?? group.key ?? "";
    if (/attribute/i.test(group.key ?? group.label ?? "")) return L("ChooseAttributeBonus");
    if (/heritage|defen/i.test(group.key ?? group.label ?? "")) return L("ChooseHeritage");
    return group.label ?? "";
  }

  _optionLabel(option) {
    const name = option?.name ?? option;
    if (!usePortuguese()) return name;
    const key = ATTRIBUTE_FROM_NAME[String(name).toLowerCase()];
    if (key) return `+2 ${ATTRIBUTE_GUIDE[key].name}`;
    const defence = Object.entries(option?.effects?.defenceBonuses ?? {}).find(([, value]) => num(value));
    return defence ? `${name} (${signed(num(defence[1]))} ${L(`Def.${defence[0]}`)})` : name;
  }

  _step_class() {
    const cls = this.cls;
    const cards = this.data.classes.map((entry, index) => {
      const guide = usePortuguese() ? CLASS_GUIDE[entry.name] : null;
      return `<button type="button" class="la-cm-pick la-cm-pick-class${entry.id === this.state.classId ? " is-selected" : ""}" data-action="pick-class" data-id="${entry.id}" data-tip="class" style="--i:${index}">
        <span class="la-cm-pick-art"><img src="${esc(resolveItemIcon(entry.toObject()))}" alt="" draggable="false"></span>
        <span class="la-cm-pick-name">${esc(entry.name)}</span>
        <span class="la-cm-pick-sub">${esc(guide?.role ?? "")}</span>
      </button>`;
    }).join("");
    return `<div class="la-cm-class-layout">
      <div class="la-cm-grid la-cm-grid-classes">${cards}</div>
      <div class="la-cm-detail la-cm-detail-wide">${cls ? this._classDetail(cls) : this._emptyDetail(L("HoverClass"))}</div>
    </div>`;
  }

  _classDetail(cls) {
    const pt = usePortuguese();
    const guide = pt ? CLASS_GUIDE[cls.name] : null;
    const starting = this._startingTechnicks();
    const trees = (cls.system.talentTrees ?? []).map(tree => `<div class="la-cm-tree-mini"><b>${esc(tree)}</b><span>${esc(pt ? TREE_GUIDE[tree] ?? TALENT_TREE_DESCRIPTIONS[tree] ?? "" : TALENT_TREE_DESCRIPTIONS[tree] ?? "")}</span></div>`).join("");
    const startList = starting.map(entry => {
      const text = pt ? guideText(TECHNICK_GUIDE, entry.doc.name) : entry.doc.system.description;
      const label = entry.group ? `${entry.doc.name} (${weaponGroupLabel(entry.group)})` : entry.doc.name;
      return `<li data-tip="technick" data-id="${entry.doc.id}"><img src="${esc(resolveItemIcon(entry.doc.toObject()))}" alt=""><div><b>${esc(label)}</b><span>${esc(text)}</span>${entry.requirement ? `<em class="${entry.met ? "is-met" : "is-unmet"}"><i class="fas ${entry.met ? "fa-check" : "fa-exclamation-triangle"}" aria-hidden="true"></i> ${esc(L("Requires", { req: entry.requirement }))}</em>` : ""}</div></li>`;
    }).join("");
    const classSkills = (cls.system.classSkills ?? []).map(key => `<span>${esc(skillLabel(key))}</span>`).join("");
    return `<div class="la-cm-detail-card la-cm-class-detail">
      ${this._classTip(cls)}
      <div class="la-cm-class-cols">
        <div>
          ${guide ? `<h4><i class="fas fa-gift" aria-hidden="true"></i> ${esc(L("AtLevel1"))}</h4><ul class="la-cm-bullets">${guide.level1.map(line => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}
          <h4><i class="fas fa-fist-raised" aria-hidden="true"></i> ${esc(L("StartingTechnicks"))}</h4>
          <ul class="la-cm-technick-list">${startList}</ul>
        </div>
        <div>
          <h4><i class="fas fa-project-diagram" aria-hidden="true"></i> ${esc(L("TalentTrees"))}</h4>
          <div class="la-cm-tree-list">${trees}</div>
          <h4><i class="fas fa-tools" aria-hidden="true"></i> ${esc(L("ClassSkills", { count: num(cls.system.trainedSkillCount) }))}</h4>
          <div class="la-cm-tags">${classSkills}</div>
          <h4><i class="fas fa-route" aria-hidden="true"></i> ${esc(L("Progression"))}</h4>
          <p class="la-cm-small">${esc(L("ProgressionText", { hp: num(cls.system.hpPerLevel), mp: num(cls.system.mpPerLevel) }))}</p>
        </div>
      </div>
    </div>`;
  }

  _step_attributes() {
    const state = this.state;
    const base = this._baseScores();
    const racial = this._racialAdjustments();
    const finals = this._finalScores();
    const caps = this.race?.system.attributeCaps ?? {};
    const guide = this.cls ? CLASS_GUIDE[this.cls.name] : null;
    const pool = this._pool();
    const assign = state.method === "array" ? state.arrayAssign : state.rollAssign;
    const usedIndexes = new Set(Object.values(assign).filter(value => value !== null && value !== undefined));
    const methods = ["array", "pointbuy", "roll"].map(method => `<button type="button" class="la-cm-tab${state.method === method ? " is-active" : ""}" data-action="method" data-method="${method}"><b>${esc(L(`Method.${method}`))}</b><small>${esc(L(`MethodHint.${method}`))}</small></button>`).join("");
    let toolbar = "";
    if (state.method === "pointbuy") {
      const spent = this._pointsSpent();
      toolbar = `<div class="la-cm-points${spent > POINT_BUY.budget ? " is-over" : spent === POINT_BUY.budget ? " is-full" : ""}"><span>${esc(L("PointsLeft"))}</span><b>${POINT_BUY.budget - spent}</b><small>/ ${POINT_BUY.budget}</small></div>
        <div class="la-cm-cost-table">${Object.entries(POINT_BUY.costs).map(([score, cost]) => `<span><small>${score}</small><b>${cost}</b></span>`).join("")}</div>`;
    } else if (state.method === "roll") {
      toolbar = state.rolled
        ? `<div class="la-cm-pool">${state.rolled.map((value, index) => `<span class="${usedIndexes.has(index) ? "is-used" : ""}">${value}</span>`).join("")}<small>${esc(L("RolledNote"))}</small></div>`
        : `<button type="button" class="la-cm-btn la-cm-primary la-cm-roll" data-action="roll"><i class="fas fa-dice" aria-hidden="true"></i> ${esc(L("RollNow"))}</button><small class="la-cm-small">${esc(L("RollExplain"))}</small>`;
    } else {
      toolbar = `<div class="la-cm-pool">${pool.map((value, index) => `<span class="${usedIndexes.has(index) ? "is-used" : ""}">${value}</span>`).join("")}</div>`;
    }
    const canSuggest = guide && (state.method !== "roll" || state.rolled);
    const rows = ATTRS.map(key => {
      let control;
      if (state.method === "pointbuy") {
        const value = state.pointBuy[key];
        control = `<div class="la-cm-stepper"><button type="button" data-action="pb-dec" data-attr="${key}" ${value <= POINT_BUY.start ? "disabled" : ""} aria-label="−"><i class="fas fa-minus" aria-hidden="true"></i></button><b>${value}</b><button type="button" data-action="pb-inc" data-attr="${key}" ${value >= 18 ? "disabled" : ""} aria-label="+"><i class="fas fa-plus" aria-hidden="true"></i></button></div>`;
      } else {
        const options = pool.map((value, index) => `<option value="${index}" ${assign[key] === index ? "selected" : ""} ${usedIndexes.has(index) && assign[key] !== index ? "disabled" : ""}>${value}</option>`).join("");
        control = `<select data-assign="${key}" ${pool.length ? "" : "disabled"}><option value="">—</option>${options}</select>`;
      }
      const isKey = guide?.keyAttributes.includes(key);
      const final = base[key] === null ? null : finals[key];
      const capped = base[key] !== null && caps[key] && base[key] + racial[key] > caps[key];
      return `<div class="la-cm-attr-row${isKey ? " is-key" : ""}">
        <div class="la-cm-attr-name"><b>${esc(attributeName(key))}</b>${isKey ? `<span class="la-cm-key-badge"><i class="fas fa-star" aria-hidden="true"></i> ${esc(L("KeyFor", { cls: this.cls.name }))}</span>` : ""}<small>${esc(usePortuguese() ? ATTRIBUTE_GUIDE[key].text : "")}</small></div>
        <div class="la-cm-attr-control">${control}</div>
        <div class="la-cm-attr-racial ${racial[key] > 0 ? "is-up" : racial[key] < 0 ? "is-down" : ""}">${racial[key] ? signed(racial[key]) : "—"}</div>
        <div class="la-cm-attr-final">${final === null ? "—" : final}${capped ? `<i class="fas fa-lock" title="${esc(L("Cap", { cap: caps[key] }))}"></i>` : ""}</div>
        <div class="la-cm-attr-mod ${final !== null && mod(final) > 0 ? "is-up" : final !== null && mod(final) < 0 ? "is-down" : ""}">${final === null ? "" : signed(mod(final))}</div>
      </div>`;
    }).join("");
    return `<div class="la-cm-attributes">
      <div class="la-cm-tabs">${methods}</div>
      <div class="la-cm-attr-toolbar">${toolbar}${canSuggest ? `<button type="button" class="la-cm-btn" data-action="suggest"><i class="fas fa-magic" aria-hidden="true"></i> ${esc(L("Suggest", { cls: this.cls.name }))}</button>` : ""}</div>
      <div class="la-cm-attr-table">
        <div class="la-cm-attr-row la-cm-attr-header"><div>${esc(L("Attribute"))}</div><div>${esc(L("BaseScore"))}</div><div>${esc(L("Racial"))}</div><div>${esc(L("Final"))}</div><div>${esc(L("Modifier"))}</div></div>
        ${rows}
      </div>
      <p class="la-cm-small">${esc(L("AttributeFootnote"))}</p>
    </div>`;
  }

  _step_skills() {
    const available = this._availableSkills();
    const required = Math.min(this._skillCount(), available.length);
    const needed = this._requiredSkills();
    const racial = new Set(RACE_CLASS_SKILLS[this.race?.name] ?? []);
    const scores = this._finalScores();
    const tiles = available.map((key, index) => {
      const selected = this.state.skills.has(key);
      const total = 5 + mod(scores[SKILL_ATTRIBUTE[key]]);
      const badges = [needed.get(key) ? `<em class="la-cm-badge is-need">${esc(L("NeededBy", { name: needed.get(key) }))}</em>` : "", racial.has(key) ? `<em class="la-cm-badge">${esc(L("RacialSkill"))}</em>` : "", WEAPON_SKILLS.includes(key) ? `<em class="la-cm-badge is-weapon">${esc(L("WeaponSkill"))}</em>` : ""].join("");
      return `<button type="button" class="la-cm-skill${selected ? " is-selected" : ""}" data-action="toggle-skill" data-key="${key}" style="--i:${index}">
        <i class="fas ${SKILL_ICONS[key] ?? "fa-star"} la-cm-skill-icon" aria-hidden="true"></i>
        <span class="la-cm-skill-main"><b>${esc(skillLabel(key))}</b><small>${esc(attributeName(SKILL_ATTRIBUTE[key]))}</small>${usePortuguese() ? `<span>${esc(SKILL_GUIDE[key] ?? "")}</span>` : ""}${badges}</span>
        <span class="la-cm-skill-bonus" title="${esc(L("SkillBonusHint"))}">${selected ? signed(total) : signed(total - 5)}</span>
        <span class="la-cm-check"><i class="fas fa-check" aria-hidden="true"></i></span>
      </button>`;
    }).join("");
    const intMod = mod(scores.int);
    const bonus = num(this._raceEffects().bonusTrainedSkills);
    return `<div class="la-cm-skills">
      <div class="la-cm-skill-counter${this.state.skills.size === required ? " is-full" : ""}"><b>${this.state.skills.size}</b><small>/ ${required}</small><span>${esc(L("SkillFormula", { base: num(this.cls?.system.trainedSkillCount), int: signed(intMod), race: bonus ? ` + ${bonus} (${this.race.name})` : "" }))}</span></div>
      ${[...needed.entries()].some(([key]) => !this.state.skills.has(key)) ? `<p class="la-cm-warning"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> ${esc(L("SkillNeededWarning", { list: [...needed.entries()].filter(([key]) => !this.state.skills.has(key)).map(([key, name]) => `${skillLabel(key)} → ${name}`).join("; ") }))}</p>` : ""}
      <div class="la-cm-skill-grid" data-keep-scroll="skills">${tiles}</div>
    </div>`;
  }

  /** Skills a starting technick needs (Arcane Study → Spellcraft, Bardic Study → Perform). */
  _requiredSkills() {
    const result = new Map();
    for (const name of this.cls?.system.startingTechnicks ?? []) {
      const found = this._technickDoc(name);
      const prereq = found?.doc.system.prerequisites ?? {};
      for (const key of [...(prereq.skills ?? []), ...(prereq.anySkills?.length === 1 ? prereq.anySkills : [])]) if (SKILL_ATTRIBUTE[key]) result.set(key, found.doc.name);
    }
    return result;
  }

  _step_technicks() {
    const pt = usePortuguese();
    const slots = this._technickSlots();
    const active = Math.min(this.state.activeSlot, slots.length - 1);
    const starting = this._startingTechnicks();
    const slotCards = slots.map((slot, index) => {
      const pick = this.state.technicks[index];
      const doc = pick?.id ? this.data.technicks.find(item => item.id === pick.id) : null;
      const sub = index === active || pick?.id ? this._subChoices(index) : null;
      let subMarkup = "";
      if (sub?.type === "languages") subMarkup = `<label class="la-cm-field"><span>${esc(L("LanguagesInput", { count: sub.count }))}</span><input type="text" data-slot-sub="${index}" value="${esc(pick?.sub ?? "")}" placeholder="${esc(L("LanguagesPlaceholder"))}"></label>`;
      else if (sub) subMarkup = `<div class="la-cm-chips">${sub.options.map(option => `<button type="button" class="la-cm-chip${pick?.sub === option.value ? " is-selected" : ""}" data-action="technick-sub" data-slot="${index}" data-value="${esc(option.value)}">${esc(option.label)}</button>`).join("") || `<em>${esc(L("NoSubOptions"))}</em>`}</div>`;
      return `<div class="la-cm-slot${index === active ? " is-active" : ""}${doc ? " is-filled" : ""}" data-action="technick-slot" data-slot="${index}">
        <div class="la-cm-slot-head"><span class="la-cm-slot-art">${doc ? `<img src="${esc(resolveItemIcon(doc.toObject()))}" alt="">` : `<i class="fas fa-plus" aria-hidden="true"></i>`}</span><div><small>${esc(slot.label)}</small><b>${esc(doc?.name ?? L("EmptySlot"))}</b><span>${esc(doc ? (pt ? guideText(TECHNICK_GUIDE, doc.name) : doc.system.description) : slot.hint)}</span></div></div>
        ${doc && sub ? `<div class="la-cm-slot-sub"><h5>${esc(L(`SubChoice.${sub.type}`))}</h5>${subMarkup}</div>` : ""}
      </div>`;
    }).join("");
    const options = this._technickOptions(active);
    const chosenElsewhere = new Set(this.state.technicks.filter((_pick, index) => index !== active).map(pick => pick?.id).filter(Boolean));
    const current = this.state.technicks[active]?.id;
    const sorted = [...options].sort((a, b) => Number(b.met) - Number(a.met) || a.doc.name.localeCompare(b.doc.name));
    const tiles = sorted.map((option, index) => {
      const repeatable = option.doc.system.repeatable;
      const taken = chosenElsewhere.has(option.doc.id) && !repeatable;
      const locked = !option.met || taken;
      return `<button type="button" class="la-cm-tech${option.doc.id === current ? " is-selected" : ""}${locked ? " is-locked" : ""}" data-action="pick-technick" data-id="${option.doc.id}" data-tip="technick" style="--i:${Math.min(index, 40)}" ${locked ? 'aria-disabled="true"' : ""}>
        <img src="${esc(resolveItemIcon(option.doc.toObject()))}" alt="" loading="lazy" draggable="false">
        <span><b>${esc(option.doc.name)}</b><small>${esc(pt ? guideText(TECHNICK_GUIDE, option.doc.name) || stripSummary(option.doc.system.description) : stripSummary(option.doc.system.description))}</small>${option.requirement ? `<em class="${option.met ? "is-met" : "is-unmet"}"><i class="fas ${option.met ? "fa-check" : "fa-lock"}" aria-hidden="true"></i> ${esc(option.requirement)}</em>` : ""}</span>
      </button>`;
    }).join("");
    const startingList = starting.map(entry => `<span class="${entry.met ? "" : "is-unmet"}" data-tip="technick" data-id="${entry.doc.id}"><img src="${esc(resolveItemIcon(entry.doc.toObject()))}" alt="">${esc(entry.group ? `${entry.doc.name} (${weaponGroupLabel(entry.group)})` : entry.doc.name)}${entry.met ? "" : ` <i class="fas fa-exclamation-triangle" title="${esc(L("Requires", { req: entry.requirement }))}"></i>`}</span>`).join("");
    return `<div class="la-cm-technicks">
      <div class="la-cm-granted"><h4><i class="fas fa-gift" aria-hidden="true"></i> ${esc(L("GrantedTechnicks", { cls: this.cls?.name ?? "" }))}</h4><div class="la-cm-granted-list">${startingList}</div>${starting.some(entry => !entry.met) ? `<p class="la-cm-warning"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> ${esc(L("GrantedUnmet"))}</p>` : ""}</div>
      <div class="la-cm-tech-layout">
        <div class="la-cm-slots">${slotCards}</div>
        <div class="la-cm-tech-grid" data-keep-scroll="technicks">${tiles}</div>
      </div>
    </div>`;
  }

  _step_talent() {
    const pt = usePortuguese();
    const trees = this._talentTrees();
    if (!trees.length) return `<div class="la-cm-empty"><p>${esc(L("NoTalents"))}</p></div>`;
    const chosen = trees.flatMap(tree => tree.nodes).find(node => node.doc.id === this.state.talentId);
    const activeTree = trees.find(tree => tree.name === this.state.talentTree) ?? trees.find(tree => tree.nodes.some(node => node.doc.id === this.state.talentId)) ?? trees[0];
    const tabs = trees.map(tree => `<button type="button" class="la-cm-tab la-cm-tree-tab${tree === activeTree ? " is-active" : ""}" data-action="talent-tree" data-tree="${esc(tree.name)}"><b>${esc(tree.name)}</b><small>${tree.nodes.filter(node => node.met).length}/${tree.nodes.length} ${esc(L("Available"))}</small>${chosen && tree.nodes.includes(chosen) ? `<i class="fas fa-check-circle" aria-hidden="true"></i>` : ""}</button>`).join("");
    const nodes = [...activeTree.nodes].sort((a, b) => Number(b.met) - Number(a.met)).map((node, index) => {
      const guide = pt ? TALENT_GUIDE[node.doc.name] : "";
      const original = stripSummary(node.doc.system.description);
      const requirements = node.requirements.map(req => `<li class="${req.met ? "is-met" : "is-unmet"}"><i class="fas ${req.met ? "fa-check" : "fa-times"}" aria-hidden="true"></i>${esc(req.label)}</li>`).join("");
      return `<button type="button" class="la-cm-talent${node.doc.id === this.state.talentId ? " is-selected" : ""}${node.met ? "" : " is-locked"}" data-action="pick-talent" data-id="${node.doc.id}" data-tree="${esc(activeTree.name)}" style="--i:${index}" ${node.met ? "" : 'aria-disabled="true"'}>
        <img src="${esc(resolveItemIcon(node.doc.toObject()))}" alt="" loading="lazy" draggable="false">
        <span class="la-cm-talent-body"><b>${esc(node.doc.name)}</b>
          <span class="la-cm-talent-what"><i class="fas fa-bolt" aria-hidden="true"></i> ${esc(guide || original)}</span>
          ${guide && original ? `<small class="la-cm-talent-orig">${esc(original)}</small>` : ""}
          ${requirements ? `<ul class="la-cm-reqs">${requirements}</ul>` : `<ul class="la-cm-reqs"><li class="is-met"><i class="fas fa-check" aria-hidden="true"></i>${esc(L("NoRequirements"))}</li></ul>`}
        </span>
      </button>`;
    }).join("");
    return `<div class="la-cm-talents">
      <div class="la-cm-tabs la-cm-tree-tabs">${tabs}</div>
      <div class="la-cm-tree-banner"><b>${esc(activeTree.name)}</b><span>${esc(pt ? TREE_GUIDE[activeTree.name] ?? "" : "")}</span><em>${esc(TALENT_TREE_DESCRIPTIONS[activeTree.name] ?? "")}</em></div>
      <div class="la-cm-talent-grid" data-keep-scroll="talents">${nodes}</div>
      <p class="la-cm-small">${esc(L("TalentFootnote"))}</p>
    </div>`;
  }

  _step_details() {
    const race = this.race;
    return `<div class="la-cm-details">
      <div class="la-cm-fields la-cm-fields-2">
        <label class="la-cm-field"><span>${esc(game.i18n.localize("LA.Gender"))}</span><input type="text" data-field="gender" value="${esc(this.state.gender)}"></label>
        <label class="la-cm-field"><span>${esc(game.i18n.localize("LA.Alignment"))}</span><input type="text" data-field="alignment" value="${esc(this.state.alignment)}" placeholder="${esc(L("AlignmentPlaceholder"))}"></label>
      </div>
      <label class="la-cm-field"><span>${esc(game.i18n.localize("LA.Biography"))}</span><textarea data-field="biography" rows="9" placeholder="${esc(L("BiographyPlaceholder"))}">${esc(this.state.biography)}</textarea></label>
      <div class="la-cm-info-row">
        <div><i class="fas fa-language" aria-hidden="true"></i><b>${esc(L("Languages"))}</b><span>${esc(race?.system.languages || "—")}</span></div>
        <div><i class="fas fa-coins" aria-hidden="true"></i><b>${esc(L("Gold"))}</b><span>${esc(L("StartingGold", { gold: num(this.cls?.system.startingGold) }))}</span></div>
        <div><i class="fas fa-running" aria-hidden="true"></i><b>${esc(L("Movement"))}</b><span>${esc(L("Speed", { speed: race?.system.speed ?? "—" }))}</span></div>
      </div>
    </div>`;
  }

  _step_review() {
    const race = this.race;
    const cls = this.cls;
    const scores = this._finalScores();
    const talent = this.state.talentId ? this.data.talents.find(item => item.id === this.state.talentId) : null;
    const choice = this._raceGroups().map((group, index) => group.options?.[this.state.raceChoices[index]]).filter(Boolean).map(option => this._optionLabel(option)).join(", ");
    const starting = this._startingTechnicks().filter(entry => entry.met);
    const technicks = this._configuredTechnicks();
    const spellcasters = [...starting.map(entry => entry.doc.name), ...technicks.map(item => item.name)];
    const followUps = [];
    if (spellcasters.includes("Arcane Study")) followUps.push(L("FollowMagick", { count: Math.max(1, 1 + mod(scores.int)) }));
    if (spellcasters.includes("Bardic Study")) followUps.push(L("FollowPerformance", { count: Math.max(0, 1 + mod(scores.int)) }));
    const blocked = this._firstBlockedStep();
    const row = (step, label, value) => `<div class="la-cm-review-row"><span>${esc(label)}</span><b>${value}</b><button type="button" class="la-cm-link" data-action="goto" data-step="${STEPS.findIndex(entry => entry.id === step)}"><i class="fas fa-pen" aria-hidden="true"></i> ${esc(L("Edit"))}</button></div>`;
    return `<div class="la-cm-review">
      ${blocked < STEPS.length - 1 ? `<p class="la-cm-warning"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> ${esc(L("ReviewBlocked", { step: L(`Step.${STEPS[blocked].id}`), reason: this._blocker(STEPS[blocked].id) }))}</p>` : ""}
      <div class="la-cm-review-grid">
        ${row("concept", L("Name"), esc(this.state.name || "—"))}
        ${row("race", L("Step.race"), `${esc(race?.name ?? "—")}${choice ? ` <small>(${esc(choice)})</small>` : ""}`)}
        ${row("class", L("Step.class"), esc(cls?.name ?? "—"))}
        ${row("attributes", L("Step.attributes"), ATTRS.map(key => `${esc(ATTRIBUTE_GUIDE[key].short)} <b>${scores[key]}</b> <small>(${signed(mod(scores[key]))})</small>`).join(" · "))}
        ${row("skills", L("Step.skills"), esc([...this.state.skills].map(skillLabel).join(", ") || "—"))}
        ${row("technicks", L("Step.technicks"), esc([...starting.map(entry => entry.group ? `${entry.doc.name} (${weaponGroupLabel(entry.group)})` : entry.doc.name), ...technicks.map(item => item.system.selectedWeaponGroup ? `${item.name} (${weaponGroupLabel(item.system.selectedWeaponGroup)})` : item.system.selectedSkill ? `${item.name} (${skillLabel(item.system.selectedSkill)})` : item.name)].join(", ")))}
        ${row("talent", L("Step.talent"), talent ? `${esc(talent.name)} <small>(${esc(talent.system.tree)})</small>` : "—")}
      </div>
      ${followUps.length ? `<div class="la-cm-followups"><h4><i class="fas fa-hourglass-half" aria-hidden="true"></i> ${esc(L("FollowUps"))}</h4><ul>${followUps.map(line => `<li>${esc(line)}</li>`).join("")}</ul></div>` : ""}
      <p class="la-cm-small">${esc(L("ReviewFootnote"))}</p>
    </div>`;
  }

  /* ---------------------------------------------------------------------- */
  /*  Events                                                                 */
  /* ---------------------------------------------------------------------- */

  _bind() {
    const root = this._root;
    root.addEventListener("click", event => this._onClick(event));
    root.addEventListener("input", event => this._onInput(event));
    root.addEventListener("change", event => this._onChange(event));
    root.addEventListener("pointerover", event => this._onHover(event));
    root.addEventListener("pointerout", event => {
      const target = event.target.closest("[data-tip]");
      if (target && !target.contains(event.relatedTarget)) this._hideTip();
    });
    root.addEventListener("pointermove", event => { if (this._tip?.classList.contains("is-visible")) this._placeTip(event); });
  }

  _setStep(index) {
    const target = Math.max(0, Math.min(STEPS.length - 1, index));
    if (target > this.state.reached) return;
    this._hideTip();
    this.state.step = target;
    // Arriving at the skill step for the first time: pre-select the skills
    // that the class's starting Technicks need, so a Mage is not left without Arcane Study.
    if (STEPS[target].id === "skills" && !this.state.skillsTouched) {
      const required = Math.min(this._skillCount(), this._availableSkills().length);
      for (const key of this._requiredSkills().keys()) if (this.state.skills.size < required && this._availableSkills().includes(key)) this.state.skills.add(key);
    }
    playUISound("tab");
    this._paint({ keepScroll: false });
  }

  async _onClick(event) {
    const element = event.target.closest("[data-action]");
    if (!element || element.disabled || this._busy) return;
    const action = element.dataset.action;
    const state = this.state;
    if (element.getAttribute("aria-disabled") === "true") {
      playUISound("denied");
      element.classList.remove("la-pk-shake"); void element.offsetWidth; element.classList.add("la-pk-shake");
      return;
    }
    switch (action) {
      case "goto": return this._setStep(Number(element.dataset.step));
      case "back": return this._setStep(state.step - 1);
      case "next": {
        if (this._blocker(STEPS[state.step].id)) { playUISound("denied"); return; }
        state.reached = Math.max(state.reached, state.step + 1);
        playUISound("confirm");
        return this._setStep(state.step + 1);
      }
      case "cancel": return this.close();
      case "finish": return this._finish();
      case "portrait": return this._pickPortrait();
      case "pick-race": {
        if (state.raceId !== element.dataset.id) { state.raceId = element.dataset.id; state.raceChoices = {}; this._invalidateAfter("race"); }
        playUISound("select");
        break;
      }
      case "race-choice": state.raceChoices[Number(element.dataset.group)] = Number(element.dataset.option); playUISound("select"); break;
      case "pick-class": {
        if (state.classId !== element.dataset.id) { state.classId = element.dataset.id; this._invalidateAfter("class"); }
        playUISound("select");
        break;
      }
      case "method": {
        if (state.method !== element.dataset.method) { state.method = element.dataset.method; playUISound("tab"); }
        break;
      }
      case "pb-inc": case "pb-dec": {
        const key = element.dataset.attr;
        const next = state.pointBuy[key] + (action === "pb-inc" ? 1 : -1);
        if (next < POINT_BUY.start || next > 18) return;
        state.pointBuy[key] = next;
        playUISound(action === "pb-inc" ? "select" : "deselect");
        break;
      }
      case "roll": await this._rollAttributes(); break;
      case "suggest": this._suggestAttributes(); playUISound("confirm"); break;
      case "toggle-skill": {
        const key = element.dataset.key;
        const required = Math.min(this._skillCount(), this._availableSkills().length);
        state.skillsTouched = true;
        if (state.skills.has(key)) { state.skills.delete(key); playUISound("deselect"); }
        else if (state.skills.size < required) { state.skills.add(key); playUISound("select"); }
        else { playUISound("denied"); return; }
        break;
      }
      case "technick-slot": {
        if (event.target.closest(".la-cm-slot-sub")) return;
        state.activeSlot = Number(element.dataset.slot);
        playUISound("tab");
        break;
      }
      case "pick-technick": {
        const slot = Math.min(state.activeSlot, this._technickSlots().length - 1);
        const id = element.dataset.id;
        if (state.technicks[slot]?.id === id) { state.technicks[slot] = null; playUISound("deselect"); }
        else {
          state.technicks[slot] = { id, sub: null };
          const sub = this._subChoices(slot);
          if (sub?.options?.length === 1) state.technicks[slot].sub = sub.options[0].value;
          playUISound("select");
          // Move on to the next empty slot when this one needs nothing else.
          const nextEmpty = this._technickSlots().findIndex((_slot, index) => !state.technicks[index]?.id);
          if (!sub && nextEmpty >= 0) state.activeSlot = nextEmpty;
        }
        this._invalidateAfter("technicks");
        break;
      }
      case "technick-sub": {
        const slot = Number(element.dataset.slot);
        if (state.technicks[slot]) state.technicks[slot].sub = element.dataset.value;
        playUISound("select");
        const nextEmpty = this._technickSlots().findIndex((_slot, index) => !state.technicks[index]?.id);
        if (nextEmpty >= 0) state.activeSlot = nextEmpty;
        break;
      }
      case "talent-tree": state.talentTree = element.dataset.tree; playUISound("tab"); break;
      case "pick-talent": {
        state.talentId = state.talentId === element.dataset.id ? null : element.dataset.id;
        state.talentTree = element.dataset.tree;
        playUISound(state.talentId ? "select" : "deselect");
        break;
      }
      default: return;
    }
    this._paint();
  }

  /** Changing an early choice can invalidate later ones; drop only what no longer fits. */
  _invalidateAfter(stepId) {
    const state = this.state;
    if (stepId === "race" || stepId === "class") {
      const available = new Set(this._availableSkills());
      for (const key of [...state.skills]) if (!available.has(key)) state.skills.delete(key);
      const required = Math.min(this._skillCount(), available.size);
      while (state.skills.size > required) state.skills.delete([...state.skills].pop());
      state.technicks = state.technicks.slice(0, this._technickSlots().length);
      state.activeSlot = Math.min(state.activeSlot, this._technickSlots().length - 1);
    }
    if (stepId === "class") { state.talentId = null; state.talentTree = null; state.skillsTouched = false; }
    state.reached = Math.min(state.reached, Math.max(state.step, this._firstBlockedStep()));
  }

  _onInput(event) {
    const field = event.target.dataset.field;
    if (field) {
      this.state[field] = event.target.value;
      if (field === "name") {
        const hint = this._root.querySelector(".la-cm-foot-hint");
        const next = this._root.querySelector('[data-action="next"]');
        const blocked = Boolean(this._blocker(STEPS[this.state.step].id));
        if (next) { next.disabled = blocked; next.classList.toggle("is-ready", !blocked); }
        if (hint) {
          hint.classList.toggle("is-blocked", blocked);
          hint.innerHTML = blocked ? `<i class="fas fa-info-circle" aria-hidden="true"></i> ${esc(this._blocker("concept"))}` : `<i class="fas fa-check-circle" aria-hidden="true"></i> ${esc(L("StepReady"))}`;
        }
        const cardName = this._root.querySelector(".la-cm-card h4");
        if (cardName) cardName.textContent = this.state.name || L("Unnamed");
      }
      return;
    }
    const slot = event.target.dataset.slotSub;
    if (slot !== undefined && this.state.technicks[Number(slot)]) {
      this.state.technicks[Number(slot)].sub = event.target.value;
      clearTimeout(this._subTimer);
      this._subTimer = setTimeout(() => this._refreshFooter(), 150);
    }
  }

  _refreshFooter() {
    const blocker = this._blocker(STEPS[this.state.step].id);
    const hint = this._root.querySelector(".la-cm-foot-hint");
    const next = this._root.querySelector('[data-action="next"]');
    if (next) { next.disabled = Boolean(blocker); next.classList.toggle("is-ready", !blocker); }
    if (hint) {
      hint.classList.toggle("is-blocked", Boolean(blocker));
      hint.innerHTML = blocker ? `<i class="fas fa-info-circle" aria-hidden="true"></i> ${esc(blocker)}` : `<i class="fas fa-check-circle" aria-hidden="true"></i> ${esc(L("StepReady"))}`;
    }
  }

  _onChange(event) {
    const attr = event.target.dataset.assign;
    if (!attr) return;
    const assign = this.state.method === "array" ? this.state.arrayAssign : this.state.rollAssign;
    const value = event.target.value;
    assign[attr] = value === "" ? null : Number(value);
    playUISound("select");
    this._paint();
  }

  _suggestAttributes() {
    const guide = CLASS_GUIDE[this.cls?.name];
    if (!guide) return;
    const state = this.state;
    if (state.method === "pointbuy") {
      const preset = [16, 15, 12, 10, 10, 9];
      guide.priority.forEach((key, index) => { state.pointBuy[key] = preset[index]; });
      return;
    }
    const pool = this._pool();
    const order = pool.map((value, index) => ({ value, index })).sort((a, b) => b.value - a.value);
    const assign = {};
    guide.priority.forEach((key, index) => { assign[key] = order[index]?.index ?? null; });
    if (state.method === "array") state.arrayAssign = assign;
    else state.rollAssign = assign;
  }

  async _rollAttributes() {
    if (this.state.rolled) return;
    const values = [];
    const rolls = [];
    for (let index = 0; index < 3; index++) {
      const roll = await new Roll("2d6").evaluate();
      rolls.push(roll);
      values.push(6 + roll.total, 19 - roll.total);
    }
    this.state.rolled = values;
    this.state.rollAssign = {};
    playUISound("confirm");
    for (let index = 0; index < rolls.length; index++) {
      await rolls[index].toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: `${L("Title")} · ${game.i18n.localize("LA.AttributeGeneration")} — ${values[index * 2]} / ${values[index * 2 + 1]}`
      });
    }
  }

  async _pickPortrait() {
    const Picker = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    new Picker({
      type: "image",
      current: this.state.img || "",
      callback: path => { this.state.img = path; this._paint(); }
    }).browse();
  }

  _onHover(event) {
    const target = event.target.closest("[data-tip]");
    if (!target || target.contains(event.relatedTarget)) return;
    const kind = target.dataset.tip;
    const id = target.dataset.id;
    let html = "";
    if (kind === "race") { const race = this.data.races.find(item => item.id === id); if (race) html = this._raceTip(race); }
    else if (kind === "class") { const cls = this.data.classes.find(item => item.id === id); if (cls) html = this._classTip(cls); }
    else if (kind === "technick") {
      const doc = this.data.technicks.find(item => item.id === id);
      if (doc) html = `<div class="la-cm-tip-head"><img src="${esc(resolveItemIcon(doc.toObject()))}" alt=""><div><b>${esc(doc.name)}</b><small>Technick</small></div></div><p>${esc(usePortuguese() ? guideText(TECHNICK_GUIDE, doc.name) || doc.system.description : doc.system.description)}</p>${usePortuguese() ? `<p class="la-cm-tip-orig">${esc(doc.system.description)}</p>` : ""}`;
    }
    if (!html) return;
    playUISound("hover");
    if (!this._tip) {
      this._tip = document.createElement("div");
      this._tip.className = "la-cm-tip";
      document.body.append(this._tip);
    }
    this._tip.innerHTML = html;
    this._tip.classList.add("is-visible");
    this._placeTip(event);
  }

  _placeTip(event) {
    const tip = this._tip;
    if (!tip) return;
    const pad = 18;
    const { innerWidth, innerHeight } = window;
    const rect = tip.getBoundingClientRect();
    let left = event.clientX + pad;
    let top = event.clientY + pad;
    if (left + rect.width > innerWidth - 8) left = event.clientX - rect.width - pad;
    if (top + rect.height > innerHeight - 8) top = Math.max(8, innerHeight - rect.height - 8);
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${top}px`;
  }

  _hideTip() { this._tip?.classList.remove("is-visible"); }

  /* ---------------------------------------------------------------------- */
  /*  Build the sheet                                                        */
  /* ---------------------------------------------------------------------- */

  async _finish() {
    if (this._busy) return;
    const blocked = this._firstBlockedStep();
    if (blocked < STEPS.length - 1) { this._setStep(blocked); return; }
    if (!canUseMancer(this.actor)) { ui.notifications.warn(L("AlreadyBuilt")); return; }
    this._busy = true;
    this._hideTip();
    this._paint();
    const actor = this.actor;
    const sheet = actor.sheet;
    try {
      const base = this._baseScores();
      const prior = actor.system.details.raceAdjustments ?? {};
      const name = this.state.name.trim();
      const biography = [this.state.concept.trim(), this.state.biography.trim()].filter(Boolean).join("\n\n");
      const update = {
        name,
        "prototypeToken.name": name,
        "system.details.gender": this.state.gender,
        "system.details.alignment": this.state.alignment,
        "system.details.biography": biography
      };
      if (this.state.img) { update.img = this.state.img; update["prototypeToken.texture.src"] = this.state.img; }
      // Race adjustments are applied by the race drop on top of these scores,
      // so remove any adjustment from a race that was already on the sheet.
      for (const key of ATTRS) update[`system.attributes.${key}.score`] = num(base[key], 10) + num(prior[key]);
      await actor.update(update);

      const raceData = this.race.toObject();
      const raceChoices = this._choiceResult(this._raceGroups(), this.state.raceChoices);
      const race = await sheet._applyRaceDrop(raceData, { preset: raceChoices });
      if (!race) throw new Error("Race could not be applied");

      const classData = this.cls.toObject();
      const node = this._talentTrees().flatMap(tree => tree.nodes.map(entry => ({ ...entry, tree: tree.name }))).find(entry => entry.doc.id === this.state.talentId);
      const created = await sheet._applyClassDrop(classData, {
        preset: {
          choices: this._choiceResult(this._classGroups(), {}),
          trainedSkills: [...this.state.skills],
          talent: node ? { tree: node.tree, talent: node.doc.toObject() } : null,
          technicks: this._configuredTechnicks()
        }
      });
      if (!created) throw new Error("Class could not be applied");

      if (!num(actor.system.inventory?.gold)) await actor.update({ "system.inventory.gold": num(this.cls.system.startingGold) });
      await actor.setFlag(SYSTEM_ID, "mancer", { completed: true, completedAt: Date.now() });
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="la-mancer-chat">${this.state.img ? `<img src="${esc(this.state.img)}" alt="">` : ""}<div><b>${esc(L("ChatTitle", { name }))}</b><span>${esc(`${this.race.name} · ${this.cls.name} · ${L("Level1")}`)}</span></div></div>`
      });
      playUISound("levelUp");
      ui.notifications.info(L("Done", { name }));
      this._busy = false;
      await this.close();
      // Re-open the sheet so its header drops the Mancer button.
      if (actor.sheet.rendered) await actor.sheet.close();
      actor.sheet.render(true);
    } catch (error) {
      console.error("Last Arc | Character Mancer failed", error);
      ui.notifications.error(L("Failed"));
      this._busy = false;
      this._paint();
    }
  }
}
