// Layouts and the building blocks they share: home status, scenes, room cards, room view, room menu.
import { isTodoKey, todoOfKey, todoCard, TODO_PREFIX } from "./todocard.js";
import { MEALS_KEY, mealsCard, mealCalendars } from "./meals.js";
import { isCardKey, cardOf, cardTile, addCardButton } from "./owncards.js";
import { isLinkKey, linkOf, linkTile, linkList, linkSub, createLink } from "./links.js";
import { fuelStations, fuelPrefs, fuelChipText, openFuel } from "./fuel.js";
import { ruleOff } from "./rules.js";
import { h, icon, formatNumber, formatTime, formatDate, bindTapHold, domainOf, entityName, isUnavailable, memo, climateCelsius, fmtState } from "./util.js";
import { windowsOf, windowState, windowAjar, windowIcon } from "./windows.js";
import { roomDoors, doorsOpen } from "./doors.js";
import { isOn, roomPresence, camerasOf, presenceSkip, roomHasContent, dedupeGroups, countedLights, trackedOf, roomClimateTemp, cardPicture, shownAreas, homeRoomKeys, roomHidden, hideMatcher, isOutsideArea } from "./model.js";
import { createTile, createSeparator, createScenePill } from "./tile.js";
import { MEDIA, entityIcon, stateText, isShade, confirmFirst } from "./domains.js";
import { watchSepRows, watchFavCols } from "./fit.js";
import { sortable } from "./drag.js";
import { t, currentLang } from "./i18n.js";
import { sideWidgets, sideShownOn, sideFolded, SIDE_DEFAULTS } from "./sidepanel.js";
import { openCalendar } from "./agenda.js";
import { openLightSheet, openClimateSheet, openEnergySheet, openMaintenanceSheet, maintenanceItems } from "./catsheets.js";
import { openSecuritySheet, openSecurity, openText } from "./securityview.js";
import { createShadeGroupTile, shadeGroupKey } from "./shades.js";
import { openSheet } from "./dialogs.js";
import { openAppliance, applianceKind, openAppliances, applianceChip, readAppliance, stateLabel, sensorsOf } from "./appliance.js";
import { openPrinter, printerForEntity, runningPrinters, printerText, printerName, printerOf } from "./printer.js";
import { nowRunning, roomAppliances, foldedPlugs, houseAppliances, applianceHide } from "./usage.js";
import { runningPowerDevices, powerDeviceText } from "./powerdevice.js";
import { carDevices, carName, carText, carTilePct, openCar } from "./car.js";
import { poolDevices, openPool, poolSlots } from "./pool.js";
import { openEnergyFlow, livePower } from "./energyflow.js";
import { openLeave, leaveItems } from "./leave.js";
import { classicPopups, openSecurityOverview, openLightOverview, openClimateOverview, openMediaOverview } from "./overviews.js";
import { playerLeads, mediaChipText } from "./media.js";
import { openDoor } from "./door.js";
import { heatPumps, heatPumpText, openHeatPump } from "./heatpump.js";
import { wallboxes, wallboxText, wallboxLabel, openWallbox } from "./wallbox.js";
import { openRoomPopup } from "./roompop.js";
import { unifiNet, networkText, openNetwork } from "./network.js";
import { babyCamera, babyMotion, babyCry, babyAreaOf, openBaby } from "./baby.js";
import { doorbells } from "./doorbell.js";
import { snapshotUrl } from "./camera.js";
import { ago, since } from "./popkit.js";
import { wasteSources, loadPickups, openWaste, whenText, chipPickups, wasteMarkKind, WASTE_MARKS, nextPickups, chipWhat } from "./waste.js";
import { noticesBlock, airLimits } from "./notices.js";
import { xmasPrefs, xmasDevices, xmasChipShown, xmasEnabled, openChristmas, xmasOnNowFilter } from "./christmas.js";
import { hasParcels, incomingParcels, deliveredParcels, parcelChipText, openParcels, shownParcels } from "./parcels.js";
import { switchLights } from "./switching.js";
import { gridRate } from "./energy.js";
import { openAway, awayText } from "./away.js";
import { greetingBlock } from "./greeting.js";
import { modeIds, modesSummary, modesText, openModes } from "./modes.js";

export const LAYOUTS = [
  { id: "grid", icon: "mdi:view-grid-outline" },
  { id: "sidebar", icon: "mdi:page-layout-sidebar-left" },
  { id: "list", icon: "mdi:format-list-bulleted" },
  { id: "phone", icon: "mdi:cellphone" },
  { id: "security", icon: "mdi:cctv" },
];

/**
 * The house-wide questions a screen asks over and over, once per room or even once per tile: which
 * devices are cars, which are wallboxes, which machines run. Each answer walks the registry, so in a
 * home with thousands of entities they are worked out once per update and shared (#47, see memo).
 */
const cars = (ctx) => memo(ctx, "cars", () => carDevices(ctx.hass));
const pools = (ctx) => memo(ctx, "pools", () => poolDevices(ctx.hass));
const pumps = (ctx) => memo(ctx, "heatPumps", () => heatPumps(ctx.hass));
const boxes = (ctx) => memo(ctx, "wallboxes", () => wallboxes(ctx.hass));
const bells = (ctx) => memo(ctx, "bells", () => doorbells(ctx.hass));
const unifi = (ctx) => memo(ctx, "unifi", () => unifiNet(ctx.hass));
const prints = (ctx, all) => memo(ctx, all ? "printersAll" : "printers", () => runningPrinters(ctx.hass, all ? { all: true } : undefined));
const babyCam = (ctx) => memo(ctx, "babyCam", () => babyCamera(ctx));

const exists = (ctx) => (k) => k.startsWith("sep:") || !!cardOf(ctx.settings.s, k) || !!ctx.hass.states[k] || (isLinkKey(k) ? !!linkOf(ctx.settings.s, k) : false) || (isTodoKey(k) ? !!ctx.hass.states[todoOfKey(k)] : false) || (k === MEALS_KEY ? mealCalendars(ctx.hass).length > 0 : false) || (k.startsWith("bby:") ? !!babyCam(ctx) : k.startsWith("wbx:") ? boxes(ctx).includes(k.slice(4)) : /^(app|prn|car|pol|bel|hpu|net):/.test(k) && !!ctx.hass.devices?.[k.slice(4)]);

/** Lights and switches of a room, for counts, dots and the power button. */
export function roomStats(ctx, area) {
  const hass = ctx.hass;
  const items = ctx.settings.arrange(`room:${area.id}`, area.tiles, exists(ctx)).items.filter((k) => !k.startsWith("sep:"));
  // Counts, dots and the power buttons take every device once: a light group added by hand stands for one
  // device, but not while its own lamps are in the room (they count, the group would double them).
  const once = dedupeGroups(hass, items);
  // A light marked "not counted" (word clock, aquarium) keeps its tile, but no count and no group
  // button takes it along, so a room with nothing else on really says "All off".
  const lights = countedLights(ctx.settings.s, once.filter((id) => domainOf(id) === "light"));
  // The power buttons and "1 of 3 on" are about lights only, never sockets, heating or anything else.
  const counted = lights;
  const on = counted.filter((id) => isOn(hass.states[id]));
  const shades = once.filter((id) => isShade(hass, id));
  // Only lights make a room card glow; sockets show as a dot of their own.
  const lightsOn = lights.filter((id) => isOn(hass.states[id])).length;
  // Meter-only sockets (fridge, network cabinet) are always on; they get no dot.
  const dotIds = [...lights, ...once.filter((id) => domainOf(id) === "switch" && !ctx.settings.s.meters?.[id])];
  return { items, lights, counted, on: on.length, total: counted.length, onIds: on, shades, lightsOn, dotIds };
}

/**
 * The lights Home counts and switches (Light chip, status line, both light popups, "All lights off"):
 * exactly what the room cards count, room by room (Other included), so a group helper that stands in for
 * hidden lamps and a light without a room are in, a light marked "not counted" is out, and a group
 * whose own lamps are counted somewhere else in the house counts (and switches) once, through its lamps.
 */
export function homeLights(ctx) {
  return homeLightRooms(ctx).flatMap((r) => r.ids);
}

/** The same lights room by room, as the light overview lists them: [{ a: room, ids }]. */
export function homeLightRooms(ctx) {
  const rooms = ctx.roomList().map((a) => ({ a, ids: roomStats(ctx, a).lights }));
  const keep = new Set(dedupeGroups(ctx.hass, [...new Set(rooms.flatMap((r) => r.ids))]));
  const seen = new Set();
  return rooms.map((r) => ({ a: r.a, ids: r.ids.filter((id) => keep.has(id) && !seen.has(id) && seen.add(id)) })).filter((r) => r.ids.length);
}

/**
 * How warm a room is: its own sensor, or else a thermostat in the room, the way the climate overview
 * and the room popup read it. The thermostat only stands in when there is no sensor, which is the
 * case for a room whose only thermometer belongs to a relay or a meter (see isDeviceTemp).
 */
export function roomTempNum(hass, area, pick) {
  const v = Number(hass.states[area.temperature]?.state);
  if (Number.isFinite(v)) return v;
  // A thermostat over 50° (a sauna) doesn't stand in; the one picked for the room's ring does (#56).
  return roomClimateTemp(hass, (area.tiles || []).filter((id) => domainOf(id) === "climate"), pick);
}

export function roomTemp(ctx, area) {
  const v = roomTempNum(ctx.hass, area, ctx.settings?.s?.roomClimate?.[area.id]);
  if (v == null) return "";
  return `${formatNumber(ctx.hass, v, ctx.settings?.s?.tempDecimal ? 1 : 0)}°`;
}

/** Turn a room (or the whole home) on or off. */
export function switchRoom(ctx, stats, on) {
  if (!stats.lights.length) return;
  switchLights(ctx, stats.lights, on);
}

/** How far a room's shades are open: { text, open, moving } or null without shades. */
function shadeState(ctx, stats) {
  const sts = stats.shades.map((id) => ctx.hass.states[id]).filter((st) => st && st.state !== "unavailable" && st.state !== "unknown");
  if (!sts.length) return null;
  const moving = sts.some((st) => st.state === "opening" || st.state === "closing");
  const pos = sts.map((st) => st.attributes.current_position ?? (st.state === "closed" ? 0 : 100));
  const avg = Math.round(pos.reduce((a, b) => a + b, 0) / pos.length);
  const text = moving ? t("shades_moving") : avg <= 0 ? t("shades_closed") : avg >= 100 ? t("shades_open") : `${avg} %`;
  return { text, open: avg > 0, moving };
}

export function onText(stats) {
  if (!stats.total) return t("no_lights");
  if (!stats.on) return t("all_off");
  return t("n_of_m_on", { n: stats.on, m: stats.total });
}

// ---------------------------------------------------------------- blocks

/** "HOME STATUS · 6 lights on at home" with Turn all on / off. */
export function statusBlock(ctx, { compact = false } = {}) {
  const big = h("div", { class: "hp-status-big" });
  const allOff = h("button", { class: "hp-btn solid" }, icon("mdi:power"), t("turn_all_off"));
  const lights = () => homeLights(ctx);
  allOff.addEventListener("click", () => switchLights(ctx, lights(), false));
  const el = h("div", { class: `hp-status ${compact ? "compact" : ""}` },
    h("div", { class: "hp-status-text" }, h("div", { class: "hp-label" }, t("home_status")), big),
    h("div", { class: "hp-status-btns" }, allOff));
  el.update = (hass) => {
    const n = lights().filter((id) => isOn(hass.states[id])).length;
    const txt = n ? t(n === 1 ? "one_light_home" : "lights_home", { n }) : t("all_lights_off");
    if (big.textContent !== txt) big.textContent = txt;
  };
  el.update(ctx.hass);
  ctx.live.push(el);
  return el;
}

/**
 * The home at a glance: round category chips (light, climate, security, energy, today) and "All lights off".
 * Each chip leads to its page where there is one.
 */
export const CAT_DEFAULTS = { light: true, climate: true, shades: true, security: true, energy: true, today: true, waste: true, parcels: true, fuel: true, maint: true, leave: true, modes: true, xmas: true, appliances: true, media: true, motion: true, away: true };

export const CAT_ORDER = ["light", "climate", "shades", "security", "energy", "today", "waste", "parcels", "appliances", "media", "motion", "fuel", "maint", "leave", "away", "modes", "xmas"];

export function homeCats(ctx) {
  const box = h("div", { class: "hp-cats" });
  const editing = !!ctx.editing;
  const show = { ...CAT_DEFAULTS, ...(ctx.settings.s.cats || {}) };
  // Only the chip that was tapped is stored, so a later change of a default reaches everyone who left that chip alone (A251).
  const setShown = (key, on) => ctx.settings.update((x) => { x.cats = { ...(x.cats || {}), [key]: on }; });
  const made = new Map();
  // In edit mode every chip shows: − hides it, + brings a hidden one back, dragging sorts them.
  const chip = (key, ic, label, onTap) => {
    if (!show[key] && !editing) return null;
    const val = h("small", {});
    const el = h("div", { class: `hp-cat ${key} ${show[key] ? "" : "is-hidden"}`, role: onTap ? "button" : null, tabindex: onTap ? "0" : null, dataset: { key } },
      h("span", { class: "hp-cat-ic" }, icon(ic)), h("div", { class: "hp-cat-text" }, h("b", {}, label), val));
    if (onTap) el.addEventListener("click", () => !ctx.editing && onTap());
    const tgl = h("button", { class: `hp-edit-minus ${show[key] ? "" : "plus"}`, "aria-label": show[key] ? t("hide") : t("show") }, icon(show[key] ? "mdi:minus" : "mdi:plus"));
    tgl.addEventListener("pointerdown", (e) => e.stopPropagation());
    tgl.addEventListener("click", (e) => { e.stopPropagation(); setShown(key, !show[key]); });
    el.append(tgl);
    el.val = val;
    made.set(key, el);
    return el;
  };
  const m = ctx.model;
  const lights = () => homeLights(ctx);
  const climates = m.all.filter((id) => id.startsWith("climate."));
  // Each chip can be switched off per panel (Settings → Home, or − in edit mode); a tap always opens a popup.
  const light = chip("light", "mdi:lightbulb-outline", t("cat_light"), () => (classicPopups(ctx) ? openLightSheet(ctx, lights) : openLightOverview(ctx, lights, () => openLightSheet(ctx, lights), () => homeLightRooms(ctx))));
  const climate = climates.length ? chip("climate", "mdi:thermometer", t("climate"), () => openClimatePopup(ctx, climates)) : null;
  const sec = m.security.length ? chip("security", "mdi:shield-outline", t("security"), () => (classicPopups(ctx) ? openSecuritySheet(ctx) : openSecurityOverview(ctx, () => openSecuritySheet(ctx)))) : null;
  const grid = ctx.energyPrefs?.energy_sources?.find((x) => x.type === "grid");
  const rate = gridRate(grid);
  const energy = rate && !ruleOff(ctx, "energy") ? chip("energy", "mdi:lightning-bolt-outline", t("energy"), () => openEnergyFlow(ctx, rate)) : null;
  const hasAgenda = ctx.agenda.calendars().length;
  const today = hasAgenda ? chip("today", "mdi:calendar-blank-outline", t("today"), () => openCalendar(ctx)) : null;
  // Waste: only when a waste calendar is there, and on Home only the day before and on the day of a pickup.
  const hasWaste = (() => { const w = wasteSources(ctx.hass, ctx.settings.s.hide); return w.calendars.length + w.sensors.length > 0; })();
  const waste = hasWaste ? chip("waste", "mdi:delete-variant", t("waste"), () => openWaste(ctx, ctx._waste?.list || [])) : null;
  // Parcels: only with a parcel integration, and on Home only while one is coming or just came.
  const parcels = hasParcels(ctx.hass) ? chip("parcels", "mdi:package-variant-closed", t("parcels"), () => openParcels(ctx)) : null;
  // Fuel prices: only with the Tankerkönig integration; on by default, and hidden only by hand (#178).
  const fuel = fuelStations(ctx.hass).length ? chip("fuel", "mdi:gas-station", t("fuel"), () => openFuel(ctx)) : null;
  // The household machines: no chip at all in a house without one, and on Home only while something
  // runs or waits to be emptied (#102).
  const machines = () => houseAppliances(ctx.hass, undefined, applianceHide(ctx));
  const appliances = machines().length ? chip("appliances", "mdi:washing-machine", t("appliances"), () => openAppliances(ctx)) : null;
  // Media (A255, #183): what is playing and where; only in a house with players.
  const players = () => playerLeads(ctx.hass, m.media.filter((id) => id.startsWith("media_player.")));
  const mediaRoom = (id) => m.areaById.get(m.areaOf[id])?.name || null;
  const media = players().length ? chip("media", "mdi:music-note-outline", t("tab_media"), () => openMediaOverview(ctx, players)) : null;
  // In how many rooms someone is right now.
  const motionRooms = (hs) => motionList(m.areas.filter((a) => a.id !== "_other" && !roomHidden(ctx.settings.s, a.id)).map((a) => ({
    id: a.id, name: a.name, icon: a.icon, p: roomPresence(hs, a, trackedOf(ctx), camerasOf(ctx), presenceSkip(ctx, a.id)) })));
  const motion = (show.motion || editing) && motionRooms(ctx.hass).length ? chip("motion", "mdi:motion-sensor", t("motion"), () => openMotion(ctx, motionRooms)) : null;
  // Holiday mode and "forgotten on leaving" (DiniPanel): Home Assistant runs both, see away.py.
  const away = ctx.away ? chip("away", "mdi:palm-tree", "Urlaub", () => openAway(ctx)) : null;
  // Maintenance only shows up when something needs looking after.
  const maint = chip("maint", "mdi:wrench-outline", t("maintenance"), () => openMaintenanceSheet(ctx));
  // Christmas: only when switched on (Settings → Home), and on Home only in Christmas time or while one of its devices is on.
  const xmasIds = () => xmasDevices(ctx.hass, xmasPrefs(ctx.settings.s));
  const xmas = xmasEnabled(ctx.settings.s) ? chip("xmas", "mdi:pine-tree", t("xm_title"), () => openChristmas(ctx)) : null;
  const leave = ruleOff(ctx, "leave") ? null : chip("leave", "mdi:home-export-outline", t("leave_chip"), () => openLeave(ctx));
  // Every window shade in the house: how many are open; the popup moves all or each.
  const allShades = m.all.filter((id) => isShade(ctx.hass, id));
  const shades = allShades.length ? chip("shades", "mdi:blinds-horizontal", t("shades"), () => ctx.openShades({ title: t("whole_house"), ids: allShades })) : null;
  // Modes: switches and helpers picked by hand (a guest or party mode). No chip while none of them is picked.
  const modeList = modeIds(ctx.settings.s);
  const modes = modesSummary(ctx.hass, modeList) ? chip("modes", "mdi:toggle-switch-variant", t("modes"), () => openModes(ctx)) : null;
  // Own order first, then the rest in the default order.
  const order = [...(ctx.settings.s.catOrder || []).filter((k) => CAT_ORDER.includes(k)), ...CAT_ORDER];
  const placed = new Set();
  for (const k of order) {
    if (placed.has(k) || !made.has(k)) continue;
    placed.add(k);
    box.append(made.get(k));
  }
  sortable(box, { onDrop: (keys) => ctx.settings.update((x) => { x.catOrder = keys; }) });
  let maintAt = 0;
  let leaveAt = 0;
  // "All lights off" lives in the Light chip's popup; no big button on Home.
  box.update = (hass) => {
    const n = lights().filter((id) => isOn(hass.states[id])).length;
    if (light) {
      light.val.textContent = n ? t("n_on", { n }) : t("all_off");
      light.classList.toggle("active", n > 0);
    }
    if (climate) {
      const c = climateSummary(ctx, hass, climates);
      climate.val.textContent = c.heating ? t("n_heating", { n: c.heating }) : c.range;
      climate.classList.toggle("active", c.heating > 0);
    }
    if (sec) {
      const s = openSecurity(ctx, hass);
      const open = s.unlocked.length + s.open.length;
      // "2 open, 1 tilted" where a window knows the difference (#95).
      sec.val.textContent = open ? openText(s) : t("all_closed_short");
      sec.classList.toggle("alert", open > 0);
      sec.classList.toggle("ok", !open);
    }
    if (energy) {
      // The grid (negative while feeding in) or, if chosen, what the whole house uses with solar and battery.
      const live = livePower(hass, ctx.energyPrefs, rate);
      const w = (ctx.settings.s.energyChip === "house" ? live.house : live.grid) ?? NaN;
      energy.val.textContent = Number.isFinite(w) ? (Math.abs(w) >= 1000 ? `${formatNumber(hass, w / 1000, 1)} kW` : `${formatNumber(hass, w, 0)} W`) : "–";
    }
    if (maint && Date.now() - maintAt > 30000) {
      maintAt = Date.now();
      const k = maintenanceItems(ctx, hass).count;
      maint.hidden = !k && !editing;
      maint.val.textContent = t("n_notes", { n: k });
    }
    if (shades) {
      const live = allShades.map((id) => hass.states[id]).filter((st) => st && st.state !== "unavailable" && st.state !== "unknown");
      const pos = (st) => st.attributes.current_position ?? (st.state === "closed" ? 0 : 100);
      const open = live.filter((st) => pos(st) > 0).length;
      const moving = live.some((st) => st.state === "opening" || st.state === "closing");
      shades.val.textContent = moving ? t("shades_moving") : !open ? t("all_closed_short") : open === live.length ? t("all_open_short") : t("n_of_m_open", { n: open, m: live.length });
      shades.classList.toggle("active", open > 0);
      shades.firstChild.firstChild.icon = moving ? "mdi:unfold-more-horizontal" : open ? "mdi:blinds-horizontal" : "mdi:blinds-horizontal-closed";
    }
    if (leave && Date.now() - leaveAt > 5000) {
      leaveAt = Date.now();
      const k = leaveItems(ctx, hass).count;
      leave.val.textContent = k ? t("leave_n_todo", { n: k }) : t("leave_ready");
    }
    if (xmas) {
      const ids = xmasIds();
      const ok = ids.filter((id) => !isUnavailable(hass.states[id]));
      const n = ok.filter((id) => isOn(hass.states[id])).length;
      xmas.hidden = !xmasChipShown(hass, ids, new Date(), xmasPrefs(ctx.settings.s)) && !editing;
      xmas.val.textContent = !ids.length ? t("xm_chip_none") : n ? t("ov_n_of_m", { n, m: ok.length }) : t("all_off");
      xmas.classList.toggle("active", n > 0);
    }
    if (parcels) {
      const coming = shownParcels(ctx, incomingParcels(hass));
      const done = shownParcels(ctx, deliveredParcels(hass));
      parcels.hidden = !coming.length && !done.length && !editing;
      parcels.val.textContent = parcelChipText(hass, coming, done) || "–";
      parcels.classList.toggle("active", coming.some((p) => p.status === "out_for_delivery" || p.status === "at_pickup_point"));
      parcels.classList.toggle("alert", coming.some((p) => p.status === "problem"));
    }
    if (media) {
      const c = mediaChipText(hass, players(), mediaRoom);
      media.val.textContent = c.text;
      media.classList.toggle("active", c.on > 0);
    }
    if (motion) {
      const k = motionRooms(hass).filter((r) => r.here).length;
      motion.val.textContent = k ? t(k === 1 ? "one_room" : "n_rooms", { n: k }) : t("motion_quiet");
      motion.classList.toggle("active", k > 0);
    }
    if (away) {
      away.val.textContent = awayText(ctx.away.data);
      away.classList.toggle("active", !!ctx.away.data?.config?.vacation?.on);
    }
    if (appliances) {
      const list = machines().map((a) => ({ name: a.name, ...readAppliance(hass, sensorsOf(hass, a.dev)) }));
      const c = applianceChip(list, ctx.settings.s.appliancesAlways === true);
      appliances.hidden = !c.show && !editing;
      appliances.val.textContent = c.text;
      appliances.classList.toggle("active", !!c.active);
      appliances.classList.toggle("alert", !!c.alert);
    }
    if (modes) {
      const sum = modesSummary(hass, modeList);
      modes.val.textContent = modesText(hass, sum);
      modes.classList.toggle("active", !!sum?.on.length);
    }
    if (fuel) fuel.val.textContent = fuelChipText(hass, fuelPrefs(ctx.settings.s));
    if (today) {
      const k = ctx.agenda.todayEvents().length;
      today.val.textContent = k ? t("n_events", { n: k }) : t("nothing_today");
    }
    if (waste) {
      // The pickups are fetched every half hour (and once the day changes or the hide rules do), shared by every redraw.
      const c = ctx._waste;
      const day = new Date().toDateString();
      const hide = JSON.stringify(ctx.settings.s.hide || {});
      if (!c || (Date.now() - c.at > 1800e3 || c.day !== day || c.hide !== hide) && !c.loading) {
        ctx._waste = { ...(c || { list: [] }), at: Date.now(), day, hide, loading: true };
        loadPickups(hass, (cal, start, end) => hass.callApi("GET", `calendars/${cal}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`), { hide: ctx.settings.s.hide })
          .then((list) => { ctx._waste = { list, at: Date.now(), day, hide, loading: false }; box.update(ctx.hass); })
          .catch(() => { ctx._waste = { ...ctx._waste, loading: false }; });
      }
      const list = ctx._waste?.list || [];
      const soonDays = chipPickups(list, ctx.settings.s.wasteDone);
      // Set to stay, the chip is on Home all the time and names the next pickup, but it only stands
      // out from the day before — otherwise it would shout about a pickup that is a week away (#108).
      const always = ctx.settings.s.wasteAlways === true;
      const shownDays = always ? nextPickups(list, ctx.settings.s.wasteDone) : soonDays;
      const first = shownDays[0];
      const same = first ? shownDays.filter((p) => p.key === first.key) : [];
      waste.hidden = !first && !editing;
      waste.classList.toggle("active", !!soonDays[0]);
      if (first) {
        waste.val.textContent = `${whenText(hass, first.day)}: ${chipWhat(same)}`;
        waste.style.setProperty("--bin", first.color);
      } else waste.val.textContent = list[0] ? whenText(hass, list[0].day) : "–";
      // An edge, red on the day and orange the day before, and a slow blink if asked for (#101).
      // In lite mode the stylesheet stops every animation anyway, as does reduced motion.
      const markMode = WASTE_MARKS.includes(ctx.settings.s.wasteMark) ? ctx.settings.s.wasteMark : "off";
      const binMark = markMode === "off" ? "" : wasteMarkKind(soonDays);
      waste.classList.toggle("bin-today", binMark === "today");
      waste.classList.toggle("bin-tomorrow", binMark === "tomorrow");
      waste.classList.toggle("bin-blink", !!binMark && markMode === "blink");
    }
  };
  box.update(ctx.hass);
  ctx.live.push(box);
  return box;
}

/** "SCENES 3" and the scene strip. */
export function scenesBlock(ctx, container, autoScenes, label) {
  const { items, hidden } = ctx.settings.arrange(container, autoScenes, exists(ctx));
  if (!items.length && !ctx.editing) return null;
  const box = h("div", { class: "hp-scenes", dataset: { container } });
  for (const id of items) box.append(createScenePill(ctx, id, container));
  sortable(box, { onDrop: (keys) => ctx.settings.setOrder(container, keys), axis: "x" });
  return h("div", { class: "hp-scenes-block" },
    h("div", { class: "hp-label" }, t("scenes"), h("span", { class: "hp-count" }, String(items.length))),
    h("div", { class: "hp-scenes-wrap" }, box,
      h("div", { class: "hp-edit-tools inline" },
        h("button", { class: "hp-chip", onclick: () => ctx.openAdd(container, autoScenes, ["scene", "script"]) }, icon("mdi:plus"), t("add_scenes")),
        hidden.length ? h("button", { class: "hp-chip", onclick: () => ctx.openHidden(container, hidden, label) }, icon("mdi:eye-off-outline"), String(hidden.length)) : null)));
}

const NEXT_SIZE_ICON = { 1: "mdi:arrow-expand-horizontal", w: "mdi:arrow-expand", 2: "mdi:arrow-collapse" };

/** Room and summary cards on Home: normal, wide or big, set with the resize button in edit mode. */
function applyCardSize(ctx, el, key) {
  const size = ctx.settings.size(key);
  el.classList.toggle("wide", size === "w");
  el.classList.toggle("big", size === 2);
  const b = h("button", { class: "hp-edit-resize", "aria-label": t("resize"), title: t("resize") }, icon(NEXT_SIZE_ICON[size] || NEXT_SIZE_ICON[1]));
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    ctx.settings.cycleSize(key);
  });
  el.append(b);
}

/** Favourites: four sizes in a finer grid (columns of half a card, rows of half a card). */
const FAV_SIZES = ["2x2", "2x1", "4x1", "4x2"];
/** A list card can also be made taller: three and four rows, and four rows wide (#85). */
const LIST_SIZES = ["2x2", "2x1", "4x1", "4x2", "2x3", "4x3", "4x4"];

/**
 * The sizes a card offers. Taller sizes only make sense where there is a list to show more of — a
 * to-do list or Today. On a 4×2 card you could see about one entry (#85).
 */
export const favSizesFor = (key) => (/^todo:/.test(String(key)) || key === "card:today" || key === "card:meals" ? LIST_SIZES : FAV_SIZES);

function favSize(ctx, el, key) {
  const sizes = favSizesFor(key);
  // Rooms start small (one line); devices as a card.
  const size = ctx.settings.s.favSizes?.[key] || (key.startsWith("room:") ? "2x1" : "2x2");
  el.classList.remove("wide", "big", "size2");
  el.classList.add(`fs-${size}`);
  el.classList.toggle("short", size.endsWith("x1"));
  // A device on its own: its room goes in front of the state ("Küche · 71 %"), so it is clear which lamp it is.
  const st = el.querySelector(":scope > .hp-tile-text .hp-tile-state");
  const room = !key.startsWith("room:") && ctx.model.areaById.get(ctx.model.areaOf[key])?.name;
  if (st && room) st.dataset.room = room;
  el.querySelector(":scope > .hp-edit-resize")?.remove();
  const b = h("button", { class: "hp-edit-resize hp-fav-size", "aria-label": t("resize"), title: t("resize") }, h("span", {}, size.replace("x", "×")));
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const next = sizes[(sizes.indexOf(size) + 1) % sizes.length];
    ctx.settings.update((x) => { x.favSizes = { ...(x.favSizes || {}), [key]: next }; });
  });
  el.append(b);
}

/** The symbol and the word for what a room sees (A207). */
export const PRESENCE_LOOK = {
  person: ["mdi:account", "rp_motion_now"],
  car: ["mdi:car", "rp_motion_car"],
  animal: ["mdi:paw", "rp_motion_pet"],
};

/**
 * The rooms with a presence or motion sensor for the Motion chip (#183): where someone is first, then where a car or
 * an animal is seen, then the quiet ones, the most recently quiet on top. [{ id, name, icon, p }] → with `here`.
 */
export function motionList(rooms) {
  const rank = (r) => (r.here ? 0 : r.p.on ? 1 : 2);
  return rooms.filter((r) => r.p).map((r) => ({ ...r, here: r.p.on && (r.p.kind || "person") === "person" }))
    .sort((a, b) => rank(a) - rank(b) || (b.p.on ? 0 : b.p.since - a.p.since) || a.name.localeCompare(b.name));
}

/** The Motion chip's popup: every such room, live; a tap opens the room. */
function openMotion(ctx, roomsNow) {
  const sheet = openSheet(ctx, { title: t("motion"), cls: "qsheet" });
  const list = h("div", { class: "hp-qlist" });
  sheet.body.append(list);
  let sig = "";
  const draw = (hass) => {
    const rooms = roomsNow(hass);
    // Redrawn when something changes or a minute has passed, not with every state in the house.
    const next = `${Math.floor(Date.now() / 60000)}|${rooms.map((r) => `${r.id}${r.p.on}${r.p.kind}${r.p.since}`).join()}`;
    if (next === sig) return;
    sig = next;
    list.replaceChildren(...rooms.map((r) => {
      const row = h("div", { class: `hp-qrow ${r.here ? "on" : ""}`, role: "button", tabindex: "0" },
        h("span", { class: "hp-qrow-ic" }, icon(r.p.on ? PRESENCE_LOOK[r.p.kind]?.[0] || "mdi:account" : r.icon || "mdi:texture-box")),
        h("div", { class: "hp-qrow-text" }, h("b", {}, r.name),
          h("small", {}, r.p.on ? t(PRESENCE_LOOK[r.p.kind]?.[1] || "rp_motion_now") : r.p.since ? t("motion_quiet_for", { d: since(r.p.since) }) : t("motion_quiet"))));
      row.addEventListener("click", () => openRoomPopup(ctx, r.id));
      return row;
    }));
  };
  draw(ctx.hass);
  sheet.updaters.push(draw);
}

/** The little badge on a room card, in the room list and on the phone. */
export const presenceBadge = () => h("span", { class: "hp-presence", hidden: true, title: t("rp_motion_now") }, icon("mdi:account"));

/** Show it or hide it, and let it say what is there. */
export function setPresence(el, p) {
  el.hidden = !p?.on;
  if (!p?.on) return;
  const [ic, word] = PRESENCE_LOOK[p.kind] || PRESENCE_LOOK.person;
  el.classList.toggle("seen-car", p.kind === "car");
  el.classList.toggle("seen-animal", p.kind === "animal");
  el.title = t(word);
  el.setAttribute("aria-label", t(word));
  if (el.firstChild) el.firstChild.icon = ic;
}

function editMinus(ctx, container, key) {
  const b = h("button", { class: "hp-edit-minus", "aria-label": t("hide") }, icon("mdi:minus"));
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    ctx.hideItem(container, key);
  });
  return b;
}

/** A room's name on its card. Too long for the space next to the buttons, it is cut ("…"), set smaller, or wraps onto a
 *  second line (Settings → Rooms); a single word that still doesn't fit is cut after all. */
function roomName(ctx, area) {
  const mode = ctx.settings?.s?.roomNames || "cut";
  const name = h("div", { class: "hp-roomcard-name", lang: currentLang() }, area.name);
  if (mode === "cut" || typeof ResizeObserver !== "function") return name;
  name.fit = () => {
    name.classList.remove("one");
    name.style.fontSize = "";
    if (!name.clientWidth) return;
    // Two lines (A232): a long word breaks onto the second line, but not in a line too narrow for more than
    // two or three letters, where "H" over "a…" says less than "Ha…".
    if (mode !== "shrink" && mode !== "cut" && name.clientWidth < parseFloat(getComputedStyle(name).fontSize) * 3.4
      && name.textContent.split(/\s+/).some((w) => w.length > 3)) { name.classList.add("one"); return; }
    if (name.scrollWidth <= name.clientWidth) return;
    if (mode === "shrink") {
      const size = parseFloat(getComputedStyle(name).fontSize);
      // A little air against rounding; never below 80 %, beyond that the name is cut after all.
      name.style.fontSize = `${Math.max(size * 0.8, (size * name.clientWidth * 0.97) / name.scrollWidth).toFixed(1)}px`;
    } else if (getComputedStyle(name).overflowWrap !== "anywhere") name.classList.add("one");
  };
  new ResizeObserver(() => name.fit()).observe(name);
  // The font may arrive after the first measure and change the width of the text.
  document.fonts?.ready.then(() => name.fit());
  return name;
}

/** A room on Home: icon, power, "1 of 3 on", a dot per light, temperature. */
function roomCard(ctx, area, container) {
  const ic = h("div", { class: "hp-tile-icon" }, icon(area.icon || "mdi:texture-box"));
  const power = h("button", { class: "hp-power", "aria-label": t("power") }, icon("mdi:power"));
  const shadeBtn = h("button", { class: "hp-power hp-shade-btn", "aria-label": t("shades") }, icon("mdi:blinds-horizontal"));
  const shadeInfo = h("span", { class: "hp-shade-info" }, icon("mdi:blinds-horizontal"), h("span", {}));
  const sub = h("div", { class: "hp-sub" });
  const dots = h("div", { class: "hp-dots" });
  const flame = h("span", { class: "hp-act small", hidden: true, title: t("heating_now") }, icon("mdi:fire"));
  // Someone in the room (presence sensor; motion only without one), for people who switched it on.
  const pres = presenceBadge();
  const temp = h("div", { class: "hp-roomcard-temp" }, pres, shadeInfo, flame, h("span", { class: "hp-temp-val" }));
  const name = roomName(ctx, area);
  // Icon and temperature on top; name, what is on and a bar per light below, the buttons bottom right.
  const el = h("div", { class: `hp-card hp-roomcard names-${ctx.settings?.s?.roomNames || "cut"}`, dataset: { key: `room:${area.id}` }, role: "button", tabindex: "0" },
    h("div", { class: "hp-roomcard-top" }, ic, temp),
    h("div", { class: "hp-roomcard-bottom" },
      h("div", { class: "hp-roomcard-info" }, name, sub, dots),
      h("div", { class: "hp-roomcard-btns" }, shadeBtn, power)),
    editMinus(ctx, container, `room:${area.id}`));
  let stats;
  power.addEventListener("pointerdown", (e) => e.stopPropagation());
  power.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!ctx.editing) switchRoom(ctx, stats, !stats.on);
  });
  shadeBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
  shadeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (ctx.editing) return;
    if (!stats.shades.length) return;
    ctx.openShades({ title: area.name, ids: stats.shades });
  });
  // Tap opens the room page; holding opens the room at a glance.
  // Tap: the room popup (or the room page, see Settings); holding opens the other one.
  bindTapHold(el, { canStart: () => !ctx.editing, tap: () => ctx.tapRoom(area.id), hold: () => ctx.holdRoom(area.id) });
  // The picture set on the area in HA behind the card (Settings → Rooms), under a shade so the text stays readable.
  const pic = ctx.settings?.s?.roomPics ? cardPicture(area.picture) : null;
  if (pic) {
    el.classList.add("pic");
    el.style.setProperty("--hp-room-pic", `url(${JSON.stringify(pic)})`);
  }
  el.update = (hass) => {
    stats = roomStats(ctx, area);
    el.classList.toggle("lit", stats.lightsOn > 0);
    el.classList.toggle("idle", !stats.on);
    sub.textContent = onText(stats);
    power.hidden = !stats.lights.length;
    const sig = stats.dotIds.slice(0, 8).map((id) => (isOn(hass.states[id]) ? 1 : 0)).join("");
    if (dots.dataset.sig !== sig) {
      dots.dataset.sig = sig;
      dots.replaceChildren(...[...sig].map((c) => h("i", { class: c === "1" ? "on" : "" })));
    }
    temp.lastChild.textContent = roomTemp(ctx, area);
    setPresence(pres, ctx.prefs?.roomMotion ? roomPresence(hass, area, trackedOf(ctx), camerasOf(ctx), presenceSkip(ctx, area.id)) : null);
    flame.hidden = !area.tiles.some((id) => id.startsWith("climate.") && ["heating", "preheating"].includes(hass.states[id]?.attributes.hvac_action));
    const sh = shadeState(ctx, stats);
    shadeBtn.hidden = !sh;
    shadeInfo.hidden = !sh;
    if (sh) {
      const ico = sh.moving ? "mdi:unfold-more-horizontal" : sh.open ? "mdi:blinds-horizontal" : "mdi:blinds-horizontal-closed";
      shadeInfo.firstChild.icon = ico;
      shadeBtn.firstChild.icon = ico;
      shadeBtn.title = t("shades");
      shadeInfo.lastChild.textContent = sh.text;
    }
  };
  el.update(ctx.hass);
  ctx.live.push(el);
  return el;
}

function securityCard(ctx, container) {
  const big = h("div", { class: "hp-card-big" });
  const sub = h("div", { class: "hp-sub" });
  const ic = h("div", { class: "hp-tile-icon" }, icon("mdi:shield-check-outline"));
  const el = h("div", { class: "hp-card hp-sumcard security", dataset: { key: "card:security" }, role: "button" },
    h("div", { class: "hp-card-label" }, ic, t("security")), big, sub, editMinus(ctx, container, "card:security"));
  bindTapHold(el, { canStart: () => !ctx.editing, tap: () => ctx.goTab("security") });
  el.update = (hass) => {
    const sec = ctx.securityItems();
    const { unlocked, open, tilted } = openSecurity(ctx, hass);
    const issues = unlocked.length + open.length;
    const wide = open.length - (tilted?.length || 0);
    big.textContent = issues ? t("needs_attention") : t("everything_secure");
    sub.textContent = issues
      ? [unlocked.length ? t("unlocked_n", { n: unlocked.length }) : null, wide ? t("open_n", { n: wide }) : null,
        tilted?.length ? t("n_tilted", { n: tilted.length }) : null].filter(Boolean).join(" · ")
      : t("monitored_n", { n: sec.length });
    ic.querySelector("ha-icon").icon = issues ? "mdi:shield-alert-outline" : "mdi:shield-check-outline";
    el.classList.toggle("alert", issues > 0);
  };
  el.update(ctx.hass);
  ctx.live.push(el);
  return el;
}

/**
 * What the Climate chip and the climate card say (A224), worked out once so they never differ: how many
 * thermostats heat or cool, the rooms where it heats (each once, in the order of the thermostats), and the span
 * of the room temperatures ("19–23°", empty without one).
 */
export function climateSummary(ctx, hass, climates) {
  const m = ctx.model;
  const act = (id) => hass.states[id]?.attributes?.hvac_action;
  const heatingIds = climates.filter((id) => ["heating", "preheating"].includes(act(id)));
  const rooms = [];
  for (const id of heatingIds) {
    const a = m.areaById?.get(m.areaOf?.[id]);
    const name = a?.name || t("other");
    if (!rooms.includes(name)) rooms.push(name);
  }
  // The same rooms as the climate popup (A271): none outside, and never the sensor picked for the weather.
  const s = ctx.settings.s;
  const temps = shownAreas(m, s).filter((a) => !isOutsideArea(a))
    .map((a) => roomTempNum(hass, s.weatherTemp && a.temperature === s.weatherTemp ? { ...a, temperature: null } : a, s.roomClimate?.[a.id])).filter((v) => { const c = climateCelsius(hass, v); return c != null && c > -25 && c < 60; });
  const range = temps.length ? `${formatNumber(hass, Math.min(...temps), 0)}–${formatNumber(hass, Math.max(...temps), 0)}°` : "";
  return { heating: heatingIds.length, cooling: climates.filter((id) => act(id) === "cooling").length, rooms, range };
}

/** Room names in a short line: the first two, then "+n" (A224). */
export const shortRooms = (rooms, max = 2) => (rooms.length > max ? `${rooms.slice(0, max).join(", ")} +${rooms.length - max}` : rooms.join(", "));

/** The climate popup behind the chip and the card: classic list or the overview, as set under Look. */
export function openClimatePopup(ctx, climates) {
  if (!climates.length) return;
  if (classicPopups(ctx)) openClimateSheet(ctx, climates);
  else openClimateOverview(ctx, climates, () => openClimateSheet(ctx, climates));
}

function climateCard(ctx, container) {
  const big = h("div", { class: "hp-card-big" });
  const sub = h("div", { class: "hp-sub" });
  const el = h("div", { class: "hp-card hp-sumcard climate", dataset: { key: "card:climate" }, role: "button" },
    h("div", { class: "hp-card-label" }, h("div", { class: "hp-tile-icon" }, icon("mdi:thermometer")), t("climate")), big, sub, editMinus(ctx, container, "card:climate"));
  const climates = () => ctx.model.all.filter((id) => id.startsWith("climate."));
  // Like the Climate chip: the whole house's climate popup, not one thermostat.
  bindTapHold(el, { canStart: () => !ctx.editing, tap: () => openClimatePopup(ctx, climates()) });
  // Says what the chip says (A224): how many heat and in which rooms, else the span of the room temperatures.
  el.update = (hass) => {
    const c = climateSummary(ctx, hass, climates());
    // No lamp glow for heating: the icon turns warm only while it really heats.
    el.classList.toggle("heating", c.heating > 0);
    el.classList.toggle("cooling", !c.heating && c.cooling > 0);
    big.textContent = c.heating ? t("n_heating", { n: c.heating }) : c.range || "–";
    sub.textContent = c.heating ? shortRooms(c.rooms) : t("cl_not_heating");
  };
  el.update(ctx.hass);
  ctx.live.push(el);
  return el;
}

/** Music on Home, shaped like a room card: icon and room on top, what plays in the middle, next and play below.
 *  While something plays or is paused, its cover sits dimmed behind the card. */
function mediaCard(ctx, container) {
  const place = h("span", { class: "hp-roomcard-temp" });
  const title = h("div", { class: "hp-media-title" });
  const sub = h("div", { class: "hp-sub" });
  const bar = h("div", { class: "hp-bar" }, h("i", {}));
  const call = (svc) => { const id = pick(); if (id) ctx.hass.callService("media_player", svc, { entity_id: id }); };
  const btn = (ic, svc) => {
    const b = h("button", { class: "hp-power", "aria-label": svc }, icon(ic));
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); if (!ctx.editing) call(svc); });
    return b;
  };
  const next = btn("mdi:skip-next", "media_next_track");
  const play = btn("mdi:play", "media_play_pause");
  play.classList.add("main");
  const el = h("div", { class: "hp-card hp-sumcard media", dataset: { key: "card:media" }, role: "button" },
    h("div", { class: "hp-roomcard-top" }, h("div", { class: "hp-tile-icon" }, icon("mdi:music")), place),
    h("div", { class: "hp-media-mid" }, title, sub),
    h("div", { class: "hp-media-foot" }, bar, h("div", { class: "hp-roomcard-btns" }, next, play)),
    editMinus(ctx, container, "card:media"));
  const pick = () => {
    const m = ctx.model.media;
    const st = (id) => ctx.hass.states[id];
    return m.find((id) => st(id)?.state === "playing") || ctx.model.spotify[0] || m.find((id) => isOn(st(id))) || m[0];
  };
  bindTapHold(el, { canStart: () => !ctx.editing, tap: () => { const id = pick(); if (id) ctx.openPlayer(id); } });
  el.update = (hass) => {
    const id = pick();
    const st = id && hass.states[id];
    if (!st) return;
    const a = st.attributes;
    const playing = st.state === "playing";
    const active = playing || st.state === "paused";
    const room = ctx.model.areaById.get(ctx.model.areaOf[id])?.name;
    const src = ctx.model.spotify.includes(id) ? "Spotify" : a.app_name || a.friendly_name;
    place.textContent = room || src || "";
    title.textContent = a.media_title || (isOn(st) ? fmtState(hass, st) || st.state : t("nothing_playing"));
    sub.textContent = a.media_artist || (room ? src : "") || "";
    const d = a.media_duration;
    let p = a.media_position;
    if (p != null && playing && a.media_position_updated_at) p += (Date.now() - new Date(a.media_position_updated_at)) / 1000;
    bar.firstChild.style.width = d && p != null ? `${Math.min(100, (p / d) * 100)}%` : "0";
    bar.hidden = !d;
    const pic = active && (a.entity_picture_local || a.entity_picture);
    const bg = pic ? `linear-gradient(180deg, rgba(20,14,24,.45), rgba(20,14,24,.8)), url("${pic}")` : "";
    if (el.dataset.bg !== bg) { el.dataset.bg = bg; el.style.backgroundImage = bg; }
    el.classList.toggle("art", !!pic);
    el.classList.toggle("playing", playing);
    play.querySelector("ha-icon").icon = playing ? "mdi:pause" : "mdi:play";
    const f = a.supported_features || 0;
    play.hidden = !(f & MEDIA.PAUSE) && !(f & MEDIA.PLAY);
    next.hidden = !(f & MEDIA.NEXT) || !active;
  };
  el.update(ctx.hass);
  ctx.live.push(el);
  return el;
}

function todayCardEl(ctx, container) {
  const el = ctx.todayCard();
  el.classList.add("hp-card", "hp-sumcard", "today");
  el.dataset.key = "card:today";
  el.append(editMinus(ctx, container, "card:today"));
  return el;
}

/** Home: room cards, security, climate, music and anything added by hand. */
export function overview(ctx, { container = "home", own = false, onAdd = null } = {}) {
  const m = ctx.model;
  const auto = [];
  // "own": the Favourites home, where only what was added by hand shows.
  if (own) { /* nothing automatic */ } else if (ctx.settings.s.todayCard && (ctx.agenda.calendars().length || ctx.agenda.todoLists().length)) auto.push("card:today");
  if (!own) {
    auto.push(...homeRoomKeys(m, ctx.settings.s));
    if (m.security.length) auto.push("card:security");
    if (m.all.some((id) => id.startsWith("climate."))) auto.push("card:climate");
    if (m.media.length) auto.push("card:media");
  }
  // Summary cards that exist in this house (also for the Favourites home, where they are added by hand).
  const cards = availableCards(ctx);
  const valid = (k) => {
    if (k.startsWith("card:")) return cards.includes(k);
    // A stored arrangement must not bring a hidden room back either (#88).
    if (k.startsWith("room:")) {
      const id = k.slice(5);
      if (roomHidden(ctx.settings.s, id)) return false;
      return id === "_other" ? !!m.unassigned.tiles.length : !!m.areaById.get(id);
    }
    if (k.startsWith("bby:")) return !!babyCam(ctx);
    if (k.startsWith("wbx:")) return boxes(ctx).includes(k.slice(4));
    if (isLinkKey(k)) return !!linkOf(ctx.settings.s, k);
    if (isCardKey(k)) return !!cardOf(ctx.settings.s, k);
    if (isTodoKey(k)) return !!ctx.hass.states[todoOfKey(k)];
    if (/^(app|prn|car|pol|bel|hpu|net|bby|wbx):/.test(k)) return !!ctx.hass.devices?.[k.slice(4)];
    return k.startsWith("sep:") || !!ctx.hass.states[k];
  };
  const { items, hidden } = ctx.settings.arrange(container, auto, valid);
  // With a separator, tiles stay below it: no filling of gaps above (#132).
  const grid = h("div", { class: `hp-overview ${items.some((k) => k.startsWith("sep:")) ? "has-sep" : ""}`, dataset: { container } });
  watchSepRows(grid);
  for (const key of items) {
    let el = null;
    if (key.startsWith("room:")) {
      const id = key.slice(5);
      const area = id === "_other" ? { ...m.unassigned, name: t("other") } : m.areaById.get(id);
      if (area) el = roomCard(ctx, area, container);
    } else if (key === "card:security") el = securityCard(ctx, container);
    else if (key === "card:climate") el = climateCard(ctx, container);
    else if (key === "card:media") el = mediaCard(ctx, container);
    else if (key === "card:today") el = todayCardEl(ctx, container);
    else if (key.startsWith("sep:")) el = createSeparator(ctx, container, key, ctx.settings.sepTitle(container, key));
    else if (isLinkKey(key)) el = linkTile(ctx, key, { container });
    else if (isCardKey(key)) el = cardTile(ctx, key, { container });
    else if (isTodoKey(key)) el = todoCard(ctx, key, { container, minus: editMinus(ctx, container, key) });
    else if (key === MEALS_KEY) { el = mealsCard(ctx, { container, minus: editMinus(ctx, container, key) }); ctx.live.push(el); }
    else if (/^(app|prn|car|pol|bel|hpu|net|bby|wbx):/.test(key)) {
      el = deviceKeyTile(ctx, key, { container });
      ctx.live.push(el);
    } else {
      el = createTile(ctx, key, { size: own ? 1 : ctx.settings.size(key), container });
      ctx.live.push(el);
    }
    if (el && own && !key.startsWith("sep:") && !isCardKey(key)) favSize(ctx, el, key);
    else if (el && (key.startsWith("room:") || key.startsWith("card:"))) applyCardSize(ctx, el, key);
    if (el) grid.append(el);
  }
  if (own) { grid.classList.add("hp-favgrid"); watchFavCols(grid); }
  const add = h("button", { class: "hp-addcard" }, h("span", {}, icon("mdi:plus")), t("add_devices"));
  add.addEventListener("click", () => (onAdd ? onAdd() : ctx.openAdd(container, auto)));
  grid.append(add);
  sortable(grid, { onDrop: (keys) => ctx.settings.setOrder(container, keys) });
  const tools = h("div", { class: "hp-edit-tools" }, addCardButton(ctx, container),
    h("button", { class: "hp-chip", onclick: async () => {
      const title = await ctx.prompt(t("separator_title"), "");
      if (title !== null) ctx.settings.addSeparator(container, title, items);
    } }, icon("mdi:minus"), t("separator")),
    hidden.length ? h("button", { class: "hp-chip", onclick: () => ctx.openHidden(container, hidden, t("tab_home")) }, icon("mdi:eye-off-outline"), t("hidden_n", { n: hidden.length })) : null);
  if (own && !items.length && !ctx.editing) {
    const start = h("button", { class: "hp-chip", onclick: () => onAdd?.() }, icon("mdi:plus"), t("fav_add"));
    return h("div", { class: "hp-fav-empty" }, icon("mdi:star-outline"), h("div", {}, t("fav_empty")), start);
  }
  return h("div", {}, grid, tools);
}

/** The summary cards this house has: Today, Security, Climate and the music card ("now playing"). */
function availableCards(ctx) {
  const m = ctx.model;
  const out = [];
  if (ctx.agenda.calendars().length || ctx.agenda.todoLists().length) out.push("card:today");
  if (m.security.length) out.push("card:security");
  if (m.all.some((id) => id.startsWith("climate."))) out.push("card:climate");
  if (m.media.length) out.push("card:media");
  // The meal plan, with Home Assistant's Mealie integration (A206): only added by hand.
  if (mealCalendars(ctx.hass).length) out.push(MEALS_KEY);
  return out;
}
const CARD_INFO = { "card:media": ["mdi:music", "fav_card_media", "fav_card_media_sub"], "card:security": ["mdi:shield-outline", "security", "fav_card_security_sub"],
  "card:climate": ["mdi:thermometer", "climate", "fav_card_climate_sub"], "card:today": ["mdi:calendar-today", "card_today", "fav_card_today_sub"],
  [MEALS_KEY]: ["mdi:silverware-fork-knife", "meal_plan", "meals_card_sub"] };

const DEVICE_KEY = /^(app|prn|car|pol|bel|hpu|net|bby|wbx):/;

/** A room's devices for the favourites picker: the room as arranged in HausPanel (hidden ones stay out,
 *  added ones come in, as in the room popup), then its group helpers that aren't there yet, unless hidden.
 *  Machines, the car, pool and door count as one device each (as in the room). */
export function favRoomDevices(ctx, area) {
  const hass = ctx.hass;
  const exists = (k) => !!hass.states[k] || DEVICE_KEY.test(k);
  if (area.id === "_other") return area.tiles.filter(exists);
  const key = `room:${area.id}`;
  const c = ctx.settings.cont(key);
  const added = new Set(c.added || []);
  const hidden = new Set(c.hidden || []);
  const parts = machineParts(ctx);
  // exists() also drops the separators arrange() hands back.
  const out = ctx.settings.arrange(key, roomItems(ctx, area), exists).items.filter((k) => exists(k) && (!parts.has(k) || added.has(k)));
  const have = new Set(out);
  for (const g of area.groups || []) {
    if (hass.states[g] && !have.has(g) && !hidden.has(g)) { out.push(g); have.add(g); }
  }
  return out;
}

/** Picker for the Favourites home: a room as a whole, or any device from it (also when the room is already there). */
function openFavPicker(ctx, container) {
  const sheet = openSheet(ctx, { title: t("fav_add"), subtitle: t("fav_add_hint"), cls: "fav-picker tall" });
  const list = h("div", { class: "hp-add-list" });
  const open = new Set();
  const addRow = (key, ic, name, sub, there) => {
    const b = h("button", { class: `hp-add-row ${there ? "there" : ""}`, disabled: there },
      h("div", { class: "hp-tile-icon" }, icon(ic)),
      h("div", { class: "hp-add-text" }, h("div", {}, name), h("small", {}, there ? t("already_here") : sub)),
      icon(there ? "mdi:check" : "mdi:plus"));
    b.addEventListener("click", () => { ctx.settings.add(container, key, []); setTimeout(draw, 60); });
    return b;
  };
  function draw() {
    const have = new Set(ctx.settings.arrange(container, [], () => true).items);
    const out = [];
    // Cards first: the music card (whatever plays), security, climate, today.
    const cardKeys = availableCards(ctx).sort((a, b) => (a === "card:media" ? -1 : b === "card:media" ? 1 : 0));
    if (cardKeys.length) {
      out.push(h("div", { class: "hp-group-label" }, t("fav_cards")));
      for (const k of cardKeys) {
        const [ic, name, sub] = CARD_INFO[k];
        out.push(addRow(k, ic, t(name), t(sub), have.has(k)));
      }
    }
    // Links (#69): the ones there are, and a new one right here.
    const newLink = h("button", { class: "hp-chip hp-add-link" }, icon("mdi:link-variant-plus"), t("link_add"));
    newLink.addEventListener("click", async () => {
      const key = await createLink(ctx);
      if (key) { ctx.settings.add(container, key, []); setTimeout(draw, 60); }
    });
    out.push(h("div", { class: "hp-group-label" }, t("links")));
    for (const l of linkList(ctx.settings.s)) out.push(addRow(l.key, l.icon, l.name, linkSub(l.url), have.has(l.key)));
    out.push(newLink);
    // To-do lists as a card (#85).
    const todos = Object.keys(ctx.hass.states).filter((id) => id.startsWith("todo."));
    if (todos.length) {
      out.push(h("div", { class: "hp-group-label" }, t("todo_cards")));
      for (const id of todos) out.push(addRow(TODO_PREFIX + id, "mdi:format-list-checks", ctx.hass.states[id].attributes.friendly_name || id, t("todo_card_sub"), have.has(TODO_PREFIX + id)));
    }
    for (const g of roomsByFloor(ctx)) {
      if (g.floor) out.push(h("div", { class: "hp-group-label" }, g.floor.name));
      for (const a of g.rooms) {
        const isOpen = open.has(a.id);
        const devs = favRoomDevices(ctx, a);
        const toggle = h("button", { class: "hp-round ghost small", "aria-label": t("fav_devices_of", { room: a.name || t("other") }) },
          icon(isOpen ? "mdi:chevron-up" : "mdi:chevron-down"));
        toggle.addEventListener("click", () => { if (isOpen) open.delete(a.id); else open.add(a.id); draw(); });
        const row = addRow(`room:${a.id}`, a.icon || "mdi:texture-box", a.name || t("other"), t("fav_room_n", { n: devs.length }), have.has(`room:${a.id}`));
        out.push(h("div", { class: "hp-fav-roomrow" }, row, devs.length ? toggle : null));
        if (isOpen) {
          out.push(h("div", { class: "hp-fav-devs" }, devs.map((id) => {
            if (/^(app|prn|car|pol|bel|hpu|net|bby|wbx):/.test(id)) {
              const info = deviceKeyInfo(ctx, id);
              return addRow(id, info.icon, info.name, info.sub, have.has(id));
            }
            return addRow(id, entityIcon(ctx.hass, ctx.hass.states[id]), entityName(ctx.hass, id, a.name), stateText(ctx.hass, ctx.hass.states[id]), have.has(id));
          })));
        }
      }
    }
    list.replaceChildren(...out);
  }
  draw();
  const dev = h("button", { class: "hp-chip" }, icon("mdi:magnify"), t("fav_search_device"));
  dev.addEventListener("click", () => ctx.openAdd(container, []));
  sheet.body.append(list, h("div", { class: "hp-sheet-actions" }, dev));
}

/** A small pill for "On now": icon, name and room; the icon switches off, the rest opens the details. */
/**
 * The two lines of an On now pill (A248, #175): the room on top and the device's name below, so lights that are
 * all just called "Light" can be told apart; a name that already holds the room stays as it is, alone.
 */
export function onLabel(name, room) {
  const n = String(name || "");
  if (!room || n.toLowerCase().includes(String(room).toLowerCase())) return { top: n, sub: "" };
  return { top: room, sub: n };
}

function onPill(ctx, id) {
  const ic = icon("mdi:lightbulb");
  const name = h("b", {});
  const sub = h("small", {});
  const sw = h("button", { class: "hp-onpill-ic", "aria-label": t("toggle") }, ic);
  const el = h("div", { class: "hp-onpill", role: "button", tabindex: "0", dataset: { key: id } }, sw, h("div", { class: "hp-onpill-text" }, name, sub));
  const room = ctx.model.areaById.get(ctx.model.areaOf[id])?.name;
  sw.addEventListener("pointerdown", (e) => e.stopPropagation());
  sw.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!ctx.editing && confirmFirst(ctx, id)) ctx.hass.callService(domainOf(id), "toggle", { entity_id: id });
  });
  // A printer's chamber light opens the printer.
  const open = () => {
    const pr = printerForEntity(ctx.hass, id);
    if (pr) openPrinter(ctx, pr);
    else ctx.openDetails(id);
  };
  bindTapHold(el, { canStart: () => !ctx.editing, tap: open, hold: open });
  el.update = (hass) => {
    const st = hass.states[id];
    if (!st) return;
    ic.icon = entityIcon(hass, st);
    const lab = onLabel(st.attributes.friendly_name || entityName(hass, id), room === t("other") ? null : room);
    name.textContent = lab.top;
    const bri = st.attributes.brightness != null ? `${Math.round((st.attributes.brightness / 255) * 100)} %` : "";
    sub.textContent = [lab.sub, bri].filter(Boolean).join(" · ");
    el.classList.toggle("on", isOn(st));
  };
  el.update(ctx.hass);
  return el;
}

/** A running appliance as a pill: "Washing machine · Running · 45 % · 32 min left". */
function appliancePill(ctx, a) {
  const ic = /dry|trock/i.test(a.name + a.state) ? "mdi:tumble-dryer" : /dish|spül|spul|geschirr/i.test(a.name + a.state) ? "mdi:dishwasher" : "mdi:washing-machine";
  const sub = h("small", {}, a.text);
  const el = h("div", { class: "hp-onpill appliance on", role: "button", tabindex: "0", dataset: { key: `app:${a.dev}` } },
    h("span", { class: "hp-onpill-ic" }, icon(ic)), h("div", { class: "hp-onpill-text" }, h("b", {}, a.name), sub));
  bindTapHold(el, { canStart: () => !ctx.editing, tap: () => openAppliance(ctx, a.dev), hold: () => openAppliance(ctx, a.dev) });
  el.update = (hass) => {
    const now = nowRunning(ctx).find((x) => x.dev === a.dev);
    if (now) sub.textContent = now.text;
  };
  return el;
}

/** Sockets of machines and printers' chamber lights: the machine tile covers them. */
export function machineParts(ctx) {
  return memo(ctx, "machineParts", () => {
    const out = new Set(foldedPlugs(ctx));
    for (const p of prints(ctx, true)) if (p.light) out.add(p.light);
    return out;
  });
}

/** A room's tiles: its devices plus machine tiles; a machine's socket goes into the machine's tile. */
export function roomItems(ctx, area) {
  const plugs = machineParts(ctx);
  // A car or pool controller is one tile; its many sensors and switches stay inside the popup.
  const bundled = memo(ctx, "bundled", () => new Set([...cars(ctx), ...pools(ctx),
    ...pumps(ctx).flatMap((hp) => [hp.dev, hp.climate && ctx.hass.entities?.[hp.climate]?.device_id]).filter(Boolean)]));
  const inBundle = (id) => bundled.has(ctx.hass.entities?.[id]?.device_id);
  const items = [...area.tiles.filter((id) => !plugs.has(id) && !inBundle(id)), ...deviceKeys(ctx, area.id)];
  // A room with nothing to switch (a cellar with a thermometer) shows what it measures instead of "nothing here".
  if (!items.length && area.sensors?.length) {
    const read = area.sensors.filter((id) => READINGS.has(ctx.hass.states[id]?.attributes.device_class));
    const watch = area.sensors.filter((id) => id.startsWith("binary_sensor."));
    // Readings and contacts first; a room with neither shows its other sensors.
    return read.length || watch.length ? [...read, ...watch] : area.sensors.slice(0, 12);
  }
  return items;
}
const READINGS = new Set(["temperature", "humidity", "carbon_dioxide", "pm25", "pm10", "illuminance", "pressure", "volatile_organic_compounds", "moisture"]);

/** Washers, dryers, dishwashers and 3D printers of a room, as tile keys ("app:<device>", "prn:<device>"). */
export function deviceKeys(ctx, areaId) {
  const hass = ctx.hass;
  const out = [];
  const names = new Set();
  for (const a of roomAppliances(ctx, areaId)) {
    if (/pump|filter|pool/i.test(a.state)) continue;
    const d = hass.devices?.[a.dev];
    const name = (d?.name_by_user || d?.name || "").toLowerCase();
    // The same machine through two integrations (WashData and Home Connect) is one tile.
    if (names.has(name)) continue;
    names.add(name);
    out.push(`app:${a.dev}`);
  }
  const prn = memo(ctx, "printDevs", () => new Set(Object.values(hass.entities || {}).filter((e) => e.device_id && /_(druckstatus|print_status)$/.test(e.entity_id)).map((e) => e.device_id)));
  for (const dev of prn) {
    const p = printerOf(hass, dev);
    if (!p) continue;
    const area = hass.devices?.[dev]?.area_id || ctx.model.areaOf[p.status];
    if (area === areaId) out.push(`prn:${dev}`);
  }
  for (const dev of cars(ctx)) if (hass.devices?.[dev]?.area_id === areaId) out.push(`car:${dev}`);
  for (const dev of pools(ctx)) if (hass.devices?.[dev]?.area_id === areaId) out.push(`pol:${dev}`);
  for (const hp of pumps(ctx)) if (hass.devices?.[hp.dev]?.area_id === areaId) out.push(`hpu:${hp.dev}`);
  const net = unifi(ctx);
  if (net?.gw) {
    const rack = memo(ctx, "rack", () => Object.keys(hass.states).find((id) => /^switch\..*(netzwerk|network_rack|rack)/i.test(id)));
    if (rack && ctx.model.areaOf[rack] === areaId) out.push(`net:${net.gw.dev}`);
  }
  for (const dev of boxes(ctx)) {
    const area = hass.devices?.[dev]?.area_id || hass.devices?.[cars(ctx)[0]]?.area_id;
    if (area === areaId) out.push(`wbx:${dev}`);
  }
  const baby = babyCam(ctx);
  if (baby && babyAreaOf(ctx, baby) === areaId) out.push(`bby:${hass.entities?.[baby]?.device_id || "cam"}`);
  for (const bell of bells(ctx)) {
    const dev = hass.entities?.[bell]?.device_id;
    const area = hass.entities?.[bell]?.area_id || hass.devices?.[dev]?.area_id;
    if (dev && area === areaId) out.push(`bel:${dev}`);
  }
  return out;
}

const bellOfDevice = (hass, dev) => doorbells(hass).find((id) => hass.entities?.[id]?.device_id === dev) || null;

/** Name, icon and a short state for a machine/car/pool/door key, e.g. in the favourites picker. */
export function deviceKeyInfo(ctx, key) {
  const hass = ctx.hass;
  const dev = key.slice(4);
  const d = hass.devices?.[dev];
  const dn = d?.name_by_user || d?.name || "";
  if (key.startsWith("car:")) return { icon: "mdi:car-side", name: carName(hass, dev), sub: carText(hass, dev, ctx.settings?.s?.carPick?.[dev]) };
  if (key.startsWith("pol:")) return { icon: "mdi:pool", name: t("pool_title"), sub: dn };
  if (key.startsWith("bel:")) return { icon: "mdi:doorbell-video", name: t("door_title"), sub: dn };
  if (key.startsWith("wbx:")) return { icon: "mdi:ev-station", name: wallboxLabel(hass, dev), sub: wallboxText(hass, dev) };
  if (key.startsWith("hpu:")) return { icon: "mdi:heat-pump-outline", name: t("hp_title"), sub: dn };
  if (key.startsWith("net:")) return { icon: "mdi:lan", name: t("net_title"), sub: networkText(hass) };
  if (key.startsWith("bby:")) return { icon: "mdi:baby-face-outline", name: t("baby_title"), sub: dn };
  if (key.startsWith("prn:")) {
    const p = printerOf(hass, dev);
    return { icon: "mdi:printer-3d-nozzle", name: p ? printerName(hass, p) : dn, sub: (p && printerText(hass, p)) || "" };
  }
  const kind = applianceKind(`${dn} ${d?.model || ""}`);
  return { icon: { dryer: "mdi:tumble-dryer", dish: "mdi:dishwasher", washer: "mdi:washing-machine" }[kind], name: dn, sub: "" };
}

/** Every popup tile in the house (machines, car, pool, door, heat pump, network, baby monitor), for the add dialogs. */
export function specialTiles(ctx) {
  const out = [];
  for (const a of ctx.model.areas) {
    for (const key of deviceKeys(ctx, a.id)) out.push({ key, area: a.id, ...deviceKeyInfo(ctx, key) });
  }
  return out;
}

/** The tile for any machine/car/pool/door key. */
export function deviceKeyTile(ctx, key, opts) {
  return /^(car|pol|bel|hpu|net|bby|wbx):/.test(key) ? createBundleTile(ctx, key, opts) : createDeviceTile(ctx, key, opts);
}

/** A car or pool tile: picture-free, a short status line, tap opens the popup. */
function createBundleTile(ctx, key, { container, variant = "tile" }) {
  const dev = key.slice(4);
  const car = key.startsWith("car:");
  const bell = key.startsWith("bel:") ? bellOfDevice(ctx.hass, dev) : null;
  const pre = key.slice(0, 3);
  const kind = { car: "car", bel: "bell", pol: "pool", hpu: "heatpump", net: "network", bby: "baby", wbx: "wallbox" }[pre];
  const extra = { hpu: ["mdi:heat-pump-outline", t("hp_title")], net: ["mdi:lan", t("net_title")], bby: ["mdi:baby-face-outline", t("baby_title")], wbx: ["mdi:ev-station", pre === "wbx" ? wallboxLabel(ctx.hass, dev) : ""] }[pre];
  const row = variant === "row";
  const el = h("div", { class: `hp-tile hp-${variant} hp-devtile ${kind}`, dataset: { key, domain: "sensor" }, tabindex: "0", role: "button" });
  const iconBox = h("div", { class: "hp-tile-icon" }, icon(extra ? extra[0] : car ? "mdi:car-side" : bell ? "mdi:doorbell-video" : "mdi:pool"));
  const nameEl = h("div", { class: "hp-tile-name" }, extra ? extra[1] : car ? carName(ctx.hass, dev) : bell ? t("door_title") : t("pool_title"));
  // The door tile shows the last ring picture behind the text.
  const pic = bell ? h("img", { class: "hp-bell-pic", alt: "" }) : null;
  if (pic) el.append(pic);
  const stateEl = h("div", { class: "hp-tile-state" });
  const text = h("div", { class: "hp-tile-text" }, nameEl, stateEl);
  const fill = h("i", {});
  const bar = h("div", { class: "hp-cover-bar" }, fill);
  if (row) el.append(iconBox, text);
  else el.append(h("div", { class: "hp-tile-top" }, iconBox), text, bar);
  const minus = h("button", { class: "hp-edit-minus", "aria-label": t("hide"), title: t("hide") }, icon("mdi:minus"));
  minus.addEventListener("pointerdown", (e) => e.stopPropagation());
  minus.addEventListener("click", (e) => { e.stopPropagation(); ctx.hideItem(container, key); });
  el.append(minus);
  const open = () => (pre === "hpu" ? openHeatPump(ctx, pumps(ctx).find((x) => x.dev === dev)) : pre === "net" ? openNetwork(ctx) : pre === "bby" ? openBaby(ctx, babyCam(ctx)) : pre === "wbx" ? openWallbox(ctx, dev)
    : car ? openCar(ctx, dev) : bell ? openDoor(ctx, bell) : openPool(ctx, dev));
  bindTapHold(el, { canStart: () => !ctx.editing, tap: open, hold: open });
  el.update = (hs) => {
    if (pre === "hpu") {
      const hp = pumps(ctx).find((x) => x.dev === dev);
      stateEl.textContent = hp ? heatPumpText(hs, hp) : t("unavailable");
      el.classList.toggle("on", !!hp && !stateEl.textContent.startsWith(t("hp_idle")));
      bar.hidden = true;
      return;
    }
    if (pre === "wbx") {
      stateEl.textContent = wallboxText(hs, dev);
      el.classList.toggle("on", stateEl.textContent.startsWith(t("car_charging")));
      bar.hidden = true;
      return;
    }
    if (pre === "net") {
      stateEl.textContent = networkText(hs) || t("unavailable");
      bar.hidden = true;
      return;
    }
    if (pre === "bby") {
      const cam = babyCam(ctx);
      const mot = cam && babyMotion(hs, cam);
      const m = hs.states[mot];
      const crying = cam && hs.states[babyCry(hs, cam)]?.state === "on";
      stateEl.textContent = crying ? t("baby_crying") : m ? (m.state === "on" ? t("baby_moving") : t("baby_still_since", { when: since(m.last_changed) })) : t("live");
      el.classList.toggle("on", !!crying || m?.state === "on");
      bar.hidden = true;
      return;
    }
    if (bell) {
      const when = Date.parse(hs.states[bell]?.state);
      stateEl.textContent = Number.isFinite(when) ? t("door_rang_ago", { when: ago(hs, when) }) : t("door_title");
      el.classList.toggle("on", Number.isFinite(when) && Date.now() - when < 5 * 60000);
      bar.hidden = true;
      const cam = Object.values(hs.entities || {}).find((e) => e.device_id === dev && /^camera\..*(klingel|ring)/i.test(e.entity_id))?.entity_id;
      const st = cam && hs.states[cam];
      const url = st && snapshotUrl(st);
      if (pic && url && pic.dataset.k !== String(hs.states[bell]?.state)) { pic.dataset.k = String(hs.states[bell]?.state); pic.src = url; }
      el.classList.toggle("has-pic", !!url);
    } else if (car) {
      stateEl.textContent = carText(hs, dev, ctx.settings?.s?.carPick?.[dev]) || t("unavailable");
      // The bar shows the level the text names, never the 12 V battery (A208).
      const b = carTilePct(hs, dev, ctx.settings?.s?.carPick?.[dev]);
      fill.style.width = `${b ?? 0}%`;
      bar.hidden = b == null;
      el.classList.toggle("on", /charging|laden/i.test(stateEl.textContent) || false);
    } else {
      const ent = (re) => Object.values(hs.entities || {}).find((e) => e.device_id === dev && re.test(e.entity_id))?.entity_id;
      // The sensors picked for the pool come first (A217).
      const ps = poolSlots(hs, dev, ctx.settings?.s?.poolPick);
      const temp = Number(hs.states[ps.temp || ent(/^sensor\..*_(temperature|wassertemperatur)$/)]?.state);
      const ph = Number(hs.states[ps.ph || ent(/^sensor\..*_ph$/)]?.state);
      const online = hs.states[ent(/_device_online$/)]?.state;
      stateEl.textContent = [Number.isFinite(temp) && temp < 45 ? `${formatNumber(hs, temp, 1)}°` : null, Number.isFinite(ph) ? `pH ${formatNumber(hs, ph, 1)}` : null, online === "off" ? t("pool_offline_short") : null].filter(Boolean).join(" · ") || t("unavailable");
      bar.hidden = true;
    }
  };
  el.update(ctx.hass);
  return el;
}

/** A tile for a washer, dryer, dishwasher or printer: state and time left, a progress bar, tap opens its popup. */
function createDeviceTile(ctx, key, { container, variant = "tile" }) {
  const hass = ctx.hass;
  const dev = key.slice(4);
  const printer = key.startsWith("prn:");
  const p = printer ? printerOf(hass, dev) : null;
  const d = hass.devices?.[dev];
  const areaId = container.startsWith("room:") ? container.slice(5) : d?.area_id;
  const kind = printer ? "printer" : applianceKind(`${d?.name_by_user || d?.name || ""} ${d?.model || ""}`);
  const ICONS = { printer: "mdi:printer-3d-nozzle", dryer: "mdi:tumble-dryer", dish: "mdi:dishwasher", washer: "mdi:washing-machine" };
  const row = variant === "row";
  const el = h("div", { class: `hp-tile hp-${variant} hp-devtile ${kind}`, dataset: { key, domain: "sensor" }, tabindex: "0", role: "button" });
  const iconBox = h("div", { class: "hp-tile-icon" }, icon(ICONS[kind]));
  const nameEl = h("div", { class: "hp-tile-name" }, printer ? printerName(hass, p) : d?.name_by_user || d?.name || "");
  const stateEl = h("div", { class: "hp-tile-state" });
  const text = h("div", { class: "hp-tile-text" }, nameEl, stateEl);
  const fill = h("i", {});
  const bar = h("div", { class: "hp-cover-bar" }, fill);
  if (row) el.append(iconBox, text);
  else el.append(h("div", { class: "hp-tile-top" }, iconBox), text, bar);
  const minus = h("button", { class: "hp-edit-minus", "aria-label": t("hide"), title: t("hide") }, icon("mdi:minus"));
  minus.addEventListener("pointerdown", (e) => e.stopPropagation());
  minus.addEventListener("click", (e) => {
    e.stopPropagation();
    ctx.hideItem(container, key);
  });
  el.append(minus);
  const open = () => (printer ? openPrinter(ctx, printerOf(ctx.hass, dev)) : openAppliance(ctx, dev));
  bindTapHold(el, { canStart: () => !ctx.editing, tap: open, hold: open });
  el.update = (hs) => {
    let txt;
    let pct = null;
    let on;
    if (printer) {
      const pp = printerOf(hs, dev);
      txt = pp && printerText(hs, pp);
      on = !!txt;
      const st = pp && hs.states[pp.status]?.state;
      if (on) pct = Number(hs.states[pp.progress]?.state);
      if (!txt) txt = st ? fmtState(hs, hs.states[pp.status]) || st : t("unavailable");
    } else {
      const a = roomAppliances(ctx, areaId).find((x) => x.dev === dev);
      const run = a && nowRunning(ctx).find((x) => x.name.toLowerCase() === (d?.name_by_user || d?.name || "").toLowerCase() && x.area === areaId);
      txt = run?.text;
      on = !!txt;
      if (run) pct = Number(hs.states[run.progress]?.state);
      if (!txt) {
        const st = a && hs.states[a.state];
        txt = st ? (["off", "idle", "ready", "inactive"].includes(st.state) ? t("off") : fmtState(hs, st) || st.state) : t("unavailable");
      }
    }
    el.classList.toggle("on", on);
    stateEl.textContent = txt;
    fill.style.width = `${on && pct > 0 ? Math.min(100, pct) : 0}%`;
    bar.hidden = !on;
  };
  el.update(hass);
  return el;
}

/** A printing 3D printer as a pill: "Bambu P1S · 15 % · 1:25 h left". */
function printerPill(ctx, p) {
  const name = h("b", {}, printerName(ctx.hass, p));
  const sub = h("small", {});
  const el = h("div", { class: "hp-onpill appliance printer on", role: "button", tabindex: "0", dataset: { key: `prn:${p.dev}` } },
    h("span", { class: "hp-onpill-ic" }, icon("mdi:printer-3d-nozzle")), h("div", { class: "hp-onpill-text" }, name, sub));
  bindTapHold(el, { canStart: () => !ctx.editing, tap: () => openPrinter(ctx, p), hold: () => openPrinter(ctx, p) });
  el.update = (hass) => {
    sub.textContent = printerText(hass, p) || "";
  };
  el.update(ctx.hass);
  return el;
}

/** A power-only device that is on as a pill: "Oven · On · 2.1 kW · for 35 min"; tap opens its popup. */
function powerPill(ctx, d) {
  const ic = icon(d.icon);
  const name = h("b", {}, d.name);
  const sub = h("small", {});
  const el = h("div", { class: "hp-onpill appliance power on", role: "button", tabindex: "0", dataset: { key: `pwr:${d.id}` } },
    h("span", { class: "hp-onpill-ic" }, ic), h("div", { class: "hp-onpill-text" }, name, sub));
  bindTapHold(el, { canStart: () => !ctx.editing, tap: () => ctx.openDetails(d.id), hold: () => ctx.openDetails(d.id) });
  el.update = (hass, now) => {
    const x = now || d;
    ic.icon = x.icon;
    name.textContent = x.name;
    sub.textContent = powerDeviceText(hass, x.status, null);
  };
  el.update(ctx.hass);
  return el;
}

// "On now": only lights (the 3D printer's too) and sockets meant for switching: no fans, robot settings, sprinklers, screens or helpers.
const NOT_A_LAMP = /\bscreen\b|bildschirm|status ?led|indicator/i;
const SOCKET = /plug|steckdose|socket|outlet|zwischenstecker|power strip|steckerleiste/i;
const HELPER_PLATFORMS = new Set(["browser_mod", "group", "template", "fully_kiosk"]);

/**
 * The lights and sockets that "On now" lists: what is on among the house's devices, plus a light group
 * that stands in for hidden lamps (it is counted like that on Home and in the light popup, see homeLights).
 * Such a group stays out while one of its lamps is listed on its own.
 */
export function onNowIds(ctx) {
  const hass = ctx.hass;
  const label = (id) => {
    const e = hass.entities?.[id];
    const dev = e?.device_id ? hass.devices?.[e.device_id] : null;
    return `${hass.states[id]?.attributes.friendly_name || ""} ${id} ${dev?.model || ""} ${dev?.name || ""}`;
  };
  const plugs = foldedPlugs(ctx);
  // Christmas decoration, when the Christmas settings say so (null = keep it).
  const xmas = xmasOnNowFilter(hass, ctx.settings.s);
  const all = ctx.model.all;
  const base = all.filter((id) => {
    const d = domainOf(id);
    const st = hass.states[id];
    if (!isOn(st)) return false;
    if (HELPER_PLATFORMS.has(hass.entities?.[id]?.platform)) return false;
    if (plugs.has(id)) return false;
    if (xmas?.(id)) return false;
    if (d === "light") return !NOT_A_LAMP.test(label(id));
    if (d === "switch") {
      if (ctx.settings.s.meters?.[id]) return false;
      return st.attributes.device_class === "outlet" || SOCKET.test(label(id));
    }
    return false;
  });
  const listed = new Set(all);
  const extra = homeLights(ctx).filter((id) => !listed.has(id) && domainOf(id) === "light" && isOn(hass.states[id])
    && !plugs.has(id) && !xmas?.(id) && !NOT_A_LAMP.test(label(id)));
  if (!extra.length) return base;
  const lamps = all.filter((id) => domainOf(id) === "light");
  const once = new Set(dedupeGroups(hass, [...lamps, ...extra]));
  return [...base, ...extra.filter((id) => once.has(id))];
}

/** Lights and sockets that are on right now, and appliances that run, as small pills. */
/** Whether the Home screen shows "On now" at all (house setting onNow). On by default. */
export const onNowShown = (s) => s?.onNow !== false;

/** How many entries "On now" shows (house setting onNowMax, #129): automatic (6 narrow, 8 wide), 6, 10 or all. */
export const ONNOW_MAX = ["auto", 6, 10, "all"];
export function onNowLimit(setting, narrow) {
  if (setting === "all") return Infinity;
  if (setting === 6 || setting === 10) return setting;
  return narrow ? 6 : 8;
}

export function onNowBlock(ctx) {
  const ids = () => onNowIds(ctx);
  const count = h("span", { class: "hp-count" });
  const box = h("div", { class: "hp-onnow" });
  const LIMIT = onNowLimit(ctx.settings.s.onNowMax, ctx.isPhone || ctx.narrow);
  let all = false;
  const more = h("button", { class: "hp-chip hp-onnow-more" });
  more.addEventListener("click", () => { all = !all; sig = null; el.update(ctx.hass); });
  const empty = h("div", { class: "hp-muted small hp-onnow-empty" }, t("on_now_none"));
  const el = h("section", { class: "hp-onnow-sec" }, h("div", { class: "hp-label hp-home-label" }, t("on_now"), count), box, more, empty);
  let sig = null;
  let tiles = [];
  let pwrTimer = null;
  // A power device's history loads later; then the list looks again.
  const again = () => { if (el.isConnected) el.update(ctx.hass); };
  el.update = (hass) => {
    const apps = nowRunning(ctx);
    const prns = prints(ctx);
    const pwrs = runningPowerDevices(hass, ctx.settings.s.powerDevices, again);
    // A printing printer stands for its chamber light.
    const lightsOf = new Set(prns.map((p) => p.light).filter(Boolean));
    const now = [...apps.map((a) => `app:${a.dev}`), ...prns.map((p) => `prn:${p.dev}`), ...pwrs.map((p) => `pwr:${p.id}`), ...ids().filter((id) => !lightsOf.has(id))];
    const next = now.join();
    if (next + all !== sig) {
      sig = next + all;
      const shown = all ? now : now.slice(0, LIMIT);
      tiles = shown.map((id) => (id.startsWith("app:") ? appliancePill(ctx, apps.find((a) => `app:${a.dev}` === id))
        : id.startsWith("prn:") ? printerPill(ctx, prns.find((p) => `prn:${p.dev}` === id))
          : id.startsWith("pwr:") ? powerPill(ctx, pwrs.find((p) => `pwr:${p.id}` === id)) : onPill(ctx, id)));
      box.replaceChildren(...tiles);
      more.hidden = now.length <= LIMIT;
      more.replaceChildren(icon(all ? "mdi:chevron-up" : "mdi:chevron-down"), all ? t("show_less") : t("n_more", { n: now.length - LIMIT }));
    }
    tiles.forEach((tl) => tl.update(hass, tl.dataset.key?.startsWith("pwr:") ? pwrs.find((p) => `pwr:${p.id}` === tl.dataset.key) : undefined));
    // Like its tile: off after a long enough pause, also when no new reading comes; "for 35 min" moves on too.
    clearTimeout(pwrTimer);
    if (pwrs.length) {
      const wait = Math.min(60000, ...pwrs.map((p) => (p.status.offAt ? p.status.offAt - Date.now() + 500 : 60000)));
      pwrTimer = setTimeout(again, Math.max(1000, wait));
    }
    count.textContent = now.length ? String(now.length) : "";
    count.hidden = !now.length;
    box.hidden = !now.length;
    empty.hidden = !!now.length;
  };
  el.update(ctx.hass);
  ctx.live.push(el);
  return el;
}

/** Home body below the chips and scenes: all rooms, or "On now" and your own favourites. */
function homeBody(ctx, layout) {
  if (ctx.settings.s.homeStyle !== "favorites") return layout === "list" ? listOverview(ctx) : overview(ctx);
  const container = "home:favs";
  // Switched off, the favourites move up into its place.
  return h("div", { class: "hp-home-fav" }, onNowShown(ctx.settings.s) ? onNowBlock(ctx) : null,
    h("div", { class: "hp-label hp-home-label" }, t("fav_title")),
    overview(ctx, { container, own: true, onAdd: () => openFavPicker(ctx, container) }));
}

const HEAT_ONLY = (st) => !(st?.attributes.hvac_modes || []).some((m) => m === "cool" || m === "dry" || m === "fan_only" || m === "heat_cool");

/** Default place of a tile in a room: heating, shades, air conditioning, lights, sockets, the rest. */
function tileRank(ctx, id) {
  if (/^(app|prn|car|pol|bel|hpu|net|bby|wbx|lnk):/.test(id)) return 4;
  const st = ctx.hass.states[id];
  const d = domainOf(id);
  if (d === "water_heater" || (d === "climate" && HEAT_ONLY(st))) return 0;
  if (isShade(ctx.hass, id)) return 1;
  if (d === "climate") return 2;
  if (d === "light") return 3;
  if (d === "switch" || ctx.settings.s.meters?.[id] || st?.attributes.device_class === "power") return 4;
  return 5;
}

/** Rooms: the default order until the tiles are arranged by hand (separators stay at the end). */
export const roomSort = (ctx) => (keys) => keys
  .map((k, i) => ({ k, i, r: k.startsWith("sep:") ? 9 : tileRank(ctx, k) }))
  .sort((a, b) => a.r - b.r || a.i - b.i)
  .map((x) => x.k);

/** Tiles of one container, sortable in edit mode. */
export function itemsBox(ctx, g, variant) {
  const arranged = ctx.settings.arrange(g.container, g.items, exists(ctx), g.sort || null);
  const hidden = arranged.hidden;
  // Sockets that belong to a machine tile stay inside it, unless added to this container by hand.
  const added = new Set(ctx.settings.cont(g.container).added || []);
  let items = g.exclude ? arranged.items.filter((k) => !g.exclude.has(k) || added.has(k)) : arranged.items;
  // Shades of a room as one tile (setting): it takes the place of the first shade.
  const gkey = g.shadeGroup ? shadeGroupKey(g.shadeGroup.areaId) : null;
  const grouped = gkey ? items.filter((k) => g.shadeGroup.ids.includes(k)) : [];
  if (grouped.length > 1) {
    const first = grouped[0];
    items = items.filter((k) => k === first || !grouped.includes(k)).map((k) => (k === first ? gkey : k));
  }
  const expand = (keys) => keys.flatMap((k) => (k === gkey ? grouped : [k]));
  const custom = !!g.sort && !!(ctx.settings.cont(g.container).order || []).length;
  const box = h("div", { class: `hp-items ${variant} ${items.some((k) => k.startsWith("sep:")) ? "has-sep" : ""}`, dataset: { container: g.container } });
  watchSepRows(box);
  for (const key of items) {
    let el;
    if (key.startsWith("sep:")) el = createSeparator(ctx, g.container, key, ctx.settings.sepTitle(g.container, key));
    else if (isLinkKey(key)) el = linkTile(ctx, key, { container: g.container, variant: variant === "list" ? "row" : "tile" });
    else if (isCardKey(key)) el = cardTile(ctx, key, { container: g.container });
    else if (isTodoKey(key)) el = todoCard(ctx, key, { container: g.container, minus: editMinus(ctx, g.container, key) });
    else if (key === MEALS_KEY) { el = mealsCard(ctx, { container: g.container, minus: editMinus(ctx, g.container, key) }); ctx.live.push(el); }
    else if (/^(app|prn|car|pol|bel|hpu|net|bby|wbx):/.test(key)) el = deviceKeyTile(ctx, key, { container: g.container, variant: variant === "list" ? "row" : "tile" });
    else if (key === gkey) {
      el = createShadeGroupTile(ctx, { ids: grouped, areaName: g.areaName, container: g.container, key,
        variant: variant === "list" ? "row" : "tile" });
    } else {
      const size = g.forceSize || ctx.settings.size(key);
      el = createTile(ctx, key, { size, areaName: g.areaName, variant: variant === "list" ? "row" : variant === "focus" ? "focus" : "tile", container: g.container });
    }
    ctx.live.push(el);
    box.append(el);
  }
  if (variant !== "list") {
    const add = h("button", { class: "hp-addcard" }, h("span", {}, icon("mdi:plus")), t("add_devices"));
    add.addEventListener("click", () => ctx.openAdd(g.container, g.items, g.addDomains));
    box.append(add);
  }
  sortable(box, { onDrop: (keys) => ctx.settings.setOrder(g.container, expand(keys)), axis: variant === "list" ? "y" : undefined });
  const wrap = h("div", { class: "hp-items-wrap" }, box);
  if (!items.length && !ctx.editing) wrap.append(h("div", { class: "hp-empty small" }, g.emptyText || t("empty_group")));
  wrap.append(h("div", { class: "hp-edit-tools" },
    g.container === "vacuum" || /^(page|tab):/.test(g.container) ? addCardButton(ctx, g.container) : null,
    variant === "list" ? h("button", { class: "hp-chip", onclick: () => ctx.openAdd(g.container, g.items, g.addDomains) }, icon("mdi:plus"), t("add")) : null,
    h("button", { class: "hp-chip", onclick: async () => {
      const title = await ctx.prompt(t("separator_title"), "");
      if (title !== null) ctx.settings.addSeparator(g.container, title, items);
    } }, icon("mdi:minus"), t("separator")),
    hidden.length ? h("button", { class: "hp-chip", onclick: () => ctx.openHidden(g.container, hidden, g.title) }, icon("mdi:eye-off-outline"), t("hidden_n", { n: hidden.length })) : null,
    custom ? h("button", { class: "hp-chip", onclick: () => { ctx.settings.resetOrder(g.container); ctx.toast(t("default_order_done")); } }, icon("mdi:sort"), t("default_order")) : null));
  return wrap;
}

/** One room: "1 LIGHT ON", the name, Turn on/off, scenes and devices. */
export function roomView(ctx, area, variant = "grid", { big = false, hideName = false } = {}) {
  const label = h("div", { class: "hp-label" });
  const g = { container: `room:${area.id}`, title: area.name, items: roomItems(ctx, area), areaName: area.name, sort: roomSort(ctx), exclude: machineParts(ctx) };
  if (ctx.settings.s.groupShades) {
    const ids = area.tiles.filter((id) => isShade(ctx.hass, id));
    if (ids.length > 1) g.shadeGroup = { areaId: area.id, ids };
  }
  const on = h("button", { class: "hp-btn" }, icon("mdi:lightbulb-outline"), t("turn_on"));
  const off = h("button", { class: "hp-btn solid" }, icon("mdi:power"), t("turn_off"));
  let stats;
  on.addEventListener("click", () => switchRoom(ctx, stats, true));
  off.addEventListener("click", () => switchRoom(ctx, stats, false));
  // Up and down for every shade of the room, like the floor header has for a whole floor. Only where
  // the room has shades at all, and no stop: that is what the shade tile and its popup are for (#119).
  const roomShades = () => area.tiles.filter((id) => isShade(ctx.hass, id));
  const shadeBtn = (ic, lbl, service) => {
    const b = h("button", { class: "hp-round", "aria-label": lbl, title: lbl }, icon(ic));
    b.addEventListener("click", () => ctx.hass.callService("cover", service, { entity_id: roomShades() }));
    return b;
  };
  const shadeBtns = roomShades().length
    ? [shadeBtn("mdi:arrow-up", t("floor_shades_up"), "open_cover"), shadeBtn("mdi:arrow-down", t("floor_shades_down"), "close_cover")]
    : [];
  const chips = h("div", { class: "hp-room-chips" });
  const head = h("div", { class: "hp-room-head" },
    h("div", {}, label, h("div", { class: "hp-room-title", role: "button", title: t("rp_glance"), onclick: (e) => { if (!ctx.editing && !e.target.closest(".hp-room-chips")) openRoomPopup(ctx, area.id); } }, hideName ? null : area.name, chips)),
    h("div", { class: "hp-status-btns" }, ...shadeBtns, on, off));
  head.update = (hass) => {
    stats = roomStats(ctx, area);
    label.textContent = stats.lights.length
      ? (stats.on ? t(stats.on === 1 ? "one_light_on" : "lights_on", { n: stats.on }) : t("all_lights_off"))
      : onText(stats);
    on.parentElement.hidden = !stats.lights.length;
    const parts = [];
    const tmp = roomTemp(ctx, area);
    if (tmp) parts.push(["mdi:thermometer", tmp]);
    const hum = area.humidity && hass.states[area.humidity];
    if (hum && !isNaN(Number(hum.state))) parts.push(["mdi:water-percent", `${formatNumber(hass, hum.state, 0)} %`]);
    // The air of the room, where it has such a sensor: a warning colour once it gets bad (#104).
    // CO₂ and PM2.5 are written the same in every language, so they need no text of their own.
    const air = (id, ic, unit, high) => {
      const v = Number(hass.states[id]?.state);
      if (!id || !hass.states[id] || !Number.isFinite(v)) return;
      parts.push([ic, `${formatNumber(hass, v, 0)} ${unit}`, v >= high ? "warn" : ""]);
    };
    const lim = airLimits(ctx.settings.s);
    air(area.co2, "mdi:molecule-co2", "ppm", lim.co2);
    air(area.pm25, "mdi:air-filter", "µg/m³", lim.pm25);
    // Windows, only while one is open or tilted, with the words of the room popup (#95).
    const win = roomWindowChip(hass, roomWindowIds(ctx, area));
    if (win) parts.push(win);
    // Doors next to the windows, only while one stands open (A205).
    const doorsNow = doorsOpen(hass, roomDoorIds(ctx, area));
    if (doorsNow) parts.push(["mdi:door-open", `${t("th_doors")} · ${t("th_n_open", { n: doorsNow })}`, "warn"]);
    const sig = parts.map((p) => p.join()).join("|");
    if (chips.dataset.sig !== sig) {
      chips.dataset.sig = sig;
      chips.replaceChildren(...parts.map(([i, v, warn]) => h("span", { class: `hp-room-chip ${warn || ""}` }, icon(i), v)));
    }
  };
  head.update(ctx.hass);
  ctx.live.push(head);
  const content = variant === "list"
    ? h("div", { class: "hp-list-card" }, itemsBox(ctx, g, "list"))
    : itemsBox(ctx, g, big ? "focus" : "grid");
  return h("div", { class: "hp-room-view" }, head, scenesBlock(ctx, `scenes:${area.id}`, area.scenes, area.name), content);
}

/** The windows of a room: its own entities, as the room popup finds them. */
const roomWindowIds = (ctx, area) => memo(ctx, `win:${area.id}`, () => {
  const inRoom = new Set(area.all || []);
  return windowsOf(ctx.hass, (id) => inRoom.has(id) || ctx.model.areaOf?.[id] === area.id).map((w) => w.id);
});

/** The door contacts of a room page (A205), hidden ones and a gate's left out, like the room popup. */
const roomDoorIds = (ctx, area) => memo(ctx, `door:${area.id}`, () => {
  const hideRule = hideMatcher(ctx.hass, ctx.settings.s.hide);
  const roomHide = new Set(ctx.settings.cont(`room:${area.id}`).hidden || []);
  return roomDoors(ctx.hass, area.all, (id) => !hideRule(id) && !roomHide.has(id));
});

/** The window chip of a room page: [icon, text, class], or null while every window is closed. */
export function roomWindowChip(hass, ids) {
  const ajar = ids.map((id) => windowState(hass, id)).filter(windowAjar);
  if (!ajar.length) return null;
  const tilted = ajar.filter((w) => w === "tilted").length;
  const text = tilted === ajar.length ? t("n_tilted", { n: tilted }) : tilted ? t("n_open_tilted", { n: ajar.length - tilted, k: tilted }) : t("th_n_open", { n: ajar.length });
  return [windowIcon(tilted === ajar.length ? "tilted" : "open"), text, tilted === ajar.length ? "tilt" : "warn"];
}

/** Rooms grouped by floor, in Home Assistant's floor order; inside a floor the rooms keep their own order. */
/**
 * Room ids in the order of their cards on Home (`room:<id>` in the Home order); rooms without a
 * place there keep their own order after them. No Home order: unchanged.
 */
export function byHomeOrder(ids, homeOrder) {
  const pos = new Map();
  for (const k of homeOrder || []) if (k.startsWith("room:") && !pos.has(k.slice(5))) pos.set(k.slice(5), pos.size);
  if (!pos.size) return ids;
  return [...ids.filter((id) => pos.has(id)).sort((a, b) => pos.get(a) - pos.get(b)), ...ids.filter((id) => !pos.has(id))];
}

export function roomsByFloor(ctx) {
  const groups = new Map(Object.values(ctx.hass.floors || {}).map((f) => [f.floor_id, { floor: f, rooms: [] }]));
  const rest = { floor: null, rooms: [] };
  for (const a of ctx.roomList()) (groups.get(a.floor?.floor_id) || rest).rooms.push(a);
  return [...groups.values(), rest].filter((g) => g.rooms.length);
}

/** Heading of a floor group; null when there is only one group. */
export function floorHeading(groups, g, cls, ctx = null) {
  if (groups.length < 2) return null;
  const el = h("div", { class: cls }, icon(g.floor?.icon || "mdi:layers-outline"), h("span", {}, g.floor ? g.floor.name : t("no_floor")));
  // With ctx: buttons for the whole floor (all lights, all shades up / down).
  const ctl = ctx && g.floor ? floorControls(ctx, g.rooms, g.floor.name) : null;
  if (ctl) {
    el.classList.add("has-ctl");
    el.append(h("i", { class: "line" }), ctl);
  }
  return el;
}

/**
 * Buttons for a whole floor: the lights (off when one is on, else on) and the shades (up, down).
 * Only the ones the floor has; null without any.
 */
export function floorControls(ctx, rooms, floorName) {
  const stats = () => rooms.filter((a) => a.id !== "_other").map((a) => roomStats(ctx, a));
  const lights = () => stats().flatMap((x) => x.lights);
  const shades = () => stats().flatMap((x) => x.shades);
  if (!lights().length && !shades().length) return null;
  const btn = (ic, label, fn) => {
    const b = h("button", { class: "hp-floor-btn", "aria-label": `${label} · ${floorName}`, title: `${label} · ${floorName}` }, icon(ic));
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); if (!ctx.editing) fn(); });
    return b;
  };
  const box = h("div", { class: "hp-floor-ctl" });
  let lightB = null;
  if (lights().length) {
    lightB = btn("mdi:lightbulb-group-outline", t("floor_lights"), () => {
      const ids = lights();
      const anyOn = ids.some((id) => isOn(ctx.hass.states[id]));
      switchLights(ctx, ids, !anyOn);
    });
    box.append(lightB);
  }
  if (shades().length) {
    box.append(btn("mdi:arrow-up", t("floor_shades_up"), () => ctx.hass.callService("cover", "open_cover", { entity_id: shades() })),
      btn("mdi:arrow-down", t("floor_shades_down"), () => ctx.hass.callService("cover", "close_cover", { entity_id: shades() })));
  }
  box.update = (hass) => {
    if (!lightB) return;
    const on = lights().some((id) => isOn(hass.states[id]));
    lightB.classList.toggle("on", on);
    lightB.firstChild.icon = on ? "mdi:lightbulb-group" : "mdi:lightbulb-group-outline";
  };
  box.update(ctx.hass);
  ctx.live.push(box);
  return box;
}

/** Room menu: Overview (optional) and every room by floor, with a count of the lights that are on. */
export function roomNav(ctx, selected, { overview: withOverview = false, allRooms = false } = {}) {
  const nav = h("nav", { class: "hp-room-nav" });
  const item = (key, label, ic, count, onClick) => {
    const b = h("button", { class: `hp-nav-item ${selected === key ? "active" : ""}` },
      h("span", { class: "hp-nav-ic" }, icon(ic)), h("span", {}, label), count ? h("b", {}, String(count)) : null);
    b.addEventListener("click", onClick);
    return b;
  };
  if (withOverview) nav.append(item("overview", t("overview"), "mdi:home-outline", 0, () => ctx.goTab("home")));
  if (allRooms) nav.append(item("all", t("rooms_all"), "mdi:view-grid-outline", 0, () => { ctx.roomPage = null; ctx.rerender(); }));
  const groups = roomsByFloor(ctx);
  for (const g of groups) {
    const head = floorHeading(groups, g, "hp-nav-floor");
    if (head) nav.append(head);
    for (const a of g.rooms) {
      const s = roomStats(ctx, a);
      nav.append(item(a.id, a.name || t("other"), a.icon || "mdi:texture-box", s.on, () => ctx.openRoom(a.id)));
    }
  }
  return nav;
}

/** Tiles grouped by room, for Media, Security, Scenes and own pages. */
export function groupsBox(ctx, groups, variant, page) {
  const box = h("div", { class: `hp-groups ${variant}` });
  for (const g of groups) {
    const sec = h("section", { class: "hp-group", dataset: g.sortKey ? { key: g.sortKey } : {} },
      groups.length > 1 || g.showTitle ? h("div", { class: "hp-group-head" },
        g.sortKey ? h("span", { class: "hp-handle" }, icon("mdi:drag")) : null,
        h("div", { class: "hp-group-title" }, g.title)) : null,
      variant === "list" ? h("div", { class: "hp-list-card" }, itemsBox(ctx, g, "list")) : itemsBox(ctx, g, variant));
    box.append(sec);
  }
  const sortC = groups[0]?.sortContainer;
  if (sortC) sortable(box, { onDrop: (keys) => ctx.settings.setOrder(sortC, keys), handle: ".hp-handle", axis: "y" });
  if (page?.hiddenGroups?.length && ctx.editing) {
    box.append(h("div", { class: "hp-edit-tools" },
      h("button", { class: "hp-chip", onclick: () => ctx.openHidden(sortC, page.hiddenGroups, t("rooms")) }, icon("mdi:eye-off-outline"), t("hidden_rooms_n", { n: page.hiddenGroups.length }))));
  }
  return box;
}

/** List layout on Home: each room as a card with its rows and a master switch. */
function listOverview(ctx) {
  const cols = h("div", { class: "hp-list-cols" });
  for (const a of ctx.roomList()) {
    const stats0 = roomStats(ctx, a);
    if (!stats0.items.length) continue;
    const sub = h("small", { class: "hp-sub" });
    const sw = h("button", { class: "hp-switch", role: "switch" }, h("span"));
    const head = h("div", { class: "hp-list-head" }, h("div", { class: "hp-tile-icon" }, icon(a.icon || "mdi:texture-box")),
      h("div", {}, h("b", {}, a.name || t("other")), sub), sw);
    let stats = stats0;
    sw.addEventListener("click", () => switchRoom(ctx, stats, !stats.on));
    head.update = () => {
      stats = roomStats(ctx, a);
      head.classList.toggle("on", stats.on > 0);
      sub.textContent = onText(stats);
      sw.classList.toggle("on", stats.on > 0);
      sw.hidden = !stats.lights.length;
    };
    head.update();
    ctx.live.push(head);
    const g = { container: `room:${a.id}`, title: a.name, items: a.tiles, areaName: a.name, sort: roomSort(ctx) };
    cols.append(h("div", { class: "hp-list-card" }, head, itemsBox(ctx, g, "list")));
  }
  return cols;
}

// ---------------------------------------------------------------- layouts

/**
 * The tabs as a list in the sidebar (#93, setting side.tabs): same order and hiding as the bar at the bottom,
 * links included; the bar goes away then. Not while editing (the bar is where tabs are sorted).
 */
export function sideTabs(ctx) {
  const side = { ...SIDE_DEFAULTS, ...(ctx.settings.s.side || {}) };
  if (!side.tabs || ctx.editing || !ctx._tabs) return null;
  const nav = h("nav", { class: "hp-room-nav hp-side-tabs" });
  for (const key of ctx._tabs().items) {
    const b = h("button", { class: `hp-nav-item ${ctx.tab === key ? "active" : ""}` },
      h("span", { class: "hp-nav-ic" }, icon(ctx.tabIcon(key))), h("span", {}, ctx.tabLabel(key)));
    b.addEventListener("click", () => ctx.openTab(key));
    nav.append(b);
  }
  return nav;
}

/**
 * The Panel layout with or without its sidebar: hidden on some tabs (#86), the page takes the full width and
 * gets a slim row with the menu button and the clock instead.
 */
/** The sidebar width picked for this screen (A207), or null for automatic. */
export function sideWidthOf(device) {
  const w = Number(device?.sideWidth);
  return [250, 300, 340, 380].includes(w) ? w : null;
}

function sideLayout(ctx, selected, main, opts) {
  const side = { ...SIDE_DEFAULTS, ...(ctx.settings.s.side || {}) };
  const folded = sideFolded(ctx.settings.device);
  // A small handle at the edge folds the sidebar away and back, remembered per screen (#117). It does
  // not come back by itself and there is no swipe: one place to tap, in both states.
  const handle = (open) => {
    const label = t(open ? "side_fold" : "side_unfold");
    const b = h("button", { class: "hp-side-handle", "aria-label": label, title: label },
      icon(open ? "mdi:chevron-left" : "mdi:chevron-right"));
    b.addEventListener("click", (e) => { e.stopPropagation(); ctx.settings.setDevice("sideFolded", !folded); });
    return b;
  };
  if (sideShownOn(side, ctx.tab) && !folded) {
    const panel = sidePanel(ctx, selected, opts);
    panel.append(handle(true));
    const el = h("div", { class: "hp-layout hp-layout-sidebar" }, panel, main);
    const w = sideWidthOf(ctx.settings.device);
    if (w) el.style.setProperty("--hp-side-w", `${w}px`);
    return el;
  }
  const clock = h("div", { class: "hp-clock" });
  clock.update = (hass) => { clock.textContent = formatTime(hass, new Date()); };
  clock.update(ctx.hass);
  ctx.clocks.push(clock);
  // The slim row of A86: menu and clock. Where the sidebar was folded away by hand, the handle sits
  // in it and brings it back; on a tab that has no sidebar at all there is nothing to unfold.
  // The handle sits first, on the left where the sidebar comes back: on a tablet in landscape the floating
  // header (people, edit, settings) covers the right end of this row (#131).
  main.prepend(h("div", { class: "hp-side-mini" }, sideShownOn(side, ctx.tab) ? handle(false) : null,
    ctx.menuButton?.("hp-side-menu"), clock));
  return h("div", { class: "hp-layout hp-layout-sidebar no-side" }, main);
}

function sidePanel(ctx, selected, { allRooms = false, noRooms = false } = {}) {
  const date = h("div", { class: "hp-date" });
  const clock = h("div", { class: "hp-clock" });
  clock.update = (hass) => {
    const now = new Date();
    clock.textContent = formatTime(hass, now);
    date.textContent = formatDate(hass, now, { weekday: "long", month: "long", day: "2-digit" });
  };
  clock.update(ctx.hass);
  ctx.clocks.push(clock);
  // The header's left side (with the menu button) is hidden in this layout: the button sits next to the clock here.
  const menu = ctx.menuButton?.("hp-side-menu");
  const top = menu ? h("div", { class: "hp-head-row" }, menu, clock) : clock;
  // Rooms tab: the room list below, scrolling on its own, so every room fits.
  if (selected && selected !== "overview") {
    const rooms = roomNav(ctx, selected, { allRooms });
    requestAnimationFrame(() => rooms.querySelector(".hp-nav-item.active")?.scrollIntoView({ block: "nearest" }));
    return h("aside", { class: "hp-side-panel rooms" }, date, top, sideTabs(ctx), h("div", { class: "hp-side-sep" }), rooms);
  }
  // With the "Coming up" widget the calendar and reminder buttons would only repeat it.
  const side = { ...SIDE_DEFAULTS, ...(ctx.settings.s.side || {}) };
  return h("aside", { class: "hp-side-panel" }, date, top, side.agenda ? null : ctx.agendaButtons(), sideTabs(ctx), h("div", { class: "hp-side-sep" }),
    ...sideWidgets(ctx, { statusBlock, roomNav, selected, noRooms, scenes: () => scenesBlock(ctx, "scenes:home", ctx.allScenes(), t("scenes")), onNow: () => onNowBlock(ctx) }));
}

function focusHome(ctx) {
  const date = h("div", { class: "hp-date" });
  const clock = h("div", { class: "hp-focus-clock" });
  const line = h("div", { class: "hp-focus-line" });
  clock.update = (hass) => {
    const now = new Date();
    clock.textContent = formatTime(hass, now);
    date.textContent = formatDate(hass, now, { weekday: "long", month: "long", day: "numeric" });
    const w = ctx.weather.current();
    const n = homeLights(ctx).filter((id) => isOn(hass.states[id])).length;
    const parts = [w ? `${formatNumber(hass, w.temperature, 0)}° · ${w.label}` : null, n ? t(n === 1 ? "one_light_home" : "lights_home", { n }) : t("all_lights_off")].filter(Boolean);
    const sig = parts.join("|");
    if (line.dataset.sig !== sig) {
      line.dataset.sig = sig;
      line.replaceChildren(...parts.map((p) => h("span", {}, p)), ctx.agendaButtons());
    }
  };
  clock.update(ctx.hass);
  ctx.clocks.push(clock);
  ctx.live.push(clock);
  const rooms = h("div", { class: "hp-focus-rooms" });
  for (const a of ctx.roomList()) {
    const s = roomStats(ctx, a);
    const pill = h("button", { class: `hp-room-pill ${s.on ? "lit" : ""}` }, icon(a.icon || "mdi:texture-box"), a.name || t("other"), s.on ? h("b", {}, String(s.on)) : null);
    pill.addEventListener("click", () => ctx.tapRoom(a.id));
    rooms.append(pill);
  }
  return h("div", { class: "hp-focus-home" }, date, clock, line, noticesBlock(ctx),
    scenesBlock(ctx, "scenes:home", ctx.allScenes(), t("scenes")), rooms);
}

/** One room per screen; swipe sideways. */
function focusRooms(ctx, selected) {
  const rooms = ctx.roomList();
  const track = h("div", { class: "hp-focus-track" });
  const dots = h("div", { class: "hp-focus-dots" });
  const slides = rooms.map((a, i) => {
    const slide = h("section", { class: "hp-focus-slide", dataset: { i, room: a.id } }, roomView(ctx, a, "focus", { big: true }));
    track.append(slide);
    dots.append(h("button", { class: "hp-dot", "aria-label": a.name, onclick: () => go(i) }));
    return slide;
  });
  let cur = Math.max(0, rooms.findIndex((a) => a.id === selected));
  const go = (i) => {
    i = Math.max(0, Math.min(slides.length - 1, i));
    slides[i]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  };
  const setActive = (i) => {
    cur = i;
    ctx.roomSel = rooms[i]?.id;
    [...dots.children].forEach((d, j) => d.classList.toggle("active", i === j));
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting && e.intersectionRatio > 0.6) setActive(Number(e.target.dataset.i));
  }, { root: track, threshold: [0.6] });
  slides.forEach((s) => io.observe(s));
  setActive(cur);
  requestAnimationFrame(() => { if (slides[cur]) track.scrollLeft = slides[cur].offsetLeft; });
  const nav = h("div", { class: "hp-focus-nav" },
    h("button", { class: "hp-round", "aria-label": t("previous"), onclick: () => go(cur - 1) }, icon("mdi:chevron-left")),
    dots,
    h("button", { class: "hp-round", "aria-label": t("next"), onclick: () => go(cur + 1) }, icon("mdi:chevron-right")));
  return [track, slides.length > 1 ? nav : null];
}

/** Home in every layout. */
/** Panel layout: scenes sit in the left panel unless switched off there. */
const sideScenes = (ctx) => ({ ...SIDE_DEFAULTS, ...(ctx.settings.s.side || {}) }).scenes;

/** The blocks of Home, in their default order (A210). */
export const HOME_BLOCKS = ["greeting", "chips", "scenes", "notices", "rooms"];

/** Every block: the own order, then what it doesn't name. The greeting came later and starts on top of an older order. */
export const allHomeBlocks = (own) => [...new Set([...(own.length && !own.includes("greeting") ? ["greeting"] : []), ...own, ...HOME_BLOCKS])];

/** The blocks of Home to draw, in order (A210): the own order first, the rest in the default order, hidden ones left out. */
export function homeBlockOrder(s) {
  const own = Array.isArray(s?.homeBlocks?.order) ? s.homeBlocks.order.filter((k) => HOME_BLOCKS.includes(k)) : [];
  const hidden = new Set(Array.isArray(s?.homeBlocks?.hidden) ? s.homeBlocks.hidden : []);
  return allHomeBlocks(own).filter((k) => !hidden.has(k));
}

export function renderHome(ctx, layout) {
  if (layout === "focus") return h("div", { class: "hp-layout hp-layout-focus" }, h("div", { class: "hp-focus-slide" }, focusHome(ctx)));
  const side = layout === "sidebar" && !ctx.narrow;
  const block = {
    greeting: () => greetingBlock(ctx),
    chips: () => homeCats(ctx),
    scenes: () => (side && sideScenes(ctx) ? null : scenesBlock(ctx, "scenes:home", ctx.allScenes(), t("scenes"))),
    notices: () => noticesBlock(ctx),
    rooms: () => (side && ctx.settings.s.homeStyle !== "favorites"
      ? [h("div", { class: "hp-label hp-rooms-label" }, t("rooms")), homeBody(ctx, layout)] : [homeBody(ctx, layout)]),
  };
  const parts = homeBlockOrder(ctx.settings.s).flatMap((k) => block[k]()).filter(Boolean);
  if (side) return sideLayout(ctx, "overview", h("div", { class: "hp-side-main" }, h("div", { class: "hp-side-title" }, t("tab_home")), ...parts));
  return h("div", { class: "hp-layout hp-layout-home" }, ...parts);
}

/**
 * Every room at once, by floor, for the Rooms tab when rooms open as a popup: big cards, rows, compact rows or
 * compact rows sized by fit.js so all of them fit on the screen (switch top right, in the Sidebar layout next to the title). A tap opens the room popup, holding the room's full page.
 */
function roomsOverview(ctx, { sidebar = false } = {}) {
  const mode = ["cards", "rows", "compact", "fit"].includes(ctx.settings.s.roomsView) ? ctx.settings.s.roomsView : "cards";
  const view = (m, ic, label) => {
    const b = h("button", { class: `hp-ph-view ${mode === m ? "active" : ""}`, "aria-label": label, title: label }, icon(ic));
    b.addEventListener("click", () => mode !== m && ctx.settings.update((x) => { x.roomsView = m; }));
    return b;
  };
  const switcher = h("div", { class: "hp-rooms-views" }, view("cards", "mdi:view-grid-outline", t("rooms_v_cards")),
    view("rows", "mdi:view-agenda-outline", t("rooms_v_rows")), view("compact", "mdi:view-module-outline", t("rooms_v_compact")),
    view("fit", "mdi:fit-to-screen-outline", t("rooms_v_fit")));
  const box = h("div", { class: `hp-rooms-all ${mode}` });
  const groups = roomsByFloor(ctx);
  for (const g of groups) {
    const head = floorHeading(groups, g, "hp-rooms-floor", ctx);
    if (head) box.append(head);
    for (const a of g.rooms) {
      if (mode === "cards") { box.append(roomCard(ctx, a, "rooms")); continue; }
      const sub = h("small");
      const power = h("button", { class: "hp-power", "aria-label": t("power") }, icon("mdi:power"));
      const pres = presenceBadge();
      const row = h("div", { class: `hp-card hp-ph-room ${mode === "compact" || mode === "fit" ? "mini" : ""}`, role: "button", tabindex: "0", dataset: { key: `room:${a.id}` } },
        h("div", { class: "hp-tile-icon" }, icon(a.icon || "mdi:texture-box")), h("div", { class: "hp-ph-room-text" }, h("b", {}, a.name || t("other")), sub), pres, power);
      let stats;
      power.addEventListener("pointerdown", (e) => e.stopPropagation());
      power.addEventListener("click", (e) => { e.stopPropagation(); switchRoom(ctx, stats, !stats.on); });
      bindTapHold(row, { canStart: () => !ctx.editing, tap: () => ctx.tapRoom(a.id), hold: () => ctx.holdRoom(a.id) });
      row.update = () => {
        stats = roomStats(ctx, a);
        row.classList.toggle("lit", stats.lightsOn > 0);
        power.hidden = !stats.lights.length;
        const txt = [onText(stats), roomTemp(ctx, a)].filter(Boolean).join(" · ");
        if (sub.textContent !== txt) sub.textContent = txt;
        setPresence(pres, ctx.prefs?.roomMotion ? roomPresence(ctx.hass, a, trackedOf(ctx), camerasOf(ctx), presenceSkip(ctx, a.id)) : null);
      };
      row.update();
      ctx.live.push(row);
      box.append(row);
    }
  }
  // Edit mode (A252): drag a room into order, the same order as on Home's room list; a tap opens its page to arrange it.
  if (ctx.editing) {
    sortable(box, { onDrop: (keys) => ctx.settings.setOrder("rooms", keys.filter((k) => k.startsWith("room:")).map((k) => k.slice(5))) });
    let down = null;
    box.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    box.addEventListener("click", (e) => {
      // A drag ends in a click too: only a tap that stayed put opens the room.
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || e.target.closest("button")) return;
      const key = e.target.closest("[data-key]")?.dataset.key;
      if (key?.startsWith("room:")) ctx.arrangeRoom?.(key.slice(5));
    });
  }
  // Sidebar layout: the header buttons float top right, so the switcher sits left, next to the title.
  const top = h("div", { class: `hp-rooms-top ${sidebar ? "side" : ""}` }, sidebar ? h("div", { class: "hp-rooms-title" }, t("tab_rooms")) : null, switcher);
  return h("div", { class: "hp-layout hp-layout-roomsall" }, top, box);
}

/** The Rooms tab in every layout. */
export function renderRooms(ctx, layout) {
  const rooms = ctx.roomList();
  const sel = rooms.find((a) => a.id === ctx.roomSel) || rooms[0];
  if (!sel) return h("div", { class: "hp-layout" }, h("div", { class: "hp-empty" }, t("no_rooms")));
  // Rooms open as a popup: the tab shows all of them; the full page of one comes up by holding it.
  const popup = ctx.settings.s.roomPopup !== false;
  const overviewOk = popup && (layout === "grid" || layout === "list" || layout === "sidebar");
  // In edit mode too: the rooms can be dragged into order right here (A252, #179).
  if (overviewOk && !ctx.roomPage) {
    // The rooms are on the page already: no room list in the sidebar (A234, #86).
    if (layout === "sidebar" && !ctx.narrow) return sideLayout(ctx, null, h("div", { class: "hp-side-main" }, roomsOverview(ctx, { sidebar: true })), { noRooms: true });
    return roomsOverview(ctx);
  }
  ctx.roomSel = sel.id;
  if (layout === "focus") return h("div", { class: "hp-layout hp-layout-focus" }, ...focusRooms(ctx, sel.id));
  if (layout === "sidebar" && !ctx.narrow) {
    return sideLayout(ctx, sel.id, h("div", { class: "hp-side-main" }, roomView(ctx, sel, "grid")), { allRooms: overviewOk });
  }
  return h("div", { class: "hp-layout hp-layout-rooms" }, h("div", { class: "hp-rooms" }, roomNav(ctx, sel.id, { allRooms: overviewOk }), roomView(ctx, sel, layout === "list" ? "list" : "grid")));
}

/** Own cards on a built-in page (DiniPanel), above or below what the page shows by itself. */
function tabCards(ctx, { tab, group, top }) {
  const box = h("div", { class: "hp-tabcards" });
  if (ctx.editing) {
    box.append(h("div", { class: "hp-tabcards-head" }, h("div", { class: "hp-label" }, "Eigene Karten"),
      h("button", { class: "hp-chip small", onclick: () => ctx.settings.update((x) => { x.tabCardsTop = { ...(x.tabCardsTop || {}), [tab]: !top }; }) },
        icon(top ? "mdi:arrow-down" : "mdi:arrow-up"), top ? "Nach unten" : "Nach oben")));
  }
  box.append(groupsBox(ctx, [group], "grid", {}));
  return box;
}

/** Media, Security, Scenes and own pages. */
export function renderPage(ctx, layout, page) {
  if (page.embed) {
    if (layout === "sidebar" && !ctx.narrow) return sideLayout(ctx, null, h("div", { class: "hp-side-main hp-embed-main" }, page.embed));
    return h("div", { class: "hp-layout hp-embed-main" }, page.embed);
  }
  const variant = layout === "list" ? "list" : layout === "focus" ? "focus" : "grid";
  const body = h("div", {}, page.title ? h("div", { class: "hp-room-head hp-page-head" }, h("div", {}, h("div", { class: "hp-label" }, page.label || ""), h("div", { class: "hp-room-title" }, page.title))) : null,
    page.cards?.top ? tabCards(ctx, page.cards) : null, page.top, groupsBox(ctx, page.groups, variant, page), page.cards && !page.cards.top ? tabCards(ctx, page.cards) : null);
  if (layout === "sidebar" && !ctx.narrow) {
    return sideLayout(ctx, null, h("div", { class: "hp-side-main" }, body));
  }
  return h("div", { class: "hp-layout" }, body);
}
