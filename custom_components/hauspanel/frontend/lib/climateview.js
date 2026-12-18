// DiniPanel: the climate page as a wall of rooms, each with its temperature curve of the last 24 hours.
import { h, icon } from "./util.js";
import { domainOf } from "./util.js";
import { NOT_AIR, weatherPlatforms } from "./model.js";
import { openSheet } from "./dialogs.js";
import { historyChart } from "./popkit.js";

const DAY = 24 * 3600 * 1000;
const REFRESH = 5 * 60 * 1000;

/** History rows (minimal_response: s = state, lu/lc = seconds) to numeric points, oldest first. */
export function parseHistory(rows, from) {
  return (rows || [])
    .map((x) => ({ t: Math.max(from, (x.lu ?? x.lc ?? 0) * 1000), v: Number(x.s) }))
    .filter((p) => Number.isFinite(p.v) && p.t > 0)
    .sort((a, b) => a.t - b.t);
}

/** SVG path of the points in a w x hgt box, and the range it covers (padded so a flat line sits mid-height). */
export function chartPath(pts, t0, t1, w, hgt, extra = []) {
  const vals = [...pts.map((p) => p.v), ...extra];
  if (!vals.length) return { line: "", area: "", min: null, max: null };
  let min = Math.min(...vals), max = Math.max(...vals);
  if (max - min < 1) { const mid = (max + min) / 2; min = mid - 0.5; max = mid + 0.5; }
  const pad = 4;
  const X = (t) => ((t - t0) / (t1 - t0)) * w;
  const Y = (v) => pad + (1 - (v - min) / (max - min)) * (hgt - 2 * pad);
  // Stepped like a state history: a value holds until the next one comes.
  let d = "";
  pts.forEach((p, i) => {
    const x = X(p.t).toFixed(1);
    d += i === 0 ? `M${x} ${Y(p.v).toFixed(1)}` : ` L${x} ${Y(pts[i - 1].v).toFixed(1)} L${x} ${Y(p.v).toFixed(1)}`;
  });
  const last = pts[pts.length - 1];
  d += ` L${w} ${Y(last.v).toFixed(1)}`;
  const first = pts[0];
  return { line: d, area: `${d} L${w} ${hgt} L${X(first.t).toFixed(1)} ${hgt} Z`, min, max, y: Y };
}

const cache = new Map(); // entity id -> { pts, at }

async function load(hass, ids) {
  const now = Date.now();
  const need = ids.filter((id) => !cache.get(id) || now - cache.get(id).at > REFRESH);
  if (!need.length) return false;
  const from = now - DAY;
  const r = await hass.callWS({ type: "history/history_during_period", start_time: new Date(from).toISOString(), entity_ids: need, minimal_response: true, no_attributes: true });
  for (const id of need) cache.set(id, { pts: parseHistory(r?.[id], from), at: now });
  return true;
}

const num = (st) => { const v = Number(st?.state); return Number.isFinite(v) ? v : null; };

/** Every temperature and humidity sensor of a room, the one picked for the room first. Helpers of a thermostat and device temperatures (printer bed, nozzle) stay out. */
export function roomSensors(a, hass) {
  const ids = [...new Set([a.temperature, a.humidity, ...(a.sensors || []), ...(a.all || [])].filter(Boolean))];
  const out = [];
  const outdoor = weatherPlatforms(hass);
  for (const id of ids) {
    const st = hass.states[id];
    if (!st || domainOf(id) !== "sensor" || !Number.isFinite(Number(st.state))) continue;
    const dc = st.attributes?.device_class;
    if (dc !== "temperature" && dc !== "humidity") continue;
    const picked = id === a.temperature || id === a.humidity;
    const reg = hass.entities?.[id];
    if (!picked && (reg?.platform === "versatile_thermostat" || outdoor.has(reg?.platform) || NOT_AIR.test(`${st.attributes?.friendly_name || ""} ${id}`))) continue;
    out.push({ id, kind: dc, value: Number(st.state), unit: st.attributes?.unit_of_measurement || (dc === "humidity" ? "%" : "°C"), name: st.attributes?.friendly_name || id });
  }
  return out.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "temperature" ? -1 : 1));
}

/** One entry per room that has a thermometer or a thermostat. */
export function climateRooms(ctx, hass = ctx.hass) {
  return ctx.roomList().map((a) => {
    const tiles = [...new Set([...(a.tiles || []), ...(a.all || [])])];
    const clim = tiles.filter((id) => domainOf(id) === "climate" && hass.states[id]);
    const cs = clim.map((id) => hass.states[id]).find((s) => s.attributes?.temperature != null) || hass.states[clim[0]];
    const temp = num(hass.states[a.temperature]) ?? Number(cs?.attributes?.current_temperature);
    if (!Number.isFinite(temp)) return null;
    const hum = num(hass.states[a.humidity]);
    const target = cs && cs.attributes?.temperature != null ? Number(cs.attributes.temperature) : null;
    const open = tiles.some((id) => domainOf(id) === "binary_sensor" && hass.states[id]?.attributes?.device_class === "window" && hass.states[id]?.state === "on");
    const action = cs?.attributes?.hvac_action;
    return { id: a.id, name: a.name, sensors: roomSensors(a, hass), sensor: a.temperature && num(hass.states[a.temperature]) != null ? a.temperature : null, temp, hum, target: Number.isFinite(target) ? target : null, open, heating: action === "heating", auto: cs && cs.state === "auto" };
  }).filter(Boolean);
}

const f1 = (n) => n.toFixed(1).replace(".", ",");

/** The sheet behind a room card: one curve for every temperature and humidity sensor of the room. */
export function openRoomHistory(ctx, r) {
  const sheet = openSheet(ctx, { title: r.name, subtitle: "Verlauf der Sensoren", cls: "hp-clim-pop" });
  let hours = 24;
  const list = h("div", { class: "hp-clim-pop-list" });
  const tabs = [[24, "24 Std."], [168, "7 Tage"]].map(([hrs, label]) => {
    const b = h("button", { class: `hp-btn ghost${hrs === hours ? " lit" : ""}`, onclick: () => { hours = hrs; tabs.forEach((x) => x.el.classList.toggle("lit", x.hrs === hrs)); draw(); } }, label);
    return { hrs, el: b };
  });
  const draw = () => {
    const hs = ctx.hass;
    const sensors = r.sensors.map((x) => ({ ...x, value: num(hs.states[x.id]) ?? x.value }));
    list.replaceChildren();
    if (!sensors.length) { list.append(h("div", { class: "hp-muted" }, "Keine Temperatur- oder Feuchtesensoren in diesem Raum.")); return; }
    for (const s of sensors) {
      const hum = s.kind === "humidity";
      const chart = historyChart(ctx, { label: "", hours, series: [{ id: s.id, cls: hum ? "hum" : "now", area: true }], unit: s.unit === "%" ? " %" : "°", digits: hum ? 0 : 1, minSpan: hum ? 5 : 1 });
      const name = String(s.name).replace(new RegExp(r.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), "").replace(/\s+/g, " ").trim() || s.name;
      const val = hum ? `${Math.round(s.value)} %` : `${f1(s.value)}°`;
      list.append(h("div", { class: `hp-clim-pop-item ${hum ? "hum" : ""}` },
        h("div", { class: "hp-clim-pop-head" }, icon(hum ? "mdi:water-percent" : "mdi:thermometer"), h("span", {}, name), h("b", {}, val)), chart));
      chart.load(hs);
    }
  };
  sheet.body.append(h("div", { class: "hp-clim-pop-tabs" }, ...tabs.map((x) => x.el)), list);
  draw();
  return sheet;
}

function roomCard(r, hass, ctx) {
  const pts = r.sensor ? [...(cache.get(r.sensor)?.pts || [])] : [];
  if (pts.length) pts.push({ t: Date.now(), v: r.temp });
  const W = 300, H = 96, t1 = Date.now(), t0 = t1 - DAY;
  const c = pts.length > 1 ? chartPath(pts, t0, t1, W, H, r.target != null ? [r.target] : []) : null;
  const chart = h("div", { class: "hp-clim-chart" });
  if (c) {
    const tl = r.target != null ? `<line x1="0" x2="${W}" y1="${c.y(r.target).toFixed(1)}" y2="${c.y(r.target).toFixed(1)}" class="hp-clim-target"/>` : "";
    chart.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${c.area}" class="hp-clim-area"/>${tl}<path d="${c.line}" class="hp-clim-line"/></svg><span class="hp-clim-max">${f1(c.max)}°</span><span class="hp-clim-min">${f1(c.min)}°</span><span class="hp-clim-from">−24 Std.</span><span class="hp-clim-to">jetzt</span>`;
  } else {
    chart.append(h("span", { class: "hp-muted" }, r.sensor ? "Verlauf lädt …" : "Kein Raumsensor für den Verlauf"));
  }
  return h("div", { class: `hp-card hp-clim-card${r.heating ? " heating" : ""}`, dataset: { key: r.id }, role: "button", tabindex: "0",
    onclick: () => openRoomHistory(ctx, r),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openRoomHistory(ctx, r); } } },
    h("div", { class: "hp-clim-head" }, h("b", {}, r.name),
      r.open ? h("span", { class: "hp-clim-badge warn" }, icon("mdi:window-open-variant"), "Fenster offen") : null,
      r.heating ? h("span", { class: "hp-clim-badge heat" }, icon("mdi:fire"), "heizt") : r.auto ? h("span", { class: "hp-clim-badge" }, "Automatik") : null),
    h("div", { class: "hp-clim-vals" }, h("span", { class: "hp-clim-temp" }, `${f1(r.temp)}°`),
      h("span", { class: "hp-clim-sub" }, [r.target != null ? `Soll ${f1(r.target)}°` : null, r.hum != null ? `${Math.round(r.hum)} % Feuchte` : null].filter(Boolean).join(" · "))),
    chart);
}

export function climateView(ctx) {
  const root = h("div", { class: "hp-clim-wall" });
  let sig = "";
  let loading = false;
  const draw = (hass) => {
    const rooms = climateRooms(ctx, hass);
    const s = JSON.stringify(rooms) + Math.floor(Date.now() / 60000);
    if (s === sig) return;
    sig = s;
    root.replaceChildren(...(rooms.length ? rooms.map((r) => roomCard(r, hass, ctx)) : [h("div", { class: "hp-muted" }, "Keine Räume mit Temperatur gefunden.")]));
    const ids = rooms.map((r) => r.sensor).filter(Boolean);
    if (!loading && ids.length) {
      loading = true;
      load(hass, ids).then((changed) => { if (changed) { sig = ""; draw(ctx.hass); } }).catch(() => {}).finally(() => { loading = false; });
    }
  };
  root.update = draw;
  draw(ctx.hass);
  ctx.live.push(root);
  return root;
}
