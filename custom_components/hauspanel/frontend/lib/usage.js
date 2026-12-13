// Sockets that measure power: the "meter only" tile text, the appliance status from WashData-like
// integrations, and the usage block in the popup (now, today, 7 days, month, last 24 hours).
import { h, icon, formatNumber, startOfDay, addDays, memo, devEntities, devIdx } from "./util.js";
import { t } from "./i18n.js";
import { hideMatcher } from "./model.js";

const ON_WATTS = 2; // a plug drawing more than this counts as "on"

/** Power and energy sensors of the device an entity belongs to. */
// The words that say what a sensor measures, not which channel it sits on. Taking them out of both
// names leaves the part that has to match: "EM06P power 2" and "EM06P energy 2" both leave "em06p 2".
const MEASURE = /(^|[^a-z0-9])(power|leistung|puissance|potencia|potenza|energy|energie|energia|consumption|verbrauch|consumo|usage|today|heute|daily|total|gesamt|kwh|wh)(?=$|[^a-z0-9])/gi;
const stem = (s) => String(s || "").toLowerCase().replace(/^sensor\./, "").replace(MEASURE, " ").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The energy sensor belonging to this power sensor, or null. On a meter with several channels each
 * channel has its own pair, and taking the first energy sensor on the device handed every channel
 * the same one, so "today" showed another channel's kWh (#98). The partner is the one whose name
 * matches once the measuring words are gone; meross_lan, where this was reported, hangs the channel
 * number on the end ("..._power_2", "..._energy_2"), which no phase pattern catches.
 */
export function matchEnergy(hass, powerId, energyIds) {
  if (energyIds.length < 2) return energyIds[0] || null;
  const name = (id) => String(hass.states?.[id]?.attributes.friendly_name || "");
  const want = new Set([stem(powerId), stem(name(powerId))].filter(Boolean));
  const hits = energyIds.filter((id) => want.has(stem(id)) || want.has(stem(name(id))));
  return hits.length === 1 ? hits[0] : null;
}

const PART = /phase|_l[123](_|\b)|\bl[123]\b|_[abc]_(power|energy|leistung)|channel_?\d|kanal_?\d|_ch\d/i;

export function meterSensors(hass, entityId, idx) {
  const st = hass.states[entityId];
  const dc = st?.attributes.device_class;
  const dev = hass.entities?.[entityId]?.device_id;
  const out = { power: dc === "power" ? entityId : null, energy: dc === "energy" ? entityId : null };
  if (!dev) return out;
  // Sensors without a category first; one filed under Diagnostic (Tuya Local does that) only when the
  // device has no other. Configuration entities and hidden ones never count.
  const power = [[], []];
  const energy = [[], []];
  for (const e of devEntities(hass, dev, idx)) {
    if (!e.entity_id.startsWith("sensor.") || e.hidden) continue;
    const k = !e.entity_category ? 0 : e.entity_category === "diagnostic" ? 1 : -1;
    if (k < 0) continue;
    const c = hass.states[e.entity_id]?.attributes.device_class;
    if (c === "power") power[k].push(e.entity_id);
    if (c === "energy" && !/einspeisung|returned|export/i.test(e.entity_id)) energy[k].push(e.entity_id);
  }
  // A meter with three phases or several channels: the total, not phase A.
  const best = (ids) => ids.find((id) => !PART.test(`${id} ${hass.states[id]?.attributes.friendly_name || ""}`)) || ids[0] || null;
  out.power ||= best(power[0]) || best(power[1]);
  if (!out.energy) {
    const eIds = energy[0].concat(energy[1]);
    const mate = matchEnergy(hass, out.power || entityId, eIds);
    // Several power and several energy sensors on one device is a meter with channels. Without a
    // clear partner there, no "today" at all beats another channel's number (#98).
    const many = power[0].concat(power[1]).length > 1 && eIds.length > 1;
    out.energy = mate || (many ? null : best(energy[0]) || best(energy[1]));
  }
  return out;
}

export function watts(hass, id) {
  const st = id && hass.states[id];
  const v = Number(st?.state);
  if (!st || !Number.isFinite(v)) return null;
  const unit = st.attributes.unit_of_measurement;
  return unit === "kW" ? v * 1000 : v;
}

export function formatWatts(hass, w) {
  if (w == null) return "–";
  return Math.abs(w) >= 1000 ? `${formatNumber(hass, w / 1000, 2)} kW` : `${formatNumber(hass, w, w < 10 ? 1 : 0)} W`;
}

export function deviceName(hass, entityId) {
  const e = hass.entities?.[entityId];
  const d = e?.device_id && hass.devices?.[e.device_id];
  return d?.name_by_user || d?.name || hass.states[entityId]?.attributes.friendly_name || entityId;
}

// ---- appliance status (WashData and similar: a device in the same room with a state, progress and time left)

const LINKS_KEY = "hauspanel.appliances";
let links = null;
const remembered = () => {
  if (!links) {
    try { links = JSON.parse(localStorage.getItem(LINKS_KEY) || "{}"); } catch { links = {}; }
  }
  return links;
};

function areaOf(hass, id) {
  const e = hass.entities?.[id];
  return e?.area_id || (e?.device_id && hass.devices?.[e.device_id]?.area_id) || null;
}

/**
 * What an appliance tells, slot by slot: [slot, domains in order, entity id pattern, translation_keys, only this platform].
 * WashData (zustand, fortschritt, verbleibende_zeit), Home Connect (betriebszustand, programm_fortschritt,
 * programm_endzeit) and Home Connect NG (operation_state, aktives_programm, remaining_programme_time,
 * fertig_um, binary_sensor door_state). A slot only takes its own domains, so a door's or a power
 * switch's "…_state" never becomes the machine's state and a "select/event …programm" never its program.
 */
export const APPLIANCE_SLOTS = [
  // Home Connect Direct (homeconnect_ws, A242, #167) names its keys with the domain in front ("sensor_operation_state");
  // its states are Home Connect's own (run, finished, delayedstart …). Checked against its translations/en.json.
  // Samsung over LocalThings (A222, #153): machine_state (idle, active, pause), the cycle as a select, the time left in minutes.
  ["state", ["sensor"], /_(zustand|betriebszustand|state|status|operation_state)$/, ["operation_state", "machine_state", "sensor_operation_state"]],
  ["program", ["sensor", "select"], /_(programm|program|aktives_programm|active_program)$/, ["active_program", "sensor_active_program", "washer_cycle_table_00", "washer_cycle_table_02", "dishwasher_cycle", "dryer_cycle_table_00", "dryer_cycle_table_03"]],
  ["phase", ["sensor"], /_(aktuelle_phase|current_phase|programmphase|program_phase|process_phase)$/, ["sensor_program_phase"]],
  ["progress", ["sensor"], /_(fortschritt|progress)$/, ["program_progress", "wash_progress_percentage", "progress_percentage", "sensor_program_progress"]],
  ["remaining", ["sensor"], /_(verbleibende_zeit|remaining_time|time_remaining|remaining_programm?e?_time)$/, ["wash_remaining_minutes", "completion_minutes", "sensor_remaining_program_time", "sensor_estimated_remaining_program_time"]],
  ["end", ["sensor"], /_(endzeit|finish_time|programm?e?_finish_time|fertig_um|finish_at)$/, ["finish_at", "program_finish_time", "finish_time"]],
  ["elapsed", ["sensor"], /_(verstrichene_zeit|elapsed_time|elapsed_program_time)$/, ["sensor_elapsed_program_time"]],
  ["total", ["sensor"], /_(gesamtdauer|total_duration)$/, []],
  ["count", ["sensor"], /_(zyklusanzahl|cycle_count|count_started)$/, ["sensor_count_started"]],
  ["power", ["sensor"], /_(aktuelle_leistung|current_power)$/, []],
  ["unload", ["button"], /_(als_entladen_markieren|mark_unloaded)$/, []],
  ["salt", null, /_(salz_fast_leer|salt_nearly_empty)$/, []],
  ["rinse", null, /_(klarspuler_fast_leer|rinse_aid_nearly_empty)$/, []],
  ["door", ["binary_sensor", "sensor"], /_(tur|door|door_state)$/, ["door_open", "binary_sensor_door_state", "sensor_door_state"]],
  // Delayed start, only from Home Connect NG (#41): the clock that puts the start off (dishwasher) or sets
  // when it is done (washer), the start button, the remote start switch and the program's whole length.
  // These entities are named from the appliance's English keys, the button by its translation_key too.
  ["startin", ["time"], /_start_in_relative$/, [], "homeconnect"],
  ["finishin", ["time"], /_finish_in_relative$/, [], "homeconnect"],
  ["startbtn", ["button"], /_(programm_starten|start_programm?e?)$/, ["start_program"], "homeconnect"],
  ["remote", ["binary_sensor"], /_remote_control_start_allowed$/, [], "homeconnect"],
  ["progtime", ["sensor"], /_estimated_total_programm?e?_time$/, [], "homeconnect"],
];
// A door, a power switch, the link or a 3D printer's print status is no operating state; a quiet mode's countdown is no time left.
const NOT_SLOT = { state: /_(door|tur|power|connection)_state$|_(druckstatus|print_status)$/, remaining: /silence/ };

/** A 3D printer's print status sensor (Bambu Lab in German or English); its device is a printer, never an appliance. */
export const PRINT_STATUS = /_(druckstatus|print_status)$/;
/** Devices that are 3D printers: they have a print status sensor. */
export const printerDevices = (hass) => new Set(Object.values(hass.entities || {})
  .filter((e) => e.device_id && (PRINT_STATUS.test(e.entity_id) || (e.platform === "octoprint" && /_current_state$/.test(e.entity_id)))).map((e) => e.device_id));

/**
 * The appliance's entities per slot, from its devices in order (the first wins over its twins), the same
 * whatever order the registry lists them in. `keep` narrows the entities (appliancesIn: those in the room).
 */
export function applianceSlots(hass, devs, keep = () => true, idx) {
  const out = {};
  const ents = (idx ? devs.flatMap((d) => devEntities(hass, d, idx)) : Object.values(hass.entities || {}).filter((e) => devs.includes(e.device_id)))
    .filter((e) => !e.disabled_by && keep(e));
  for (const [slot, domains, re, keys, platform] of APPLIANCE_SLOTS) {
    let best = null;
    let rank = null;
    for (const e of ents) {
      if (platform && e.platform !== platform) continue;
      const id = e.entity_id;
      const dom = id.slice(0, id.indexOf("."));
      const di = domains ? domains.indexOf(dom) : 0;
      if (di < 0 || NOT_SLOT[slot]?.test(id)) continue;
      const byKey = keys.includes(e.translation_key);
      if (!byKey && !re.test(id)) continue;
      // Own device first, then the domain's order, then a known translation_key, then the id (stable).
      const r = [devs.indexOf(e.device_id), di, byKey ? 0 : 1];
      const i = rank ? r.findIndex((v, k) => v !== rank[k]) : -1;
      if (!best || (i >= 0 ? r[i] < rank[i] : id < best)) {
        best = id;
        rank = r;
      }
    }
    if (best) out[slot] = best;
  }
  return out;
}

/**
 * An appliance's state in one spelling: from `attributes.value` when the integration gives the raw value
 * (Home Connect: "BSH.Common.EnumType.OperationState.DelayedStart" → "delayedstart", the same in every
 * language), else the state in lower case with spaces and dashes as "_" ("Delayed start" → "delayed_start").
 */
export function applianceState(st) {
  if (!st) return "";
  const v = st.attributes?.value;
  if (typeof v === "string" && v) return v.split(".").pop().toLowerCase();
  return String(st.state ?? "").toLowerCase().trim().replace(/[\s-]+/g, "_");
}

const inMinutes = (st, v) => {
  const u = st.attributes.unit_of_measurement;
  return u === "s" ? v / 60 : u === "h" ? v * 60 : u === "d" ? v * 1440 : v;
};
const untilMin = (st) => {
  const e = (Date.parse(st?.state) - Date.now()) / 60000;
  return Number.isFinite(e) ? e : null;
};

/** Minutes left: the remaining time (a number, or a moment like the end), else the end time. Null when not known. */
export function applianceLeft(hass, a) {
  const r = a.remaining && hass.states[a.remaining];
  let left = null;
  if (r) {
    const v = Number(r.state);
    left = r.state !== "" && Number.isFinite(v) ? inMinutes(r, v) : r.attributes.device_class === "timestamp" || /^\d{4}-\d\d-\d\dT/.test(r.state) ? untilMin(r) : null;
  }
  if ((left == null || left <= 0) && a.end) {
    const e = untilMin(hass.states[a.end]);
    if (e != null && e > 0) left = e;
  }
  return left;
}

/**
 * Candidate appliance devices, room by room: Map(area → Set(devices)). One walk through the registry
 * for the whole house, so "which machines run?" doesn't walk it once per room (#47).
 */
function applianceDevs(hass, only, hidden) {
  const stateRe = APPLIANCE_SLOTS[0][2];
  // A 3D printer has a state, progress and time left too, but it has its own tile and popup (printer.js).
  const printers = printerDevices(hass);
  const out = new Map();
  for (const e of Object.values(hass.entities)) {
    if (!e.device_id || !e.entity_id.startsWith("sensor.") || e.disabled_by) continue;
    // A machine whose state sensor is hidden, in Home Assistant or under Settings → Hiding, stays out (A209).
    if (e.hidden || e.hidden_by || hidden?.(e.entity_id)) continue;
    if (!(stateRe.test(e.entity_id) || APPLIANCE_SLOTS[0][3].includes(e.translation_key))) continue;
    if (NOT_SLOT.state.test(e.entity_id) || printers.has(e.device_id)) continue;
    const area = areaOf(hass, e.entity_id);
    if (only !== undefined && area !== only) continue;
    if (!out.has(area)) out.set(area, new Set());
    out.get(area).add(e.device_id);
  }
  return out;
}

/** Appliance devices with a "state" sensor in a room: { dev, state, progress, remaining, end, … } (see APPLIANCE_SLOTS). */
export function appliancesIn(hass, area, idx) {
  return applianceList(hass, area, applianceDevs(hass, area).get(area), idx);
}

/** The machines of one room, from its candidate devices (see applianceDevs). */
function applianceList(hass, area, devs, idx) {
  if (!devs?.size) return [];
  const byDev = new Map();
  for (const dev of devs) byDev.set(dev, { dev, ...applianceSlots(hass, [dev], (e) => areaOf(hass, e.entity_id) === area, idx) });
  // Only machines you wait for: washer, dryer, dishwasher. Ovens, steamers, hobs and coffee machines report a program too.
  const NOT_LAUNDRY = /oven|ofen|dampf|steam|garer|cooktop|kochfeld|\bhob\b|herd|coffee|kaffee|fridge|k(ü|u|ue)hl|freezer|hood|haube/i;
  const machines = [...byDev.values()].filter((a) => {
    const d = hass.devices?.[a.dev];
    // Pumps and filters (a pool) report a state too, but nobody waits for them like for a washer.
    if (/pump|pumpe|filter|pool/i.test(`${a.state} ${d?.name || ""} ${d?.model || ""}`)) return false;
    return a.state && (a.progress || a.remaining || a.end) && !NOT_LAUNDRY.test(`${d?.name_by_user || ""} ${d?.name || ""} ${d?.model || ""} ${a.state}`);
  });
  // The same machine seen twice in a room (Home Connect and WashData): keep the one that tells more.
  const name = (a) => (hass.devices?.[a.dev]?.name_by_user || hass.devices?.[a.dev]?.name || a.dev).toLowerCase();
  const slots = (a) => ["state", "progress", "remaining", "end", "elapsed", "power"].filter((k) => a[k]).length;
  return machines.filter((a) => !machines.some((b) => b !== a && name(b) === name(a) && (slots(b) > slots(a) || (slots(b) === slots(a) && b.dev < a.dev))));
}

/**
 * Every household machine in the house, running or not: [{ dev, area, name, … }] with the sensor ids
 * of APPLIANCE_SLOTS. The chip needs the idle ones too, to know whether to offer itself at all (#102).
 */
export function houseAppliances(hass, idx, hidden) {
  const out = [];
  for (const [area, devs] of applianceDevs(hass, undefined, hidden)) {
    for (const a of applianceList(hass, area, devs, idx)) {
      const d = hass.devices?.[a.dev];
      const name = d?.name_by_user || d?.name || a.state;
      // The same machine seen twice (Home Connect and WashData): one line is enough.
      if (out.some((o) => o.area === area && o.name.toLowerCase() === name.toLowerCase())) continue;
      out.push({ ...a, name, area });
    }
  }
  return out;
}

/** Every appliance in the house that runs right now (washer, dryer, dishwasher …): [{ dev, name, text }]. */
export function runningAppliances(hass, idx, hidden) {
  const out = [];
  for (const [area, devs] of applianceDevs(hass, undefined, hidden)) {
    for (const a of applianceList(hass, area, devs, idx)) {
      const text = applianceText(hass, a);
      if (!text) continue;
      const d = hass.devices?.[a.dev];
      const name = d?.name_by_user || d?.name || a.state;
      // The same machine seen twice (Home Connect and WashData): keep the one that says more.
      const twin = out.findIndex((o) => o.area === area && o.name.toLowerCase() === name.toLowerCase());
      if (twin >= 0) {
        if (text.length > out[twin].text.length) out[twin] = { ...a, name, area, text };
        continue;
      }
      out.push({ ...a, name, area, text });
    }
  }
  return out;
}

/** The appliance a plug powers: the only one in its room, or the one drawing the same power (remembered). */
export function applianceFor(hass, entityId, powerId) {
  const known = remembered()[entityId];
  const area = areaOf(hass, entityId);
  if (!area) return null;
  const list = appliancesIn(hass, area);
  if (known) {
    const k = list.find((a) => a.dev === known);
    if (k) return k;
  }
  if (list.length === 1) return list[0];
  const w = watts(hass, powerId);
  if (!w || w < 20) return null;
  const scored = list.map((a) => ({ a, d: Math.abs((watts(hass, a.power) ?? -1e6) - w) })).sort((x, y) => x.d - y.d);
  if (scored[0] && scored[0].d < 25 && (!scored[1] || scored[1].d > 100)) {
    remembered()[entityId] = scored[0].a.dev;
    try { localStorage.setItem(LINKS_KEY, JSON.stringify(links)); } catch { /* fine */ }
    return scored[0].a;
  }
  return null;
}

// WashData: starting, running, paused, ending; Home Connect: run, pause, delayedstart (see applianceState).
const RUNNING = new Set(["running", "run", "starting", "ending", "läuft", "on", "active", "washing", "drying", "spinning", "rinsing"]);
const PAUSED = new Set(["paused", "pause", "interrupted"]);
const LATER = new Set(["delay_wait", "delayedstart", "delayed_start"]);

/** "Running · 45 % · 32 min left" while the appliance runs (or pauses), "Starts later" while it waits, else null. */
export function applianceText(hass, a) {
  const st = a && hass.states[a.state];
  const s = applianceState(st);
  if (!st || !(RUNNING.has(s) || PAUSED.has(s) || LATER.has(s))) return null;
  // Waiting for a delayed start: the time left is the program's length, not when it is done.
  if (LATER.has(s)) return t("starts_later");
  const parts = [PAUSED.has(s) ? t("paused") : t("running")];
  const p = Number(hass.states[a.progress]?.state);
  if (Number.isFinite(p) && p > 0) parts.push(`${Math.round(p)} %`);
  const left = applianceLeft(hass, a);
  if (left != null && left > 0) parts.push(t("min_left", { n: Math.max(1, Math.round(left)) }));
  // No time left known yet (the program is still being detected): how long it has been running.
  if (parts.length === 1 || (parts.length === 2 && !/min/.test(parts[1]))) {
    const e = hass.states[a.elapsed];
    const ev = Number(e?.state);
    if (e && Number.isFinite(ev) && ev > 0) parts.push(t("min_since", { n: Math.max(1, Math.round(inMinutes(e, ev))) }));
  }
  return parts.join(" · ");
}

// ---- usage block in the popup

async function changes(hass, id, start, end, period) {
  const r = await hass.callWS({ type: "recorder/statistics_during_period", start_time: start.toISOString(), end_time: end.toISOString(), statistic_ids: [id], period, types: ["change"], units: { energy: "kWh" } });
  return (r?.[id] || []).map((x) => ({ start: new Date(x.start), v: Math.max(0, x.change || 0) }));
}

function priceOf(ctx) {
  const src = ctx.energyPrefs?.energy_sources?.find((s) => s.type === "grid");
  const f = src?.flow_from?.[0] || src;
  if (f?.number_energy_price != null) return Number(f.number_energy_price);
  const v = Number(ctx.hass.states[f?.entity_energy_price]?.state);
  return Number.isFinite(v) ? v : null;
}

function money(ctx, v) {
  try {
    return new Intl.NumberFormat(ctx.hass.locale?.language || ctx.hass.language, { style: "currency", currency: ctx.hass.config?.currency || "EUR" }).format(v);
  } catch {
    return `${v.toFixed(2)} €`;
  }
}

/** Now, today, last 7 days, this month, and the last 24 hours as bars. */
export function usageBlock(ctx, entityId) {
  const hass = ctx.hass;
  const { power, energy } = meterSensors(hass, entityId);
  const now = h("b", {});
  const root = h("div", { class: "hp-usage" });
  const nowRow = h("div", { class: "hp-usage-now" }, icon("mdi:flash"), h("div", {}, h("small", {}, t("power_now")), now));
  root.append(nowRow);
  root.update = (hs) => {
    const txt = formatWatts(hs, watts(hs, power));
    if (now.textContent !== txt) now.textContent = txt;
  };
  root.update(hass);
  if (!power) nowRow.hidden = true;
  if (!energy) return root;
  const cards = h("div", { class: "hp-usage-cards" }, h("div", { class: "hp-muted small" }, t("loading")));
  const chart = h("div", { class: "hp-usage-chart" });
  root.append(cards, chart);
  const price = priceOf(ctx);
  (async () => {
    const end = new Date();
    const today = startOfDay(end);
    const month = new Date(end.getFullYear(), end.getMonth(), 1);
    const from = month < addDays(today, -6) ? month : addDays(today, -6);
    const hourStart = new Date(end.getTime() - 24 * 3600 * 1000);
    hourStart.setMinutes(0, 0, 0);
    // Long-term statistics come per full hour; the hour that is running comes from the 5-minute values.
    const hourTop = new Date(end);
    hourTop.setMinutes(0, 0, 0);
    const [days, hours, recent] = await Promise.all([changes(hass, energy, from, end, "day"), changes(hass, energy, hourStart, end, "hour"),
      changes(hass, energy, hourTop, end, "5minute").catch(() => [])]);
    const partial = hours.some((x) => x.start >= hourTop) ? 0 : recent.reduce((a, x) => a + x.v, 0);
    if (partial) hours.push({ start: hourTop, v: partial });
    const sumFrom = (d) => days.filter((x) => x.start >= d).reduce((a, x) => a + x.v, 0) + (hourTop >= d ? partial : 0);
    const card = (label, kwh) => h("div", { class: "hp-usage-card" }, h("small", {}, label),
      h("b", {}, `${formatNumber(hass, kwh, kwh < 10 ? 2 : 1)} kWh`), price != null ? h("span", {}, money(ctx, kwh * price)) : null);
    cards.replaceChildren(card(t("today"), sumFrom(today)), card(t("last_7_days"), sumFrom(addDays(today, -6))), card(t("this_month"), sumFrom(month)));
    // Last 24 hours.
    const n = 24;
    const vals = new Array(n).fill(0);
    for (const x of hours) {
      const i = Math.floor((x.start - hourStart) / 3600000);
      if (i >= 0 && i < n) vals[i] = x.v;
    }
    const max = Math.max(0.0001, ...vals);
    const svg = h("div", { class: "hp-usage-bars" }, vals.map((v) => h("i", { style: { height: `${Math.max((v / max) * 100, 1)}%` } })));
    const label = (d) => `${String(d.getHours()).padStart(2, "0")}:00`;
    chart.replaceChildren(h("div", { class: "hp-usage-chart-head" }, h("small", {}, t("last_24_hours")), h("small", {}, `max ${formatNumber(hass, max, 2)} kWh/h`)), svg,
      h("div", { class: "hp-usage-axis" }, h("small", {}, label(hourStart)), h("small", {}, t("now"))));
  })().catch(() => cards.replaceChildren(h("div", { class: "hp-muted small" }, t("no_data"))));
  return root;
}

// ---- which socket powers which appliance or printer

let wdPower = null; // WashData config entry → its power sensor
let wdLoading = null;

/** Ask WashData once which power sensor each machine uses (admins only; quietly nothing otherwise). */
export function loadPlugLinks(hass, onLoaded) {
  if (wdPower || wdLoading || !hass.services?.ha_washdata) return;
  wdLoading = hass.connection.sendMessagePromise({ type: "ha_washdata/get_devices" })
    .then((r) => {
      wdPower = {};
      for (const d of r.devices || []) if (d.options?.power_sensor) wdPower[d.entry_id] = d.options.power_sensor;
      onLoaded?.();
    })
    .catch(() => { wdPower = {}; });
}

const PRINTER_PLUG = /bambu|3d.?druck|3d.?print|drucker|printer/i;
/** A device's name: the one the user gave it, else the integration's (never both, a renamed device keeps no old name). */
const devName = (d) => d?.name_by_user || d?.name || "";
/** An entity's own name: the one the user gave it, else the integration's. */
const entName = (e) => e?.name || e?.original_name || "";

/**
 * One machine's socket: the device, the one switch that powers the machine (null when a power strip has
 * several and none is clearly the machine's), its power and energy sensors, and what the machine's tile
 * folds in. A plain socket folds in as a whole, like before; on a power strip only the machine's outlet and
 * the strip's meters do, the other outlets stay normal tiles. `sw` is a switch picked by hand.
 */
/**
 * HomeKit power strips since HA 2026.12 (#43): homekit_controller gives each outlet its own device, identified by
 * ("homekit_controller:service-id", "<pairing>:aid:<n>:iid:<m>"), while power and energy stay on the strip
 * ("homekit_controller:accessory-id", "<pairing>:aid:<n>"). Same accessory = same "<pairing>:aid:<n>"; another
 * device behind the same bridge has another aid and is never pulled in.
 */
const HK_ACC = "homekit_controller:accessory-id";
const HK_SVC = "homekit_controller:service-id";
const hkIds = (d, kind) => (d?.identifiers || []).filter((i) => Array.isArray(i) && i[0] === kind).map((i) => String(i[1]));
/** The outlet devices of a HomeKit strip device. */
export function hkOutlets(hass, stripDev) {
  const acc = hkIds(hass.devices?.[stripDev], HK_ACC);
  if (!acc.length) return [];
  return Object.values(hass.devices || {}).filter((d) => d.id !== stripDev && hkIds(d, HK_SVC).some((v) => acc.some((a) => v.startsWith(`${a}:iid:`)))).map((d) => d.id);
}
/** The strip device an outlet device belongs to, or null. */
export function hkStrip(hass, outletDev) {
  const svc = hkIds(hass.devices?.[outletDev], HK_SVC);
  if (!svc.length) return null;
  const acc = svc.map((v) => v.replace(/:iid:[^:]+$/, ""));
  return Object.values(hass.devices || {}).find((d) => hkIds(d, HK_ACC).some((a) => acc.includes(a)))?.id || null;
}

function plugLink(hass, plugDev, sw, isMachine, idx) {
  // An outlet of a split HomeKit strip: the meters are on the strip.
  const strip = plugDev && hkStrip(hass, plugDev);
  if (strip) plugDev = strip;
  const outlets = plugDev ? hkOutlets(hass, plugDev) : [];
  const ents = [...devEntities(hass, plugDev, idx), ...outlets.flatMap((o) => devEntities(hass, o, idx))];
  const switches = ents.filter((e) => e.entity_id.startsWith("switch.") && !e.entity_category);
  const sensors = ents.filter((e) => e.entity_id.startsWith("sensor.") && !e.entity_category
    && ["power", "energy"].includes(hass.states[e.entity_id]?.attributes.device_class)).map((e) => e.entity_id);
  if (!plugDev) return { device: null, switch: sw, sensors, fold: [sw] };
  if (switches.length <= 1 && (!sw || switches[0]?.entity_id === sw)) {
    return { device: plugDev, switch: sw || switches[0]?.entity_id || null, sensors, fold: ents.map((e) => e.entity_id) };
  }
  let pick = sw;
  if (!pick) {
    const hits = switches.filter((e) => isMachine(entName(e)));
    pick = hits.length === 1 ? hits[0].entity_id : null;
  }
  return { device: plugDev, switch: pick, sensors, fold: pick ? [pick, ...sensors] : [], strip: true };
}

/**
 * Machine device → its socket (see plugLink): WashData's power sensor, a socket named after the printer,
 * or a switch picked by hand in the machine's popup (`pick`, the house setting plugPick), which wins.
 */
export function plugLinks(hass, pick = {}, idx) {
  const out = new Map();
  const byName = (dev) => {
    const n = devName(hass.devices?.[dev]).trim().toLowerCase();
    return (s) => !!n && s.toLowerCase().includes(n);
  };
  for (const [entry, power] of Object.entries(wdPower || {})) {
    const plugDev = hass.entities?.[power]?.device_id;
    if (!plugDev) continue;
    for (const d of Object.values(hass.devices || {})) {
      if (d.id !== plugDev && d.config_entries?.includes(entry)) out.set(d.id, plugLink(hass, plugDev, null, byName(d.id), idx));
    }
  }
  for (const pd of printerDevices(hass)) {
    const model = hass.devices?.[pd]?.model || "";
    const area = hass.devices?.[pd]?.area_id;
    const found = Object.values(hass.devices || {}).filter((d) => d.id !== pd && d.via_device_id !== pd
      && PRINTER_PLUG.test(devName(d)) && (!model || devName(d).includes(model) || !/bambu/i.test(d.manufacturer || ""))
      && devEntities(hass, d.id, idx).some((e) => e.entity_id.startsWith("switch.") || hass.states[e.entity_id]?.attributes.device_class === "power"));
    // A socket in the printer's room comes first.
    const plug = found.find((d) => area && d.area_id === area) || found[0];
    const own = byName(pd);
    if (plug) out.set(pd, plugLink(hass, plug.id, null, (s) => PRINTER_PLUG.test(s) || own(s), idx));
  }
  // Picked by hand: that switch, whatever was found.
  for (const [dev, sw] of Object.entries(pick || {})) {
    if (!sw || !hass.states[sw]) continue;
    out.set(dev, plugLink(hass, hass.entities?.[sw]?.device_id || null, sw, () => false, idx));
  }
  // Twins (Home Connect and WashData for one dishwasher) share the socket.
  for (const [dev, link] of [...out]) {
    const d = hass.devices?.[dev];
    const name = devName(d).toLowerCase();
    for (const o of Object.values(hass.devices || {})) {
      if (o.id !== dev && o.area_id === d?.area_id && devName(o).toLowerCase() === name && !out.has(o.id)) out.set(o.id, link);
    }
  }
  return out;
}

/** What the machines' tiles fold in: a plain socket as a whole, on a power strip only the machine's outlet and the meters. */
export function linkedPlugEntities(hass, pick = {}, idx) {
  return new Set([...plugLinks(hass, pick, idx).values()].flatMap((l) => l.fold));
}

/** The socket's main entity for a machine (its switch, else its power sensor), or null. */
export function plugEntityFor(hass, dev, pick = {}, idx) {
  const link = plugLinks(hass, pick, idx).get(dev);
  if (!link) return null;
  return link.switch || link.sensors.find((id) => hass.states[id]?.attributes.device_class === "power") || null;
}

// ---- the same questions, answered once per update (see memo in util.js)

/** The machines that run right now, for every part of one screen (see runningAppliances). */
export const nowRunning = (ctx) => memo(ctx, "running", () => runningAppliances(ctx.hass, devIdx(ctx), applianceHide(ctx)));

/** What Settings → Hiding keeps out, for the machines of chip, popup and "On now" (A209). */
export const applianceHide = (ctx) => hideMatcher(ctx.hass, ctx.settings?.s?.hide);
/** The machines of one room, every room from the one candidate list of the house (see applianceDevs). */
export const roomAppliances = (ctx, area) => memo(ctx, `app:${area}`, () =>
  applianceList(ctx.hass, area, memo(ctx, "appDevs", () => applianceDevs(ctx.hass)).get(area), devIdx(ctx)));
/** A socket's power and energy sensors (see meterSensors). */
export const meterOf = (ctx, entityId) => memo(ctx, `meter:${entityId}`, () => meterSensors(ctx.hass, entityId, devIdx(ctx)));
/** What the machines' tiles fold in (see linkedPlugEntities). */
export const foldedPlugs = (ctx) => memo(ctx, "plugFold", () => linkedPlugEntities(ctx.hass, ctx.settings?.s?.plugPick, devIdx(ctx)));
