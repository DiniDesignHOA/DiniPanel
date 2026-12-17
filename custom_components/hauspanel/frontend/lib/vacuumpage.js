// DiniPanel: a built-in page for the robot vacuum, with a Lovelace card (e.g. the Xiaomi Vacuum Map Card) drawn right in it.
import { h, icon } from "./util.js";

export const vacuumIds = (hass) => Object.keys(hass?.states || {}).filter((id) => id.startsWith("vacuum.")).sort();

/** Every card in a dashboard config that is about a robot vacuum; containers (stacks, sections) are walked. */
export function findVacuumCards(config) {
  const out = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const type = typeof node.type === "string" ? node.type : "";
    if ((type.startsWith("custom:") && /vacuum/i.test(type)) || (type && String(node.entity || "").startsWith("vacuum."))) return void out.push(node);
    for (const k of ["views", "sections", "cards", "card"]) walk(node[k]);
  };
  walk(config);
  return out;
}

const WEAR = /filter|brush|bürste|mop|wisch|sensor.*(left|dirty)|detergent/i;

/** Battery and wear values (percent sensors) of the robot's device. */
export function vacuumStats(hass, vac) {
  const dev = hass.entities?.[vac]?.device_id;
  const out = { battery: hass.states[vac]?.attributes.battery_level ?? null, wear: [] };
  if (!dev) return out;
  for (const e of Object.values(hass.entities)) {
    if (e.device_id !== dev || e.hidden || !e.entity_id.startsWith("sensor.")) continue;
    const st = hass.states[e.entity_id];
    if (!st || st.attributes.unit_of_measurement !== "%" || isNaN(Number(st.state))) continue;
    if (st.attributes.device_class === "battery" || /battery/.test(e.entity_id)) { out.battery ??= Number(st.state); continue; }
    if (WEAR.test(e.entity_id)) out.wear.push({ id: e.entity_id, name: e.name || e.original_name || st.attributes.friendly_name || e.entity_id, value: Number(st.state) });
  }
  out.wear.sort((a, b) => a.value - b.value);
  out.wear = out.wear.slice(0, 8);
  return out;
}

const STATES = { docked: "In der Station", cleaning: "Putzt gerade", paused: "Pausiert", returning: "Fährt zur Station", idle: "Bereit", error: "Fehler", unavailable: "Nicht erreichbar" };

let ready = null;
/** A custom panel has neither the card helpers nor the dashboard resources; load both once. */
function prepare(hass) {
  return (ready ||= (async () => {
    if (!window.loadCardHelpers) {
      try {
        await customElements.whenDefined("partial-panel-resolver");
        const r = document.createElement("partial-panel-resolver");
        r.hass = { panels: [{ url_path: "tmp", component_name: "lovelace" }] };
        r._updateRoutes();
        await r.routerOptions.routes.tmp.load();
      } catch (e) { console.warn("DiniPanel: card helpers", e); }
    }
    let res = [];
    try { res = await hass.callWS({ type: "lovelace/resources" }); } catch { /* YAML mode without resources */ }
    await Promise.all(res.filter((x) => x.type === "module").map((x) => import(x.url).catch((e) => console.warn("DiniPanel: resource", x.url, e))));
  })());
}

async function collectCards(hass) {
  let boards = [];
  try { boards = await hass.callWS({ type: "lovelace/dashboards/list" }); } catch { /* only the default one */ }
  const paths = [...new Set([null, ...boards.map((b) => b.url_path)])];
  const out = [];
  for (const url_path of paths) {
    try {
      const cfg = await hass.callWS({ type: "lovelace/config", url_path });
      const title = boards.find((b) => b.url_path === url_path)?.title || "Übersicht";
      for (const card of findVacuumCards(cfg)) out.push({ title, card });
    } catch { /* generated or YAML dashboard we can't read */ }
  }
  return out;
}

const cache = new Map();
function cardElement(config) {
  const key = JSON.stringify(config);
  if (cache.has(key)) return cache.get(key);
  const tag = config.type.startsWith("custom:") ? config.type.slice(7) : null;
  let el;
  if (tag) {
    if (!customElements.get(tag)) return null;
    el = document.createElement(tag);
    el.setConfig(structuredClone(config));
  } else return null;
  cache.clear();
  cache.set(key, el);
  return el;
}

export function vacuumPage(ctx) {
  const ids = vacuumIds(ctx.hass);
  const saved = ctx.settings.s.vacuumCard || null;
  const vac = ids.includes(saved?.entity) ? saved.entity : ids[0];
  const root = h("div", { class: "hp-vacpage" });
  const mapBox = h("div", { class: "hp-card hp-vacpage-map" });
  const status = h("div", { class: "hp-vacpage-status" });
  const battery = h("div", { class: "hp-vacpage-battery" });
  const wear = h("div", { class: "hp-vacpage-wear" });
  const call = (service) => ctx.hass.callService("vacuum", service, { entity_id: vac });
  const btn = (ic, label, service) => h("button", { class: "hp-chip", onclick: () => call(service) }, icon(ic), label);
  const info = h("div", { class: "hp-vacpage-info" },
    h("div", { class: "hp-card hp-vacpage-box" },
      h("div", { class: "hp-label" }, ctx.hass.states[vac]?.attributes.friendly_name || vac), status, battery,
      h("div", { class: "hp-vacpage-btns" }, btn("mdi:play", "Start", "start"), btn("mdi:pause", "Pause", "pause"), btn("mdi:home-import-outline", "Zur Station", "return_to_base"))),
    h("div", { class: "hp-card hp-vacpage-box" }, h("div", { class: "hp-label" }, "Station und Pflege"), wear));
  root.append(mapBox, info);

  let card = null;
  const pick = async () => {
    mapBox.replaceChildren(h("p", { class: "hp-muted" }, "Suche deine Karten …"));
    const found = await collectCards(ctx.hass);
    mapBox.replaceChildren(h("div", { class: "hp-vacpage-pick" },
      h("b", {}, found.length ? "Welche Karte soll hier hin?" : "In deinen Dashboards habe ich keine Saugroboter-Karte gefunden."),
      ...found.map(({ title, card: c }) => h("button", { class: "hp-chip", onclick: () => ctx.settings.update((x) => { x.vacuumCard = structuredClone(c); }) },
        icon("mdi:map-outline"), `${c.type.replace("custom:", "")} (aus „${title}“)`)),
      saved ? h("button", { class: "hp-chip", onclick: draw }, "Abbrechen") : null));
  };
  const draw = async () => {
    card = null;
    if (!saved) {
      mapBox.replaceChildren(h("div", { class: "hp-vacpage-pick" }, icon("mdi:robot-vacuum"), h("b", {}, "Noch keine Karte ausgewählt"),
        h("button", { class: "hp-chip", onclick: pick }, icon("mdi:plus"), "Karte auswählen")));
      return;
    }
    mapBox.replaceChildren(h("p", { class: "hp-muted" }, "Karte wird geladen …"));
    await prepare(ctx.hass);
    try {
      card = cardElement(saved);
      if (!card) throw new Error(`${saved.type} ist nicht geladen`);
      card.hass = ctx.hass;
      mapBox.replaceChildren(card);
    } catch (e) {
      mapBox.replaceChildren(h("div", { class: "hp-vacpage-pick" }, h("b", {}, "Die Karte lässt sich nicht laden"), h("small", {}, String(e.message || e))));
    }
    if (ctx.editing) mapBox.append(h("button", { class: "hp-chip hp-vacpage-change", onclick: pick }, icon("mdi:swap-horizontal"), "Andere Karte"));
  };
  draw();

  let sig = null;
  root.update = (hass) => {
    if (card) card.hass = hass;
    const s = vacuumStats(hass, vac);
    const state = hass.states[vac]?.state;
    const next = JSON.stringify([state, s]);
    if (next === sig) return;
    sig = next;
    status.textContent = STATES[state] || state || "–";
    battery.textContent = s.battery != null ? `Akku ${s.battery} %` : "";
    wear.replaceChildren(...(s.wear.length ? s.wear.map((w) => h("div", { class: "hp-vacpage-bar" },
      h("div", {}, h("span", {}, w.name), h("b", {}, `${w.value} %`)),
      h("i", {}, h("u", { style: `width:${Math.max(0, Math.min(100, w.value))}%` })))) : [h("small", { class: "hp-muted" }, "Keine Werte gefunden")]));
  };
  root.update(ctx.hass);
  ctx.live.push(root);
  return root;
}
