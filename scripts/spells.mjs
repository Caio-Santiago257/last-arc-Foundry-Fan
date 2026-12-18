import { playSpellAnimation } from "./animations.mjs";
import { buildDamageApplication, postDamageRoll } from "./damage-chat.mjs";
import { resolveItemIcon } from "./item-icons.mjs";
import { actorImmuneToStatus, canonicalRuleStatus, createRuleStatus, statusRollFormula } from "./status-effects.mjs";

const SYSTEM_ID = "last-arc-analogue";

const STATUS_ICONS = {
  blinded: "icons/svg/blind.svg", silenced: "icons/svg/deaf.svg", petrified: "icons/svg/stone.svg",
  zombified: "icons/svg/skull.svg", diseased: "icons/svg/biohazard.svg", paralysed: "icons/svg/paralysis.svg",
  slowed: "icons/svg/clockwork.svg", prone: "icons/svg/falling.svg", flatFooted: "icons/svg/daze.svg",
  drenched: "icons/svg/waterfall.svg", sleeping: "icons/svg/sleep.svg", confused: "icons/svg/terror.svg",
  charmed: "icons/svg/aura.svg", feared: "icons/svg/terror.svg", restrained: "icons/svg/net.svg",
  invisible: "icons/svg/invisible.svg", incorporeal: "icons/svg/ghost.svg", hover: "icons/svg/wing.svg",
  encumbered: "icons/svg/anchor.svg", stunned: "icons/svg/daze.svg", poisoned: "icons/svg/poison.svg"
};

const escapeHTML = value => foundry.utils.escapeHTML(String(value ?? ""));
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const signed = value => `${value >= 0 ? "+" : ""}${value}`;

function spellDamageFormula(formula, caster, intensified = false, damageType = "", school = "") {
  const base = String(formula).replaceAll("@level", String(number(caster.system.details?.level)));
  const aeonDie = ({ sirius: "fire", altair: "electric", arcturus: "cold", pleiades: "piercing", alioth: "slashing", rasalas: "blunt" })[caster.system.aeon?.aeonId];
  const requiredSchool = ["sirius", "altair", "arcturus"].includes(caster.system.aeon?.aeonId) ? "red" : "green";
  const affinityBoosted = aeonDie && String(damageType).toLowerCase() === aeonDie && String(school).toLowerCase().includes(requiredSchool);
  const improved = affinityBoosted ? base.replace(/d6\b/gi, "d8") : base;
  if (!intensified) return improved;
  return improved.replace(/(\d*)d(\d+)/gi, (_match, count, faces) => `${Math.max(1, number(count, 1)) * 2}d${faces}`);
}

function spellStatusLabel(status) {
  const key = `LA.SpellStatus.${status}`;
  return game.i18n.has?.(key) ? game.i18n.localize(key) : String(status ?? "");
}

function damageTypeLabel(type) {
  const parts = String(type || "unaspected").split(/\s*,\s*|\s+or\s+/i).filter(Boolean);
  return parts.map(part => {
    const key = `LA.Damage${part.trim().toLowerCase().replace(/^./, c => c.toUpperCase())}`;
    return game.i18n.has?.(key) ? game.i18n.localize(key) : part;
  }).join(" / ");
}

function hasDamage(spell) {
  return [...(spell.system.automation?.tiers ?? [])].some(tier => tier.effects?.some(effect => effect.type === "damage"))
    || (spell.system.automation?.effects ?? []).some(effect => effect.type === "damage");
}

function hasScaledDuration(spell) {
  return [...(spell.system.automation?.tiers ?? [])].some(tier => tier.effects?.some(effect => number(effect.durationRounds) > 0))
    || (spell.system.automation?.effects ?? []).some(effect => number(effect.durationRounds) > 0);
}

function spellDescriptionCard(item, actor, mpCost, targetText, description, special) {
  const image = escapeHTML(resolveItemIcon(item));
  const content = `<div class="la-spell-chat-card" style="display:flex;gap:10px;align-items:flex-start"><img src="${image}" alt="" style="width:48px;height:48px;object-fit:contain;flex:0 0 48px;border:1px solid #b48b4f;border-radius:3px"><div><h3 style="margin:0 0 5px">${escapeHTML(item.name)} <small>(${mpCost} MP)</small></h3><p><b>${escapeHTML(item.system.school)}</b> · ${escapeHTML(item.system.action)}</p><p><b>${game.i18n.localize("LA.Targets")}:</b> ${escapeHTML(targetText)}</p><p>${description}</p>${special ? `<p><b>${game.i18n.localize("LA.Special")}:</b> ${special}</p>` : ""}</div></div>`;
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content });
}

function eligibleHighArcana(actor, spell) {
  const target = String(spell.system.target ?? "");
  const area = /all creatures|all enemies|cone|area|nearby creatures|radius/i.test(target);
  const singleCreature = spell.system.targetMode === "selected" && /one creature/i.test(target) && !area;
  return actor.items.filter(item => item.type === "feature"
    && item.flags?.["last-arc-analogue"]?.archmageHighArcana
    && item.system.category === "High Arcana")
    .filter(item => {
      switch (item.system.automation?.highArcana) {
        case "adamantSpell": return true;
        case "distantSpell": return /\d+\s+squares?/i.test(target);
        case "enlargedSpell": return area;
        case "intensifiedSpell": return hasDamage(spell);
        case "lingeringSpell": return hasScaledDuration(spell);
        case "multiSpell": return singleCreature;
        default: return false;
      }
    });
}

async function chooseHighArcana(actor, spell) {
  const options = eligibleHighArcana(actor, spell);
  if (!options.length) return "";
  const rows = options.map((item, index) => `<label class="la-high-arcana-option"><input type="radio" name="highArcana" value="${index}"><span><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.system.description ?? "")}</small></span></label>`).join("");
  return new Promise(resolve => new Dialog({
    title: game.i18n.localize("LA.UseHighArcana"),
    content: `<form class="la-high-arcana-form"><p>${game.i18n.localize("LA.UseHighArcanaHint")}</p><label class="la-high-arcana-option"><input type="radio" name="highArcana" value="none" checked><span><strong>${game.i18n.localize("LA.CastWithoutHighArcana")}</strong></span></label><fieldset>${rows}</fieldset></form>`,
    buttons: {
      cast: { label: game.i18n.localize("LA.Continue"), callback: html => {
        const value = html.find('input[name="highArcana"]:checked').val();
        resolve(value === "none" ? "" : options[Number(value)]?.system.automation?.highArcana ?? "");
      } },
      cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) }
    },
    default: "cast", close: () => resolve(null)
  }).render(true));
}

function targetActors(item, actor, { allowMultiple = false } = {}) {
  const selected = [...(game.user?.targets ?? [])].map(token => ({ actor: token.actor, token })).filter(target => target.actor);
  if (selected.length) {
    const singleTarget = /\bone (?:living )?creature\b/i.test(String(item.system.target ?? ""));
    return singleTarget && !allowMultiple ? selected.slice(0, 1) : selected;
  }
  if (["self", "self-or-selected"].includes(item.system.targetMode)) {
    const token = actor.getActiveTokens(false, false)[0] ?? null;
    return [{ actor, token }];
  }
  return [];
}

function addAdjacentSecondaryTargets(item, actor, targets) {
  if (!/adjacent creatures/i.test(String(item.system.specialRules ?? "")) || !canvas?.scene) return targets;
  const primaries = targets.filter(entry => entry.token && !entry.areaSecondary);
  if (!primaries.length) return targets;
  const known = new Set(targets.map(entry => entry.token?.document?.uuid ?? entry.token?.uuid).filter(Boolean));
  const secondary = [];
  for (const primary of primaries) {
    for (const token of canvas.tokens.placeables) {
      if (!token.actor) continue;
      const key = token.document.uuid;
      if (known.has(key) || token === primary.token) continue;
      if (canvas.grid.measureDistance(primary.token.center, token.center) > 1) continue;
      known.add(key);
      secondary.push({ actor: token.actor, token, areaSecondary: true });
    }
  }
  return [...targets, ...secondary];
}

export function spellAreaTemplateSpec(item) {
  const target = String(item.system.target ?? "");
  const special = String(item.system.specialRules ?? "");
  const combined = `${target} ${special}`;
  const cone = combined.match(/(\d+)[-\s]square\s+cone/i);
  const allTargets = target.match(/\ball\s+(enemies|creatures|allies)\s+within\s+(\d+)\s+squares?/i);
  const nearbyArea = /nearby creatures/i.test(target) && /radius/i.test(special);
  const explicitArea = /\barea effect\b/i.test(special);
  const selfAdjacent = /^adjacent creatures around you\b/i.test(target);
  const lightRadius = /light radius/i.test(combined);
  if (!cone && !allTargets && !nearbyArea && !explicitArea && !selfAdjacent && !lightRadius) return null;

  const minimumDC = number(item.system.automation?.minimumDC);
  let radiusProgression = [];
  const radiusClause = special.match(/(?:area\s+)?radius[^.]+/i)?.[0] ?? "";
  const growing = radiusClause.match(/grows\s+from\s+(\d+)\s+to\s+(\d+(?:\/\d+)+)\s+squares?\s+at\s+DC\s+(\d+(?:\/\d+)+)/i);
  if (growing) {
    const distances = [Number(growing[1]), ...growing[2].split("/").map(Number)];
    const dcs = [minimumDC, ...growing[3].split("/").map(Number)];
    if (distances.length === dcs.length) radiusProgression = distances.map((distance, index) => ({ distance, dc: dcs[index] }));
  }
  if (!radiusProgression.length) {
    const valuesSlash = radiusClause.match(/(\d+(?:\/\d+)+)\s+squares?/i)?.[1];
    const dcsSlash = radiusClause.match(/(?:at|for)\s+DC\s+(\d+(?:\/\d+)+)/i)?.[1];
    if (valuesSlash && dcsSlash) {
      const values = valuesSlash.split("/").map(Number);
      const dcs = dcsSlash.split("/").map(Number);
      if (values.length === dcs.length) radiusProgression = values.map((distance, index) => ({ distance, dc: dcs[index] }));
    }
  }
  if (!radiusProgression.length) {
    const pairs = [...special.matchAll(/(\d+)\s*(?:square(?:s)?)?\s+(?:at|for)\s+DC\s*(\d+)/gi)];
    if (pairs.length > 1 && /radius/i.test(special)) radiusProgression = pairs.map(match => ({ distance: Number(match[1]), dc: Number(match[2]) }));
  }
  let distance = cone ? Number(cone[1]) : allTargets ? Number(allTargets[2]) : radiusProgression.at(-1)?.distance ?? (/adjacent creatures/i.test(special) ? 1 : 1);
  const side = allTargets?.[1]?.toLowerCase() === "enemies" ? "enemies" : allTargets?.[1]?.toLowerCase() === "allies" ? "allies" : "all";
  // Area spells are placed from the cursor. Self-only effects (for example,
  // light radii and effects explicitly centered on adjacent creatures) remain
  // anchored to the caster. For "all enemies within X squares", X is the area
  // radius, not a separate maximum distance for the template's center.
  const freePlacement = !selfAdjacent && !lightRadius;
  const range = allTargets ? 0 : Number(target.match(/within\s+(\d+)\s+squares?/i)?.[1] ?? 0);
  return {
    type: cone ? "cone" : "circle", distance, radiusProgression, side, range, freePlacement,
    adjacentReflexHalf: /adjacent creatures take half(?: of)? (?:the )?primary damage.*(?:only )?if the check beats their Reflex Defence/i.test(special)
  };
}

async function placeSpellAreaTemplate(item, actor, spec) {
  // Foundry 14 replaced MeasuredTemplate placement with Scene Regions. Use the
  // public Region placement workflow there so the preview remains interactive
  // (mouse-wheel rotation + left-click confirmation) instead of relying on the
  // removed Templates layer internals.
  if (canvas?.regions?.placeRegion) {
    if (!canvas?.scene) {
      ui.notifications.error(game.i18n.localize("LA.SpellTemplateUnavailable"));
      return null;
    }

    const casterToken = actor.getActiveTokens(false, false)[0] ?? null;
    const anchorToken = !spec.freePlacement ? casterToken : null;
    if ((!spec.freePlacement || spec.range) && !casterToken) {
      ui.notifications.warn(game.i18n.localize("LA.SpellAreaCasterTokenRequired"));
      return null;
    }
    spec.primaryTargetId = "";
    const sheet = actor.sheet;
    const wasMinimized = Boolean(sheet?._minimized);
    const priorLayer = canvas.activeLayer;
    if (!wasMinimized && sheet?.minimize) await sheet.minimize();

    const shape = spec.type === "cone"
      ? { type: "cone", x: 0, y: 0, radius: spec.distance * canvas.dimensions.distancePixels, angle: 53, rotation: 0, gridBased: true }
      : { type: "circle", x: 0, y: 0, radius: spec.distance * canvas.dimensions.distancePixels, gridBased: true };
    const placementData = {
      name: `${item.name} — area preview`,
      shapes: [shape],
      color: game.user.color,
      restriction: { enabled: false },
      levels: canvas.level?.id ? [canvas.level.id] : [],
      displayMeasurements: true,
      highlightMode: "coverage",
      visibility: CONST.REGION_VISIBILITY.ALWAYS,
      ownership: { [game.user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER }
    };

    const placeHint = spec.type === "cone" ? "LA.SpellAreaConePlaceHint"
      : spec.freePlacement ? "LA.SpellAreaRegionPlaceHint" : "LA.SpellAreaTargetPlaceHint";
    ui.notifications.info(game.i18n.localize(placeHint));
    let region = null;
    try {
      region = await canvas.regions.placeRegion(placementData, {
        create: false,
        allowRotation: true,
        attachToToken: Boolean(anchorToken),
        preConfirm: ({ document }) => {
          if (!anchorToken) return true;
          const attached = document.attachment?.token;
          const attachedId = typeof attached === "string" ? attached.split(".").at(-1)
            : attached?.id ?? attached?._id ?? attached?.document?.id;
          const requiredToken = anchorToken;
          if (attachedId === requiredToken.id || attached?.uuid === requiredToken.uuid) return true;
          ui.notifications.warn(game.i18n.localize(spec.type === "cone" ? "LA.SpellAreaConeMustAttachToCaster" : "LA.SpellAreaTargetMustAttach"));
          return false;
        }
      });
    } catch (error) {
      console.error("Last Arc | Could not place spell area region", error);
      ui.notifications.error(game.i18n.localize("LA.SpellTemplateFailed"));
    } finally {
      if (priorLayer && canvas.activeLayer !== priorLayer) priorLayer.activate();
      if (!wasMinimized && sheet?.maximize && sheet._minimized) await sheet.maximize();
    }
    if (!region) return null;

    const shapeData = region.shapes?.[0];
    const origin = spec.freePlacement
      ? shapeData?.origin ?? shapeData?.center ?? region.center
      : casterToken?.center;
    if (spec.freePlacement && spec.range && casterToken && origin
      && canvas.grid.measureDistance(casterToken.center, origin) > spec.range + 0.01) {
      ui.notifications.warn(game.i18n.format("LA.SpellAreaOutOfRange", { range: spec.range }));
      return null;
    }
    const candidates = canvas.tokens.placeables.filter(token => token.actor).map(token => {
      const point = token.center ?? token.getCenterPoint?.();
      if (!point || !region.testPoint({ ...point, elevation: number(token.document.elevation) })) return null;
      return {
        actor: token.actor,
        token,
        distance: origin ? canvas.grid.measureDistance(origin, point) : 0
      };
    }).filter(Boolean);
    return { candidates };
  }

  const layer = canvas?.templates;
  const MeasuredTemplateDocument = CONFIG.MeasuredTemplate?.documentClass;
  const MeasuredTemplateObject = CONFIG.MeasuredTemplate?.objectClass;
  if (!canvas?.scene || !layer?.preview || !MeasuredTemplateDocument || !MeasuredTemplateObject) {
    ui.notifications.error(game.i18n.localize("LA.SpellTemplateUnavailable"));
    return null;
  }
  const priorLayer = canvas.activeLayer;
  const sheet = actor.sheet;
  const wasMinimized = Boolean(sheet?._minimized);
  spec.primaryTargetId = "";
  const originToken = actor.getActiveTokens(false, false)[0] ?? null;
  const center = originToken?.center ?? { x: canvas.scene.width / 2, y: canvas.scene.height / 2 };
  const id = foundry.utils.randomID();
  const createData = {
    t: spec.type, user: game.user.id, x: center.x, y: center.y, direction: 0,
    distance: spec.distance, angle: 53, fillColor: game.user.color,
    flags: { [SYSTEM_ID]: { spellAreaCastId: id, spellName: item.name } }
  };
  const moveTemplate = spec.freePlacement;
  ui.notifications.info(game.i18n.localize(spec.type === "cone"
    ? (moveTemplate ? "LA.SpellAreaConeFreePlaceHint" : "LA.SpellAreaConeTemplatePlaceHint")
    : moveTemplate ? "LA.SpellAreaRegionPlaceHint" : "LA.SpellAreaTargetPlaceHint"));
  if (!wasMinimized && sheet?.minimize) await sheet.minimize();

  let createdDocument;
  let preview;
  const document = new MeasuredTemplateDocument(createData, { parent: canvas.scene });
  try {
    preview = new MeasuredTemplateObject(document);
    await preview.draw();
    layer.activate();
    layer.preview.addChild(preview);

    createdDocument = await new Promise((resolve, reject) => {
      let finished = false;
      const removePreview = () => {
        if (finished) return false;
        finished = true;
        canvas.app.view.removeEventListener("pointermove", onMove, true);
        canvas.app.view.removeEventListener("pointerdown", onPointerDown, true);
        canvas.app.view.removeEventListener("contextmenu", onCancel, true);
        canvas.app.view.removeEventListener("wheel", onRotate, true);
        window.removeEventListener("keydown", onKeyDown, true);
        preview.parent?.removeChild(preview);
        preview.destroy({ children: true });
        return true;
      };
      const onMove = event => {
        if (!moveTemplate) return;
        const point = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
        const snapped = layer.getSnappedPoint?.(point) ?? point;
        document.updateSource({ x: snapped.x, y: snapped.y });
        preview.refresh();
      };
      const onRotate = event => {
        if (spec.type !== "cone") return;
        event.preventDefault();
        event.stopPropagation();
        const step = event.shiftKey ? 15 : 5;
        document.updateSource({ direction: (number(document.direction) + step * Math.sign(event.deltaY) + 360) % 360 });
        preview.refresh();
      };
      const onConfirm = async event => {
        try {
          if (moveTemplate) {
            const pointer = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
            const point = layer.getSnappedPoint?.(pointer) ?? pointer;
            document.updateSource({ x: point.x, y: point.y });
            if (spec.range && originToken
              && canvas.grid.measureDistance(originToken.center, { x: document.x, y: document.y }) > spec.range + 0.01) {
              ui.notifications.warn(game.i18n.format("LA.SpellAreaOutOfRange", { range: spec.range }));
              return;
            }
          }
          if (!removePreview()) return;
          const [placedDocument] = await canvas.scene.createEmbeddedDocuments("MeasuredTemplate", [document.toObject()]);
          resolve(placedDocument ?? null);
        } catch (error) {
          reject(error);
        }
      };
      const onPointerDown = event => {
        event.preventDefault();
        event.stopPropagation();
        if (event.button === 2) {
          if (removePreview()) resolve(null);
          return;
        }
        if (event.button === 0) void onConfirm(event);
      };
      const onCancel = event => {
        event.preventDefault();
        event.stopPropagation();
        if (removePreview()) resolve(null);
      };
      const onKeyDown = event => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        if (removePreview()) resolve(null);
      };
      canvas.app.view.addEventListener("pointermove", onMove, true);
      canvas.app.view.addEventListener("pointerdown", onPointerDown, true);
      canvas.app.view.addEventListener("contextmenu", onCancel, true);
      canvas.app.view.addEventListener("wheel", onRotate, { capture: true, passive: false });
      window.addEventListener("keydown", onKeyDown, true);
    });
  } catch (error) {
    console.error("Last Arc | Could not place spell area template", error);
    createdDocument = null;
  } finally {
    if (preview?.parent) {
      preview.parent.removeChild(preview);
      preview.destroy({ children: true });
    }
    if (priorLayer && canvas.activeLayer !== priorLayer) priorLayer.activate();
    if (!wasMinimized && sheet?.maximize && sheet._minimized) await sheet.maximize();
  }
  if (!createdDocument) return null;

  const placeable = layer.get(createdDocument.id) ?? createdDocument.object;
  if (!placeable) {
    await createdDocument.delete().catch(() => {});
    ui.notifications.error(game.i18n.localize("LA.SpellTemplateFailed"));
    return null;
  }
  if (Math.abs(number(createdDocument.distance) - spec.distance) > 0.01) await createdDocument.update({ distance: spec.distance });
  const shape = placeable.shape;
  const candidates = canvas.tokens.placeables.filter(token => token.actor).map(token => {
    const point = token.center ?? token.getCenterPoint?.();
    if (!point) return null;
    const local = { x: point.x - placeable.x, y: point.y - placeable.y };
    const contained = shape?.contains ? shape.contains(local.x, local.y) : false;
    return contained ? { actor: token.actor, token, distance: canvas.grid.measureDistance({ x: placeable.x, y: placeable.y }, point) } : null;
  }).filter(Boolean);
  const casterToken = actor.getActiveTokens(false, false)[0] ?? null;
  const pixelsPerUnit = number(canvas.dimensions?.distancePixels) || number(canvas.grid?.size) || 100;
  const area = {
    type: spec.type === "cone" ? "cone" : "circle",
    x: number(createdDocument.x), y: number(createdDocument.y),
    direction: (number(createdDocument.direction) * Math.PI) / 180,
    distance: number(createdDocument.distance || spec.distance) * pixelsPerUnit,
    angle: (number(createdDocument.angle) || 53) * Math.PI / 180
  };
  await createdDocument.delete().catch(error => console.warn("Last Arc | Could not remove temporary spell template", error));
  return { candidates, area };
}

function spellAreaTargets(candidates, spec, actor, spellcraftTotal = null) {
  const eligible = spec.radiusProgression.filter(entry => spellcraftTotal === null || spellcraftTotal >= entry.dc);
  const distance = spec.radiusProgression.length ? (eligible.at(-1) ?? spec.radiusProgression[0]).distance : spec.distance;
  const casterToken = actor.getActiveTokens(false, false)[0] ?? null;
  return candidates.filter(entry => {
    if (entry.distance > distance + 0.01) return false;
    if (spec.side === "enemies") return entry.token !== casterToken && (!casterToken || entry.token.document.disposition !== casterToken.document.disposition);
    if (spec.side === "allies") return !casterToken || entry.token.document.disposition === casterToken.document.disposition;
    return true;
  }).map(entry => ({ ...entry, areaSecondary: Boolean(spec.adjacentReflexHalf && spec.primaryTargetId && entry.token.id !== spec.primaryTargetId) }));
}

function effectsForTier(automation, total) {
  const tiers = [...(automation.tiers ?? [])].sort((a, b) => number(a.dc) - number(b.dc));
  const eligible = tiers.filter(tier => total >= number(tier.dc));
  if (tiers.length && !eligible.length) return { tier: null, effects: [] };
  const tier = eligible.at(-1) ?? null;
  return { tier, effects: tier?.effects ?? automation.effects ?? [] };
}

function defenceResult(target, caster, defence, spell, checkTotal) {
  if (!defence) return null;
  const targetLevel = number(target.system.details?.level);
  const casterLevel = number(caster.system.details?.level);
  const higherLevelBonus = spell.system.higherLevelDefenceBonus && targetLevel > casterLevel
    ? number(spell.system.higherLevelDefenceBonus) : 0;
  const margin = typeof defence === "object" ? number(defence.margin) : 0;
  const key = typeof defence === "object" ? defence.defence : defence;
  const aeonRangedSpellBonus = target.system.aeon?.aeonId === "rasalas" && key === "ref" ? 5 : 0;
  const ordinary = number(target.system.defences?.[key]?.total, 10) + number(target.system.combat?.performanceSpellDefenceBonuses?.[key]) + aeonRangedSpellBonus;
  const substitute = number(target.system.combat?.performanceDefenceSubstitutions?.[key]);
  const total = Math.max(ordinary, substitute) + higherLevelBonus;
  const threshold = total + margin;
  return { success: checkTotal > threshold, total: threshold, defence: key, margin, bonus: higherLevelBonus, checkTotal };
}

function targetIsWillingOrFriendly(target, caster, targetToken) {
  if (target === caster) return true;
  const casterToken = caster.getActiveTokens(false, false)[0] ?? null;
  if (!targetToken || !casterToken) return false;
  return targetToken.document.disposition === casterToken.document.disposition;
}

function spellDefenceSpecifications(effect, spell, target, caster, targetToken) {
  const specifications = effect.requiresDefences ?? (effect.defence ? [effect.defence] : []);
  if (specifications.length) return specifications;
  if (effect.type === "dispel") {
    return [{ defence: "will", margin: targetIsWillingOrFriendly(target, caster, targetToken) ? -5 : 0 }];
  }
  if (spell.name === "Mend" && targetToken) return ["ref"];
  if (spell.name === "Phase" && !targetIsWillingOrFriendly(target, caster, targetToken)) return ["will"];
  if (spell.name === "Teleport" && !targetIsWillingOrFriendly(target, caster, targetToken)) return ["fort"];
  return [];
}

function recordSpellDefence(results, loggedChecks, target, check) {
  if (!check) return;
  const key = typeof check === "object" ? check.defence : check;
  const signature = `${target.uuid ?? target.id}:${key}:${check.margin ?? 0}`;
  if (loggedChecks.has(signature)) return;
  loggedChecks.add(signature);
  results.push({ target, key, success: Boolean(check.success), total: check.total, checkTotal: check.checkTotal });
}

function durationData(effect) {
  const rounds = number(effect.durationRounds);
  return rounds > 0 ? { rounds } : {};
}

async function applyCondition(target, caster, spell, condition, rounds = 0, changes = [], { checkImmunity = true, spellChange = null, statusData = {} } = {}) {
  if (!target?.createEmbeddedDocuments) return;
  const status = String(condition ?? "effect");
  const ruleStatus = canonicalRuleStatus(status);
  const normalizedStatus = ruleStatus;
  const immunities = [target.system.combat?.immunities, target.system.combat?.equipmentImmunities]
    .flatMap(value => Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]+/))
    .map(value => canonicalRuleStatus(String(value).trim())).filter(Boolean);
  const statusImmune = checkImmunity && target.system.combat?.equipmentAllStatusImmunities && !["curse", "curses"].includes(normalizedStatus);
  const mindEffectImmune = checkImmunity && target.system.combat?.equipmentMindEffectImmunity
    && ["charm", "charmed", "confused", "fear", "muddle", "sleeping"].includes(normalizedStatus);
  const ruleImmune = checkImmunity && !["curse", "curses", "cursed"].includes(normalizedStatus) && actorImmuneToStatus(target, normalizedStatus);
  if (ruleImmune || statusImmune || mindEffectImmune || (checkImmunity && (immunities.includes("all") || immunities.includes(normalizedStatus) || (normalizedStatus === "cursed" && immunities.includes("curse"))))) return false;
  if (["blinded", "confused", "agony", "exhaustion", "misfortune", "withering", "dim", "doom", "diseased", "drenched", "oiled", "paralysed", "petrified", "poisoned", "silenced", "sleeping", "slowed", "toad", "zombified"].includes(ruleStatus)) {
    await createRuleStatus(target, ruleStatus, {
      origin: caster.uuid,
      sourceName: spell.name,
      changes,
      data: statusData,
      duration: durationData({ durationRounds: rounds }),
      flags: { spell: true, dispellable: /may be dispelled/i.test(spell.system.specialRules ?? ""), spellName: spell.name, ...(spellChange ? { spellChange } : {}) }
    });
    return true;
  }
  const existing = target.effects.find(effect => effect.getFlag("last-arc-analogue", "spellName") === spell.name && effect.getFlag("last-arc-analogue", "condition") === status);
  if (existing) await existing.delete();
  await target.createEmbeddedDocuments("ActiveEffect", [{
    name: `${spell.name}: ${status}`,
    img: STATUS_ICONS[status] ?? "icons/svg/aura.svg",
    origin: caster.uuid,
    disabled: false,
    duration: durationData({ durationRounds: rounds }),
    changes,
    statuses: [status],
    flags: { "last-arc-analogue": { spell: true, dispellable: /may be dispelled/i.test(spell.system.specialRules ?? ""), spellName: spell.name, condition: status, ...(spellChange ? { spellChange } : {}) } }
  }]);
  return true;
}

async function applySpellEffect(effect, target, caster, spell, checkTotal, results, damageBonus = 0, highArcana = "", targetToken = null, damageRider = null, { areaSecondary = false, damageRollCache = null, damageApplications = null, loggedDefenceChecks = new Set(), defenceResults = [] } = {}) {
  const cancelsSpell = { Inertia: "Haste", Gravity: "Levitation" }[spell.name];
  if (effect.type === "condition" && cancelsSpell) {
    const active = target.effects.filter(entry => entry.getFlag("last-arc-analogue", "spellName") === cancelsSpell);
    if (active.length) {
      await target.deleteEmbeddedDocuments("ActiveEffect", active.map(entry => entry.id));
      results.push({ target, note: `${cancelsSpell} ended` });
      return;
    }
  }
  if (effect.type === "condition" && spell.name === "Polymorph" && target.effects.some(entry => entry.getFlag("last-arc-analogue", "condition") === "toad")) {
    const active = target.effects.filter(entry => entry.getFlag("last-arc-analogue", "condition") === "toad");
    await target.deleteEmbeddedDocuments("ActiveEffect", active.map(entry => entry.id));
    results.push({ target, note: `toad effect ended` });
    return;
  }
  const defenceSpecifications = spellDefenceSpecifications(effect, spell, target, caster, targetToken);
  const checks = defenceSpecifications.map(defence => defenceResult(target, caster, defence, spell, checkTotal));
  for (const check of checks) recordSpellDefence(defenceResults, loggedDefenceChecks, target, check);
  const hasFailure = checks.some(check => !check.success);
  if (hasFailure && caster.items?.some(entry => entry.type === "talent" && entry.name === "Addle")) {
    const prior = target.effects.filter(active => active.getFlag("last-arc-analogue", "addleEffect")?.casterActorId === caster.id);
    if (prior.length) await target.deleteEmbeddedDocuments("ActiveEffect", prior.map(active => active.id));
    await target.createEmbeddedDocuments("ActiveEffect", [{
      name: `Addle (${caster.name})`, img: "icons/svg/daze.svg", origin: spell.uuid, disabled: false, duration: {}, changes: [],
      flags: { "last-arc-analogue": { addleEffect: { casterActorId: caster.id, description: "Target defences are treated as 5 lower against this caster's next spell." } } }
    }]);
  }
  if (effect.requiresDefences?.length && hasFailure) return;

  if (effect.type === "damage") {
    const adjacentRider = areaSecondary && spell.system.specialRules?.match(/adjacent creatures take half(?: of)? (?:the )?primary damage.*(?:only )?if the check beats their Reflex Defence/i);
    if (adjacentRider) {
      const reflexCheck = defenceResult(target, caster, "ref", spell, checkTotal);
      recordSpellDefence(defenceResults, loggedDefenceChecks, target, reflexCheck);
      if (!reflexCheck.success) return;
    }
    if (hasFailure && !effect.halfOnFailure) return;
    const baseFormula = spellDamageFormula(effect.formula, caster, highArcana === "intensifiedSpell", effect.damageType, spell.system.school);
    const formula = damageBonus ? `(${baseFormula}) + ${damageBonus}` : baseFormula;
    // Damage is no longer rolled here: the spell card offers a "Roll damage"
    // button. Each target keeps the fraction of the roll it will take.
    const areaSpell = Boolean(spell.system.automation?.areaEffect) || Boolean(spellAreaTemplateSpec(spell));
    const fomalhautAreaHit = target.system.aeon?.aeonId === "fomalhaut" && areaSpell;
    const adjacentDamageMultiplier = areaSecondary && /adjacent creatures/i.test(String(spell.system.specialRules ?? "")) ? 0.5 : 1;
    const areaRiderMultiplier = adjacentRider ? 0.5 : adjacentDamageMultiplier;
    const baseMultiplier = fomalhautAreaHit ? (hasFailure ? 0 : 0.5) : hasFailure && effect.halfOnFailure ? 0.5 : 1;
    const multiplier = baseMultiplier * areaRiderMultiplier;
    let application = damageApplications?.get(effect);
    if (damageApplications && !application) {
      application = { effect, formula, type: effect.damageType ?? "unaspected", bypassDR: Boolean(effect.bypassDR), onApply: damageRider?.(effect) ?? null, targets: [] };
      damageApplications.set(effect, application);
    }
    application?.targets.push({ token: targetToken, actor: target, multiplier });
    const share = multiplier === 1 ? "" : multiplier === 0 ? " ×0" : multiplier === 0.25 ? " ×¼" : " ×½";
    results.push({ target, note: `${game.i18n.localize("LA.Damage").toLowerCase()}${share}` });
  } else if (effect.type === "heal") {
    const formula = String(effect.formula).replaceAll("@level", String(number(caster.system.details.level)));
    const healingRoll = await (new Roll(formula, caster.getRollData())).evaluate();
    const hp = target.system.resources?.hp ?? { value: 0, max: 0 };
    const healing = Math.max(0, Math.floor(healingRoll.total));
    const healed = typeof target.applyHealing === "function" ? await target.applyHealing(healing) : Math.min(healing, Math.max(0, number(hp.max) - number(hp.value)));
    if (typeof target.applyHealing !== "function") await target.update({ "system.resources.hp.value": number(hp.value) + healed, "system.combat.persistentHpRecovery": false });
    results.push({ target, note: `+${healed} HP` });
  } else if (effect.type === "condition") {
    if (defenceSpecifications.length && hasFailure) return;
    const rounds = number(effect.durationRounds) * (highArcana === "lingeringSpell" ? 2 : 1);
    const applied = await applyCondition(target, caster, spell, effect.status, rounds, effect.changes ?? [], { statusData: effect.statusData ?? (effect.poisonAttackBonus !== undefined ? { poisonAttackBonus: effect.poisonAttackBonus } : {}) });
    results.push({ target, note: applied ? spellStatusLabel(effect.status) : `${game.i18n.localize("LA.SpellGmImmune")} ${spellStatusLabel(effect.status)}` });
  } else if (effect.type === "change") {
    const rounds = number(effect.durationRounds) * (highArcana === "lingeringSpell" ? 2 : 1);
    const isMeleeStrike = effect.key === "system.combat.meleeDamageBonus";
    if (isMeleeStrike) {
      const strikeNames = new Set(["Scorching Strike", "Gelid Strike", "Galvanic Strike"]);
      const prior = target.effects.filter(active => strikeNames.has(active.getFlag("last-arc-analogue", "spellName")));
      if (prior.length) await target.deleteEmbeddedDocuments("ActiveEffect", prior.map(active => active.id));
    }
    await applyCondition(target, caster, spell, effect.label ?? "bonus", rounds || (isMeleeStrike ? 1 : 0), [{ key: effect.key, mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: effect.value }], {
      checkImmunity: false,
      ...(isMeleeStrike ? { spellChange: { key: effect.key, value: number(effect.value), damageType: ({ "Scorching Strike": "fire", "Gelid Strike": "cold", "Galvanic Strike": "electric" })[spell.name], expiresAtNextTurnFor: caster.id } } : {})
    });
    results.push({ target, note: `${effect.label ?? "bonus"} ${effect.value >= 0 ? "+" : ""}${effect.value}` });
  } else if (effect.type === "dispel") {
    if (hasFailure) return;
    const removable = target.effects.filter(active => active.getFlag("last-arc-analogue", "dispellable"));
    if (removable.length) await target.deleteEmbeddedDocuments("ActiveEffect", removable.map(active => active.id));
    results.push({ target, note: `${removable.length ? `${removable.length} effect(s) dispelled` : "no dispellable effects"}` });
  } else if (effect.type === "removeConditions") {
    const statuses = new Set(effect.statuses ?? []);
    const removable = target.effects.filter(active => statuses.has(active.getFlag("last-arc-analogue", "condition")) || [...(active.statuses ?? [])].some(status => statuses.has(status)));
    if (removable.length) await target.deleteEmbeddedDocuments("ActiveEffect", removable.map(active => active.id));
    results.push({ target, note: `${removable.length ? `${removable.length} effect(s) removed` : "no matching spell effects"}` });
  }
}

async function showSpellCard(item, actor = null) {
  const system = item.system;
  const description = escapeHTML(system.description).replaceAll("\n", "<br>");
  const special = escapeHTML(system.specialRules).replaceAll("\n", "<br>");
  if (!actor || !system.automation) {
    return spellDescriptionCard(item, actor, number(system.mpCost), String(system.target ?? ""), description, special);
  }

  const selectedHighArcana = await chooseHighArcana(actor, item);
  if (selectedHighArcana === null) return null;
  const intensifiedSpell = selectedHighArcana === "intensifiedSpell";
  const mpCost = number(system.mpCost) * (selectedHighArcana ? 2 : 1);
  const targetText = selectedHighArcana === "distantSpell"
    ? String(system.target).replace(/(\d+)\s+(square|squares)\b/gi, (_match, distance, unit) => `${Number(distance) * 2} ${unit}`)
    : String(system.target ?? "");
  if (number(actor.system.resources.mp.value) < mpCost) {
    ui.notifications.warn(game.i18n.format("LA.NotEnoughMP", { cost: mpCost }));
    return null;
  }
  const canAmplify = actor.items?.some(entry => entry.type === "talent" && entry.name === "Amplification");
  const amplificationLimit = canAmplify ? Math.min(5, Math.floor(mpCost / 5)) : 0;
  let amplificationPenalty = 0;
  if (amplificationLimit > 0) {
    amplificationPenalty = await new Promise(resolve => new Dialog({
      title: game.i18n.localize("LA.Amplification"),
      content: `<form><p>${game.i18n.format("LA.AmplificationHint", { max: amplificationLimit })}</p><label>${game.i18n.localize("LA.AmplificationPenalty")}<input type="number" name="penalty" min="0" max="${amplificationLimit}" value="0"></label></form>`,
      buttons: {
        cast: { label: game.i18n.localize("LA.Continue"), callback: html => resolve(Math.max(0, Math.min(amplificationLimit, Math.floor(number(html.find('[name="penalty"]').val()))))) },
        cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) }
      },
      default: "cast", close: () => resolve(null)
    }).render(true));
    if (amplificationPenalty === null) return null;
  }
  const areaSpec = spellAreaTemplateSpec(item);
  let areaCandidates = [];
  let areaGeometry = null;
  let targets;
  if (areaSpec) {
    const placedArea = await placeSpellAreaTemplate(item, actor, areaSpec);
    if (!placedArea) return null;
    areaCandidates = placedArea.candidates;
    areaGeometry = placedArea.area ?? null;
    targets = spellAreaTargets(areaCandidates, areaSpec, actor);
  } else {
    targets = targetActors(item, actor, { allowMultiple: selectedHighArcana === "multiSpell" });
    targets = addAdjacentSecondaryTargets(item, actor, targets);
  }
  const multiSpellLimit = 1 + Math.max(1, number(actor.system.attributes?.mnd?.modifier));
  if (selectedHighArcana === "multiSpell" && targets.length > multiSpellLimit) {
    targets = targets.slice(0, multiSpellLimit);
    ui.notifications.info(game.i18n.format("LA.MultiSpellTargetLimit", { count: multiSpellLimit }));
  }

  let defensivePenalty = 0;
  let classCastingNote = "";
  let threatsCount = 0;
  const casterToken = actor.getActiveTokens(false, false)[0] ?? null;
  if (casterToken && canvas?.scene) {
    threatsCount = canvas.tokens.placeables.filter(token => token !== casterToken
      && token.document.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE
      && canvas.grid.measureDistance(casterToken.center, token.center) <= 1).length;
  }
  if (threatsCount) {
    const castDefensively = await Dialog.confirm({
      title: game.i18n.localize("LA.SpellcastingInMelee"),
      content: `<p>${game.i18n.localize("LA.SpellcastingThreatenedHint")}</p>`,
      yes: () => true,
      no: () => false,
      defaultYes: true
    });
    if (castDefensively) {
      defensivePenalty = -5 * threatsCount;
      const classes = actor.items.filter(entry => entry.type === "advanced-class" && number(entry.system.classLevel) > 0);
      const actionIsQuick = /primary|minor|free/i.test(String(system.action ?? ""));
      const surecast = actionIsQuick && classes.some(entry => entry.name === "Archmage" && entry.system.classFeatures?.some(feature => feature.name === "Surecast"));
      const armour = actor.items.find(entry => entry.type === "armor" && entry.system.equipped);
      const armourType = String(armour?.system.armorType ?? "").toLowerCase();
      const armourProficient = armour && actor.items.some(entry => entry.type === "technick" && entry.name.toLowerCase() === `armour proficiency (${armourType})`);
      const arcaneArmour = armourProficient && classes.some(entry => entry.name === "Battlemage" && entry.system.classFeatures?.some(feature => feature.name === "Arcane Armour"));
      if (surecast || arcaneArmour) {
        defensivePenalty = 0;
        classCastingNote = `<p>${game.i18n.localize(surecast ? "LA.SurecastApplied" : "LA.ArcaneArmourApplied")}</p>`;
      }
    }
  }

  await actor.update({ "system.resources.mp.value": number(actor.system.resources.mp.value) - mpCost });
  const bonus = number(actor.system.skills?.spellcraft?.total);
  const roll = await (new Roll(statusRollFormula(actor, `1d20 + (${bonus + defensivePenalty - amplificationPenalty})`), actor.getRollData())).evaluate();
  const checkTotal = roll.total;
  if (areaSpec) targets = spellAreaTargets(areaCandidates, areaSpec, actor, checkTotal);
  const { tier, effects } = effectsForTier(system.automation, roll.total);
  if (actor.system.aeon?.aeonId === "fomalhaut") {
    const nextResistance = effects.find(effect => effect.type === "damage" && ["cold", "dark", "electric", "fire", "holy"].includes(String(effect.damageType).toLowerCase()))?.damageType ?? "";
    await actor.update({ "system.aeon.dragonphaseResistance": nextResistance });
  }
  const minimumDC = number(system.automation.minimumDC);
  const castSucceeded = roll.total >= minimumDC;
  const results = [];
  const defenceResults = [];
  const loggedDefenceChecks = new Set();
  const defenceEffects = effects.length ? effects
    : system.automation.effects?.length ? system.automation.effects
      : system.automation.tiers?.[0]?.effects ?? [];
  for (const { actor: target, token } of targets) {
    const addle = target.effects.find(active => active.getFlag("last-arc-analogue", "addleEffect")?.casterActorId === actor.id);
    const effectiveCheck = checkTotal + (addle ? 5 : 0);
    const checkEffects = defenceEffects.length ? defenceEffects : item.name === "Teleport" ? [{ type: "spell" }] : [];
    for (const effect of checkEffects) {
      for (const defence of spellDefenceSpecifications(effect, item, target, actor, token)) {
        recordSpellDefence(defenceResults, loggedDefenceChecks, target, defenceResult(target, actor, defence, item, effectiveCheck));
      }
    }
  }
  const classesWithSoulEater = actor.items.filter(entry => entry.type === "advanced-class"
    && number(entry.system.classLevel) >= 2
    && (entry.system.classFeatures ?? []).some(feature => feature.name === "Soul Eater"));
  const classesWithArcaneAcumen = actor.items.filter(entry => entry.type === "advanced-class"
    && number(entry.system.classLevel) >= 2
    && (entry.system.classFeatures ?? []).some(feature => feature.name === "Arcane Acumen"));
  const castHasDamage = effects.some(effect => effect.type === "damage");
  const castHasElementalDamage = effects.some(effect => effect.type === "damage" && ["fire", "cold", "electric", "dark", "holy"].includes(String(effect.damageType ?? "").toLowerCase()));
  const getDamageRider = effect => {
    if (effect.type !== "damage") return null;
    const healPerDamage = castHasDamage ? classesWithSoulEater.reduce((sum, entry) => sum + Math.floor(number(entry.system.classLevel) / 2), 0) : 0;
    const mpPerDamage = castHasElementalDamage ? classesWithArcaneAcumen.reduce((sum, entry) => sum + Math.floor(number(entry.system.classLevel) / 2), 0) : 0;
    if (!healPerDamage && !mpPerDamage) return null;
    return {
      ...(healPerDamage ? { healActorUuid: actor.uuid, healPerDamage } : {}),
      ...(mpPerDamage ? { restoreMPActorUuid: actor.uuid, mpPerDamage } : {})
    };
  };
  const damageApplications = new Map();

  if (areaGeometry && areaSpec?.radiusProgression?.length && areaGeometry.type === "circle") {
    // Growing areas (Blizzard, Quake...) animate at the radius the check reached.
    const reached = areaSpec.radiusProgression.filter(entry => checkTotal >= entry.dc).at(-1) ?? areaSpec.radiusProgression[0];
    areaGeometry.distance = reached.distance * (number(canvas.dimensions?.distancePixels) || number(canvas.grid?.size) || 100);
  }
  if (castSucceeded && effects.length) {
    if (targets.length) {
      for (const { actor: target, token, areaSecondary = false } of targets) {
        const addle = target.effects.find(active => active.getFlag("last-arc-analogue", "addleEffect")?.casterActorId === actor.id);
        for (const effect of effects) await applySpellEffect(effect, target, actor, item, checkTotal + (addle ? 5 : 0), results, amplificationPenalty * 2, selectedHighArcana, token, getDamageRider, { areaSecondary, damageApplications, loggedDefenceChecks, defenceResults });
        if (addle && target.effects.has(addle.id)) await target.deleteEmbeddedDocuments("ActiveEffect", [addle.id]);
      }
    } else {
      // A spell can be cast before choosing a token. Damage is still rolled from
      // the Spellcraft tier; the GM then selects the token and applies it.
      for (const effect of effects.filter(entry => entry.type === "damage")) {
        const baseFormula = spellDamageFormula(effect.formula, actor, intensifiedSpell, effect.damageType, system.school);
        const formula = amplificationPenalty ? `(${baseFormula}) + ${amplificationPenalty * 2}` : baseFormula;
        damageApplications.set(effect, { effect, formula, type: effect.damageType ?? "unaspected", bypassDR: Boolean(effect.bypassDR), onApply: getDamageRider(effect), targets: [] });
      }
    }
  }

  // ── One chat card: description, Spellcraft result, tiers, roll-damage button ──
  const tiers = [...(system.automation.tiers ?? [])].sort((a, b) => number(a.dc) - number(b.dc));
  const topDC = Math.max(minimumDC, ...tiers.map(entry => number(entry.dc)));
  const reachedDC = tier ? number(tier.dc) : minimumDC;
  const margin = checkTotal - reachedDC;
  const span = Math.max(10, topDC - minimumDC + 6);
  const intensity = castSucceeded ? Math.max(0, Math.min(1, (checkTotal - minimumDC) / span)) : 0;
  const lerp = (from, to) => Math.round(from + (to - from) * intensity);
  const checkColor = castSucceeded ? `hsl(${lerp(105, 140)}, ${lerp(42, 85)}%, ${lerp(58, 24)}%)` : "#b3261e";
  const tierSummary = entry => {
    const parts = (entry.effects ?? []).map(effect => {
      if (effect.type === "damage") return `${spellDamageFormula(effect.formula, actor, intensifiedSpell, effect.damageType, system.school)} ${damageTypeLabel(effect.damageType)}`;
      if (effect.type === "heal") return `+${String(effect.formula).replaceAll("@level", String(number(actor.system.details?.level)))} HP`;
      if (effect.type === "condition") return spellStatusLabel(effect.status);
      if (effect.type === "change") return `${effect.label ?? ""} ${signed(number(effect.value))}`.trim();
      return "";
    }).filter(Boolean);
    return parts.join(" · ");
  };
  const ladder = tiers.length > 1 || (tiers.length === 1 && tierSummary(tiers[0])) ? `<ol class="la-spell-ladder">${tiers.map(entry => {
    const dc = number(entry.dc);
    const state = tier && dc === number(tier.dc) ? "is-reached" : checkTotal >= dc ? "is-passed" : "is-missed";
    const summary = tierSummary(entry);
    return `<li class="${state}"><b>${game.i18n.localize("LA.SpellDC")} ${dc}</b>${summary ? `<span>${escapeHTML(summary)}</span>` : ""}${state === "is-missed" ? `<em>${game.i18n.format("LA.SpellTierShort", { value: dc - checkTotal })}</em>` : ""}</li>`;
  }).join("")}</ol>` : "";
  const natural = roll.dice?.[0]?.total;
  const verdict = castSucceeded
    ? game.i18n.format("LA.SpellCheckPassed", { dc: reachedDC, margin })
    : game.i18n.format("LA.SpellCheckFailed", { dc: minimumDC, short: minimumDC - checkTotal });

  const targetCounts = new Map();
  for (const { actor: target, token } of targets) {
    const name = token?.document?.name ?? token?.name ?? target.name;
    targetCounts.set(name, (targetCounts.get(name) ?? 0) + 1);
  }
  const targetLabel = targetCounts.size ? [...targetCounts].map(([name, count]) => `${escapeHTML(name)}${count > 1 ? ` ×${count}` : ""}`).join(", ") : game.i18n.localize("LA.SpellNoTargetShort");
  const hasAutomatedEffects = Boolean(effects.length);
  // Per-target outcomes (defences beaten, damage share, conditions) are for
  // the GM only: players never see monster defences or numbers. The GM gets
  // one compact row per target, rendered from the flag below.
  const gmRows = [];
  const rowFor = target => {
    const key = target.uuid ?? target.id ?? target.name;
    let row = gmRows.find(entry => entry.key === key);
    if (!row) { row = { key, name: target.name, checks: [], notes: [] }; gmRows.push(row); }
    return row;
  };
  for (const entry of defenceResults) {
    const row = rowFor(entry.target);
    if (!row.checks.some(check => check.key === entry.key)) row.checks.push({ key: entry.key, success: entry.success, total: entry.total, checkTotal: entry.checkTotal });
  }
  for (const entry of results) {
    const row = rowFor(entry.target);
    if (entry.note && !row.notes.includes(entry.note)) row.notes.push(entry.note);
  }
  const gmSummary = gmRows.map(({ name, checks, notes }) => ({ name, checks, notes }));
  const effectsHtml = !castSucceeded ? ""
    : !hasAutomatedEffects ? `<p class="la-spell-note">${game.i18n.localize("LA.SpellManualAdjudication")}</p>` : "";
  const defenceHtml = "";
  const meleeHint = threatsCount && !defensivePenalty ? `<p>${game.i18n.format("LA.SpellMeleeCounterattackHint", { count: threatsCount })}</p>` : "";
  const totalPenalty = defensivePenalty - amplificationPenalty;
  const amplificationNote = amplificationPenalty ? `<p>${game.i18n.localize("LA.Amplification")}: ${signed(-amplificationPenalty)} ${game.i18n.localize("LA.Spellcraft")}; +${amplificationPenalty * 2} ${game.i18n.localize("LA.Damage")}</p>` : "";
  const penaltyNote = totalPenalty ? `<p>${game.i18n.localize("LA.Spellcraft")} ${signed(totalPenalty)}</p>` : "";
  const highArcanaNames = { adamantSpell: "Adamant Spell", distantSpell: "Distant Spell", enlargedSpell: "Enlarged Spell", intensifiedSpell: "Intensified Spell", lingeringSpell: "Lingering Spell", multiSpell: "Multi-Spell" };
  const highArcanaName = highArcanaNames[selectedHighArcana] ?? "";
  const highArcanaNote = selectedHighArcana ? `<p>${game.i18n.format("LA.HighArcanaUsed", { name: escapeHTML(highArcanaName) })}</p>` : "";
  const arcanaEffectNotes = {
    intensifiedSpell: game.i18n.localize("LA.IntensifiedSpellApplied"),
    enlargedSpell: game.i18n.localize("LA.EnlargedSpellApplied"),
    lingeringSpell: game.i18n.localize("LA.LingeringSpellApplied"),
    adamantSpell: game.i18n.localize("LA.AdamantSpellApplied"),
    multiSpell: game.i18n.format("LA.MultiSpellApplied", { count: multiSpellLimit })
  };
  const arcanaEffectNote = arcanaEffectNotes[selectedHighArcana] ? `<p>${arcanaEffectNotes[selectedHighArcana]}</p>` : "";
  const distantNote = selectedHighArcana === "distantSpell" ? `<p>${game.i18n.format("LA.DistantSpellApplied", { target: escapeHTML(targetText) })}</p>` : "";
  const notes = `${highArcanaNote}${arcanaEffectNote}${distantNote}${classCastingNote}${amplificationNote}${penaltyNote}${meleeHint}`;

  const plainDescription = String(system.description ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const shortDescription = plainDescription.length > 220 ? `${plainDescription.slice(0, 217).trim()}…` : plainDescription;
  const moreDetails = (plainDescription.length > 220 || special) ? `<details class="la-spell-details"><summary>${game.i18n.localize("LA.SpellMoreDetails")}</summary>${plainDescription.length > 220 ? `<p>${description}</p>` : ""}${special ? `<p><b>${game.i18n.localize("LA.Special")}:</b> ${special}</p>` : ""}</details>` : "";

  const pendingDamage = [...damageApplications.values()].map(application => ({
    formula: application.formula,
    type: application.type,
    bypassDR: application.bypassDR,
    onApply: application.onApply,
    targets: application.targets.map(({ token, actor: target, multiplier }) => ({
      tokenUuid: token?.document?.uuid ?? token?.uuid ?? "",
      actorUuid: target.uuid,
      multiplier
    }))
  })).filter(entry => !entry.targets.length || entry.targets.some(target => target.multiplier > 0) || !targets.length);
  const damageButtonLabel = pendingDamage.map(entry => `${entry.formula} ${damageTypeLabel(entry.type)}`).join(" + ");
  const damageSlot = castSucceeded && pendingDamage.length
    ? `<div class="la-spell-damage-slot"><button type="button" class="la-spell-roll-damage"><i class="fas fa-dice-d20" aria-hidden="true"></i><span>${game.i18n.localize("LA.SpellRollDamage")}</span><small>${escapeHTML(damageButtonLabel)}</small></button><p class="la-spell-damage-wait">${game.i18n.localize("LA.SpellDamageWaiting")}</p></div>`
    : "";

  const content = `<div class="la-spell-card ${castSucceeded ? "is-success" : "is-failure"}" style="--la-check:${checkColor};--la-glow:${intensity.toFixed(2)}">
<header class="la-spell-head"><img src="${escapeHTML(resolveItemIcon(item))}" alt=""><div><h3>${escapeHTML(item.name)}</h3><small>${escapeHTML(system.school)} · ${escapeHTML(system.action)} · ${mpCost} MP</small></div></header>
${shortDescription ? `<p class="la-spell-desc">${escapeHTML(shortDescription)}</p>` : ""}${moreDetails}
<p class="la-spell-targets"><b>${game.i18n.localize("LA.Targets")}:</b> ${targetLabel}</p>
<div class="la-spell-check"><div class="la-spell-check-total" title="${escapeHTML(roll.formula)}">${checkTotal}</div><div class="la-spell-check-text"><strong>${castSucceeded ? game.i18n.localize("LA.SpellCheckSuccess") : game.i18n.localize("LA.SpellCheckFailure")}</strong><span>${escapeHTML(verdict)}</span><small>${game.i18n.localize("LA.SpellcraftCheck")}: ${Number.isFinite(natural) ? `d20 (${natural})` : "d20"} ${signed(checkTotal - (Number.isFinite(natural) ? natural : 0))}</small></div></div>
${ladder}${notes}${defenceHtml}${effectsHtml}${damageSlot}
</div>`;

  const messageData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content,
    rolls: [roll],
    sound: CONFIG.sounds?.dice,
    flags: { [SYSTEM_ID]: { spellCard: { casterUuid: actor.uuid, spellName: item.name, damage: pendingDamage, rolled: false, gmSummary } } }
  };
  ChatMessage.applyRollMode?.(messageData, game.settings.get("core", "rollMode"));
  const message = await ChatMessage.create(messageData);
  playSpellAnimation(item, actor, { targets, area: areaGeometry, success: castSucceeded }).catch(error => console.warn("Last Arc | Spell animation failed", error));
  return message;
}

async function rollSpellCardDamage(message, button) {
  const card = message.getFlag(SYSTEM_ID, "spellCard");
  if (!card || card.rolled || !card.damage?.length) return;
  button?.prop("disabled", true);
  const caster = await fromUuid(card.casterUuid).catch(() => null);
  const rollData = caster ? { ...caster.getRollData(), level: caster.system.details?.level } : {};
  const speaker = message.speaker;
  const rolled = [];
  for (const entry of card.damage) {
    const roll = await (new Roll(entry.formula, rollData)).evaluate();
    if (game.dice3d?.showForRoll) await game.dice3d.showForRoll(roll, game.user, true).catch(() => {});
    rolled.push({ entry, roll });
  }
  const resolveTokens = async entry => {
    const tokens = [];
    for (const target of entry.targets ?? []) {
      const token = target.tokenUuid ? await fromUuid(target.tokenUuid).catch(() => null) : null;
      if (token) tokens.push(token.object ?? token);
    }
    return tokens;
  };
  const amountsFor = (entry, total) => (entry.targets ?? []).map(target => ({
    tokenUuid: target.tokenUuid, actorUuid: target.actorUuid, amount: Math.floor(total * number(target.multiplier, 1))
  }));
  const [first, ...rest] = rolled;
  const firstTokens = await resolveTokens(first.entry);
  const firstAmounts = amountsFor(first.entry, first.roll.total);
  const { payload } = buildDamageApplication(first.roll, {
    speaker, flavor: `${card.spellName} — ${game.i18n.localize("LA.Damage")}`,
    amount: first.roll.total, type: first.entry.type, bypassDR: first.entry.bypassDR,
    targetTokens: firstTokens, targetAmounts: firstAmounts, onApply: first.entry.onApply
  });
  const rollHtml = await first.roll.render();
  const reduced = firstAmounts.some(target => target.amount !== first.roll.total);
  const header = `<p class="la-spell-damage-head"><i class="fas fa-burst" aria-hidden="true"></i> ${game.i18n.localize("LA.Damage")}: <b>${first.roll.total}</b> ${escapeHTML(damageTypeLabel(first.entry.type))}${reduced ? ` <small>(${game.i18n.localize("LA.SpellDamageReducedHint")})</small>` : ""}</p>`;
  const doc = document.createElement("div");
  doc.innerHTML = message.content;
  const slot = doc.querySelector(".la-spell-damage-slot");
  if (slot) slot.innerHTML = `${header}${rollHtml}`;
  await message.update({
    content: doc.innerHTML,
    [`flags.${SYSTEM_ID}.spellCard.rolled`]: true,
    [`flags.${SYSTEM_ID}.damageApplication`]: payload
  });
  for (const { entry, roll } of rest) {
    await postDamageRoll(roll, {
      speaker, flavor: `${escapeHTML(card.spellName)} — ${escapeHTML(damageTypeLabel(entry.type))} (${escapeHTML(entry.formula)})`,
      amount: roll.total, type: entry.type, bypassDR: entry.bypassDR,
      targetTokens: await resolveTokens(entry), targetAmounts: amountsFor(entry, roll.total), onApply: entry.onApply
    });
  }
}

export function registerSpellChatControls() {
  Hooks.on("renderChatMessage", (message, html) => {
    const card = message.getFlag(SYSTEM_ID, "spellCard");
    if (!card) return;
    const root = html instanceof HTMLElement ? $(html) : html;
    if (game.user?.isGM && card.gmSummary?.length && !root.find(".la-spell-gm").length) {
      const labels = { fort: "LA.FortShort", ref: "LA.RefShort", will: "LA.WillShort" };
      const rows = card.gmSummary.map(row => {
        const checks = (row.checks ?? []).map(check => `<span class="la-gm-chip ${check.success ? "is-hit" : "is-held"}" title="${check.checkTotal} vs ${check.total}">${game.i18n.localize(labels[check.key] ?? "LA.Defence")} ${check.success ? "✓" : "✗"}</span>`).join("");
        const notes = (row.notes ?? []).map(note => escapeHTML(note)).join(" · ");
        return `<li><b>${escapeHTML(row.name)}</b>${checks}${notes ? `<span class="la-gm-notes">${notes}</span>` : ""}</li>`;
      }).join("");
      const block = $(`<details class="la-spell-gm" open><summary><i class="fas fa-eye-slash" aria-hidden="true"></i> ${game.i18n.localize("LA.SpellGmOnly")}</summary><ul>${rows}</ul></details>`);
      const anchor = root.find(".la-spell-damage-slot");
      if (anchor.length) anchor.before(block); else root.find(".la-spell-card").append(block);
    }
    const button = root.find(".la-spell-roll-damage");
    if (!button.length) return;
    if (card.rolled) { button.closest(".la-spell-damage-slot").remove(); return; }
    if (!message.isOwner) { button.remove(); return; }
    root.find(".la-spell-damage-wait").remove();
    button.on("click", event => {
      event.preventDefault();
      rollSpellCardDamage(message, button).catch(error => {
        console.error("Last Arc | Spell damage roll failed", error);
        ui.notifications.error(game.i18n.localize("LA.SpellDamageRollFailed"));
        button.prop("disabled", false);
      });
    });
  });
}

export async function rollSpell(item) {
  return showSpellCard(item, item.parent);
}
