import { actorHasStatus } from "./status-effects.mjs";
const SYSTEM_ID = "last-arc-analogue";

export const DAMAGE_TYPES = [
  { value: "blunt", label: "LA.DamageBlunt" },
  { value: "piercing", label: "LA.DamagePiercing" },
  { value: "slashing", label: "LA.DamageSlashing" },
  { value: "fire", label: "LA.DamageFire" },
  { value: "cold", label: "LA.DamageCold" },
  { value: "electric", label: "LA.DamageElectric" },
  { value: "dark", label: "LA.DamageDark" },
  { value: "holy", label: "LA.DamageHoly" },
  { value: "unaspected", label: "LA.DamageUnaspected" }
];

/**
 * Builds the chat flag that drives the "Apply damage" button. Shared by
 * standalone damage messages and by the spell card, which writes it onto the
 * same message once its damage is rolled.
 */
export function buildDamageApplication(roll, {
  speaker,
  flavor = "",
  amount = roll.total,
  type = "unaspected",
  bypassDR = false,
  resource = "hp",
  targetTokens = [],
  targetAmounts = [],
  onApply = null
} = {}) {
  const sourceToken = speaker?.token ? canvas?.tokens?.get(speaker.token) : null;
  const sourceActor = (speaker?.actor ? game.actors?.get(speaker.actor) : null) ?? sourceToken?.actor ?? null;
  const source = {
    actorUuid: sourceActor?.uuid ?? "",
    name: sourceActor?.name ?? speaker?.alias ?? game.user?.name ?? "",
    img: sourceActor?.img ?? game.user?.avatar ?? "icons/svg/mystery-man.svg"
  };
  const toadPenalty = sourceActor && actorHasStatus(sourceActor, "toad") ? 10 : 0;
  const targets = [...new Map(targetTokens.filter(Boolean).map(token => {
    const document = token.document ?? token;
    const actor = token.actor ?? document.actor ?? null;
    return [document.uuid ?? token.uuid ?? document.id, {
      tokenUuid: document.uuid ?? token.uuid ?? "",
      actorUuid: actor?.uuid ?? "",
      tokenId: document.id ?? token.id ?? "",
      actorId: actor?.id ?? "",
      actorName: actor?.name ?? document.name ?? "",
      actorImg: actor?.img ?? "icons/svg/mystery-man.svg",
      tokenName: document.name ?? "",
      sceneId: document.parent?.id ?? canvas?.scene?.id ?? "",
      aeonEntity: document.getFlag?.(SYSTEM_ID, "aeonEntity") ?? ""
    }];
  })).values()];
  return {
    flavor: toadPenalty ? `${flavor}<br><small>${game.i18n.localize("LA.StatusToadDamagePenalty")}</small>` : flavor,
    toadPenalty,
    payload: {
      amount: Math.max(0, Math.floor(Number(amount) || 0) - toadPenalty),
      type: String(type || "unaspected").toLowerCase(),
      bypassDR: Boolean(bypassDR),
      damageFormula: String(roll.formula ?? ""),
      flavor: String(flavor ?? "").replace(/<[^>]*>/g, " ").slice(0, 200),
      baseRollTotal: Math.max(0, Number(roll.total) || 0),
      resource: resource === "mp" ? "mp" : "hp",
      source,
      targets,
      targetAmounts: targetAmounts.map(entry => ({
        tokenUuid: String(entry.tokenUuid ?? ""),
        actorUuid: String(entry.actorUuid ?? ""),
        amount: Math.max(0, Math.floor(Number(entry.amount) || 0) - toadPenalty)
      })),
      onApply,
      applied: false
    }
  };
}

export async function postDamageRoll(roll, options = {}) {
  const { flavor, payload } = buildDamageApplication(roll, options);
  return roll.toMessage({
    speaker: options.speaker,
    flavor,
    flags: { [SYSTEM_ID]: { damageApplication: payload } }
  });
}

// One compact line per target, for the GM only: players never see HP.
function appliedLine(name, actor, applied, resource, gaugeNote) {
  const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
  if (resource === "mp") {
    const mp = actor.system.resources?.mp ?? {};
    return `<b>${esc(name)}</b> −${applied} MP <span class="la-gm-state">${Number(mp.value) || 0}/${Number(mp.max) || 0}</span>`;
  }
  const hp = actor.system.resources?.hp ?? {};
  const combat = actor.system.combat ?? {};
  const state = combat.dead ? game.i18n.localize("LA.Dead")
    : (Number(combat.breakGauge) || 0) >= 5 ? game.i18n.localize("LA.Unconscious") : "";
  return `<b>${esc(name)}</b> −${applied} HP <span class="la-gm-state">${Number(hp.value) || 0}/${Number(hp.max) || 0}${gaugeNote}</span>${state ? ` <strong class="la-gm-down">${esc(state)}</strong>` : ""}`;
}

async function postAppliedSummary(message, lines) {
  if (!lines.length) return;
  const whisper = ChatMessage.getWhisperRecipients("GM").map(user => user.id);
  await ChatMessage.create({
    speaker: message.speaker,
    whisper,
    content: `<div class="la-gm-applied"><p class="la-gm-applied-head"><i class="fas fa-eye-slash" aria-hidden="true"></i> ${game.i18n.localize("LA.ApplyDamage")}</p><ul>${lines.map(line => `<li>${line}</li>`).join("")}</ul></div>`
  });
}

function selectedTargets() {
  const controlled = [...(canvas?.tokens?.controlled ?? [])];
  const targets = [...(game.user?.targets ?? [])];
  return [...new Map([...controlled, ...targets].filter(token => token.actor).map(token => [token.document.uuid, token])).values()];
}

function amountForTarget(payload, target, fallback) {
  const token = target.token?.document ?? target.token;
  const tokenUuid = token?.uuid ?? "";
  const actorUuid = target.actor?.uuid ?? "";
  const entry = payload.targetAmounts?.find(amount =>
    (tokenUuid && amount.tokenUuid === tokenUuid) || (actorUuid && amount.actorUuid === actorUuid));
  return entry ? Math.max(0, Math.floor(Number(entry.amount) || 0)) : fallback;
}

async function resolveRecordedTargets(records) {
  const resolved = [];
  for (const record of records ?? []) {
    let token = canvas?.scene?.id === record.sceneId ? canvas.tokens.get(record.tokenId) : null;
    if (!token && record.tokenUuid) token = await fromUuid(record.tokenUuid).catch(() => null);
    const actor = token?.actor ?? (record.actorUuid ? await fromUuid(record.actorUuid).catch(() => null) : null);
    if (actor) resolved.push({ token, actor, key: record.tokenUuid || record.actorUuid || record.actorId, amount: record.amount });
  }
  return resolved;
}

async function chosenDamageType(type) {
  const choices = String(type || "unaspected").split(/\s*,\s*|\s+or\s+/i).map(value => value.trim().toLowerCase()).filter(value => DAMAGE_TYPES.some(entry => entry.value === value));
  if (choices.length < 2) return choices[0] ?? "unaspected";
  const options = choices.map(value => `<option value="${value}">${game.i18n.localize(DAMAGE_TYPES.find(entry => entry.value === value)?.label ?? "LA.DamageUnaspected")}</option>`).join("");
  return new Promise(resolve => new Dialog({
    title: game.i18n.localize("LA.ChooseDamageType"),
    content: `<form><label>${game.i18n.localize("LA.DamageType")}<select name="damageType">${options}</select></label></form>`,
    buttons: {
      apply: { label: game.i18n.localize("LA.Continue"), callback: html => resolve(html.find('[name="damageType"]').val()) },
      cancel: { label: game.i18n.localize("LA.Cancel"), callback: () => resolve(null) }
    },
    default: "apply", close: () => resolve(null)
  }).render(true));
}

function isActiveGM() {
  const activeGM = game.users?.activeGM ?? game.users?.find(user => user.isGM && user.active);
  return Boolean(game.user?.isGM && activeGM?.id === game.user.id);
}

async function applyToActor(actor, payload, amount, type, aeonEntity = "", sharedBonus = null) {
  if (payload.resource === "mp") {
    const mp = actor.system.resources?.mp ?? { value: 0, max: 0 };
    const loss = Math.min(Math.max(0, Number(mp.value) || 0), amount);
    await actor.update({ "system.resources.mp.value": Math.max(0, Number(mp.value) - loss) });
    return loss;
  }
  let finalAmount = amount;
  const matches = actorHasStatus(actor, "drenched") && ["cold", "electric"].includes(String(type).toLowerCase())
    || actorHasStatus(actor, "oiled") && String(type).toLowerCase() === "fire";
  if (matches && sharedBonus) finalAmount += Math.floor(sharedBonus.total * Math.max(0, Math.min(1, Number(amount) / Math.max(1, Number(payload.baseRollTotal) || Number(payload.amount) || 1))));
  const applied = await actor.applyDamage(finalAmount, { type, bypassDR: Boolean(payload.bypassDR), aeonEntity, quiet: true });
  Hooks.callAll("lastArcDamageApplied", { target: actor, payload, applied });
  return applied;
}

async function rollSharedStatusBonus(payload, type, targets) {
  const die = String(payload.damageFormula ?? "").match(/(?:^|\D)(\d*)d(\d+)/i)?.[2];
  if (!die) return null;
  const isVulnerable = target => actorHasStatus(target.actor, "drenched") && ["cold", "electric"].includes(String(type).toLowerCase())
    || actorHasStatus(target.actor, "oiled") && String(type).toLowerCase() === "fire";
  if (!targets.some(isVulnerable)) return null;
  const roll = await (new Roll(`2d${die}`)).evaluate();
  const status = String(type).toLowerCase() === "fire" ? "LA.StatusOilBonusDamage" : "LA.StatusDrenchBonusDamage";
  await roll.toMessage({ speaker: payload.source ? { alias: payload.source.name, img: payload.source.img } : undefined, flavor: game.i18n.localize(status) });
  return roll;
}

async function applyRiders(payload, totalApplied) {
  if (payload.onApply?.healActorUuid && payload.resource !== "mp") {
    const recipient = await fromUuid(payload.onApply.healActorUuid).catch(() => null);
    const healAmount = payload.onApply.healPerDamage !== undefined
      ? (totalApplied ? Math.max(0, Math.floor(Number(payload.onApply.healPerDamage) || 0)) : 0)
      : Math.floor(totalApplied * Math.max(0, Number(payload.onApply.healMultiplier) || 0));
    if (recipient?.applyHealing && healAmount) await recipient.applyHealing(healAmount);
  }
  if (payload.onApply?.restoreMPActorUuid && payload.resource === "mp" && totalApplied) {
    const recipient = await fromUuid(payload.onApply.restoreMPActorUuid).catch(() => null);
    if (recipient) {
      const mp = recipient.system.resources?.mp ?? { value: 0, max: 0 };
      const requested = payload.onApply.mpPerDamage !== undefined
        ? (totalApplied ? Math.max(0, Math.floor(Number(payload.onApply.mpPerDamage) || 0)) : 0)
        : Math.floor(totalApplied * Math.max(0, Number(payload.onApply.mpMultiplier) || 0));
      const gain = Math.min(requested, Math.max(0, Number(mp.max) - Number(mp.value)));
      if (gain) await recipient.update({ "system.resources.mp.value": Number(mp.value) + gain });
    }
  }
}

async function onChatApply(message, button) {
  let payload = message.getFlag(SYSTEM_ID, "damageApplication");
  if (!payload || payload.applied || payload.processing) return;
  let targets = payload.targets?.length ? await resolveRecordedTargets(payload.targets) : selectedTargets().map(token => ({ token, actor: token.actor, key: token.document.uuid }));
  if (!targets.length) {
    ui.notifications.warn(game.i18n.localize("LA.SelectDamageTarget"));
    return;
  }
  const type = payload.resource === "mp" ? "unaspected" : await chosenDamageType(payload.type);
  if (type === null) return;
  const amount = Math.max(0, Math.floor(Number(payload.amount) || 0));
  const sharedBonus = payload.resource === "mp" ? null : await rollSharedStatusBonus(payload, type, targets);
  const remoteTargets = targets.filter(target => !game.user.isGM && !target.actor.isOwner);
  if (remoteTargets.length || !message.isOwner) {
    const activeGM = game.users?.activeGM ?? game.users?.find(user => user.isGM && user.active);
    if (!activeGM) return ui.notifications.error(game.i18n.localize("LA.NoActiveGMForDamage"));
    button.prop("disabled", true);
    game.socket.emit(`system.${SYSTEM_ID}`, {
      action: "applyChatDamage",
      messageId: message.id,
      userId: game.user.id,
      amount,
      type,
      resource: payload.resource,
      targetRecords: targets.map(target => ({
        tokenUuid: target.token?.document?.uuid ?? "",
        actorUuid: target.actor.uuid,
        tokenId: target.token?.document?.id ?? "",
        sceneId: target.token?.document?.parent?.id ?? canvas?.scene?.id ?? "",
        amount: amountForTarget(payload, target, amount)
      })),
      targetUuids: targets.map(target => target.actor.uuid),
      aeonEntities: targets.map(target => target.token?.document?.getFlag?.(SYSTEM_ID, "aeonEntity") ?? "")
    });
    return;
  }
  button.prop("disabled", true);
  await message.setFlag(SYSTEM_ID, "damageApplication", { ...payload, processing: true });
  const results = [];
  let totalApplied = 0;
  for (const target of targets) {
    const gaugeBefore = Number(target.actor.system.combat?.breakGauge) || 0;
    const targetAmount = amountForTarget(payload, target, amount);
    const applied = await applyToActor(target.actor, payload, targetAmount, type, target.token?.document?.getFlag?.(SYSTEM_ID, "aeonEntity") ?? "", sharedBonus);
    totalApplied += applied;
    const gaugeAfter = Number(target.actor.system.combat?.breakGauge) || 0;
    const gaugeNote = payload.resource === "mp" || gaugeAfter === gaugeBefore ? "" : ` · Break ${gaugeBefore}→${gaugeAfter}`;
    results.push(appliedLine(target.token?.document?.name ?? target.actor.name, target.actor, applied, payload.resource, gaugeNote));
  }
  await applyRiders(payload, totalApplied);
  await message.setFlag(SYSTEM_ID, "damageApplication", { ...payload, processing: false, applied: true });
  await postAppliedSummary(message, results);
}

export function registerDamageChatControls() {
  Hooks.on("renderChatMessage", (message, html) => {
    const payload = message.getFlag(SYSTEM_ID, "damageApplication");
    if (!payload) return;
    const root = html instanceof HTMLElement ? $(html) : html;
    if (payload.applied || payload.processing) {
      const slot = root.find(".la-spell-damage-slot");
      if (payload.applied && slot.length && !slot.find(".la-damage-applied").length) slot.append(`<p class="la-damage-applied"><i class="fas fa-check" aria-hidden="true"></i> ${game.i18n.localize("LA.DamageApplied")}</p>`);
      return;
    }
    const content = root.find(".message-content");
    if (!content.length || content.find(".la-damage-chat-controls").length) return;
    // A spell card hosts the controls right under its damage roll and already
    // shows the caster, so it skips the author strip.
    const spellSlot = content.find(".la-spell-damage-slot");
    const source = payload.source ?? { name: message.speaker?.alias ?? "", img: message.speaker?.avatar ?? "icons/svg/mystery-man.svg" };
    const author = $(`<div class="la-chat-roll-author"><img alt=""><strong></strong></div>`);
    author.find("img").attr("src", source.img || "icons/svg/mystery-man.svg").attr("alt", source.name || "");
    author.find("strong").text(source.name || "");
    if (!spellSlot.length) content.prepend(author);

    const controls = $(`<section class="la-damage-chat-controls"><div class="la-chat-target-heading"></div><div class="la-chat-target-list"></div><button type="button" class="la-chat-apply-damage"><i class="fas fa-heartbeat" aria-hidden="true"></i><span></span></button></section>`);
    const targetList = controls.find(".la-chat-target-list");
    const targets = payload.targets ?? [];
    if (targets.length) {
      controls.find(".la-chat-target-heading").text(`${game.i18n.localize("LA.Targets") || "Targets"} · ${targets.length}`);
      for (const target of targets) {
        const chip = $(`<div class="la-chat-target-chip"><img alt=""><span></span></div>`);
        const name = target.tokenName && target.tokenName !== target.actorName
          ? `${target.tokenName} (${target.actorName})` : (target.actorName || target.tokenName || "");
        chip.find("img").attr("src", target.actorImg || "icons/svg/mystery-man.svg").attr("alt", name);
        chip.find("span").text(name);
        targetList.append(chip);
      }
    } else {
      controls.addClass("no-targets");
      controls.find(".la-chat-target-heading").text(game.i18n.localize("LA.NoTargetsSelected") || "No marked targets");
    }
    const button = controls.find(".la-chat-apply-damage");
    button.attr("title", `${game.i18n.localize("LA.ApplyDamage")} (${payload.amount}${payload.resource === "mp" ? " MP" : " HP"})`);
    button.find("span").text(`${game.i18n.localize("LA.ApplyDamage")} · ${payload.amount}${payload.resource === "mp" ? " MP" : " HP"}`);
    button.on("click", event => { event.preventDefault(); onChatApply(message, button).catch(async error => { console.error("Last Arc | Chat damage application failed", error); ui.notifications.error(game.i18n.localize("LA.ChatDamageApplyFailed")); const pending = message.getFlag(SYSTEM_ID, "damageApplication"); if (pending?.processing) await message.setFlag(SYSTEM_ID, "damageApplication", { ...pending, processing: false }); button.prop("disabled", false); }); });
    (spellSlot.length ? spellSlot : content).append(controls);
  });

  Hooks.once("ready", () => {
    game.socket.on(`system.${SYSTEM_ID}`, async data => {
      if (!isActiveGM() || data?.action !== "applyChatDamage") return;
      try {
        const message = game.messages.get(data.messageId);
        const payload = message?.getFlag(SYSTEM_ID, "damageApplication");
        if (!payload || payload.applied || payload.processing || message.user?.id !== data.userId) return;
        await message.setFlag(SYSTEM_ID, "damageApplication", { ...payload, processing: true });
        const results = [];
        let totalApplied = 0;
        const remoteTargets = data.targetRecords?.length
          ? await resolveRecordedTargets(data.targetRecords)
          : await Promise.all((data.targetUuids ?? []).map(async (uuid, index) => ({ actor: await fromUuid(uuid).catch(() => null), token: null, aeonEntity: data.aeonEntities?.[index] ?? "" })));
        const sharedBonus = payload.resource === "mp" ? null : await rollSharedStatusBonus(payload, data.type, remoteTargets);
        for (const target of remoteTargets) {
          const actor = target.actor;
          if (!actor) continue;
          const gaugeBefore = Number(actor.system.combat?.breakGauge) || 0;
          const targetTokenDocument = target.token?.document ?? target.token;
          const targetAmount = target.amount !== undefined
            ? Math.max(0, Math.floor(Number(target.amount) || 0))
            : amountForTarget(payload, target, Math.max(0, Math.floor(Number(data.amount ?? payload.amount) || 0)));
          const applied = await applyToActor(actor, payload, targetAmount, data.type, target.aeonEntity ?? targetTokenDocument?.getFlag?.(SYSTEM_ID, "aeonEntity") ?? "", sharedBonus);
          totalApplied += applied;
          const gaugeAfter = Number(actor.system.combat?.breakGauge) || 0;
          const gaugeNote = payload.resource === "mp" || gaugeAfter === gaugeBefore ? "" : ` · Break ${gaugeBefore}→${gaugeAfter}`;
          results.push(appliedLine(targetTokenDocument?.name ?? actor.name, actor, applied, payload.resource, gaugeNote));
        }
        await applyRiders(payload, totalApplied);
        await message.setFlag(SYSTEM_ID, "damageApplication", { ...payload, processing: false, applied: true });
        await postAppliedSummary(message, results);
      } catch (error) {
        console.error("Last Arc | GM could not apply chat damage", error);
        const message = game.messages.get(data.messageId);
        const pending = message?.getFlag(SYSTEM_ID, "damageApplication");
        if (pending?.processing) await message.setFlag(SYSTEM_ID, "damageApplication", { ...pending, processing: false });
      }
    });
  });
}
