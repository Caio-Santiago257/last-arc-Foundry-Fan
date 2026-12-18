// JRPG choice windows for the level-up flow: class cards, talent trees with
// connected nodes, and icon galleries for Technicks, Magicks, Performances,
// skills and attributes. Everything is DOM + SVG inside a themed Dialog, so it
// works on Foundry v12 and v13 without a WebGL context per window.

import { playUISound } from "./ui-sounds.mjs";

const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const t = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);
const FALLBACK_IMG = "icons/svg/book.svg";

function windowSize(preferredWidth, preferredHeight) {
  const width = Math.max(560, Math.min(preferredWidth, window.innerWidth - 40));
  const height = Math.max(420, Math.min(preferredHeight, window.innerHeight - 40));
  return { width, height };
}

/** Particle burst + expanding ring on the element that was just picked. */
function burst(element, color = "var(--pk-gold)") {
  if (!element) return;
  const host = document.createElement("span");
  host.className = "la-pk-burst";
  host.style.setProperty("--burst", color);
  const count = 14;
  for (let index = 0; index < count; index++) {
    const spark = document.createElement("i");
    const angle = (360 / count) * index + Math.random() * 18;
    spark.style.setProperty("--a", `${angle}deg`);
    spark.style.setProperty("--d", `${34 + Math.random() * 26}px`);
    spark.style.setProperty("--s", `${0.6 + Math.random() * 0.8}`);
    host.append(spark);
  }
  const ring = document.createElement("b");
  host.append(ring);
  element.append(host);
  setTimeout(() => host.remove(), 900);
}

function shake(element) {
  if (!element) return;
  element.classList.remove("la-pk-shake");
  void element.offsetWidth;
  element.classList.add("la-pk-shake");
  setTimeout(() => element.classList.remove("la-pk-shake"), 450);
}

function imageOrIcon(entry, className = "") {
  if (entry.icon) return `<i class="${esc(entry.icon)} ${className}" aria-hidden="true"></i>`;
  return `<img class="${className}" src="${esc(entry.img || FALLBACK_IMG)}" alt="" loading="lazy" draggable="false">`;
}

function headerMarkup({ kicker, title, hint, count }) {
  const counter = count > 1 ? `<div class="la-pk-counter"><span class="la-pk-count-now">0</span><small>/</small><span>${count}</span></div>` : "";
  return `<header class="la-pk-head">
    <div class="la-pk-head-text">${kicker ? `<span class="la-pk-kicker">${esc(kicker)}</span>` : ""}<h2>${esc(title)}</h2>${hint ? `<p>${esc(hint)}</p>` : ""}</div>
    ${counter}
  </header>`;
}

function detailMarkup(entry, stateLabel = "") {
  if (!entry) return `<div class="la-pk-detail-empty"><i class="fas fa-hand-pointer" aria-hidden="true"></i><p>${t("LA.PickerHoverHint")}</p></div>`;
  const requirements = (entry.requirements ?? []).map(req => `<li class="${req.met ? "is-met" : "is-unmet"}"><i class="fas ${req.met ? "fa-check" : "fa-times"}" aria-hidden="true"></i>${esc(req.label)}</li>`).join("");
  const meta = (entry.meta ?? []).filter(Boolean).map(value => `<span>${esc(value)}</span>`).join("");
  return `<div class="la-pk-detail-card" data-state="${esc(entry.state ?? "")}">
    <div class="la-pk-detail-art">${imageOrIcon(entry)}<span class="la-pk-detail-halo"></span></div>
    <div class="la-pk-detail-title"><h3>${esc(entry.name)}</h3>${entry.subtitle ? `<small>${esc(entry.subtitle)}</small>` : ""}${stateLabel ? `<span class="la-pk-state">${esc(stateLabel)}</span>` : ""}</div>
    ${meta ? `<div class="la-pk-meta">${meta}</div>` : ""}
    ${requirements ? `<h4>${t("LA.Requirements")}</h4><ul class="la-pk-reqs">${requirements}</ul>` : ""}
    ${entry.lockReason && !requirements ? `<p class="la-pk-lock-reason"><i class="fas fa-lock" aria-hidden="true"></i> ${esc(entry.lockReason)}</p>` : ""}
    ${entry.description ? `<div class="la-pk-desc">${esc(entry.description)}</div>` : ""}
  </div>`;
}

function openPicker({ title, content, width, height, confirmLabel, confirmIcon = "fas fa-check", onRender, getResult, viewOnly = false }) {
  return new Promise(resolve => {
    let settled = false;
    const finish = value => { if (!settled) { settled = true; resolve(value); } };
    const buttons = viewOnly
      ? { close: { icon: '<i class="fas fa-times"></i>', label: t("LA.Close"), callback: () => finish(null) } }
      : {
        choose: { icon: `<i class="${confirmIcon}"></i>`, label: confirmLabel ?? t("LA.ConfirmSelection"), callback: () => { playUISound("confirm"); finish(getResult()); } },
        cancel: { icon: '<i class="fas fa-times"></i>', label: t("LA.Cancel"), callback: () => finish(null) }
      };
    const size = windowSize(width, height);
    const dialog = new Dialog({
      title,
      content,
      buttons,
      close: () => finish(null),
      render: html => {
        const root = (html instanceof HTMLElement ? html : html?.[0])?.closest?.(".window-app, .application");
        root?.classList.add("la-picker-window");
        const body = root?.querySelector(".la-pk") ?? (html?.[0] ?? html)?.querySelector?.(".la-pk");
        const confirm = root?.querySelector('[data-button="choose"]');
        // Dialog listens for Enter on the document and submits its default
        // button; this window has none, so Enter confirms only when ready.
        root?.addEventListener("keydown", event => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.stopPropagation();
          if (confirm && !confirm.disabled) confirm.click();
        });
        playUISound("open");
        onRender?.({ root, body, setReady: ready => { if (confirm) { confirm.disabled = !ready; confirm.classList.toggle("is-ready", Boolean(ready)); } } });
      }
    }, { width: size.width, height: size.height, resizable: true, classes: ["dialog", "la-picker-window"] });
    dialog.render(true);
  });
}

/* ------------------------------------------------------------------------ */
/*  Gallery: icon tiles or large cards, single or multiple selection         */
/* ------------------------------------------------------------------------ */

/**
 * @param {object} options
 * @param {Array} options.entries [{id, name, img|icon, subtitle, description, meta[], group, locked, lockReason, requirements[], badge}]
 * @param {number} [options.count=1] how many to pick
 * @param {boolean} [options.repeat=false] the same entry may be picked more than once (attribute increases)
 * @param {"tiles"|"cards"} [options.layout="tiles"]
 * @param {Array} [options.groups] [{key, label}] shown as tabs
 * @returns {Promise<string[]|null>} ids in pick order
 */
export function chooseFromGallery({ title, kicker = "", hint = "", entries = [], count = 1, repeat = false, layout = "tiles", groups = null, confirmLabel, search = null, showLockedToggle = false, width, height }) {
  const required = Math.max(1, count);
  const byId = new Map(entries.map(entry => [String(entry.id), entry]));
  const useSearch = search ?? entries.length > 12;
  const tabs = groups?.length > 1 ? `<nav class="la-pk-tabs" role="tablist"><button type="button" class="is-active" data-group="">${t("LA.PickerAll")}</button>${groups.map(group => `<button type="button" data-group="${esc(group.key)}" style="${group.color ? `--tab:${esc(group.color)}` : ""}">${esc(group.label)}</button>`).join("")}</nav>` : "";
  const hasLocked = entries.some(entry => entry.locked);
  const tools = (useSearch || (showLockedToggle && hasLocked)) ? `<div class="la-pk-tools">${useSearch ? `<label class="la-pk-search"><i class="fas fa-search" aria-hidden="true"></i><input type="search" placeholder="${esc(t("LA.PickerSearch"))}"></label>` : ""}${showLockedToggle && hasLocked ? `<label class="la-pk-toggle"><input type="checkbox" class="la-pk-show-locked"><span>${t("LA.PickerShowLocked")}</span></label>` : ""}</div>` : "";
  const items = entries.map((entry, index) => {
    const state = entry.locked ? "locked" : "available";
    const badge = entry.badge ? `<span class="la-pk-badge">${esc(entry.badge)}</span>` : "";
    const sub = entry.subtitle ? `<span class="la-pk-tile-sub">${esc(entry.subtitle)}</span>` : "";
    const blurb = layout === "cards" && entry.blurb ? `<span class="la-pk-card-blurb">${esc(entry.blurb)}</span>` : "";
    const stats = layout === "cards" && entry.stats?.length ? `<span class="la-pk-card-stats">${entry.stats.map(stat => `<b>${esc(stat)}</b>`).join("")}</span>` : "";
    return `<button type="button" class="la-pk-item la-pk-${layout === "cards" ? "card" : "tile"} is-${state}${entry.locked && showLockedToggle ? " is-hidden-locked" : ""}" data-id="${esc(entry.id)}" data-group="${esc(entry.group ?? "")}" data-name="${esc(String(entry.name).toLowerCase())}" style="--i:${Math.min(index, 40)}${entry.accent ? `;--accent:${esc(entry.accent)}` : ""}" ${entry.locked ? 'aria-disabled="true"' : ""}>
      <span class="la-pk-frame">${imageOrIcon(entry, "la-pk-art")}<span class="la-pk-sheen"></span><span class="la-pk-lock"><i class="fas fa-lock" aria-hidden="true"></i></span></span>
      <span class="la-pk-pips"></span>
      ${badge}<span class="la-pk-tile-name">${esc(entry.name)}</span>${sub}${stats}${blurb}
    </button>`;
  }).join("");
  const content = `<div class="la-pk la-pk-gallery la-pk-layout-${layout}">
    ${headerMarkup({ kicker, title, hint, count: repeat || required > 1 ? required : 1 })}
    ${tabs || tools ? `<div class="la-pk-bar">${tabs}${tools}</div>` : ""}
    <div class="la-pk-body"><div class="la-pk-scroll"><div class="la-pk-grid">${items}</div></div><aside class="la-pk-detail">${detailMarkup(null)}</aside></div>
  </div>`;
  const picks = [];
  const size = layout === "cards" ? [1060, 720] : [980, 720];
  return openPicker({
    title,
    content,
    width: width ?? size[0],
    height: height ?? size[1],
    confirmLabel,
    getResult: () => picks.length === required ? [...picks] : null,
    onRender: ({ body, setReady }) => {
      if (!body) return;
      const detail = body.querySelector(".la-pk-detail");
      const counter = body.querySelector(".la-pk-count-now");
      let pinned = null;
      const showDetail = entry => { detail.innerHTML = detailMarkup(entry, entry?.locked ? t("LA.PickerLocked") : picks.includes(String(entry?.id)) ? t("LA.PickerSelected") : ""); };
      const refresh = () => {
        for (const element of body.querySelectorAll(".la-pk-item")) {
          const times = picks.filter(id => id === element.dataset.id).length;
          element.classList.toggle("is-selected", times > 0);
          const pips = element.querySelector(".la-pk-pips");
          pips.innerHTML = repeat && times ? Array.from({ length: times }, () => '<i class="fas fa-plus"></i>').join("") : "";
        }
        if (counter) counter.textContent = String(picks.length);
        body.classList.toggle("is-full", picks.length >= required);
        setReady(picks.length === required);
      };
      setReady(false);
      body.addEventListener("pointerover", event => {
        const element = event.target.closest(".la-pk-item");
        if (!element || element.contains(event.relatedTarget)) return;
        playUISound("hover");
        showDetail(byId.get(element.dataset.id));
      });
      body.querySelector(".la-pk-grid").addEventListener("pointerleave", () => showDetail(pinned));
      body.addEventListener("click", event => {
        const tab = event.target.closest(".la-pk-tabs button");
        if (tab) {
          playUISound("tab");
          body.querySelectorAll(".la-pk-tabs button").forEach(button => button.classList.toggle("is-active", button === tab));
          body.dataset.group = tab.dataset.group;
          applyFilters();
          return;
        }
        const element = event.target.closest(".la-pk-item");
        if (!element) return;
        const entry = byId.get(element.dataset.id);
        if (entry.locked) { playUISound("denied"); shake(element); showDetail(entry); return; }
        const id = element.dataset.id;
        const already = picks.includes(id);
        if (required === 1 && !repeat) {
          picks.length = 0;
          if (!already) picks.push(id);
        } else if (repeat) {
          if (picks.length < required) picks.push(id);
          else if (already) picks.splice(picks.lastIndexOf(id), 1);
          else { playUISound("denied"); shake(body.querySelector(".la-pk-counter")); return; }
        } else if (already) picks.splice(picks.indexOf(id), 1);
        else if (picks.length < required) picks.push(id);
        else { playUISound("denied"); shake(body.querySelector(".la-pk-counter")); return; }
        const nowSelected = picks.includes(id);
        playUISound(nowSelected ? "select" : "deselect");
        if (nowSelected) burst(element.querySelector(".la-pk-frame"));
        pinned = nowSelected ? entry : pinned;
        refresh();
        showDetail(entry);
      });
      body.addEventListener("contextmenu", event => {
        const element = event.target.closest(".la-pk-item");
        if (!element || !picks.includes(element.dataset.id)) return;
        event.preventDefault();
        picks.splice(picks.lastIndexOf(element.dataset.id), 1);
        playUISound("deselect");
        refresh();
      });
      body.addEventListener("dblclick", event => {
        const element = event.target.closest(".la-pk-item");
        if (!element || required !== 1 || repeat || !picks.includes(element.dataset.id)) return;
        body.closest(".window-app, .application")?.querySelector('[data-button="choose"]')?.click();
      });
      const searchInput = body.querySelector(".la-pk-search input");
      const lockedToggle = body.querySelector(".la-pk-show-locked");
      const applyFilters = () => {
        const query = String(searchInput?.value ?? "").trim().toLowerCase();
        const group = body.dataset.group ?? "";
        const showLocked = lockedToggle ? lockedToggle.checked : true;
        for (const element of body.querySelectorAll(".la-pk-item")) {
          const hidden = (query && !element.dataset.name.includes(query))
            || (group && element.dataset.group !== group)
            || (!showLocked && element.classList.contains("is-locked"));
          element.hidden = Boolean(hidden);
        }
      };
      searchInput?.addEventListener("input", applyFilters);
      lockedToggle?.addEventListener("change", () => { playUISound("tab"); applyFilters(); });
      applyFilters();
      refresh();
    }
  }).then(result => result ? result.map(id => byId.get(id)?.id ?? id) : null);
}

/* ------------------------------------------------------------------------ */
/*  Talent trees                                                            */
/* ------------------------------------------------------------------------ */

/** Rows by prerequisite depth, ordered so children sit under their parents. */
function layoutTree(nodes) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const depth = new Map();
  const visiting = new Set();
  const depthOf = node => {
    if (depth.has(node.id)) return depth.get(node.id);
    if (visiting.has(node.id)) return 0;
    visiting.add(node.id);
    const parents = (node.parents ?? []).map(id => byId.get(id)).filter(Boolean);
    const value = parents.length ? Math.max(...parents.map(depthOf)) + 1 : 0;
    visiting.delete(node.id);
    depth.set(node.id, value);
    return value;
  };
  nodes.forEach(depthOf);
  const rows = [];
  for (const node of nodes) (rows[depth.get(node.id)] ??= []).push(node);
  const position = new Map();
  rows.forEach((row, rowIndex) => {
    if (rowIndex === 0) {
      // Roots that lead somewhere go to the middle, lone roots to the edges.
      const children = node => nodes.filter(other => other.parents?.includes(node.id)).length;
      row.sort((a, b) => (children(b) - children(a)) || a.name.localeCompare(b.name));
      const ordered = [];
      row.forEach((node, index) => (index % 2 ? ordered.push(node) : ordered.unshift(node)));
      row.splice(0, row.length, ...ordered);
    } else {
      const center = node => {
        const values = (node.parents ?? []).map(id => position.get(id)).filter(value => value !== undefined);
        return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
      };
      row.sort((a, b) => (center(a) - center(b)) || a.name.localeCompare(b.name));
    }
    const offset = -(row.length - 1) / 2;
    row.forEach((node, index) => position.set(node.id, offset + index));
  });
  const width = Math.max(1, ...rows.map(row => row?.length ?? 0));
  // Half-column grid: every node spans two columns so odd rows centre nicely.
  const cells = nodes.map(node => {
    const row = depth.get(node.id);
    const column = Math.round((position.get(node.id) + (width - 1) / 2) * 2);
    return { node, row: row + 1, column: column + 1 };
  });
  // Rows sorted by barycentre can collide after rounding; nudge collisions apart.
  const taken = new Set();
  for (const cell of cells.sort((a, b) => a.row - b.row || a.column - b.column)) {
    while (taken.has(`${cell.row}:${cell.column}`) || taken.has(`${cell.row}:${cell.column + 1}`) || taken.has(`${cell.row}:${cell.column - 1}`)) cell.column += 1;
    taken.add(`${cell.row}:${cell.column}`);
  }
  const columns = Math.max(width * 2, ...cells.map(cell => cell.column + 1));
  return { cells, columns, rows: rows.length };
}

const STATE_LABEL = { owned: "LA.TreeStateOwned", available: "LA.TreeStateAvailable", locked: "LA.TreeStateLocked", selected: "LA.PickerSelected" };

/**
 * @param {object} options
 * @param {Array} options.trees [{name, description, nodes:[{id, name, img, description, requirements[], parents[], state}]}]
 * @param {"pick"|"view"} [options.mode="pick"]
 * @returns {Promise<{tree: string, id: string}|null>}
 */
export function chooseTalentFromTrees({ title, kicker = "", hint = "", className = "", classImg = "", classLevel = null, trees = [], mode = "pick" }) {
  const viewOnly = mode === "view";
  const nodeIndex = new Map();
  let panelsWidth = 0;
  const panels = trees.map((tree, treeIndex) => {
    const { cells, columns, rows } = layoutTree(tree.nodes);
    panelsWidth += Math.max(190, columns * 40 + 22) + 18;
    const owned = tree.nodes.filter(node => node.state === "owned").length;
    const open = tree.nodes.some(node => node.state === "available");
    const nodes = cells.map(({ node, row, column }, index) => {
      nodeIndex.set(node.id, { ...node, tree: tree.name, subtitle: `${tree.name}` });
      return `<button type="button" class="la-tree-node is-${node.state}" data-id="${esc(node.id)}" data-tree="${esc(tree.name)}" style="grid-row:${row};grid-column:${column} / span 2;--i:${treeIndex * 3 + index}" aria-label="${esc(node.name)}">
        <span class="la-tree-gem"><span class="la-tree-ring"></span>${imageOrIcon(node, "la-tree-art")}<span class="la-pk-sheen"></span><span class="la-tree-lock"><i class="fas fa-lock" aria-hidden="true"></i></span><span class="la-tree-check"><i class="fas fa-check" aria-hidden="true"></i></span></span>
        <span class="la-tree-label">${esc(node.name)}</span>
      </button>`;
    }).join("");
    return `<section class="la-tree-panel${owned ? " has-owned" : ""}${open ? " has-open" : ""}" data-tree="${esc(tree.name)}" style="--i:${treeIndex}">
      <header><span class="la-tree-panel-gem"></span><h3>${esc(tree.name)}</h3><span class="la-tree-progress">${owned}/${tree.nodes.length}</span></header>
      ${tree.description ? `<p class="la-tree-panel-desc">${esc(tree.description)}</p>` : ""}
      <div class="la-tree-grid" style="grid-template-columns:repeat(${columns}, 40px);grid-template-rows:repeat(${rows}, auto)"><svg class="la-tree-links" aria-hidden="true"></svg>${nodes}</div>
    </section>`;
  }).join("");
  const crest = `<div class="la-tree-crest"><span class="la-tree-crest-ring"></span>${classImg ? `<img src="${esc(classImg)}" alt="">` : '<i class="fas fa-star"></i>'}<strong>${esc(className)}</strong>${classLevel ? `<small>${t("LA.ClassLevelShort", { level: classLevel })}</small>` : ""}</div>`;
  const legend = `<div class="la-tree-legend"><span class="is-owned">${t("LA.TreeStateOwned")}</span><span class="is-available">${t("LA.TreeStateAvailable")}</span><span class="is-locked">${t("LA.TreeStateLocked")}</span></div>`;
  const content = `<div class="la-pk la-pk-trees${viewOnly ? " is-view" : ""}">
    ${headerMarkup({ kicker, title, hint, count: 1 })}
    <div class="la-pk-body"><div class="la-pk-scroll la-tree-canvas"><svg class="la-tree-trunk" aria-hidden="true"></svg>${crest}<div class="la-tree-panels">${panels}</div>${legend}</div><aside class="la-pk-detail">${detailMarkup(null)}</aside></div>
  </div>`;
  let selected = null;
  const width = Math.min(1640, Math.max(760, panelsWidth + 400));
  return openPicker({
    title,
    content,
    width,
    height: 820,
    viewOnly,
    confirmLabel: t("LA.LearnTalent"),
    confirmIcon: "fas fa-star",
    getResult: () => selected ? { tree: nodeIndex.get(selected).tree, id: selected } : null,
    onRender: ({ root, body, setReady }) => {
      if (!body) return;
      setReady(false);
      const detail = body.querySelector(".la-pk-detail");
      const canvas = body.querySelector(".la-tree-canvas");
      const showDetail = id => {
        const node = id ? nodeIndex.get(id) : null;
        const state = node ? (id === selected ? "selected" : node.state) : "";
        detail.innerHTML = detailMarkup(node ? { ...node, state } : null, node ? t(STATE_LABEL[state]) : "");
      };
      // Positions come from offsetLeft/Top (layout boxes), so the pop-in and
      // hover transforms never bend the links.
      const centerOf = (element, ancestor) => {
        let x = 0; let y = 0; let node = element;
        while (node && node !== ancestor) { x += node.offsetLeft; y += node.offsetTop; node = node.offsetParent; }
        return { x: x + element.offsetWidth / 2, top: y, bottom: y + element.offsetHeight };
      };
      const curve = (x1, y1, x2, y2) => { const mid = (y1 + y2) / 2; return `M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${y2}`; };
      const drawLinks = () => {
        for (const grid of body.querySelectorAll(".la-tree-grid")) {
          const svg = grid.querySelector(".la-tree-links");
          const width = grid.offsetWidth; const height = grid.offsetHeight;
          if (!width) continue;
          svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
          svg.setAttribute("width", width);
          svg.setAttribute("height", height);
          const paths = [];
          for (const element of grid.querySelectorAll(".la-tree-node")) {
            const node = nodeIndex.get(element.dataset.id);
            const child = centerOf(element.querySelector(".la-tree-gem"), grid);
            for (const parentId of node.parents ?? []) {
              const parentElement = grid.querySelector(`.la-tree-node[data-id="${CSS.escape(parentId)}"]`);
              if (!parentElement) continue;
              const parent = nodeIndex.get(parentId);
              const from = centerOf(parentElement, grid);
              const parentOn = parent.state === "owned" || parentId === selected;
              let state = "locked";
              if (parent.state === "owned" && node.state === "owned") state = "owned";
              else if (parentOn && element.dataset.id === selected) state = "chosen";
              else if (parentOn && node.state === "available") state = "open";
              const d = curve(from.x, from.bottom + 2, child.x, child.top - 5);
              paths.push(`<path class="la-link is-${state}" pathLength="1" d="${d}"></path>${state === "chosen" || state === "open" ? `<path class="la-link-flow is-${state}" d="${d}"></path>` : ""}`);
            }
          }
          svg.innerHTML = paths.join("");
        }
        // Trunk lines from the class crest down to each tree banner on the first row.
        const trunk = body.querySelector(".la-tree-trunk");
        const crestArt = body.querySelector(".la-tree-crest");
        if (trunk && crestArt) {
          trunk.setAttribute("width", canvas.scrollWidth);
          trunk.setAttribute("height", canvas.scrollHeight);
          const origin = centerOf(crestArt, canvas);
          const panels = [...body.querySelectorAll(".la-tree-panel")];
          const firstRow = Math.min(...panels.map(panel => panel.offsetTop));
          const lines = panels.filter(panel => panel.offsetTop === firstRow).map(panel => {
            const head = centerOf(panel.querySelector("header"), canvas);
            const state = panel.classList.contains("has-owned") ? "owned" : panel.classList.contains("has-open") ? "open" : "locked";
            return `<path class="la-link is-${state}" pathLength="1" d="${curve(origin.x, origin.bottom + 4, head.x, head.top)}"></path>`;
          });
          trunk.innerHTML = lines.join("");
        }
      };
      const select = id => {
        selected = id;
        for (const element of body.querySelectorAll(".la-tree-node")) element.classList.toggle("is-selected", element.dataset.id === id);
        setReady(Boolean(id));
        drawLinks();
      };
      body.addEventListener("pointerover", event => {
        const element = event.target.closest(".la-tree-node");
        if (!element || element.contains(event.relatedTarget)) return;
        playUISound("hover");
        showDetail(element.dataset.id);
        const panel = element.closest(".la-tree-panel");
        body.querySelectorAll(".la-tree-panel").forEach(other => other.classList.toggle("is-focus", other === panel));
      });
      body.querySelector(".la-tree-panels").addEventListener("pointerleave", () => {
        showDetail(selected);
        body.querySelectorAll(".la-tree-panel").forEach(panel => panel.classList.remove("is-focus"));
      });
      body.addEventListener("click", event => {
        const element = event.target.closest(".la-tree-node");
        if (!element) return;
        const node = nodeIndex.get(element.dataset.id);
        showDetail(node.id);
        if (viewOnly) { playUISound("tab"); return; }
        if (node.state !== "available") { playUISound("denied"); shake(element); return; }
        if (selected === node.id) { select(null); playUISound("deselect"); showDetail(node.id); return; }
        select(node.id);
        playUISound("select");
        burst(element.querySelector(".la-tree-gem"));
        showDetail(node.id);
      });
      body.addEventListener("dblclick", event => {
        const element = event.target.closest(".la-tree-node");
        if (!viewOnly && element && element.dataset.id === selected) root?.querySelector('[data-button="choose"]')?.click();
      });
      const observer = new ResizeObserver(() => requestAnimationFrame(drawLinks));
      observer.observe(canvas);
      observer.observe(body.querySelector(".la-tree-panels"));
      requestAnimationFrame(drawLinks);
      // After the first draw-in, later redraws (selection, resize) appear at once.
      setTimeout(() => body.classList.add("la-links-ready"), 1500);
    }
  });
}

/* ------------------------------------------------------------------------ */
/*  Level up banner                                                         */
/* ------------------------------------------------------------------------ */

export function showLevelUpBanner({ level, name = "", img = "" }) {
  document.querySelector(".la-levelup-banner")?.remove();
  const word = t("LA.LevelUpBanner");
  const letters = [...word].map((letter, index) => `<span style="--i:${index}">${letter === " " ? "&nbsp;" : esc(letter)}</span>`).join("");
  const banner = document.createElement("div");
  banner.className = "la-levelup-banner";
  banner.setAttribute("aria-live", "polite");
  banner.innerHTML = `<div class="la-levelup-rays"></div><div class="la-levelup-inner">
    ${img ? `<img src="${esc(img)}" alt="">` : ""}
    <div class="la-levelup-word">${letters}</div>
    <div class="la-levelup-sub">${esc(t("LA.LevelUpBannerSub", { name, level }))}</div>
    <div class="la-levelup-level"><small>LV</small><b>${esc(level)}</b></div>
  </div>`;
  for (let index = 0; index < 26; index++) {
    const star = document.createElement("i");
    star.className = "la-levelup-star";
    star.style.setProperty("--x", `${Math.random() * 100}%`);
    star.style.setProperty("--delay", `${Math.random() * 0.9}s`);
    star.style.setProperty("--size", `${4 + Math.random() * 7}px`);
    banner.append(star);
  }
  document.body.append(banner);
  playUISound("levelUp");
  setTimeout(() => banner.classList.add("is-leaving"), 2600);
  setTimeout(() => banner.remove(), 3300);
}
