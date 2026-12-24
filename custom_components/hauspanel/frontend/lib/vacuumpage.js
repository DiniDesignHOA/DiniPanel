// DiniPanel: a built-in page for the robot vacuum, with a Lovelace card (e.g. the Xiaomi Vacuum Map Card) drawn right in it.
import { roomsBox } from "./vacuumrooms.js";
import { h, icon } from "./util.js";
import { boxPage } from "./pagebox.js";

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

const WEAR = /filter|brush|bürste|mop|wisch|scale_inhibitor|dirty_water_tank|sensor.*(left|dirty)|detergent/i;

const PARTS = {
  main_brush: "Hauptbürste", side_brush: "Seitenbürste", filter: "Filter", sensor: "Sensoren", tank_filter: "Tankfilter", mop_pad: "Wischpad", silver_ion: "Silberionen",
  detergent: "Reinigungsmittel", squeegee: "Abzieher", onboard_dirty_water_tank: "Schmutzwassertank im Roboter", dirty_water_channel: "Schmutzwasserkanal", deodorizer: "Deodorant",
  wheel: "Räder", scale_inhibitor: "Entkalker", fluffing_roller: "Auflockerungswalze", roller_mop_filter: "Filter der Wischwalze", water_outlet_filter: "Wasserauslassfilter", washboard: "Waschbrett",
};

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
    // By the integration's own key first ("sensor_dirty_left"): the entity id follows the name and the language.
    const key = e.translation_key || "";
    if (/drying/.test(key)) continue;
    if (/_left$/.test(key) || WEAR.test(e.entity_id)) out.wear.push({ id: e.entity_id, name: PARTS[key.replace(/_(dirty_|cleaning_)?left$/, "")] || e.name || e.original_name || st.attributes.friendly_name || e.entity_id, value: Number(st.state) });
  }
  out.wear.sort((a, b) => a.value - b.value);
  out.wear = out.wear.slice(0, 12);
  return out;
}

// What the page shows next to the map: [label, possible endings of the entity id]. Only what the robot has is drawn.
export const GROUPS = [
  { title: "Funktionen", items: [["Modus", "cleaning_mode"], ["Saugstärke", "suction_level"], ["Wischfeuchte", "wetness_level", "mop_pad_humidity"], ["Route", "cleaning_route", "route"], ["CleanGenius", "cleangenius"], ["CleanGenius Modus", "cleangenius_mode"], ["Absaugen", "auto_empty_mode"]] },
  { title: "Diese Reinigung", items: [["Status", "status"], ["Aktueller Raum", "current_room"], ["Gereinigt", "cleaned_area"], ["Dauer", "cleaning_time"], ["Aufgabe", "task_status"]] },
  { title: "Insgesamt", items: [["Reinigungen", "cleaning_count"], ["Fläche", "total_cleaned_area"], ["Zeit", "total_cleaning_time"]] },
];

/** The entity of this robot whose id ends on one of the names; its own device first, then its id as prefix. */
export function findEntity(hass, vac, names) {
  const dev = hass.entities?.[vac]?.device_id;
  const prefix = vac.slice(7) + "_";
  const ids = Object.keys(hass.states).filter((id) => /^(sensor|select|number)\./.test(id) && (dev ? hass.entities?.[id]?.device_id === dev : id.split(".")[1].startsWith(prefix)));
  for (const n of names) {
    const hit = ids.find((id) => id.split(".")[1] === prefix + n) || (dev && ids.find((id) => id.endsWith(`_${n}`) && !/total_|cleangenius_|task_/.test(id.split(".")[1].slice(0, -n.length))));
    if (hit) return hit;
  }
  return null;
}

/** The rows a group starts with: only what this robot has. */
export const groupRows = (hass, vac, g) => g.items.map(([l, ...names]) => ({ e: findEntity(hass, vac, names), l })).filter((r) => r.e);

/** Tanks, dust bag and detergent: shown in one line, in colour when something is missing. */
const TANKS = [["Frischwasser", "clean_water_tank_status"], ["Schmutzwasser", "dirty_water_tank_status"], ["Staubbeutel", "dust_bag_status"], ["Reinigungsmittel", "detergent_status"]];
const TANK_OK = new Set(["installed", "enabled", "available", "no_warning"]);
function tanksLine(ctx, vac) {
  const list = TANKS.map(([l, n]) => ({ l, e: findEntity(ctx.hass, vac, [n]) })).filter((x) => x.e);
  if (!list.length) return null;
  const el = h("div", { class: "hp-vacpage-btns" });
  el.update = (hass) => {
    el.replaceChildren(...list.map(({ l, e }) => {
      const st = hass.states[e];
      const off = !st || ["unavailable", "unknown"].includes(st.state);
      const ok = TANK_OK.has(st?.state);
      const word = off ? "–" : ok ? "ok" : hass.formatEntityState ? hass.formatEntityState(st) : st.state;
      return h("span", { class: `hp-clim-badge ${off || ok ? "" : "warn"}` }, icon(off || ok ? "mdi:check" : "mdi:alert-outline"), `${l}: ${word}`);
    }));
  };
  el.update(ctx.hass);
  return el;
}

const STATES = { docked: "In der Station", cleaning: "Putzt gerade", paused: "Pausiert", returning: "Fährt zur Station", idle: "Bereit", error: "Fehler", unavailable: "Nicht erreichbar" };

let ready = null;
/** A custom panel has neither the card helpers nor the dashboard resources; load both once. */
export function prepare(hass) {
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
  // The map card keeps map and map controls; its value tiles are drawn by this page, next to it.
  if (config.type === "custom:xiaomi-vacuum-map-card") config = { ...config, tiles: [] };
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

export function vacuumPage(ctx, cards) {
  const ids = vacuumIds(ctx.hass);
  const saved = ctx.settings.s.vacuumCard || null;
  const vac = ids.includes(saved?.entity) ? saved.entity : ids[0];
  const mapBox = h("div", { class: "hp-card hp-vacpage-map" });
  // Size of the map card (percent of the column), set in edit mode.
  const pct = Math.min(100, Math.max(30, Number(ctx.settings.s.vacuumMapSize) || 100));
  mapBox.style.width = `${pct}%`;
  const resize = (d) => ctx.settings.update((x) => { x.vacuumMapSize = Math.min(100, Math.max(30, pct + d)); });
  const sizeBar = h("div", { class: "hp-vacpage-size" }, h("span", {}, "Kartengröße"),
    h("button", { class: "hp-round ghost small", "aria-label": "Kleiner", onclick: () => resize(-10) }, icon("mdi:minus")),
    h("b", {}, `${pct} %`),
    h("button", { class: "hp-round ghost small", "aria-label": "Größer", onclick: () => resize(10) }, icon("mdi:plus")));
  const status = h("div", { class: "hp-vacpage-status" });
  const battery = h("div", { class: "hp-vacpage-battery" });
  const call = (service) => ctx.hass.callService("vacuum", service, { entity_id: vac });
  const btn = (ic, label, service) => h("button", { class: "hp-chip", onclick: () => call(service) }, icon(ic), label);
  status.update = (hass) => {
    const state = hass.states[vac]?.state;
    status.textContent = STATES[state] || state || "–";
    const b = vacuumStats(hass, vac).battery;
    battery.textContent = b != null ? `Akku ${b} %` : "";
  };
  status.update(ctx.hass);
  // Every part of the page is a box of its own: moved, hidden, renamed and given other rows in edit mode.
  const [functions, run, total] = GROUPS.map((g) => ({ title: g.title, rows: groupRows(ctx.hass, vac, g) }));
  const root = boxPage(ctx, {
    store: "vacuumBoxes",
    candidates: () => {
      const dev = ctx.hass.entities?.[vac]?.device_id;
      return dev ? Object.values(ctx.hass.entities).filter((e) => e.device_id === dev && e.entity_id !== vac && !/^(camera|image|update)\./.test(e.entity_id) && ctx.hass.states[e.entity_id]).map((e) => e.entity_id).sort() : [];
    },
    defs: [
      { id: "map", title: "Karte", col: "left", fixed: true, bare: true, lead: [ctx.editing ? sizeBar : null, mapBox] },
      { id: "rooms", title: "Putzen", col: "left", fixed: true, bare: true, lead: roomsBox(ctx, vac) },
      { id: "cards", title: "Eigene Karten", col: "left", fixed: true, bare: true, lead: cards || null },
      { id: "status", title: ctx.hass.states[vac]?.attributes.friendly_name || vac, col: "right", rows: [], lead: [status, battery,
        h("div", { class: "hp-vacpage-btns" }, btn("mdi:play", "Start", "start"), btn("mdi:pause", "Pause", "pause"), btn("mdi:home-import-outline", "Zur Station", "return_to_base"))] },
      { id: "functions", col: "right", ...functions },
      { id: "run", col: "right", ...run },
      { id: "total", col: "right", ...total },
      { id: "care", title: "Station und Pflege", col: "right", bar: true, lead: tanksLine(ctx, vac), rows: vacuumStats(ctx.hass, vac).wear.map((w) => ({ e: w.id, l: w.name })) },
    ],
  });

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

  const boxes = root.update;
  root.update = (hass) => { if (card) card.hass = hass; boxes(hass); };
  return root;
}
