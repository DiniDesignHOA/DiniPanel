// Energy page: what the house uses now, per day / week / month / year, what it costs, solar and the biggest consumers.
// Everything comes from Home Assistant's own energy settings and long-term statistics.
import { h, icon, formatNumber, formatDate, startOfDay, addDays, firstWeekday } from "./util.js";
import { t } from "./i18n.js";
import { waterSources, waterPricePerLitre, toLitres, litresText, openWater } from "./water.js";
import { meterReadings, readingText, readingLabel, openMeters } from "./meters.js";
import { batteryKey, batterySoc, socText, batterySources, batteryName } from "./battery.js";
import { livePower, flowGraphic } from "./energyflow.js";

const RANGES = ["day", "week", "month", "year"];
const REFRESH_MS = 5 * 60 * 1000;

export async function loadEnergyPrefs(ctx) {
  try {
    ctx.energyPrefsRaw = await ctx.hass.callWS({ type: "energy/get_prefs" });
  } catch {
    ctx.energyPrefsRaw = null;
  }
}

/**
 * Home Assistant's energy settings with the sensors picked in Settings → Rooms & devices → Energy:
 * pick = { grid, solarBy: { [stat_energy_from]: powerSensor }, batteryBy: { [key]: { power, soc } },
 * devices: { [stat_consumption]: powerSensor | "none" } }.
 * The older single `solar` still stands for the first solar source. Neither is changed.
 */
export function withEnergyPicks(raw, pick) {
  if (!raw || !pick) return raw;
  const out = JSON.parse(JSON.stringify(raw));
  const src = out.energy_sources || [];
  const grid = src.find((x) => x.type === "grid");
  if (grid && pick.grid) {
    grid.stat_rate = pick.grid;
    if (grid.power_config) grid.power_config.stat_rate = pick.grid;
  }
  // Every inverter has its own power sensor; the old single pick keeps working for the first one.
  const by = pick.solarBy || {};
  src.filter((x) => x.type === "solar").forEach((s, i) => {
    const p = (s.stat_energy_from && by[s.stat_energy_from]) || (i === 0 ? pick.solar : null);
    if (p) s.stat_rate = p;
  });
  // A battery without a power sensor in Home Assistant gets one here, and that brings its circle back.
  const batt = pick.batteryBy || {};
  src.filter((x) => x.type === "battery").forEach((s, i) => {
    const own = batt[batteryKey(s, i)] || {};
    if (own.power) s.stat_rate = own.power;
    if (own.soc) s.stat_soc = own.soc;
  });
  const dev = pick.devices || {};
  out.device_consumption = (out.device_consumption || [])
    .filter((d) => dev[d.stat_consumption] !== "none")
    .map((d) => (dev[d.stat_consumption] ? { ...d, stat_rate: dev[d.stat_consumption] } : d));
  return out;
}

/**
 * Every solar source of the energy settings, in their order: [{ energy, rate, name }].
 * A house can have several inverters, so nothing here stops at the first one.
 */
export const solarSources = (prefs) => (prefs?.energy_sources || [])
  .filter((x) => x.type === "solar")
  .map((s) => ({ energy: s.stat_energy_from || null, rate: s.stat_rate || null, name: s.name || null }));

/** The power sensors of all solar sources, in order. */
export const solarRates = (prefs) => solarSources(prefs).map((s) => s.rate).filter(Boolean);

/**
 * What one solar source is called: its own name from the energy settings, and with several of them
 * the name of its energy sensor, so two inverters are not both called "Solar".
 */
export const solarName = (hass, s, several) => s.name
  || (several && (hass?.states?.[s.energy]?.attributes?.friendly_name || hass?.states?.[s.rate]?.attributes?.friendly_name))
  || t("solar");

/** The grid's power sensor, in any of the formats Home Assistant has used (power_config, stat_rate, power: [{stat_rate}]). */
export const gridRate = (grid) => (grid && (grid.power_config?.stat_rate || grid.stat_rate || grid.power?.find((p) => p.stat_rate)?.stat_rate)) || null;

/** Every power sensor, for the pickers. */
export const powerSensors = (hass) => Object.keys(hass.states)
  .filter((id) => id.startsWith("sensor.") && hass.states[id].attributes.device_class === "power")
  .sort((a, b) => (hass.states[a].attributes.friendly_name || a).localeCompare(hass.states[b].attributes.friendly_name || b));

export const hasEnergy = (ctx) => !!ctx.energyPrefs?.energy_sources?.length;

/**
 * Every grid meter in the energy settings (#135): all grid sources, and every flow_from of each (older
 * settings keep the meter on the source itself). { from, priceEntity, priceNumber, source, flow, index }.
 */
export function gridMeters(prefs) {
  const out = [];
  for (const s of (prefs?.energy_sources || []).filter((x) => x.type === "grid")) {
    const flows = s.flow_from?.length ? s.flow_from : [s];
    flows.forEach((f, i) => {
      if (f.stat_energy_from) out.push({ from: f.stat_energy_from, priceEntity: f.entity_energy_price, priceNumber: f.number_energy_price, source: s, flow: f, index: i });
    });
  }
  return out;
}

/**
 * A grid meter's name: the source's own name, else, when there are several, its sensor's name (a Shelly 3EM
 * puts each phase in as a meter of its own), else "Grid". "Meter n" only when there is nothing else.
 */
export function meterName(hass, m, n, several) {
  if (m.source?.name) return m.source.name;
  if (!several) return t("grid");
  return hass?.states?.[m.from]?.attributes?.friendly_name || t("meter_n", { n: n + 1 });
}

/** Today's grid energy and its cost over all meters; null when none has a value. Cost only from priced meters. */
export function gridToday(meters, changes, priceOf) {
  let kwh = null;
  let cost = null;
  meters.forEach((m, i) => {
    const v = changes[i];
    if (v == null) return;
    kwh = (kwh || 0) + v;
    const p = priceOf(m);
    if (p != null && Number.isFinite(p)) cost = (cost || 0) + v * p;
  });
  return { kwh, cost };
}

/**
 * Several grid meters as one (gridMerge, #135): their series added up and their money added up, each meter's
 * own cost statistic first, else its price times its kWh. One meter or none stays as it is.
 */
export function mergeGrid(meters, imp, costs, prices) {
  if (meters.length < 2) return null;
  const len = Math.max(0, ...imp.map((x) => x.length));
  const series = Array.from({ length: len }, (_, i) => imp.reduce((a, m) => a + (m[i] || 0), 0));
  const parts = meters.map((m, i) => meterCost(costs[i], imp[i].reduce((a, b) => a + b, 0), prices[i]));
  const cost = parts.some((c) => c != null) ? parts.reduce((a, c) => a + (c ?? 0), 0) : null;
  return { meter: { ...meters[0], name: t("grid"), to: meters.find((m) => m.to)?.to || null, merged: meters.length }, imp: series, cost };
}

/**
 * The solar forecast on the chart's time slots (#100): Home Assistant's answer to energy/solar_forecast is
 * { <config entry>: { wh_hours: { <ISO time>: Wh } } }. Every entry adds up, each hour lands in the slot it
 * starts in, the result is kWh per slot; null when nothing falls into any slot.
 */
export function forecastBuckets(forecasts, buckets, ids = null) {
  if (!forecasts || !buckets?.length) return null;
  const out = buckets.map(() => 0);
  const starts = buckets.map((d) => d.getTime());
  const end = starts[starts.length - 1] + (starts.length > 1 ? starts[1] - starts[0] : 3600000);
  let any = false;
  for (const [id, f] of Object.entries(forecasts)) {
    if (ids && !ids.includes(id)) continue;
    for (const [iso, wh] of Object.entries(f?.wh_hours || {})) {
      const ts = Date.parse(iso);
      const v = Number(wh);
      if (!Number.isFinite(ts) || !Number.isFinite(v) || ts < starts[0] || ts >= end) continue;
      let i = starts.length - 1;
      while (i > 0 && starts[i] > ts) i--;
      out[i] += v / 1000;
      any = true;
    }
  }
  return any ? out : null;
}

const svgNode = (tag, attrs = {}) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/** The config entries of the solar forecasts named in the energy settings. */
export const forecastEntries = (prefs) => [...new Set((prefs?.energy_sources || [])
  .filter((x) => x.type === "solar").flatMap((x) => x.config_entry_solar_forecast || []))];

/** Grid meters, solar and devices from the energy settings (old and new format). */
function sources(ctx) {
  const prefs = ctx.energyPrefs;
  const all = gridMeters(prefs);
  const meters = [];
  for (const g of all) {
    const s = g.source;
    const f = g.flow;
    const i = g.index;
    {
      meters.push({
        name: meterName(ctx.hass, g, meters.length, all.length > 1),
        from: f.stat_energy_from,
        to: i === 0 ? (s.stat_energy_to || s.flow_to?.[0]?.stat_energy_to || null) : null,
        priceEntity: f.entity_energy_price,
        priceNumber: f.number_energy_price,
        // What Home Assistant counts as money for this meter (#67): its own cost entity, or the cost sensor it
        // makes for the meter, "<meter>_cost" (homeassistant/components/energy/sensor.py).
        costStat: f.stat_cost || `${f.stat_energy_from}_cost`,
        rate: gridRate(s),
      });
    }
  }
  const solar = prefs.energy_sources.filter((x) => x.type === "solar" && x.stat_energy_from);
  const gas = prefs.energy_sources.filter((x) => x.type === "gas" && x.stat_energy_from).map((s) => ({
    from: s.stat_energy_from,
    priceEntity: s.entity_energy_price,
    priceNumber: s.number_energy_price,
    costStat: s.stat_cost || `${s.stat_energy_from}_cost`,
    unit: ctx.hass.states[s.stat_energy_from]?.attributes.unit_of_measurement || "kWh",
  }));
  const battery = prefs.energy_sources.filter((x) => x.type === "battery" && (x.stat_energy_from || x.stat_energy_to)).map((s) => ({
    from: s.stat_energy_from || null,
    to: s.stat_energy_to || null,
  }));
  const devices = (prefs.device_consumption || []).filter((d) => d.stat_consumption);
  // A meter without its own power sensor takes the one of the device that measures the same thing (heat pump).
  for (const m of meters) if (!m.rate) m.rate = devices.find((d) => d.stat_consumption === m.from)?.stat_rate || null;
  return { meters, solar, devices, gas, battery };
}

/**
 * The money for one meter over a stretch of time: Home Assistant's own cost statistic when there is one
 * (a dynamic tariff counted hour by hour), otherwise the current price times the amount; null without either.
 */
export function meterCost(statCost, amount, priceNow) {
  if (statCost != null && Number.isFinite(statCost)) return statCost;
  return priceNow != null ? priceNow * amount : null;
}

/** The average paid per kWh (cost / kWh), or null when nothing was used. */
export const avgPrice = (cost, amount) => (cost != null && amount > 0.001 ? cost / amount : null);

function price(ctx, m) {
  if (m.priceNumber != null) return Number(m.priceNumber);
  const v = Number(ctx.hass.states[m.priceEntity]?.state);
  return Number.isFinite(v) ? v : null;
}

/** Start, end, statistics period and bucket count for a range, shifted by `offset` steps into the past. The week starts on `firstDay` (Home Assistant's setting, #174). */
export function span(range, offset, firstDay = 1) {
  const now = new Date();
  let start;
  let end;
  let period;
  if (range === "day") {
    start = addDays(startOfDay(now), offset);
    end = addDays(start, 1);
    period = "hour";
  } else if (range === "week") {
    const d = startOfDay(now);
    start = addDays(d, -((d.getDay() - firstDay + 7) % 7) + offset * 7);
    end = addDays(start, 7);
    period = "day";
  } else if (range === "month") {
    start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    period = "day";
  } else {
    start = new Date(now.getFullYear() + offset, 0, 1);
    end = new Date(start.getFullYear() + 1, 0, 1);
    period = "month";
  }
  const buckets = [];
  for (let d = new Date(start); d < end;) {
    buckets.push(new Date(d));
    if (period === "hour") d.setHours(d.getHours() + 1);
    else if (period === "day") d.setDate(d.getDate() + 1);
    else d.setMonth(d.getMonth() + 1);
  }
  return { start, end, period, buckets };
}

async function fetchChanges(ctx, ids, start, end, period, convert = true) {
  if (!ids.length) return {};
  const msg = {
    type: "recorder/statistics_during_period",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    statistic_ids: ids,
    period,
    types: ["change"],
  };
  // Gas meters mostly count m³: then the statistics keep the sensor's own unit.
  if (convert) msg.units = { energy: "kWh" };
  const res = await ctx.hass.callWS(msg);
  return res || {};
}

const sum = (a) => a.reduce((x, y) => x + (y || 0), 0);

/** Per-bucket values of one statistic. */
/**
 * What the house used in one stretch of time, and where it came from (kWh), as Home Assistant counts it:
 * use = grid in + solar − fed in − battery charged + battery discharged.
 * The battery is charged from the sun first; only what the sun could not give comes from the grid.
 */
export function houseUse({ imp = 0, sol = 0, exp = 0, charge = 0, discharge = 0 }) {
  const sunLeft = Math.max(0, sol - exp);
  const sunToBattery = Math.min(charge, sunLeft);
  const gridToBattery = Math.min(imp, charge - sunToBattery);
  const grid = imp - gridToBattery;
  const solar = sunLeft - sunToBattery;
  return { use: grid + solar + discharge, grid, solar, battery: discharge, gridToBattery };
}

/**
 * "Not measured separately": what the house used minus the devices (kWh). A device that Home Assistant's energy
 * settings list as part of another one (`included_in_stat`, since HA 2025.4) is already in that one's number, so it
 * is only taken off when its parent is not in the list itself. [{ id, kwh, parent }]
 */
export function notMeasured(use, devices) {
  const ids = new Set(devices.map((d) => d.id));
  return use - sum(devices.filter((d) => !(d.parent && d.parent !== d.id && ids.has(d.parent))).map((d) => d.kwh));
}

function series(raw, id, buckets) {
  const out = new Array(buckets.length).fill(0);
  const idx = new Map(buckets.map((b, i) => [b.getTime(), i]));
  for (const row of raw[id] || []) {
    const i = idx.get(new Date(row.start).getTime());
    if (i != null) out[i] = Math.max(0, row.change || 0);
  }
  return out;
}

async function loadData(ctx, range, offset) {
  const src = sources(ctx);
  const firstDay = firstWeekday(ctx.hass);
  const sp = span(range, offset, firstDay);
  const ids = [...new Set([...src.meters.flatMap((m) => [m.from, m.to]).filter(Boolean), ...src.solar.map((s) => s.stat_energy_from), ...src.devices.map((d) => d.stat_consumption),
    ...src.battery.flatMap((b) => [b.from, b.to]).filter(Boolean)])];
  const now = new Date();
  // The current period is compared with the same stretch of time before it.
  const prev = span(range, offset - 1, firstDay);
  const prevEnd = offset === 0 ? new Date(prev.start.getTime() + (now - sp.start)) : prev.end;
  const mainIds = [...src.meters.map((m) => m.from), ...src.meters.map((m) => m.to).filter(Boolean), ...src.solar.map((s) => s.stat_energy_from),
    ...src.battery.flatMap((b) => [b.from, b.to]).filter(Boolean)];
  const gasIds = src.gas.map((g) => g.from);
  const water = waterSources(ctx.hass, ctx.energyPrefs);
  const waterIds = water.map((w) => w.from);
  const costIds = [...src.meters.map((m) => m.costStat), ...src.gas.map((g) => g.costStat)];
  const [raw, rawPrev, gasRaw, waterRaw, waterPrev, costRaw] = await Promise.all([
    fetchChanges(ctx, ids, sp.start, sp.end, sp.period),
    fetchChanges(ctx, mainIds, prev.start, prevEnd, sp.period),
    gasIds.length ? fetchChanges(ctx, gasIds, sp.start, sp.end, sp.period, false) : Promise.resolve({}),
    // Water stays in the meter's own unit (the price is per that unit); litres are worked out for showing.
    waterIds.length ? fetchChanges(ctx, waterIds, sp.start, sp.end, sp.period, false) : Promise.resolve({}),
    waterIds.length ? fetchChanges(ctx, waterIds, prev.start, prevEnd, sp.period, false) : Promise.resolve({}),
    // Money stays money: no unit conversion. A statistic that isn't there simply has no rows.
    fetchChanges(ctx, costIds, sp.start, sp.end, sp.period, false).catch(() => ({})),
  ]);
  const costOf = (id) => (costRaw[id]?.length ? sum(series(costRaw, id, sp.buckets)) : null);
  // The solar forecast for the day view, when the energy settings name one (no admin needed).
  const fIds = range === "day" ? forecastEntries(ctx.energyPrefs) : [];
  const forecast = fIds.length
    ? await ctx.hass.callWS({ type: "energy/solar_forecast" }).then((r) => forecastBuckets(r, sp.buckets, fIds), () => null)
    : null;
  const waterOf = (r, buckets) => {
    const native = water.map((w) => series(r, w.from, buckets));
    return {
      litres: buckets.map((_, i) => sum(water.map((w, k) => toLitres(native[k][i], w.unit)))),
      cost: sum(water.map((w, k) => (waterPricePerLitre(ctx.hass, w) ?? 0) * toLitres(sum(native[k]), w.unit))),
      priced: water.some((w) => waterPricePerLitre(ctx.hass, w) != null),
    };
  };
  const waterCur = water.length ? waterOf(waterRaw, sp.buckets) : null;
  const waterBefore = water.length ? waterOf(waterPrev, prev.buckets) : null;
  // Gas comes in the unit of its sensor (m³ for most meters), the rest in kWh.
  const totals = (r, buckets) => {
    const imp = src.meters.map((m) => series(r, m.from, buckets));
    const exp = series(r, src.meters[0]?.to, buckets);
    const sol = src.solar.reduce((acc, s) => series(r, s.stat_energy_from, buckets).map((v, i) => v + (acc[i] || 0)), []);
    const gasKwh = src.gas.map((g) => series(r, g.from, buckets));
    const battCharge = src.battery.map((b) => (b.to ? series(r, b.to, buckets) : buckets.map(() => 0)));
    const battDischarge = src.battery.map((b) => (b.from ? series(r, b.from, buckets) : buckets.map(() => 0)));
    const split = buckets.map((_, i) => houseUse({
      imp: sum(imp.map((m) => m[i])), sol: sol[i] || 0, exp: exp[i],
      charge: sum(battCharge.map((b) => b[i])), discharge: sum(battDischarge.map((b) => b[i])),
    }));
    const self = split.map((x) => x.solar);
    const fromBatt = split.map((x) => x.battery);
    const gridToBatt = split.map((x) => x.gridToBattery);
    return { imp, exp, sol, self, gas: gasKwh, battCharge, battDischarge, fromBatt, gridToBatt, use: sum(split.map((x) => x.use)) };
  };
  const cur = totals({ ...raw, ...gasRaw }, sp.buckets);
  const before = totals(rawPrev, prev.buckets);
  const devices = src.devices.map((d) => ({
    id: d.stat_consumption,
    name: d.name || ctx.hass.states[d.stat_consumption]?.attributes.friendly_name?.replace(/\s*(Energie|Energy|Energieverbrauch|energy consumed)$/i, "") || d.stat_consumption,
    rate: d.stat_rate,
    parent: d.included_in_stat || null,
    kwh: sum(series(raw, d.stat_consumption, sp.buckets)),
  })).filter((d) => d.kwh > 0.005).sort((a, b) => b.kwh - a.kwh);
  const costs = { meters: src.meters.map((m) => costOf(m.costStat)), gas: src.gas.map((g) => costOf(g.costStat)) };
  // Several grid meters as one, when asked for (#135): the page then shows a single grid meter.
  const merged = ctx.settings?.s?.gridMerge ? mergeGrid(src.meters, cur.imp, costs.meters, src.meters.map((m) => price(ctx, m))) : null;
  if (merged) {
    const prevMerged = mergeGrid(src.meters, before.imp, [], src.meters.map(() => null));
    cur.imp = [merged.imp];
    before.imp = [prevMerged.imp];
    costs.meters = [merged.cost];
    return { src: { ...src, meters: [merged.meter] }, sp, cur, before, devices, water, waterCur, waterBefore, costs, forecast };
  }
  return { src, sp, cur, before, devices, water, waterCur, waterBefore, costs, forecast };
}

// ---------------------------------------------------------------- drawing

function kwh(ctx, v) {
  return `${formatNumber(ctx.hass, v, v < 10 ? 2 : v < 100 ? 1 : 0)} kWh`;
}

function money(ctx, v) {
  const cur = ctx.hass.config?.currency || "EUR";
  try {
    return new Intl.NumberFormat(ctx.hass.locale?.language || ctx.hass.language, { style: "currency", currency: cur }).format(v);
  } catch {
    return `${v.toFixed(2)} ${cur}`;
  }
}

function watts(ctx, st) {
  const v = Number(st?.state);
  if (!st || !Number.isFinite(v)) return "–";
  const unit = st.attributes.unit_of_measurement;
  const w = unit === "kW" ? v * 1000 : unit === "MW" ? v * 1e6 : v;
  return Math.abs(w) >= 1000 ? `${formatNumber(ctx.hass, w / 1000, 2)} kW` : `${formatNumber(ctx.hass, w, 0)} W`;
}

/** A big number that is wider than its card (a long meter reading on a narrow tablet card) gets a smaller font, down to 11px. */
function shrinkToFit(els) {
  for (const el of els) {
    el.style.removeProperty("font-size");
    let size = parseFloat(getComputedStyle(el).fontSize) || 17;
    while (el.scrollWidth > el.clientWidth + 1 && size > 11) {
      size -= 1;
      el.style.fontSize = `${size}px`;
    }
  }
}

function card(cls, ic, label, big, sub) {
  return h("div", { class: `hp-card hp-en-card ${cls}` },
    h("div", { class: "hp-card-label" }, h("div", { class: "hp-tile-icon" }, icon(ic)), label),
    h("div", { class: "hp-en-big" }, big),
    sub ? h("div", { class: "hp-sub" }, sub) : null);
}

/**
 * Gas per time slot, added across the meters that count in the same unit. The gas card adds them the
 * same way, so the row below the chart and the card can never disagree. null without a gas source (#96).
 */
export function gasSeries(src, cur) {
  const gas = (src && src.gas) || [];
  const rows = (cur && cur.gas) || [];
  if (!gas.length || !rows.length) return null;
  const unit = gas[0].unit;
  const mine = gas.map((g, i) => (g.unit === unit ? rows[i] : null)).filter(Array.isArray);
  if (!mine.length) return null;
  const n = Math.max(...mine.map((s) => s.length));
  const values = [];
  for (let i = 0; i < n; i += 1) values.push(mine.reduce((a, s) => a + (Number(s[i]) || 0), 0));
  return { unit, values };
}

/** An amount of gas in the meter's own unit: kWh as everywhere else, m³ and the rest as they come. */
export function gasAmount(ctx, v, unit) {
  return /kwh/i.test(unit) ? kwh(ctx, v) : `${formatNumber(ctx.hass, v, v < 10 ? 2 : 1)} ${unit}`;
}

const COLORS = ["var(--hp-accent)", "#7fb4e8", "#c79be8", "#e89b9b"];
const SOLAR = "var(--hp-green)";
const BATTERY = "#b49cff";

function chart(ctx, data, range) {
  const { sp, cur, src } = data;
  // What went into the battery from the grid is not house use: it comes off the first meter.
  const gridUse = (k, i) => (k === 0 ? Math.max(0, cur.imp[k][i] - cur.gridToBatt[i]) : cur.imp[k][i]);
  const battOn = src.battery.length > 0;
  const stacks = sp.buckets.map((_, i) => [...cur.imp.map((_s, k) => gridUse(k, i)), ...(battOn ? [cur.fromBatt[i]] : []), cur.self[i]]);
  const fc = range === "day" ? data.forecast : null;
  const max = Math.max(0.001, ...stacks.map(sum), ...(fc || []));
  const info = h("div", { class: "hp-en-info" });
  const label = (d) => (range === "day" ? `${String(d.getHours()).padStart(2, "0")}:00`
    : range === "year" ? formatDate(ctx.hass, d, { month: "short" })
      : formatDate(ctx.hass, d, { weekday: range === "week" ? "short" : undefined, day: "numeric", month: range === "month" ? "short" : undefined }));
  // Bars are plain boxes (not a stretched picture), so they keep their shape at any width.
  const bars = h("div", { class: "hp-en-bars" });
  const cols = [];
  const showInfo = (i) => {
    cols.forEach((c, k) => c.classList.toggle("active", k === i));
    const parts = [...src.meters.map((m, k) => [m.name, gridUse(k, i)]), ...(battOn ? [[t("battery"), cur.fromBatt[i]]] : []), [t("solar"), cur.self[i]]].filter(([, v]) => v > 0.005);
    info.replaceChildren(h("b", {}, label(sp.buckets[i])), h("span", {}, kwh(ctx, sum(stacks[i]))),
      ...parts.map(([nm, v]) => h("small", {}, `${nm} ${formatNumber(ctx.hass, v, 2)}`)),
      ...(fc && fc[i] > 0.005 ? [h("small", {}, `${t("solar_forecast")} ${formatNumber(ctx.hass, fc[i], 2)}`)] : []));
  };
  stacks.forEach((st, i) => {
    const stack = h("div", { class: "hp-en-stack", style: { height: `${(sum(st) / max) * 100}%` } });
    st.forEach((v, k) => {
      if (v <= 0) return;
      const bg = k === st.length - 1 ? SOLAR : battOn && k === st.length - 2 ? BATTERY : COLORS[k % COLORS.length];
      stack.append(h("i", { style: { flexGrow: String(v), background: bg } }));
    });
    const col = h("div", { class: "hp-en-col" }, stack);
    col.addEventListener("pointerenter", () => showInfo(i));
    col.addEventListener("click", () => showInfo(i));
    cols.push(col);
    bars.append(col);
  });
  // The solar forecast as a dashed line over the bars, through the middle of each hour (#100).
  if (fc) {
    const n = fc.length;
    const pts = fc.map((v, i) => `${i + 0.5},${100 - (v / max) * 100}`).join(" ");
    const line = svgNode("svg", { class: "hp-en-forecast", viewBox: `0 0 ${n} 100`, preserveAspectRatio: "none", "aria-hidden": "true" });
    line.append(svgNode("polyline", { points: pts }));
    bars.append(line);
  }
  // A few labels along the bottom.
  const every = range === "day" ? 3 : range === "month" ? 5 : 1;
  const axis = h("div", { class: "hp-en-axis" }, sp.buckets.map((d, i) => h("span", {}, i % every ? "" :
    range === "day" ? String(d.getHours()) : range === "year" ? formatDate(ctx.hass, d, { month: "narrow" }) : range === "week" ? formatDate(ctx.hass, d, { weekday: "short" }) : String(d.getDate()))));
  const legend = h("div", { class: "hp-en-legend" },
    ...src.meters.map((m, k) => h("span", {}, h("i", { style: { background: COLORS[k % COLORS.length] } }), m.name)),
    battOn ? h("span", {}, h("i", { style: { background: BATTERY } }), t("battery")) : null,
    src.solar.length ? h("span", {}, h("i", { style: { background: SOLAR } }), t("solar_self")) : null,
    fc ? h("span", { class: "forecast" }, h("i", {}), t("solar_forecast")) : null);
  const last = [...stacks.keys()].reverse().find((i) => sum(stacks[i]) > 0);
  if (last != null) showInfo(last);
  // Gas as its own row of bars, a little taller than water's and on its own scale: a gas meter counts
  // in kWh or m³ and neither would stack with the electricity above. A bar says when and how much (#96).
  let gasRow = null;
  const gs = gasSeries(src, cur);
  if (gs) {
    const gmax = Math.max(0.001, ...gs.values);
    gasRow = h("div", { class: "hp-en-gas" },
      h("small", {}, t("gas")),
      h("div", { class: "hp-en-gas-bars" }, gs.values.map((v, i) => h("i", {
        style: { height: `${(v / gmax) * 100}%` },
        title: `${label(sp.buckets[i])} · ${gasAmount(ctx, v, gs.unit)}`,
      }))));
  }
  // Water as its own thin row of bars below, on its own scale (litres don't stack with kWh).
  let waterRow = null;
  if (data.waterCur) {
    const wl = data.waterCur.litres;
    const wmax = Math.max(0.001, ...wl);
    waterRow = h("div", { class: "hp-en-water" },
      h("small", {}, t("water")),
      h("div", { class: "hp-en-water-bars" }, wl.map((v) => h("i", { style: { height: `${(v / wmax) * 100}%` }, title: litresText(ctx.hass, v) }))));
  }
  return h("div", { class: "hp-card hp-en-chart" }, h("div", { class: "hp-en-chart-head" }, legend, info), bars, gasRow, waterRow, axis);
}

/** How many consumers show before "Show all". */
export const TOP_CONSUMERS = 12;

/** The consumers to list: the first TOP_CONSUMERS, or all of them once opened; `more` is how many are left out. */
export function consumerRows(devices, all = false, limit = TOP_CONSUMERS) {
  const list = devices || [];
  const shown = all ? list : list.slice(0, limit);
  return { shown, more: list.length - shown.length };
}

function consumers(ctx, data, mainPrice) {
  const { devices, cur } = data;
  // Opened stays open while the page is up, also through the refresh every few minutes.
  const st = (ctx._energy ||= {});
  const { shown: top, more } = consumerRows(devices, !!st.allConsumers);
  const max = Math.max(0.001, ...top.map((d) => d.kwh));
  const rest = notMeasured(cur.use, devices);
  const toggleBtn = (n) => {
    const b = h("button", { class: "hp-chip hp-en-more" }, icon(n > 0 ? "mdi:chevron-down" : "mdi:chevron-up"), n > 0 ? t("show_all_n", { n: devices.length }) : t("show_less"));
    b.addEventListener("click", () => {
      st.allConsumers = !st.allConsumers;
      const box = b.closest(".hp-en-list");
      box?.replaceWith(consumers(ctx, data, mainPrice));
    });
    return b;
  };
  const rows = top.map((d) => {
    const live = h("small", { class: "hp-en-live" });
    const row = h("div", { class: "hp-en-row" },
      h("div", { class: "hp-en-row-top" }, h("b", {}, d.name), live, h("span", {}, kwh(ctx, d.kwh)), mainPrice != null ? h("small", {}, money(ctx, d.kwh * mainPrice)) : null),
      h("div", { class: "hp-en-bar" }, h("i", { style: { width: `${(d.kwh / max) * 100}%` } })));
    row.update = (hass) => {
      const txt = d.rate && hass.states[d.rate] ? watts(ctx, hass.states[d.rate]) : "";
      if (live.textContent !== txt) live.textContent = txt;
    };
    row.update(ctx.hass);
    ctx.live.push(row);
    return row;
  });
  return h("div", { class: "hp-card hp-en-list" },
    h("div", { class: "hp-label" }, icon("mdi:format-list-numbered"), t("top_consumers")),
    ...(rows.length ? rows : [h("div", { class: "hp-muted small" }, t("no_data"))]),
    more > 0 || (st.allConsumers && devices.length > TOP_CONSUMERS) ? toggleBtn(more) : null,
    rest > 0.05 ? h("div", { class: "hp-en-rest" }, h("span", {}, t("not_measured")), h("span", {}, kwh(ctx, rest))) : null);
}

/**
 * The tiles of the "right now" row. With solar or a battery the house is grid plus solar plus battery,
 * like the energy chip, and the grid gets its own tile; with the grid alone both are the same number,
 * so only the house shows.
 */
export function liveTiles(src, prefs) {
  const items = [];
  const main = src.meters[0];
  const sun = src.solar.some((s) => s.stat_rate);
  const batt = (prefs?.energy_sources || []).some((x) => x.type === "battery" && x.stat_rate);
  if (main?.rate) {
    if (sun || batt) {
      items.push({ kind: "house", ic: "mdi:home-lightning-bolt-outline", label: "house_now", rate: main.rate });
      items.push({ kind: "grid", ic: "mdi:transmission-tower", label: "grid_now", id: main.rate });
    } else items.push({ kind: "grid", ic: "mdi:home-lightning-bolt-outline", label: "house_now", id: main.rate });
  }
  src.solar.forEach((s) => { if (s.stat_rate) items.push({ kind: "solar", ic: "mdi:solar-power-variant-outline", solar: s, id: s.stat_rate }); });
  for (const m of src.meters.slice(1)) if (m.rate) items.push({ kind: "meter", ic: "mdi:heat-pump-outline", name: m.name, id: m.rate });
  // Each battery with a power sensor (A269, #140): how much it charges or gives and how full it is.
  const batts = batterySources(prefs);
  batts.forEach((b) => { if (b.rate) items.push({ kind: "battery", ic: "mdi:home-battery-outline", battery: b, several: batts.length > 1, id: b.rate }); });
  return items;
}

/**
 * What a battery tile says (A269): the direction (negative is charging, as in livePower), the power without its
 * sign, and the charge level when one is known. Returns { dir, w } with dir a text key and w in W, or null.
 */
export function batteryNow(hass, id) {
  const st = hass?.states?.[id];
  const v = Number(st?.state);
  if (!st || !Number.isFinite(v)) return null;
  const unit = st.attributes?.unit_of_measurement;
  const w = unit === "kW" ? v * 1000 : unit === "MW" ? v * 1e6 : v;
  return { dir: Math.abs(w) < 1 ? "ef_batt_idle" : w < 0 ? "ef_batt_charging" : "ef_batt_giving", w: Math.abs(w) };
}

function liveRow(ctx, src) {
  const items = liveTiles(src, ctx.energyPrefs).map((it) => ({
    ...it,
    label: it.kind === "solar"
      ? solarName(ctx.hass, { energy: it.solar.stat_energy_from, rate: it.solar.stat_rate, name: it.solar.name }, src.solar.length > 1)
      : it.kind === "meter" ? it.name : it.kind === "battery" ? batteryName(ctx.hass, it.battery, it.several) : t(it.label),
  }));
  if (!items.length) return null;
  const row = h("div", { class: "hp-en-now" });
  const els = items.map((it) => {
    const val = h("b", {});
    const lab = h("small", {}, it.label);
    const el = h("div", { class: `hp-en-now-item ${it.kind === "solar" ? "solar" : it.kind === "battery" ? "battery" : ""}` }, icon(it.ic), h("div", {}, lab, val));
    el.val = val;
    el.lab = lab;
    row.append(el);
    return el;
  });
  row.update = (hass) => items.forEach((it, i) => {
    if (it.kind === "battery") {
      // Battery: charging or giving and the charge level under its name, the power without its sign.
      const now = batteryNow(hass, it.id);
      const soc = batterySoc(hass, ctx.energyPrefs)?.parts.find((p) => p.key === it.battery.key);
      const lab = [now ? t(now.dir) : it.label, soc ? socText(hass, soc.pct) : null].filter(Boolean).join(" · ");
      const txt = now ? watts(ctx, { state: String(now.w), attributes: { unit_of_measurement: "W" } }) : "–";
      if (els[i].lab.textContent !== lab) els[i].lab.textContent = lab;
      if (els[i].val.textContent !== txt) els[i].val.textContent = txt;
      els[i].classList.toggle("active", !!now && now.w >= 1);
      return;
    }
    // The house adds up grid, solar and battery like the energy chip.
    const w = it.kind === "house" ? livePower(hass, ctx.energyPrefs, it.rate).house : null;
    const st = it.kind === "house" ? (w == null ? null : { state: String(w), attributes: { unit_of_measurement: "W" } }) : hass.states[it.id];
    const txt = watts(ctx, st);
    if (els[i].val.textContent !== txt) els[i].val.textContent = txt;
    els[i].classList.toggle("active", Number(st?.state) > 0);
  });
  row.update(ctx.hass);
  ctx.live.push(row);
  // Its own part above Day/Week/Month, so the watts are not read as the day's numbers.
  return h("section", { class: "hp-en-live-sec" },
    h("div", { class: "hp-en-live-head" }, h("i", { class: "hp-en-pulse" }), h("span", {}, t("power_live")), h("small", {}, t("power_live_hint"))), row);
}

function rangeTitle(ctx, range, sp, offset) {
  if (range === "day") return offset === 0 ? t("today") : offset === -1 ? t("yesterday") : formatDate(ctx.hass, sp.start, { weekday: "short", day: "numeric", month: "short" });
  if (range === "week") return offset === 0 ? t("this_week") : `${formatDate(ctx.hass, sp.start, { day: "numeric", month: "short" })} – ${formatDate(ctx.hass, addDays(sp.end, -1), { day: "numeric", month: "short" })}`;
  if (range === "month") return formatDate(ctx.hass, sp.start, { month: "long", year: "numeric" });
  return String(sp.start.getFullYear());
}

/** The page. Keeps its range and step on ctx so a redraw stays where it was. */
export function energyView(ctx) {
  const st = (ctx._energy ||= { range: "day", offset: 0 });
  const root = h("div", { class: "hp-energy" });
  const body = h("div", { class: "hp-en-body" }, h("div", { class: "hp-muted small" }, t("loading")));
  const seg = h("div", { class: "hp-seg" }, RANGES.map((r) => {
    const b = h("button", { class: st.range === r ? "active" : "" }, t(`range_${r}`));
    b.addEventListener("click", () => { st.range = r; st.offset = 0; draw(); });
    return b;
  }));
  const title = h("b", { class: "hp-en-title" });
  const prevB = h("button", { class: "hp-round", "aria-label": t("previous") }, icon("mdi:chevron-left"));
  const nextB = h("button", { class: "hp-round", "aria-label": t("next") }, icon("mdi:chevron-right"));
  prevB.addEventListener("click", () => { st.offset--; draw(); });
  nextB.addEventListener("click", () => { if (st.offset < 0) { st.offset++; draw(); } });
  const src = sources(ctx);
  const liveSec = liveRow(ctx, src);
  // The live flow from the energy popup on top of today's day view (#100); it keeps running in the background.
  const flowRate = gridRate((ctx.energyPrefs?.energy_sources || []).find((x) => x.type === "grid"));
  let flowCard = null;
  if (flowRate) {
    const flow = flowGraphic(ctx, flowRate);
    flowCard = h("div", { class: "hp-card hp-en-flow" }, flow.stage);
    flowCard.update = (hs) => { if (flowCard.isConnected) flow.update(hs); };
    ctx.live.push(flowCard);
  }
  root.append(...[liveSec, h("div", { class: `hp-en-bar-top ${liveSec ? "after-live" : ""}` }, seg, h("div", { class: "hp-en-nav" }, prevB, title, nextB)), body].filter(Boolean));

  let seq = 0;
  async function draw() {
    const my = ++seq;
    seg.querySelectorAll("button").forEach((b, i) => b.classList.toggle("active", RANGES[i] === st.range));
    nextB.disabled = st.offset >= 0;
    title.textContent = rangeTitle(ctx, st.range, span(st.range, st.offset, firstWeekday(ctx.hass)), st.offset);
    body.classList.add("loading");
    let data;
    try {
      data = await loadData(ctx, st.range, st.offset);
    } catch (e) {
      if (my === seq) body.replaceChildren(h("div", { class: "hp-empty small" }, t("no_data")));
      return;
    }
    if (my !== seq || !root.isConnected && seq > 1) return;
    body.classList.remove("loading");
    const { cur, before, src: s } = data;
    const mainPrice = s.meters.length ? price(ctx, s.meters[0]) : null;
    const meterKwh = cur.imp.map(sum);
    // Money from Home Assistant's cost statistics where there are some (#67), else the current price times kWh.
    const costs = data.costs || { meters: [], gas: [] };
    const meterCosts = s.meters.map((m, i) => meterCost(costs.meters[i], meterKwh[i], price(ctx, m)));
    const cost = sum(meterCosts.map((c) => c ?? 0));
    const fromStats = costs.meters.some((c) => c != null);
    // Nothing used yet (or no statistic): the current price, as before.
    const avgPaid = fromStats ? avgPrice(cost, sum(meterKwh)) : null;
    const avg = avgPaid ?? mainPrice;
    const priceLine = avg != null ? `${money(ctx, avg)}/kWh${avgPaid != null && mainPrice != null ? ` · ${t("price_now", { p: money(ctx, mainPrice) })}` : ""}` : null;
    const solar = sum(cur.sol);
    const exported = sum(cur.exp);
    const self = sum(cur.self);
    // Own energy: straight from the roof plus what came back out of the battery.
    const own = self + sum(cur.fromBatt);
    const diff = before.use > 0.05 ? (cur.use - before.use) / before.use : null;
    const cmp = diff == null ? null : t(st.range === "day" ? "vs_yesterday" : "vs_before", { p: `${diff > 0 ? "+" : "−"}${formatNumber(ctx.hass, Math.abs(diff * 100), 0)} %` });
    const cards = [
      card("use", "mdi:lightning-bolt-outline", t("consumption"), kwh(ctx, cur.use), cmp),
      card("cost", "mdi:currency-eur", t("costs"), money(ctx, cost), priceLine),
    ];
    if (s.solar.length) {
      cards.push(card("solar", "mdi:solar-power-variant-outline", t("solar"), kwh(ctx, solar), exported > 0.01 ? t("fed_in", { v: kwh(ctx, exported) }) : null));
      cards.push(card("auto", "mdi:leaf", t("self_sufficiency"), `${formatNumber(ctx.hass, cur.use > 0 ? Math.min(100, (own / cur.use) * 100) : 0, 0)} %`, t("own_solar", { v: kwh(ctx, self) })));
    }
    if (s.gas.length) {
      // Several gas meters add up when they count in the same unit, as in gasSeries for the row.
      const g = s.gas[0];
      const gasTotal = sum(s.gas.flatMap((x, i) => (x.unit === g.unit ? cur.gas[i] : [])));
      const gasText = /kwh/i.test(g.unit) ? kwh(ctx, gasTotal) : `${formatNumber(ctx.hass, gasTotal, gasTotal < 10 ? 2 : 1)} ${g.unit}`;
      const gasCost = sum(s.gas.map((x, i) => (x.unit === g.unit ? meterCost(costs.gas[i], sum(cur.gas[i]), price(ctx, x)) ?? 0 : 0)));
      cards.push(card("gas", "mdi:fire", t("gas"), gasText, gasCost > 0 ? money(ctx, gasCost) : null));
    }
    if (data.waterCur) {
      const wc = data.waterCur;
      const l = sum(wc.litres);
      const lb = sum(data.waterBefore.litres);
      const wd = lb > 1 ? (l - lb) / lb : null;
      const sign = Math.abs(wd) < 0.005 ? "±" : wd > 0 ? "+" : "−";
      const wcmp = wd == null ? null : t(st.range === "day" ? "vs_yesterday" : "vs_before", { p: `${sign}${formatNumber(ctx.hass, Math.abs(wd * 100), 0)} %` });
      const wcard = card("water", "mdi:water-outline", t("water"), litresText(ctx.hass, l), [wc.priced ? money(ctx, wc.cost) : null, wcmp].filter(Boolean).join(" · ") || null);
      wcard.classList.add("tap");
      wcard.setAttribute("role", "button");
      wcard.addEventListener("click", () => openWater(ctx, data.water[0]));
      cards.push(wcard);
    }
    if (s.battery.length) {
      const ch = sum(cur.battCharge.map(sum));
      const dis = sum(cur.battDischarge.map(sum));
      // How full it is right now stands next to what it gave and took over the period.
      const soc = batterySoc(ctx.hass, ctx.energyPrefs);
      const sub = [soc ? `${t("battery_soc")} ${socText(ctx.hass, soc.pct)}` : null, t("charged", { v: kwh(ctx, ch) })].filter(Boolean).join(" · ");
      cards.push(card("battery", "mdi:battery-charging-outline", t("battery"), kwh(ctx, dis), sub));
    }
    if (s.meters.length > 1) {
      s.meters.forEach((m, i) => cards.push(card(`meter m${i}`, i === 0 ? "mdi:home-lightning-bolt-outline" : "mdi:heat-pump-outline", m.name, kwh(ctx, meterKwh[i]),
        meterCosts[i] != null ? money(ctx, meterCosts[i]) : null)));
    }
    // What the meters count themselves, whatever period is picked above.
    const readings = meterReadings(ctx.hass, ctx.energyPrefs);
    if (readings.length) {
      const rcard = card("meters", "mdi:counter", t("meter_readings"), readingText(ctx.hass, readings[0]), readingLabel(readings, readings[0]));
      rcard.classList.add("tap");
      rcard.setAttribute("role", "button");
      rcard.addEventListener("click", () => openMeters(ctx, readings));
      cards.push(rcard);
    }
    body.replaceChildren(...[st.range === "day" && st.offset === 0 ? flowCard : null, h("div", { class: "hp-en-cards" }, cards), chart(ctx, data, st.range), consumers(ctx, data, avg)].filter(Boolean));
    requestAnimationFrame(() => shrinkToFit(body.querySelectorAll(".hp-en-card .hp-en-big")));
  }
  draw();
  // Fresh numbers every few minutes while the page is open.
  const timer = setInterval(() => (root.isConnected ? st.offset === 0 && draw() : clearInterval(timer)), REFRESH_MS);
  return root;
}
