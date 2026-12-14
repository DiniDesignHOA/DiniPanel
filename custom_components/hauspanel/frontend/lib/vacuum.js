// Robot vacuum popup: a small floor where the robot drives while it cleans, battery, area and time,
// suction power, and how worn the filter, brushes, mop and dust bag are.
import { h, icon, entityName, fmtState } from "./util.js";
import { openMoreInfo } from "./domains.js";
import { openSheet } from "./dialogs.js";
import { t } from "./i18n.js";
import { num, live, slotsOf, stat, hint, level, btn, moreButton, fmt, durationMin } from "./popkit.js";

const SLOTS = [
  ["battery", /_battery_level$/],
  ["status", /_status$/],
  ["area", /_cleaning_area$/],
  ["time", /_cleaning_time$/],
  ["filter", /_filter_life_level$/],
  ["brush", /_brush_life_level$/],
  ["side", /_brush_life_level_2$/],
  ["mop", /_mop_life_level$/],
  ["bag", /_dust_bag_life_level$/],
  ["pause", /^button\..*_pause_sweeping$/],
  ["resume", /^button\..*_continue_sweep$/],
  ["dust", /^button\..*_start_dust_arrest$/],
];

/**
 * The same slots by the integration's own keys (A228, #166), so they are found in any language: Home Assistant
 * names entities after the translated name, so a German Roborock has sensor.*_reinigungsbereich. From the HA
 * source (roborock/sensor.py, ecovacs/sensor.py). The battery has no key there, it is the battery sensor of the device.
 */
const KEYED = {
  roborock: { status: "status", area: "cleaning_area", time: "cleaning_time" },
  ecovacs: { area: "stats_area", time: "stats_time", filter: "lifespan_filter", brush: "lifespan_brush", side: "lifespan_side_brush" },
};

/** The sensors and buttons of a robot's device: { slot: entity_id }, by key first, English endings as before. */
/** Home Assistant's own name for a suction level, like "Max plus" for max_plus (A270); the raw value without it. */
export const fanLabel = (hass, st, f) => (st && hass?.formatEntityAttributeValue?.(st, "fan_speed", f)) || f;

export function vacuumSlots(hass, dev) {
  const out = {};
  for (const e of Object.values(hass.entities || {})) {
    if (e.device_id !== dev) continue;
    const keys = KEYED[e.platform];
    if (!keys) continue;
    for (const [slot, key] of Object.entries(keys)) if (!out[slot] && e.translation_key === key && e.entity_id.startsWith("sensor.")) out[slot] = e.entity_id;
    if (!out.battery && e.entity_id.startsWith("sensor.") && hass.states[e.entity_id]?.attributes?.device_class === "battery") out.battery = e.entity_id;
  }
  return { ...slotsOf(hass, dev, SLOTS), ...out };
}

/**
 * The cleaning choices as chips, one row each, labelled by Home Assistant, in this order per integration. All are
 * config entities and taken anyway. Checked against the sources:
 * - Roborock (A238, #145; HA core roborock/select.py): mop intensity (often with an off), mop mode, cleaning mode (B01).
 * - Dreame (A258; Tasshack/dreame-vacuum, translation_key = the property's name): cleaning mode (sweep, mop, both), water volume.
 * - Ecovacs (A258; HA core ecovacs/select.py): work mode (vacuum, mop, both), water amount.
 * Fan speed is not here: the vacuum entity's own fan_speed chips cover it.
 */
export const VACUUM_SELECTS = {
  roborock: ["mop_intensity", "mop_mode", "cleaning_mode"],
  dreame_vacuum: ["cleaning_mode", "water_volume"],
  ecovacs: ["work_mode", "water_amount"],
};
export const ROBOROCK_SELECTS = VACUUM_SELECTS.roborock;
export function vacuumSelects(hass, dev) {
  const ents = Object.values(hass.entities || {}).filter((e) => e.device_id === dev && VACUUM_SELECTS[e.platform] && !e.disabled_by
    && e.entity_id.startsWith("select.") && VACUUM_SELECTS[e.platform].includes(e.translation_key) && hass.states[e.entity_id]);
  const platform = ents[0]?.platform;
  return platform ? VACUUM_SELECTS[platform].map((k) => ents.find((e) => e.platform === platform && e.translation_key === k)?.entity_id).filter(Boolean) : [];
}
export const roborockSelects = (hass, dev) => vacuumSelects(hass, dev);

/** The vacuum entity for any entity of a robot vacuum's device. */
export function vacuumFor(hass, entityId) {
  if (entityId.startsWith("vacuum.")) return entityId;
  const dev = hass.entities?.[entityId]?.device_id;
  if (!dev) return null;
  return Object.values(hass.entities).find((e) => e.device_id === dev && e.entity_id.startsWith("vacuum."))?.entity_id || null;
}

/** vacuum.clean_area (A216, #145): Home Assistant cleans by area once a robot's segments are mapped to areas. */
export const CLEAN_AREA = 16384;

/**
 * The areas this robot can clean on its own, in the order of Home Assistant's areas: [{ id, name }]. From the
 * entity's registry options (vacuum.area_mapping, area → segments); without the feature or a mapping none.
 */
export function cleanAreas(hass, st, options) {
  if (!((st?.attributes?.supported_features || 0) & CLEAN_AREA)) return [];
  const map = options?.vacuum?.area_mapping;
  if (!map || typeof map !== "object") return [];
  return Object.values(hass?.areas || {}).filter((a) => Array.isArray(map[a.area_id]) && map[a.area_id].length)
    .map((a) => ({ id: a.area_id, name: a.name }));
}

/** The picked areas in the order they were tapped, without ones that are gone. */
export const pickedAreas = (picked, areas) => picked.filter((id) => areas.some((a) => a.id === id));

const PHASE = { cleaning: "run", returning: "home", paused: "pause", docked: "dock", idle: "idle", error: "error" };

export function openVacuum(ctx, entityId) {
  const hass = ctx.hass;
  const st = hass.states[entityId];
  if (!st) return;
  const dev = hass.entities?.[entityId]?.device_id;
  const d = hass.devices?.[dev];
  const s = dev ? vacuumSlots(hass, dev) : {};
  const name = d?.name_by_user || d?.name || st.attributes.friendly_name;
  const area = ctx.model.areaById.get(ctx.model.areaOf[entityId] || d?.area_id)?.name;

  // The floor: tiles, a dock, the robot and the trail it leaves.
  const robot = h("div", { class: "hp-vac-robot" }, h("i", { class: "eye" }), h("i", { class: "brush" }));
  const floor = h("div", { class: "hp-vac-floor" }, h("div", { class: "hp-vac-trail" }), h("div", { class: "hp-vac-dock" }), robot);
  const status = h("span", { class: "hp-app-status" });
  const what = h("div", { class: "hp-app-prog" });
  const batt = h("div", { class: "hp-vac-batt" }, h("i"), h("span"));
  const hero = h("div", { class: "hp-app-hero hp-vac-hero" }, floor, h("div", { class: "hp-app-info" }, status, what, batt));

  const sArea = stat("mdi:texture-box", t("vac_area"));
  const sTime = stat("mdi:timer-outline", t("vac_time"));
  const sFan = stat("mdi:fan", t("vac_power"));
  const stats = h("div", { class: "hp-app-stats" }, sArea, sTime, sFan);

  const fans = h("div", { class: "hp-modes hp-pk-chips" });
  const fanList = st.attributes.fan_speed_list || [];
  const fanBtns = fanList.map((f) => {
    const b = h("button", { class: "hp-chip" }, fanLabel(ctx.hass, st, f));
    b.addEventListener("click", () => ctx.hass.callService("vacuum", "set_fan_speed", { entity_id: entityId, fan_speed: f }));
    fans.append(b);
    return b;
  });

  const wear = [
    ["filter", "vac_filter", "mdi:air-filter"], ["brush", "vac_brush", "mdi:broom"], ["side", "vac_side", "mdi:fan"],
    ["mop", "vac_mop", "mdi:water"], ["bag", "vac_bag", "mdi:delete-outline"],
  ].filter(([k]) => s[k]).map(([k, label, ic]) => ({ k, el: level(t(label), ic) }));
  const wearBox = h("div", { class: "hp-pk-levels" }, h("div", { class: "hp-label" }, t("vac_wear")), ...wear.map((w) => w.el));
  const hints = h("div", { class: "hp-app-hints" });

  const sheet = openSheet(ctx, { title: name, subtitle: area, cls: "appliance vacuum" });
  const call = (svc) => ctx.hass.callService("vacuum", svc, { entity_id: entityId });
  const main = btn("mdi:play", t("vac_start"), "primary");
  const home = btn("mdi:home-import-outline", t("vac_home"));
  const dust = s.dust ? btn("mdi:delete-empty-outline", t("vac_empty")) : null;
  main.addEventListener("click", () => {
    const now = ctx.hass.states[entityId]?.state;
    if (now === "cleaning") {
      if (ctx.hass.states[entityId].attributes.supported_features & 4) call("pause");
      else if (s.pause) ctx.hass.callService("button", "press", { entity_id: s.pause });
      else call("stop");
    } else if (now === "paused" && s.resume) ctx.hass.callService("button", "press", { entity_id: s.resume });
    else call("start");
  });
  home.addEventListener("click", () => call("return_to_base"));
  dust?.addEventListener("click", () => ctx.hass.callService("button", "press", { entity_id: s.dust }));
  const foot = h("div", { class: "hp-sheet-actions hp-app-foot hp-pr-foot" }, main, home, ...(dust ? [dust] : []), moreButton(ctx, sheet, entityId, openMoreInfo));
  // Rooms to clean (A216): chips for the mapped areas, tapped in the order they are cleaned, then "Clean selected".
  const roomBox = h("div", { class: "hp-vac-rooms", hidden: true });
  let areas = [];
  let picked = [];
  const goBtn = btn("mdi:broom", t("vac_clean_picked"), "primary");
  goBtn.addEventListener("click", () => {
    const ids = pickedAreas(picked, areas);
    if (!ids.length) return;
    ctx.hass.callService("vacuum", "clean_area", { entity_id: entityId, cleaning_area_id: ids });
    picked = [];
    drawRooms();
  });
  const drawRooms = () => {
    const busy = ["cleaning", "returning"].includes(ctx.hass.states[entityId]?.state);
    roomBox.hidden = !areas.length;
    const chips = areas.map((a) => {
      const n = picked.indexOf(a.id);
      const c = h("button", { class: `hp-chip ${n >= 0 ? "active" : ""}`, disabled: busy }, n >= 0 ? h("b", {}, String(n + 1)) : icon("mdi:texture-box"), a.name);
      c.addEventListener("click", () => { picked = n >= 0 ? picked.filter((x) => x !== a.id) : [...picked, a.id]; drawRooms(); });
      return c;
    });
    goBtn.disabled = busy || !picked.length;
    roomBox.replaceChildren(h("div", { class: "hp-label" }, t("rooms")), h("div", { class: "hp-modes hp-pk-chips" }, ...chips), goBtn);
  };
  if (st.attributes.supported_features & CLEAN_AREA) {
    ctx.hass.callWS({ type: "config/entity_registry/get", entity_id: entityId })
      .then((e) => { areas = cleanAreas(ctx.hass, ctx.hass.states[entityId], e?.options); drawRooms(); })
      .catch(() => {});
  }
  // The cleaning choices (A238, A258): one row of chips per choice, labelled by Home Assistant.
  const pickRows = (dev ? vacuumSelects(hass, dev) : []).map((id) => {
    const chips = h("div", { class: "hp-modes hp-pk-chips" });
    const row = h("div", { class: "hp-vac-pick" }, h("div", { class: "hp-label" }, entityName(hass, id, name)), chips);
    row.update = (hs) => {
      const st = hs.states[id];
      const opts = st?.attributes?.options || [];
      const sig = `${opts.join("|")}#${st?.state}`;
      if (row.dataset.sig === sig) return;
      row.dataset.sig = sig;
      chips.replaceChildren(...opts.map((o) => {
        const b = h("button", { class: `hp-chip ${o === st.state ? "active" : ""}` }, fmtState(hs, { ...st, state: o }) || o);
        b.addEventListener("click", () => ctx.hass.callService("select", "select_option", { entity_id: id, option: o }));
        return b;
      }));
      row.hidden = !opts.length;
    };
    return row;
  });
  sheet.body.append(hero, stats, roomBox, fanList.length ? fans : "", ...pickRows, wear.length ? wearBox : "", hints, foot);

  const update = (hs) => {
    const v = hs.states[entityId];
    if (!v) return;
    const a = v.attributes;
    const phase = PHASE[v.state] || "idle";
    hero.dataset.phase = phase;
    const charging = /charg/i.test(hs.states[s.status]?.state || a["vacuum.status_desc"] || "") && !/complet/i.test(hs.states[s.status]?.state || a["vacuum.status_desc"] || "");
    hero.classList.toggle("charging", phase === "dock" && charging);
    status.dataset.phase = phase === "run" ? "run" : phase === "pause" ? "pause" : phase === "error" ? "fail" : phase === "dock" ? "done" : "";
    status.textContent = t({ run: "vac_run", home: "vac_home_state", pause: "vac_pause_state", dock: "vac_dock", idle: "vac_idle", error: "vac_error" }[phase]);
    const desc = live(hs, s.status) ? fmtState(hs, hs.states[s.status]) || hs.states[s.status].state : a["vacuum.status_desc"];
    what.textContent = desc && desc.toLowerCase() !== status.textContent.toLowerCase() ? desc.charAt(0).toUpperCase() + desc.slice(1) : "";
    what.hidden = !what.textContent;
    const b = num(hs, s.battery) ?? a.battery_level;
    batt.firstChild.style.width = `${b ?? 0}%`;
    batt.dataset.tone = b < 20 ? "bad" : b < 40 ? "warn" : "";
    batt.lastChild.textContent = b != null ? `${Math.round(b)} % ${charging ? "· " + t("vac_charging") : ""}` : "";
    const ar = num(hs, s.area) ?? a["vacuum.cleaning_area"] ?? a["vacuum_extend.cleaning_area"];
    sArea.set(ar != null && ar < 1000 ? `${fmt(hs, ar)} m²` : "–");
    const tm = durationMin(hs, s.time) ?? a["vacuum.cleaning_time"] ?? a["vacuum_extend.cleaning_time"];
    sTime.set(tm != null && tm < 600 ? `${Math.round(tm)} min` : "–");
    sFan.set(a.fan_speed ? fanLabel(ctx.hass, ctx.hass.states[entityId], a.fan_speed) : "–");
    fanBtns.forEach((fb, i) => fb.classList.toggle("active", fanList[i] === a.fan_speed));
    for (const r of pickRows) r.update(hs);
    const list = [];
    for (const w of wear) {
      const p = num(hs, s[w.k]);
      w.el.set(p, p == null ? "–" : `${Math.round(p)} %`, p == null ? "" : p < 10 ? "bad" : p < 25 ? "warn" : "");
      if (p != null && p < 10) list.push(hint("mdi:wrench-outline", t("vac_replace", { what: w.el.querySelector("span").textContent }), p <= 2));
    }
    if (phase === "error") list.unshift(hint("mdi:alert-circle-outline", a["vacuum.status_desc"] || t("vac_error"), true));
    hints.replaceChildren(...list);
    hints.hidden = !list.length;
    const ic = phase === "run" ? "mdi:pause" : "mdi:play";
    main.querySelector("ha-icon").icon = ic;
    main.querySelector("span").textContent = phase === "run" ? t("vac_pause") : phase === "pause" ? t("vac_resume") : t("vac_start");
    home.hidden = phase === "dock";
    if (areas.length) drawRooms();
  };
  update(hass);
  sheet.updaters.push(update);
}
