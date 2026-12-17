// DiniPanel: Lovelace cards as tiles. A card is the key "crd:<id>" in a container (Home, an own page, the vacuum page),
// so it is sorted and removed like every other tile. Kept in the setting ownCards:
// { [id]: { config, style: "panel"|"orig", css, span: 1|2|3, link: { url_path, path } | null } }
import { h, icon } from "./util.js";
import { openSheet } from "./dialogs.js";
import { prepare } from "./vacuumpage.js";

export const CARD_PREFIX = "crd:";
export const isCardKey = (k) => typeof k === "string" && k.startsWith(CARD_PREFIX);
export const cardOf = (s, key) => (isCardKey(key) ? s?.ownCards?.[key.slice(CARD_PREFIX.length)] || null : null);

const CONTAINERS = new Set(["grid", "horizontal-stack", "vertical-stack"]);
/** The cards of a dashboard config one by one, each with its path in the config; stacks also give their children. */
export function findCards(config) {
  const out = [];
  const list = (cards, path) => (Array.isArray(cards) ? cards : []).forEach((c, i) => {
    if (!c || typeof c.type !== "string") return;
    out.push({ card: c, path: [...path, i] });
    if (CONTAINERS.has(c.type)) list(c.cards, [...path, i, "cards"]);
  });
  (config?.views || []).forEach((v, vi) => {
    list(v.cards, ["views", vi, "cards"]);
    (v.sections || []).forEach((s, si) => list(s.cards, ["views", vi, "sections", si, "cards"]));
  });
  return out;
}

/** The card a link points at, or null when it is gone or became another kind of card. */
export function resolveLink(config, path, type) {
  let node = config;
  for (const k of path || []) node = node?.[k];
  return node && node.type === type ? node : null;
}

function patch(ctx, key, change) {
  const id = key.slice(CARD_PREFIX.length);
  ctx.settings.update((x) => {
    const old = x.ownCards?.[id];
    if (old) x.ownCards = { ...x.ownCards, [id]: { ...old, ...change } };
  });
}

function create(ctx, container, data) {
  const id = Math.random().toString(36).slice(2, 10);
  ctx.settings.update((x) => { x.ownCards = { ...(x.ownCards || {}), [id]: { style: "panel", css: "", span: 1, link: null, ...data } }; });
  ctx.settings.add(container, CARD_PREFIX + id, []);
}

let editors = null;
/** Home Assistant loads its card picker and card editor with the stack card's editor; asking for that brings both. */
function loadEditors(hass) {
  return (editors ||= (async () => {
    await prepare(hass);
    const helpers = await window.loadCardHelpers();
    helpers.createCardElement({ type: "vertical-stack", cards: [] });
    await customElements.whenDefined("hui-vertical-stack-card");
    await customElements.get("hui-vertical-stack-card").getConfigElement();
  })());
}

const LL = { views: [], title: "" };

function editSheet(ctx, { config, onSave }) {
  const sheet = openSheet(ctx, { title: "Karte bearbeiten", cls: "tall hp-cardedit" });
  let current = structuredClone(config);
  const ed = document.createElement("hui-card-element-editor");
  ed.hass = ctx.hass;
  ed.lovelace = LL;
  ed.value = structuredClone(config);
  ed.addEventListener("config-changed", (e) => { e.stopPropagation(); if (e.detail.config) { current = e.detail.config; preview(); } });
  const box = h("div", { class: "hp-cardedit-preview" });
  async function preview() {
    try {
      const el = (await window.loadCardHelpers()).createCardElement(structuredClone(current));
      el.hass = ctx.hass;
      box.replaceChildren(el);
    } catch (e) { box.textContent = String(e.message || e); }
  }
  const yaml = h("button", { class: "hp-chip", onclick: () => ed.toggleMode?.() }, icon("mdi:code-braces"), "Editor / YAML");
  const save = h("button", { class: "hp-chip", onclick: () => { onSave(current); sheet.close(); } }, icon("mdi:check"), "Speichern");
  sheet.body.append(ed, h("div", { class: "hp-label" }, "Vorschau"), box, h("div", { class: "hp-cardedit-btns" }, yaml, save));
  preview();
}

async function newCard(ctx, container) {
  const sheet = openSheet(ctx, { title: "Neue Karte", cls: "tall hp-cardedit" });
  sheet.body.append(h("p", { class: "hp-muted" }, "Editor wird geladen …"));
  try { await loadEditors(ctx.hass); } catch (e) { sheet.body.replaceChildren(h("p", {}, `Der Editor lässt sich nicht laden: ${e.message || e}`)); return; }
  const picker = document.createElement("hui-card-picker");
  picker.hass = ctx.hass;
  picker.lovelace = LL;
  picker.addEventListener("config-changed", (e) => {
    e.stopPropagation();
    sheet.close();
    editSheet(ctx, { config: e.detail.config, onSave: (config) => create(ctx, container, { config }) });
  });
  sheet.body.replaceChildren(picker);
}

async function fromDashboards(ctx, container) {
  const sheet = openSheet(ctx, { title: "Aus meinen Dashboards", subtitle: "Kopieren oder verknüpfen", cls: "tall" });
  sheet.body.append(h("p", { class: "hp-muted" }, "Suche deine Karten …"));
  let boards = [];
  try { boards = await ctx.hass.callWS({ type: "lovelace/dashboards/list" }); } catch { /* only the default one */ }
  const box = h("div", { class: "hp-owncards-pick" });
  for (const url_path of [...new Set([null, ...boards.map((b) => b.url_path)])]) {
    let found = [];
    try { found = findCards(await ctx.hass.callWS({ type: "lovelace/config", url_path })); } catch { continue; }
    if (!found.length) continue;
    box.append(h("div", { class: "hp-label" }, boards.find((b) => b.url_path === url_path)?.title || "Übersicht"));
    for (const { card, path } of found) {
      const name = [card.type.replace("custom:", ""), card.title || card.name || card.entity].filter(Boolean).join(" · ");
      const add = (link) => { create(ctx, container, { config: structuredClone(card), link }); sheet.close(); };
      box.append(h("div", { class: "hp-owncards-row" }, h("span", {}, name),
        h("button", { class: "hp-chip", onclick: () => add(null) }, "Kopieren"),
        h("button", { class: "hp-chip", onclick: () => add({ url_path, path }) }, "Verknüpfen")));
    }
  }
  if (!box.children.length) box.append(h("p", { class: "hp-muted" }, "Keine Karten gefunden."));
  sheet.body.replaceChildren(box);
}

export function addCardSheet(ctx, container) {
  const sheet = openSheet(ctx, { title: "Karte hinzufügen" });
  const go = (fn) => () => { sheet.close(); fn(ctx, container); };
  sheet.body.append(h("div", { class: "hp-owncards-pick" },
    h("button", { class: "hp-chip", onclick: go(newCard) }, icon("mdi:plus-box-outline"), "Neue Karte"),
    h("button", { class: "hp-chip", onclick: go(fromDashboards) }, icon("mdi:view-dashboard-outline"), "Aus meinen Dashboards")));
}

export const addCardButton = (ctx, container) =>
  h("button", { class: "hp-chip hp-owncards-add", onclick: () => addCardSheet(ctx, container) }, icon("mdi:card-plus-outline"), "Karte hinzufügen");

function cssSheet(ctx, key, data) {
  const sheet = openSheet(ctx, { title: "Eigenes CSS", subtitle: "Gilt nur für diese Karte" });
  const area = h("textarea", { class: "hp-input hp-owncard-css", rows: "8", placeholder: "ha-card { background: red; }" });
  area.value = data.css || "";
  sheet.body.append(area, h("div", { class: "hp-cardedit-btns" }, h("button", { class: "hp-chip", onclick: () => { patch(ctx, key, { css: area.value }); sheet.close(); } }, icon("mdi:check"), "Speichern")));
}

const cache = new Map();
const boards = new Map();
async function configOf(hass, data) {
  if (!data.link) return data.config;
  const k = String(data.link.url_path);
  let hit = boards.get(k);
  if (!hit || Date.now() - hit.at > 5000) {
    hit = { at: Date.now(), p: hass.callWS({ type: "lovelace/config", url_path: data.link.url_path }).catch(() => null) };
    boards.set(k, hit);
  }
  return resolveLink(await hit.p, data.link.path, data.config.type) || data.config;
}

async function element(hass, key, data) {
  await prepare(hass);
  const config = await configOf(hass, data);
  const sig = JSON.stringify([config, data.css]);
  const hit = cache.get(key);
  if (hit?.sig === sig) return hit.el;
  const el = (await window.loadCardHelpers()).createCardElement(structuredClone(config));
  cache.set(key, { sig, el });
  return el;
}

function applyCss(el, css, tries = 20) {
  if (!css) return;
  const root = el.shadowRoot;
  if (!root) { if (tries) setTimeout(() => applyCss(el, css, tries - 1), 150); return; }
  if (root.querySelector("style[data-dinipanel]")) return;
  const st = document.createElement("style");
  st.dataset.dinipanel = "";
  st.textContent = css;
  root.append(st);
}

/** A card is as tall as it is: in a grid with fixed rows it takes as many rows as it needs. */
function fitRows(slot, body) {
  const ro = new ResizeObserver(() => {
    const grid = slot.parentElement;
    if (!grid) return;
    const cs = getComputedStyle(grid);
    const row = parseFloat(cs.gridAutoRows);
    const gap = parseFloat(cs.rowGap) || 0;
    const tall = body.offsetHeight + (slot.querySelector(".hp-owncard-edit")?.offsetHeight || 0);
    slot.style.gridRowEnd = row > 0 ? `span ${Math.max(1, Math.ceil((tall + gap) / (row + gap)))}` : "auto";
  });
  ro.observe(body);
}

export function cardTile(ctx, key, { container }) {
  const data = cardOf(ctx.settings.s, key);
  const body = h("div", { class: "hp-owncard-body" });
  const slot = h("div", { class: `hp-owncard span-${data.span || 1} ${data.style === "orig" ? "orig" : ""}`, dataset: { key } }, body);
  let el = null;
  element(ctx.hass, key, data).then((card) => {
    el = card;
    el.hass = ctx.hass;
    body.replaceChildren(el);
    applyCss(el, data.css);
  }, (e) => body.replaceChildren(h("div", { class: "hp-card hp-owncard-error" }, `Karte lässt sich nicht laden: ${e.message || e}`)));
  fitRows(slot, body);
  if (ctx.editing) {
    const b = (ic, label, fn) => {
      const x = h("button", { class: "hp-round", "aria-label": label, title: label }, icon(ic));
      x.addEventListener("pointerdown", (e) => e.stopPropagation());
      x.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
      return x;
    };
    slot.append(h("div", { class: "hp-owncard-edit" },
      b("mdi:pencil-outline", "Bearbeiten", async () => {
        await loadEditors(ctx.hass);
        // Saving makes a linked card a copy of its own.
        editSheet(ctx, { config: await configOf(ctx.hass, data), onSave: (config) => patch(ctx, key, { config, link: null }) });
      }),
      b("mdi:arrow-expand-horizontal", "Breite", () => patch(ctx, key, { span: ((data.span || 1) % 3) + 1 })),
      b(data.style === "orig" ? "mdi:palette-outline" : "mdi:palette", data.style === "orig" ? "Panel-Stil" : "Original", () => patch(ctx, key, { style: data.style === "orig" ? "panel" : "orig" })),
      b("mdi:code-tags", "Eigenes CSS", () => cssSheet(ctx, key, data)),
      b("mdi:minus", "Entfernen", () => ctx.hideItem(container, key))));
  }
  slot.update = (hass) => { if (el) el.hass = hass; };
  ctx.live.push(slot);
  return slot;
}
