// DiniPanel: Lovelace cards of your own on Home, the vacuum page and own pages, drawn in the panel's look.
// Kept in the setting cards: { [tab]: [cardConfig, ...] }.
import { h, icon } from "./util.js";
import { openSheet } from "./dialogs.js";
import { prepare } from "./vacuumpage.js";

export const takesCards = (tab) => tab === "home" || tab === "vacuum" || String(tab).startsWith("page:");
export const cardsOf = (s, tab) => (Array.isArray(s.cards?.[tab]) ? s.cards[tab] : []);

const CONTAINERS = new Set(["grid", "horizontal-stack", "vertical-stack"]);
/** The cards of a dashboard config one by one; stacks and grids also give the cards inside them. */
export function findCards(config) {
  const out = [];
  const list = (cards) => {
    for (const c of Array.isArray(cards) ? cards : []) {
      if (!c || typeof c.type !== "string") continue;
      out.push(c);
      if (CONTAINERS.has(c.type)) list(c.cards);
    }
  };
  for (const v of config?.views || []) {
    list(v.cards);
    for (const s of v.sections || []) list(s.cards);
  }
  return out;
}

/** A copy of the list with entry i moved by d places (d = 0 takes it out). */
export function changed(list, i, d) {
  const next = [...list];
  const [c] = next.splice(i, 1);
  if (d) next.splice(Math.max(0, Math.min(next.length, i + d)), 0, c);
  return next;
}

const nameOf = (c) => c.title || c.name || c.entity || c.entities?.[0]?.entity || (typeof c.entities?.[0] === "string" ? c.entities[0] : "") || "";

async function pick(ctx, tab) {
  const sheet = openSheet(ctx, { title: "Karte hinzufügen", subtitle: "Aus deinen Dashboards" });
  sheet.body.append(h("p", { class: "hp-muted" }, "Suche deine Karten …"));
  let boards = [];
  try { boards = await ctx.hass.callWS({ type: "lovelace/dashboards/list" }); } catch { /* only the default one */ }
  const box = h("div", { class: "hp-owncards-pick" });
  for (const url_path of [...new Set([null, ...boards.map((b) => b.url_path)])]) {
    let found = [];
    try { found = findCards(await ctx.hass.callWS({ type: "lovelace/config", url_path })); } catch { continue; }
    if (!found.length) continue;
    box.append(h("div", { class: "hp-label" }, boards.find((b) => b.url_path === url_path)?.title || "Übersicht"));
    for (const c of found) box.append(h("button", { class: "hp-chip", onclick: () => {
      ctx.settings.update((x) => { x.cards = { ...(x.cards || {}), [tab]: [...cardsOf(x, tab), structuredClone(c)] }; });
      sheet.close();
    } }, icon("mdi:plus"), [c.type.replace("custom:", ""), nameOf(c)].filter(Boolean).join(" · ")));
  }
  if (!box.children.length) box.append(h("p", { class: "hp-muted" }, "Keine Karten gefunden. Leg die Karte einmal in einem normalen Dashboard an, dann taucht sie hier auf."));
  sheet.body.replaceChildren(box);
}

const cache = new Map();
async function element(hass, config, key) {
  await prepare(hass);
  if (cache.has(key)) return cache.get(key);
  const helpers = await window.loadCardHelpers();
  const el = helpers.createCardElement(structuredClone(config));
  cache.set(key, el);
  return el;
}

export function ownCards(ctx, tab) {
  const list = cardsOf(ctx.settings.s, tab);
  if (!list.length && !ctx.editing) return null;
  const root = h("div", { class: "hp-owncards" });
  const set = (next) => ctx.settings.update((x) => { x.cards = { ...(x.cards || {}), [tab]: next }; });
  const els = [];
  list.forEach((config, i) => {
    const slot = h("div", { class: "hp-owncard" });
    element(ctx.hass, config, `${tab}|${i}|${JSON.stringify(config)}`).then((el) => {
      el.hass = ctx.hass;
      els.push(el);
      slot.prepend(el);
    }, (e) => slot.prepend(h("div", { class: "hp-card hp-owncard-error" }, `Karte lässt sich nicht laden: ${e.message || e}`)));
    if (ctx.editing) {
      const b = (ic, label, d) => h("button", { class: "hp-round", "aria-label": label, title: label, onclick: () => set(changed(list, i, d)) }, icon(ic));
      slot.append(h("div", { class: "hp-owncard-edit" }, b("mdi:arrow-up", "Nach vorne", -1), b("mdi:arrow-down", "Nach hinten", 1), b("mdi:delete-outline", "Entfernen", 0)));
    }
    root.append(slot);
  });
  if (ctx.editing) root.append(h("button", { class: "hp-chip hp-owncards-add", onclick: () => pick(ctx, tab) }, icon("mdi:plus"), "Karte hinzufügen"));
  root.update = (hass) => { for (const el of els) el.hass = hass; };
  ctx.live.push(root);
  return root;
}
