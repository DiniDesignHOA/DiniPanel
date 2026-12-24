// DiniPanel: the ControlRoom page: server (Proxmox), Home Assistant itself, network (UniFi), Zigbee and backups.
// Every box shows what the matching integration delivers and says what is missing when it is not there.
import { h, icon } from "./util.js";
import { boxPage } from "./pagebox.js";
import { num, live } from "./popkit.js";
import { zigbeeMapBox, zigbeeDevices, lqiClass, parents } from "./zigbeemap.js";

const DAY = 86400e3;
const tk = (e) => e?.translation_key || "";
const val = (hass, id) => (hass.formatEntityState ? hass.formatEntityState(hass.states[id]) : `${hass.states[id].state} ${hass.states[id].attributes.unit_of_measurement || ""}`.trim());

/** Entities of one integration, by device: [{ dev, name, model, by: { translation_key: entity_id } }]. */
export function devicesOf(hass, platform, want = () => true) {
  const out = new Map();
  for (const e of Object.values(hass.entities || {})) {
    if (e.platform !== platform || !hass.states[e.entity_id]) continue;
    const d = hass.devices?.[e.device_id];
    if (!d || !want(d)) continue;
    if (!out.has(d.id || e.device_id)) out.set(d.id || e.device_id, { dev: e.device_id, name: d.name_by_user || d.name || "", model: d.model || "", by: {}, ids: [] });
    const o = out.get(d.id || e.device_id);
    o.ids.push(e.entity_id);
    if (tk(e)) o.by[tk(e)] ??= e.entity_id;
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Proxmox, sorted into nodes, guests (VMs and containers) and storages. */
export function proxmox(hass) {
  const out = { nodes: [], guests: [], storages: [] };
  for (const d of devicesOf(hass, "proxmoxve")) {
    const keys = Object.keys(d.by);
    const has = (p) => keys.some((k) => k.startsWith(p));
    if (d.model === "Storage" || has("storage_")) out.storages.push(d);
    else if (d.model === "VM" || d.model === "Container" || has("vm_") || has("container_")) out.guests.push({ ...d, kind: d.model === "Container" || has("container_") ? "container" : "vm" });
    else out.nodes.push(d);
  }
  return out;
}

/** Percent of a value and its maximum, whatever their unit (both in bytes, GB …). */
const UNIT = { B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };
export function share(hass, used, total) {
  const v = (id) => { const n = num(hass, id); return n == null ? null : n * (UNIT[hass.states[id]?.attributes.unit_of_measurement] || 1); };
  const u = v(used), t = v(total);
  return u == null || !t ? null : (u / t) * 100;
}

/**
 * The state of the automatic backups: { ok, last, next, tried, level }. "bad" when the last try failed or nothing
 * succeeded for three days, "none" without any success so far.
 */
export function backupState(hass, now = Date.now()) {
  const by = {};
  for (const e of Object.values(hass.entities || {})) if (e.platform === "backup" && tk(e) && hass.states[e.entity_id]) by[tk(e)] = e.entity_id;
  const at = (k) => { const t = Date.parse(hass.states[by[k]]?.state || ""); return Number.isFinite(t) ? t : null; };
  if (!Object.keys(by).length) return null;
  const last = at("last_successful_automatic_backup"), tried = at("last_attempted_automatic_backup"), next = at("next_scheduled_automatic_backup");
  const failed = tried != null && (last == null || tried - last > 6 * 3600e3);
  return { by, last, tried, next, failed, level: last == null ? "none" : failed || now - last > 3 * DAY ? "bad" : "ok" };
}

/** Sensors that tell how worn a disk is, from the Supervisor or any other source (SMART, Scrutiny …). */
export function wearSensors(hass) {
  return Object.keys(hass.states).filter((id) => id.startsWith("sensor.") && !/vacuum|brush|filter/i.test(id)
    && (tk(hass.entities?.[id]) === "disk_life_time" || (/(ssd|disk|nvme|drive|platte|smart).*(wear|life_?time|lifetime|percentage_used|verschlei)|wearout/i.test(id) && hass.states[id].attributes.unit_of_measurement === "%")));
}

/** "Do., 24.12., 04:45": a backup may be weeks old, so the date is always there. */
export const dateTime = (t) => new Date(t).toLocaleString("de-DE", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const goto = (path) => { history.pushState(null, "", path); window.dispatchEvent(new CustomEvent("location-changed")); };
const badge = (txt, level = "") => h("span", { class: `hp-clim-badge ${level === "bad" ? "warn" : level === "warn" ? "heat" : ""}` }, txt);
const line = (l, v) => h("div", { class: "hp-vacpage-row" }, h("span", {}, l), typeof v === "string" ? h("b", {}, v) : v);
const bar = (l, pct, sub = "") => h("div", { class: `hp-vacpage-bar ${pct != null && pct >= 90 ? "low" : ""}` }, h("div", {}, h("span", {}, l), h("b", {}, pct == null ? "–" : `${Math.round(pct)} %`)),
  h("i", {}, h("u", { style: `width:${Math.max(0, Math.min(100, pct || 0))}%` })), sub ? h("small", { class: "hp-muted" }, sub) : null);
const missing = (ctx, txt, label, path) => [h("p", { class: "hp-muted" }, txt), ctx.hass.user?.is_admin ? h("button", { class: "hp-chip", onclick: () => goto(path) }, icon("mdi:open-in-new"), label) : null];

/** A part that is drawn anew only when one of its values changed. */
function part(ctx, draw) {
  const el = h("div", { class: "hp-ctl-part" });
  let sig = null;
  el.update = (hass) => {
    const parts = draw(hass).flat().filter(Boolean);
    const next = parts.map((p) => p.outerHTML).join("");
    if (next === sig) return;
    sig = next;
    el.replaceChildren(...parts);
  };
  el.update(ctx.hass);
  return el;
}

const RUN = /^(on|running|online|active)$/i;

function proxmoxPart(ctx) {
  return part(ctx, (hass) => {
    const p = proxmox(hass);
    if (!p.nodes.length && !p.guests.length) return missing(ctx, "Proxmox ist noch nicht verbunden. Mit der Integration „Proxmox VE“ siehst du hier Auslastung, VMs, Speicher und die letzte Sicherung.", "Proxmox einrichten", "/config/integrations/dashboard/add?domain=proxmoxve");
    const state = (d) => ["status", "node_status", "vm_status", "container_status"].map((k) => d.by[k]).filter(Boolean).map((id) => hass.states[id].state).find((s) => s !== "unknown");
    const out = [];
    for (const n of p.nodes) {
      const on = RUN.test(state(n) || "");
      out.push(h("div", { class: "hp-ctl-head" }, h("b", {}, n.name), badge(on ? "läuft" : "nicht erreichbar", on ? "" : "bad")));
      if (n.by.node_cpu) out.push(bar("Prozessor", num(hass, n.by.node_cpu)));
      const mem = num(hass, n.by.node_memory_percentage) ?? share(hass, n.by.node_memory, n.by.node_max_memory);
      if (mem != null) out.push(bar("Arbeitsspeicher", mem));
      const disk = share(hass, n.by.node_disk, n.by.node_max_disk);
      if (disk != null) out.push(bar("Systemplatte", disk));
      const b = n.by.node_backup_last_backup;
      if (live(hass, b)) out.push(line("Letzte Proxmox-Sicherung", dateTime(hass.states[b].state)));
      if (hass.states[n.by.node_backup_status]?.state === "on") out.push(badge("Proxmox-Sicherung meldet ein Problem", "bad"));
    }
    for (const s of p.storages) {
      const pct = num(hass, s.by.storage_used_percentage) ?? share(hass, s.by.storage_used, s.by.storage_total);
      if (pct != null) out.push(bar(`Speicher ${s.name.replace(/^storage\s*/i, "")}`, pct));
    }
    for (const g of p.guests) {
      const on = RUN.test(state(g) || "");
      const cpu = num(hass, g.by.vm_cpu ?? g.by.container_cpu), mem = num(hass, g.by.vm_memory_percentage ?? g.by.container_memory_percentage);
      out.push(line(g.name, on ? [cpu != null ? `CPU ${Math.round(cpu)} %` : null, mem != null ? `RAM ${Math.round(mem)} %` : null].filter(Boolean).join(" · ") || "läuft" : "aus"));
    }
    return out;
  });
}

function systemPart(ctx) {
  return part(ctx, (hass) => {
    const by = {};
    for (const e of Object.values(hass.entities || {})) {
      if (e.platform !== "hassio" || !hass.states[e.entity_id]) continue;
      const id = (hass.devices?.[e.device_id]?.identifiers || []).map((x) => x[1])[0];
      by[`${id}.${tk(e)}`] = e.entity_id;
    }
    const out = [line("Home Assistant", hass.config?.version || "–")];
    const disk = share(hass, by["host.disk_used"], by["host.disk_total"]);
    if (by["core.cpu_percent"]) out.push(bar("Prozessor (Home Assistant)", num(hass, by["core.cpu_percent"])));
    if (by["core.memory_percent"]) out.push(bar("Arbeitsspeicher (Home Assistant)", num(hass, by["core.memory_percent"])));
    if (disk != null) out.push(bar("Speicherplatz", disk, live(hass, by["host.disk_free"]) ? `${val(hass, by["host.disk_free"])} frei` : ""));
    const wear = wearSensors(hass).filter((id) => live(hass, id));
    for (const id of wear) out.push(bar(tk(hass.entities?.[id]) === "disk_life_time" ? "SSD-Verschleiß" : hass.states[id].attributes.friendly_name || id, num(hass, id), "0 % = neu, 100 % = geplante Lebensdauer erreicht"));
    const ups = Object.keys(hass.states).filter((id) => id.startsWith("update.") && hass.states[id].state === "on");
    out.push(line("Updates", ups.length ? badge(`${ups.length} verfügbar`, "warn") : "alles aktuell"));
    for (const id of ups.slice(0, 5)) out.push(line(" ", String(hass.states[id].attributes.title || hass.states[id].attributes.friendly_name || id)));
    if (!wear.length) out.push(h("p", { class: "hp-muted small" }, "SSD-Verschleiß: kein Wert. In einer virtuellen Maschine sieht Home Assistant die echte SSD meist nicht. Ein eigener SMART-Sensor vom Server erscheint hier von selbst oder lässt sich mit dem Stift als Zeile hinzufügen."));
    if (disk == null && hass.user?.is_admin) out.push(h("p", { class: "hp-muted small" }, "Speicherplatz und Auslastung sind in Home Assistant ab Werk ausgeschaltet. Einschalten: Einstellungen → Geräte & Dienste → Home Assistant Supervisor → Gerät „Home Assistant Host“ → deaktivierte Entitäten."));
    return out;
  });
}

/** The own network gear in UniFi: gateway, switches, access points. */
export const unifiGear = (hass) => devicesOf(hass, "unifi", (d) => /ubiquiti/i.test(d.manufacturer || "")).filter((d) => d.by.device_state || d.ids.some((id) => /^(button|update)\./.test(id)));

function unifiPart(ctx) {
  return part(ctx, (hass) => {
    const gear = unifiGear(hass);
    if (!gear.length) return missing(ctx, "Keine UniFi-Geräte gefunden.", "UniFi einrichten", "/config/integrations/dashboard/add?domain=unifi");
    const out = [];
    for (const d of gear) {
      const st = d.by.device_state || d.ids.find((id) => /^sensor\..*_state$/.test(id));
      const track = d.ids.find((id) => id.startsWith("device_tracker."));
      const up = st ? /^connected$/i.test(hass.states[st].state) : hass.states[track]?.state === "home";
      const boot = d.ids.find((id) => hass.states[id].attributes.device_class === "timestamp" || hass.states[id].attributes.device_class === "uptime");
      const t = Date.parse(hass.states[boot]?.state || "");
      const cpu = num(hass, d.by.device_cpu_utilization), mem = num(hass, d.by.device_memory_utilization), cl = num(hass, d.by.device_clients);
      out.push(h("div", { class: "hp-ctl-head" }, h("b", {}, d.name), badge(up ? "verbunden" : "getrennt", up ? "" : "bad")));
      const facts = [cl != null ? `${cl} Geräte` : null, cpu != null ? `CPU ${Math.round(cpu)} %` : null, mem != null ? `RAM ${Math.round(mem)} %` : null, Number.isFinite(t) ? `läuft seit ${Math.floor((Date.now() - t) / DAY)} Tagen` : null].filter(Boolean);
      if (facts.length) out.push(h("small", { class: "hp-muted" }, facts.join(" · ")));
    }
    const wlan = Object.values(hass.entities).filter((e) => e.platform === "unifi" && tk(e) === "wlan_clients" && live(hass, e.entity_id));
    for (const e of wlan) out.push(line(`WLAN ${(hass.states[e.entity_id].attributes.friendly_name || "").replace(/\s*(clients|geräte)$/i, "")}`, `${hass.states[e.entity_id].state} Geräte`));
    return out;
  });
}

function zigbeePart(ctx) {
  return part(ctx, (hass) => {
    const devs = Object.values(zigbeeDevices(hass));
    if (!devs.length) return missing(ctx, "Keine Geräte von Zigbee2MQTT gefunden.", "MQTT einrichten", "/config/integrations/dashboard/add?domain=mqtt");
    const ids = Object.keys(hass.states).filter((id) => /zigbee2mqtt_bridge_/.test(id));
    const conn = ids.find((id) => /^binary_sensor\..*connection_state$/.test(id)), ver = ids.find((id) => /^sensor\..*_version$/.test(id)), join = ids.find((id) => /^switch\..*permit_join$/.test(id));
    const byDev = new Map();
    for (const e of Object.values(hass.entities)) if (e.device_id && e.platform === "mqtt" && hass.states[e.entity_id] && !e.entity_id.startsWith("update.")) byDev.set(e.device_id, [...(byDev.get(e.device_id) || []), hass.states[e.entity_id].state]);
    const gone = devs.filter((d) => { const s = byDev.get(d.id); return s?.length && s.every((x) => x === "unavailable"); });
    const map = ctx.settings.s.zigbeeMap;
    const poor = map ? Object.values(parents(map)).filter((p) => lqiClass(p.lqi) === "weak").length : null;
    return [
      conn ? h("div", { class: "hp-ctl-head" }, h("b", {}, "Zigbee2MQTT"), badge(hass.states[conn].state === "on" ? "verbunden" : "getrennt", hass.states[conn].state === "on" ? "" : "bad")) : null,
      ver ? line("Version", hass.states[ver].state) : null,
      line("Geräte", String(devs.length)),
      line("Nicht erreichbar", gone.length ? badge(gone.map((d) => d.name_by_user || d.name).join(", "), "bad") : "keins"),
      poor != null ? line("Schwacher Empfang", poor ? badge(`${poor}`, "warn") : "keins") : null,
      join && hass.states[join].state === "on" ? badge("Anlernen ist offen: neue Geräte können beitreten", "warn") : null,
    ];
  });
}

function backupPart(ctx) {
  return part(ctx, (hass) => {
    const b = backupState(hass);
    if (!b) return missing(ctx, "Home Assistant liefert keine Werte zu Sicherungen.", "Sicherungen öffnen", "/config/backup");
    const size = b.by.last_successful_automatic_backup_size;
    return [
      h("div", { class: "hp-ctl-head" }, h("b", {}, "Automatische Sicherung"), badge(b.level === "ok" ? "in Ordnung" : b.level === "none" ? "noch keine" : b.failed ? "fehlgeschlagen" : "veraltet", b.level === "ok" ? "" : "bad")),
      b.last ? line("Letzte erfolgreiche", dateTime(b.last)) : null,
      b.failed ? line("Letzter Versuch", dateTime(b.tried)) : null,
      line("Nächste geplant", b.next ? dateTime(b.next) : badge("keine geplant", "warn")),
      live(hass, size) ? line("Größe", val(hass, size)) : null,
      hass.user?.is_admin ? h("button", { class: "hp-chip", dataset: { act: "backup" } }, icon("mdi:open-in-new"), "Sicherungen öffnen") : null,
    ];
  });
}

/** Whether this house has anything for the page: a server, own network gear or Zigbee2MQTT. */
export function hasControl(hass) {
  return Object.values(hass.entities || {}).some((e) => e.platform === "proxmoxve" || e.platform === "hassio") || unifiGear(hass).length > 0 || Object.keys(zigbeeDevices(hass)).length > 0;
}

export function controlPage(ctx) {
  const backup = backupPart(ctx);
  backup.addEventListener("click", (e) => { if (e.target.closest("[data-act]")) goto("/config/backup"); });
  return boxPage(ctx, {
    store: "controlBoxes",
    cls: "hp-control",
    defs: [
      { id: "proxmox", title: "Server (Proxmox)", col: "left", bar: true, lead: proxmoxPart(ctx) },
      { id: "system", title: "Home Assistant", col: "left", bar: true, lead: systemPart(ctx) },
      { id: "backup", title: "Sicherungen", col: "right", lead: backup },
      { id: "network", title: "Netzwerk (UniFi)", col: "right", lead: unifiPart(ctx) },
      { id: "zigbee", title: "Zigbee", col: "right", lead: zigbeePart(ctx) },
      { id: "zigbeemap", title: "Zigbee-Netz auf dem Grundriss", col: "wide", fixed: true, lead: zigbeeMapBox(ctx) },
    ],
  });
}
