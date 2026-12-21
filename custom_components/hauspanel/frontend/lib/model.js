// Builds the home model by following Areas → Devices → Entities in the registries.
import { domainOf, memo, sensorCelsius, climateCelsius } from "./util.js";
import { windowsOf } from "./windows.js";

/** Domains that get a tile, in their default order inside a room. */
export const TILE_DOMAINS = [
  "light", "switch", "fan", "cover", "climate", "humidifier", "water_heater", "media_player",
  "lock", "vacuum", "lawn_mower", "valve", "input_boolean", "alarm_control_panel", "script",
];

/** Domains that count toward "devices" (sensors and scenes don't). */
export const CONTROLLABLE = new Set(TILE_DOMAINS);

/** Extra domains a person may add by hand from the add dialog. */
export const ADDABLE = new Set([...TILE_DOMAINS, "sensor", "binary_sensor", "scene", "button", "input_button", "select", "input_select", "number", "input_number", "camera", "weather", "person", "device_tracker", "update", "siren", "event"]);

const SECURITY_BINARY = new Set(["door", "window", "garage_door", "opening", "lock", "motion", "occupancy", "smoke", "moisture", "gas", "safety", "tamper"]);

/**
 * Warning services send civil-protection warnings as binary sensors with device class "safety" (see
 * lib/warnings.js). They are no detector in the house, so they stay out of the security list: as a
 * notice (Settings → Home → Notices) and as a tile added by hand they work as before.
 */
// Warnings, and Tankerkönig's "station open" sensor (device class opening), are not doors or windows.
const WARNING_PLATFORMS = new Set(["nina", "tankerkoenig"]);

/** The areas that show as rooms: all of them except the ones hidden in the room list (container "rooms"). */
export function shownAreas(model, s) {
  const hidden = new Set(s?.containers?.rooms?.hidden || []);
  return (model?.areas || []).filter((a) => !hidden.has(a.id));
}

/** Whether an entity comes from such a platform (from the registry, not the name): never a door, window or detector. */
export const isWarningPlatform = (hass, id) => WARNING_PLATFORMS.has(hass?.entities?.[id]?.platform);

/** "*" works as a wildcard; without one the text may appear anywhere. Case does not matter. */
function patternTest(p) {
  const esc = p.trim().toLowerCase().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const re = new RegExp(p.includes("*") ? `^${esc}$` : esc);
  return (s) => re.test(s);
}

/** The labels of an entity and of its device (Home Assistant's registries). */
export function labelsOf(hass, entityId) {
  const reg = hass?.entities?.[entityId];
  const dev = reg?.device_id ? hass?.devices?.[reg.device_id] : null;
  return [...(reg?.labels || []), ...(dev?.labels || [])];
}

/** Label ids hidden in one way: "all" (everywhere) or "security" (only from the security parts), from hide.labels. */
const labelsIn = (hide, mode) => new Set(Object.entries(hide?.labels || {}).filter(([, m]) => m === mode).map(([id]) => id));

/**
 * Whether a label keeps an entity out of the security parts (page, popup, chip, card, SecurityPanel): a label
 * hidden "everywhere" or "only from security", on the entity or its device (#79). In rooms it stays.
 */
export function securityLabelHidden(hass, hide) {
  const ids = new Set([...labelsIn(hide, "all"), ...labelsIn(hide, "security")]);
  if (!ids.size) return () => false;
  return (entityId) => labelsOf(hass, entityId).some((l) => ids.has(l));
}

/** Returns why an entity is hidden by the global rules ("entity", "domain", "platform", "pattern", "label") or "". */
export function hideMatcher(hass, hide) {
  const labels = labelsIn(hide, "all");
  const ents = new Set(hide?.entities || []);
  const doms = new Set(hide?.domains || []);
  const plats = new Set(hide?.platforms || []);
  const pats = (hide?.patterns || []).filter((p) => p.trim()).map(patternTest);
  return (entityId) => {
    if (ents.has(entityId)) return "entity";
    if (doms.has(domainOf(entityId))) return "domain";
    const reg = hass.entities?.[entityId];
    if (reg?.platform && plats.has(reg.platform)) return "platform";
    if (labels.size && labelsOf(hass, entityId).some((l) => labels.has(l))) return "label";
    if (pats.length) {
      const name = (hass.states[entityId]?.attributes.friendly_name || "").toLowerCase();
      const id = entityId.toLowerCase();
      if (pats.some((test) => test(id) || test(name))) return "pattern";
    }
    return "";
  };
}

/** "Turn off all lights - Bedroom", "Open all shades": helper scripts that only do what a room already does. */
const ALL_SCRIPT = /\b(all|alle|sämtliche)\b.*\b(lights?|lamps?|shades?|blinds?|covers?|curtains?|licht|lichter|lampen|rollos?|rolll?(ä|ae)den|jalousien?|vorh(ä|ae)nge?)\b/i;
const GROUPABLE = new Set(["light", "cover", "switch", "fan", "lock", "valve"]);

/**
 * Hue rooms and zones as lights of their own (house setting hueGroups, off by default): the panel sets it before
 * it builds the model. Hue marks them with is_hue_group (homeassistant/components/hue/v2/group.py).
 */
let hueAsLights = false;
export function setHueGroups(on) { hueAsLights = !!on; }
export const isHueGroup = (hass, entityId, reg) => hass.states[entityId]?.attributes?.is_hue_group === true || (reg?.platform === "hue" && !!hass.states[entityId]?.attributes?.hue_type);

/** A group helper of a switchable domain (All Lights Bedroom, All Shades): one entity for several devices. */
export function isEntityGroup(hass, entityId, reg) {
  const st = hass.states[entityId];
  if (hueAsLights && reg?.platform !== "group" && isHueGroup(hass, entityId, reg)) return false;
  return GROUPABLE.has(domainOf(entityId)) && (reg?.platform === "group" || Array.isArray(st?.attributes.entity_id));
}

/** The members a group helper stands for. */
const membersOf = (hass, id) => {
  const m = hass.states[id]?.attributes.entity_id;
  return Array.isArray(m) ? m : [];
};

/**
 * Every device once: a group helper that was added by hand counts and switches as one device, but not
 * while one of its own members is in the same list - then the single devices count and the group would
 * show (and count) them twice.
 */
export function dedupeGroups(hass, ids) {
  const shown = new Set(ids);
  return ids.filter((id) => !isEntityGroup(hass, id, hass.entities?.[id]) || !membersOf(hass, id).some((m) => shown.has(m)));
}

/**
 * Groups of door or window sensors (A214, #133), like the aggregates of Magic Areas or Home Assistant's own
 * binary sensor groups: a binary sensor that lists its contacts in entity_id. It drops out of a list while
 * one of its own contacts is in the same list; with the contacts hidden it stays and stands for them.
 */
export const isSensorGroup = (hass, id) => typeof id === "string" && id.startsWith("binary_sensor.") && Array.isArray(hass?.states?.[id]?.attributes?.entity_id);
export function dedupeSensorGroups(hass, ids, present = new Set(ids)) {
  return ids.filter((id) => !isSensorGroup(hass, id) || !hass.states[id].attributes.entity_id.some((m) => m !== id && present.has(m)));
}

/**
 * Lights marked "not counted" in edit mode: a word clock, an aquarium or a night light that is on
 * almost always. They keep their tile and switch as usual, but they are left out wherever lights are
 * counted (room card, dots, the Light chip) or switched together (room, floor and home buttons,
 * Leaving home, the Good night check).
 */
export const countedLights = (s, ids) => ids.filter((id) => !s?.uncounted?.[id]);

/**
 * Group helpers (All Lights Bedroom, All Shades) and "all on / all off" scripts: the room
 * already switches all its lights and the shade tile moves all shades, so they would only
 * show the same devices twice.
 */
export function isHelperGroup(hass, entityId, reg) {
  const d = domainOf(entityId);
  const st = hass.states[entityId];
  if (isEntityGroup(hass, entityId, reg)) return true;
  if (d === "script") {
    const name = `${st?.attributes.friendly_name || ""} ${entityId.slice(7).replace(/_/g, " ")}`;
    if (ALL_SCRIPT.test(name)) return true;
  }
  return false;
}

/** Sensors that measure a thing, not the air of the room: pool, oven, heating water, printer, fridge, tank. */
/** The integrations that deliver a weather entity: what their temperature and humidity sensors say is the outside, never a room. */
export function weatherPlatforms(hass) {
  const out = new Set();
  for (const [id, reg] of Object.entries(hass.entities || {})) if (id.startsWith("weather.") && reg?.platform) out.add(reg.platform);
  return out;
}

/** Device ids that carry a vacuum entity (DiniPanel). */
export function vacuumDevices(hass) {
  return new Set(Object.values(hass?.entities || {}).filter((e) => e.entity_id?.startsWith("vacuum.") && e.device_id).map((e) => e.device_id));
}

export const NOT_AIR = /pool|wasser|water|vorlauf|r(ü|u|ue)cklauf|flow|return|speicher|kessel|boiler|misch|tank|zisterne|cistern|level|kondens|garraum|oven|ofen|dampf|steam|druck|d(ü|u|ue)se|nozzle|bett|bed_temp|cpu|chip|board|akku|batter|k(ü|u|ue)hl|gefrier|fridge|freezer|sauna|grill|soil|boden|ziel|target|soll|setpoint|regulated|\bema\b/i;
export const OUTSIDE = /au(ß|ss)en|outdoor|outside|exterior/i;
// A winter garden is indoors, so it is taken out of the name before the test.
// Not a lookbehind: Safari parses those only from 16.4, and an iPad left on iPadOS 15
// would fail to read this file at all, which takes the whole panel down with it.
const WINTER_GARDEN = /winter[ _-]?(?:garten|garden)/gi;
/**
 * Rooms outside the house as the climate popup leaves them out (moved here from overviews.js for A271, so
 * the climate chip and card count the same rooms): by the floor's id or by the room's id and name.
 */
const OUTSIDE_AREA = /garten|garden|einfahrt|drive|terrasse|terrace|hof|yard|outdoor|außen|aussen|pool/i;
export const isOutsideArea = (a) => !a || /outdoor|outside|garten|garden/i.test(a.floor?.floor_id || "") || OUTSIDE_AREA.test(`${a.id} ${a.name}`);

const OUTDOOR_ROOM = /garten|garden|terrasse|terrace|patio|balkon|balcony|einfahrt|driveway|hof|yard|outdoor|au(ß|ss)en|pool|carport/i;
const PREFERRED = /heizung|thermostat|raum|room|zimmer|klima|wandthermostat|bwth|climate/i;

export const isOutdoorRoom = (area) =>
  OUTDOOR_ROOM.test(`${area.name || ""} ${area.floor?.name || ""}`.replace(WINTER_GARDEN, " "));

/** Sensors a device has about itself, not about the room. */
const METER_CLASS = new Set(["power", "energy"]);

/**
 * Devices that measure power or energy themselves: a relay, a socket, an energy meter. Worked out in
 * one walk through the registry, because the question comes up for every temperature sensor in the
 * house and walking the registry per sensor is what made building the model slow in a big home (#47).
 */
export function meterDevices(hass) {
  const out = new Set();
  for (const e of Object.values(hass.entities || {})) {
    if (!e.device_id || out.has(e.device_id) || !e.entity_id?.startsWith("sensor.")) continue;
    if (METER_CLASS.has(hass.states[e.entity_id]?.attributes.device_class)) out.add(e.device_id);
  }
  return out;
}

/**
 * A temperature of the device, not of the room: a relay, a socket or an energy meter reports how
 * warm it is itself, and in a fuse box that is far above room temperature (#25). Told apart by the
 * registry, never by the name: the same device also measures power or energy.
 */
export function isDeviceTemp(hass, id, meters) {
  const dev = hass.entities?.[id]?.device_id;
  if (!dev) return false;
  return (meters || meterDevices(hass)).has(dev);
}

function roomTemperature(hass, area, ids, meters) {
  const outdoor = isOutdoorRoom(area);
  // The room's own name doesn't count: "Dachboden Temperatur" is no floor sensor, "Poolhaus" no pool water.
  const slug = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "_");
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const own = area.name ? new RegExp([...new Set([area.name, slug(area.name)])].filter(Boolean).map(esc).join("|"), "gi") : null;
  const full = (id) => `${hass.states[id]?.attributes.friendly_name || ""} ${id}`;
  const label = (id) => (own ? full(id).replace(own, " ") : full(id));
  const plausible = (id) => {
    const v = sensorCelsius(hass, id);
    return v == null || (v > -35 && v < 50);
  };
  const ok = ids.filter((id) => !NOT_AIR.test(label(id)) && plausible(id)
    // Outside only an outdoor sensor counts; inside an outdoor sensor (heat pump's) does not.
    && (outdoor ? OUTSIDE.test(full(id)) : !OUTSIDE.test(label(id))));
  const score = (id) => (PREFERRED.test(label(id)) ? 0 : 1) + (/\bac\b|klimaanlage/i.test(label(id)) ? 1 : 0);
  const best = (list) => list.sort((a, b) => score(a) - score(b))[0] || null;
  // A real room sensor always wins. A device's own temperature (relay, socket, meter) only stands in
  // when the room has nothing else, and not at all when a thermostat in the room can tell it better.
  const room = ok.filter((id) => !isDeviceTemp(hass, id, meters));
  if (room.length) return best(room);
  if ((area.tiles || []).some((id) => domainOf(id) === "climate")) return null;
  return best(ok);
}

/** Every entity HausPanel could show, before the global hide rules. */
export function candidateEntities(hass, { hidden = false } = {}) {
  const out = [];
  for (const id of Object.keys(hass.states)) {
    const reg = hass.entities?.[id];
    // Hidden in Home Assistant usually means "not for a dashboard". The notice search asks for them
    // all the same: a NINA warning sensor is often hidden there and is exactly what gets picked (#110).
    if (reg?.entity_category || (reg?.hidden && !hidden)) continue;
    if (ADDABLE.has(domainOf(id))) out.push(id);
  }
  return out;
}

/**
 * The people for the header, sorted by entity id, at most `max` of them. Someone whose entity is
 * hidden in Home Assistant stays out, so users that only exist for automations or for another
 * dashboard don't show up as a person. Hiding happens before the cut, so they take no slot either.
 */
export function visiblePersons(hass, max = 5, pick = null) {
  // A choice in HausPanel (house setting headerPersons) narrows it down; empty or missing means everyone.
  const only = Array.isArray(pick) && pick.length ? new Set(pick) : null;
  return Object.keys(hass.states || {})
    .filter((id) => id.startsWith("person.") && !hass.entities?.[id]?.hidden && (!only || only.has(id)))
    .sort()
    .slice(0, max);
}

/** A thermostat's own reading, or null without one. */
const thermostatTemp = (hass, id) => {
  const v = hass.states[id]?.attributes?.current_temperature;
  return v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
};
/** A reading that can stand for a room: a sauna or a hot water tank (50° and more) can't. */
export const plausibleTemp = (v) => v != null && v > -20 && v < 50;
/** Whether a thermostat reads something no room ever is (a sauna). One without a reading is not. */
export const tooHot = (hass, id) => { const v = thermostatTemp(hass, id); return v != null && !plausibleTemp(climateCelsius(hass, v)); };

/**
 * The thermostat that stands for a room without a temperature sensor (#56): the one picked in the room
 * popup under Customise, else the first with a reading that fits a room. Returns null without one.
 */
export function roomClimate(hass, climates, pick) {
  if (pick && climates.includes(pick)) return pick;
  return climates.find((id) => plausibleTemp(climateCelsius(hass, thermostatTemp(hass, id)))) || null;
}
/** The room's temperature from that thermostat, only when it fits a room. */
export function roomClimateTemp(hass, climates, pick) {
  const v = thermostatTemp(hass, roomClimate(hass, climates, pick));
  return plausibleTemp(climateCelsius(hass, v)) ? v : null;
}

/**
 * The area's picture for a room card (A90): an uploaded picture comes in 512 px, not the original (phones,
 * wall tablets); any other address as it is. Null without a picture.
 */
export function cardPicture(url) {
  if (!url || typeof url !== "string") return null;
  return url.replace(/^(\/api\/image\/serve\/[^/]+)\/original$/, "$1/512x512");
}

/**
 * The radiator valves behind a Better Thermostat (A223, mail Sven): the climate entities of the valves it drives.
 * Better Thermostat keeps their own climate entities, so each room would show and count twice. Found through the
 * registry and its attributes, never by name: the valve's device is the Better Thermostat device's via_device, or
 * the valve sits on the same device (one valve bound to it), or the valve's entity id is a key of valve_method,
 * batteries or errors (an object, or JSON text). The Better Thermostat entity itself is never one.
 */
export function btValves(hass) {
  const out = new Set();
  const ents = Object.values(hass?.entities || {});
  const bts = ents.filter((e) => e.platform === "better_thermostat" && e.entity_id?.startsWith("climate."));
  if (!bts.length) return out;
  const isValve = (id) => typeof id === "string" && id.startsWith("climate.") && hass.entities?.[id]?.platform !== "better_thermostat";
  const keysOf = (v) => {
    if (typeof v === "string") { try { v = JSON.parse(v); } catch { return []; } }
    return v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v) : [];
  };
  for (const bt of bts) {
    const dev = bt.device_id && hass.devices?.[bt.device_id];
    const near = new Set([bt.device_id, dev?.via_device_id].filter(Boolean));
    for (const e of ents) if (near.has(e.device_id) && isValve(e.entity_id)) out.add(e.entity_id);
    const a = hass.states?.[bt.entity_id]?.attributes || {};
    for (const k of ["valve_method", "batteries", "errors"]) for (const id of keysOf(a[k])) if (isValve(id)) out.add(id);
  }
  return out;
}

export function buildModel(hass, hide) {
  const hidden = hideMatcher(hass, hide);
  const valves = btValves(hass);
  const areas = new Map();
  const floors = hass.floors || {};
  for (const a of Object.values(hass.areas || {})) {
    areas.set(a.area_id, {
      id: a.area_id,
      name: a.name,
      icon: a.icon || "mdi:texture-box",
      picture: a.picture || null,
      floor: a.floor_id ? floors[a.floor_id] : undefined,
      tiles: [],
      scenes: [],
      sensors: [],
      temperature: a.temperature_entity_id || null,
      humidity: a.humidity_entity_id || null,
      co2: null,
      pm25: null,
      all: [],
      groups: [],
      extra: [],
    });
  }
  const model = {
    areas: [],
    areaById: areas,
    areaOf: {},
    unassigned: { id: "_other", name: null, icon: "mdi:home-outline", tiles: [], scenes: [], sensors: [], all: [], groups: [], extra: [] },
    weather: [],
    calendars: [],
    todos: [],
    media: [],
    security: [],
    lights: [],
    spotify: [],
    all: [],
  };

  // Devices with a vacuum: their "doors" (brush cover, bin lid, ...) are parts of the robot, not of the house.
  const robots = vacuumDevices(hass);
  const seen = new Set();
  const consider = (entityId, reg) => {
    if (seen.has(entityId)) return;
    seen.add(entityId);
    const st = hass.states[entityId];
    if (!st) return;
    const domain = domainOf(entityId);
    if (domain === "weather") model.weather.push(entityId);
    if (domain === "calendar") model.calendars.push(entityId);
    if (domain === "todo" && entityId !== "todo.shopping_list_disabled") model.todos.push(entityId);
    if (reg?.hidden || reg?.entity_category) return;
    // Browser Mod: the browsers (tablets, laptops) themselves, with a "screen" light, a media player and a
    // camera per browser tab. They are no devices of the house and stay out of rooms and security.
    if (reg?.platform === "browser_mod") return;
    if (!ADDABLE.has(domain)) return;
    if (hidden(entityId)) return;

    const dev = reg?.device_id ? hass.devices[reg.device_id] : undefined;
    const areaId = reg?.area_id || dev?.area_id || null;
    const area = (areaId && areas.get(areaId)) || model.unassigned;

    // A valve behind a Better Thermostat (A223): not shown or counted on its own, but it can be added by hand.
    if (valves.has(entityId)) {
      model.areaOf[entityId] = area.id;
      area.extra.push(entityId);
      return;
    }
    if (isHelperGroup(hass, entityId, reg)) {
      // A group helper stays out of the room on its own, but can be added by hand (see the add dialog).
      // "All off" scripts stay out for good: they only do what the room's own buttons already do.
      if (isEntityGroup(hass, entityId, reg)) {
        model.areaOf[entityId] = area.id;
        area.groups.push(entityId);
      }
      return;
    }
    // A media player that can't be reached doesn't work from here: no tile until it is back (then the
    // model is built again, see registrySignature).
    if (domain === "media_player" && st.state === "unavailable") return;

    model.areaOf[entityId] = area.id;
    area.all.push(entityId);
    model.all.push(entityId);

    if (domain === "light") model.lights.push(entityId);
    if (domain === "media_player") {
      model.media.push(entityId);
      if (reg?.platform === "spotify") model.spotify.push(entityId);
    }
    if (domain === "lock" || domain === "alarm_control_panel") model.security.push(entityId);
    if (domain === "binary_sensor" && SECURITY_BINARY.has(st.attributes.device_class) && !WARNING_PLATFORMS.has(reg?.platform) && !robots.has(reg?.device_id)) model.security.push(entityId);
    if (domain === "camera") model.security.push(entityId);

    if (domain === "scene") area.scenes.push(entityId);
    else if (TILE_DOMAINS.includes(domain)) {
      // Scripts only show up when they belong to a room.
      if (domain !== "script" || area !== model.unassigned) area.tiles.push(entityId);
    } else if (domain === "sensor" || domain === "binary_sensor") {
      area.sensors.push(entityId);
      const dc = st.attributes.device_class;
      // A Versatile Thermostat's helper sensors (regulated, EMA) are setpoints and smoothing values, not the room's air.
      // The sensors of a weather service (OpenWeatherMap, Met.no ...) are the outside, even when their device sits in a room.
      const outside = !!reg?.platform && outdoor.has(reg.platform);
      if (dc === "temperature" && reg?.platform !== "versatile_thermostat" && !outside) (area._temps ||= []).push(entityId);
      if (dc === "humidity" && !area.humidity && !outside) area.humidity = entityId;
      // The air of the room, shown next to temperature and humidity (#104). A diagnostic sensor says
      // something about the device, not about the room, so it is left out.
      if (!reg?.entity_category) {
        if (dc === "carbon_dioxide" && !area.co2) area.co2 = entityId;
        if (dc === "pm25" && !area.pm25) area.pm25 = entityId;
      }
    }
  };

  const outdoor = weatherPlatforms(hass);
  for (const [id, reg] of Object.entries(hass.entities || {})) consider(id, reg);
  // Entities without a registry entry (no unique_id) still count for a few domains.
  for (const id of Object.keys(hass.states)) {
    const d = domainOf(id);
    if (d === "calendar" || d === "todo" || (ADDABLE.has(d) && d !== "sensor" && d !== "binary_sensor" && d !== "update")) consider(id, undefined);
  }

  linkMusicAssistant(hass, model, areas);
  // The Media page and Home's music card list the same players the rooms show: not a twin that a
  // Music Assistant player stands for, nor a Music Assistant copy that found no room.
  const shownTiles = new Set([...[...areas.values()].flatMap((a) => a.tiles), ...model.unassigned.tiles]);
  model.media = model.media.filter((id) => shownTiles.has(id));
  model.spotify = model.spotify.filter((id) => shownTiles.has(id));

  const rank = (id) => {
    const i = TILE_DOMAINS.indexOf(domainOf(id));
    return i === -1 ? 99 : i;
  };
  const byName = (a, b) =>
    rank(a) - rank(b) ||
    (hass.states[a]?.attributes.friendly_name || a).localeCompare(hass.states[b]?.attributes.friendly_name || b);

  // The house's own outdoor sensor (one without a room) stands in for gardens and driveways without one.
  const meters = meterDevices(hass);
  const outdoorFallback = roomTemperature(hass, { name: "outdoor" }, model.unassigned._temps || [], meters);
  for (const area of [...areas.values(), model.unassigned]) {
    // A group helper usually stays out of its room, because its lamps are already there and would be
    // counted twice. When none of them shows up here, though, nothing stands for the group and the room
    // would look empty: that happens when the lamps sit in another room, have no room at all, or are
    // hidden in this one. Then the group itself becomes the room's tile. It still stays out of
    // model.lights, all, security and media, so the Light chip, All off, Leaving home, the floor
    // buttons and the security page keep counting the real devices.
    // Not under "Other": a group lands there when it has no room of its own, and its lamps are then
    // usually sitting in real rooms already — showing it there would be the double count again.
    const solo = area === model.unassigned ? []
      : area.groups.filter((id) => !membersOf(hass, id).some((m) => area.tiles.includes(m)));
    // It only becomes a tile. It stays in area.groups as well, so the add dialog still offers it by
    // name after someone hides it, and it is listed there once (the dialog reads all + groups).
    if (solo.length) area.tiles.push(...solo);
    area.tiles.sort(byName);
    area.scenes.sort(byName);
    area.groups.sort(byName);
    // HA's own choice (area settings) wins; otherwise the best room sensor, never a pool, oven or flow pipe.
    if (!area.temperature) area.temperature = roomTemperature(hass, area, area._temps || [], meters)
      || (area !== model.unassigned && isOutdoorRoom(area) ? outdoorFallback : null);
    delete area._temps;
  }
  model.areas = [...areas.values()].sort(
    (a, b) => (a.floor?.level ?? 0) - (b.floor?.level ?? 0) || a.name.localeCompare(b.name)
  );
  // A window that reports closed, tilted and open speaks for its whole device: that sensor joins the
  // security list and the contacts it speaks for leave it, so the window stands there once (#95).
  const wins = windowsOf(hass);
  const spoken = new Set(wins.flatMap((w) => w.speaks));
  const speaks = wins.map((w) => w.id).filter((id) => id.startsWith("sensor.") && !model.security.includes(id));
  model.security = model.security.filter((id) => !spoken.has(id)).concat(speaks);
  model.security.sort(byName);
  return model;
}

/** A room is worth showing with something to switch, or at least a temperature or humidity to read. */
/** A room worth showing: something to switch, or at least something it measures or watches (a door contact, a motion sensor). */
export const roomHasContent = (a) => !!(a.tiles.length || a.temperature || a.humidity || a.sensors?.length);

/** Is this room hidden in the room list? "_other" stands for the Other card (#88). */
export const roomHidden = (s, id) => (s?.containers?.rooms?.hidden || []).includes(id);

/**
 * The room cards Home lays out by itself: rooms with something in them that are not hidden in the
 * room list, and Other when anything is unassigned and Other is not hidden either (#88). Hiding a
 * room used to leave it on Home, where a tap did nothing at all — the room pages look it up in the
 * very list it had been hidden from.
 */
export function homeRoomKeys(model, s) {
  const keys = shownAreas(model, s).filter(roomHasContent).map((a) => `room:${a.id}`);
  if (model?.unassigned?.tiles?.length && !roomHidden(s, "_other")) keys.push("room:_other");
  return keys;
}

/** Devices that move around themselves: they have a device tracker (a car, a phone). */
export const trackedDevices = (hass) =>
  new Set(Object.values(hass.entities || {}).filter((e) => e.device_id && e.entity_id?.startsWith("device_tracker.")).map((e) => e.device_id));

/** The same, worked out once per update for every room that asks (see memo). */
export const trackedOf = (ctx) => memo(ctx, "tracked", () => trackedDevices(ctx.hass));

/** The camera devices, once per update - every room asks, and the registry is long. */
export const camerasOf = (ctx) => memo(ctx, "cameras", () => cameraDevices(ctx.hass));

/** The sensors a room was told not to count as presence (Customise → Presence). */
export const presenceSkip = (ctx, areaId) => new Set(ctx.settings?.cont?.(`room:${areaId}:pres`)?.hidden || []);

/** Every sensor a room could use for presence, in the order they are offered. */
export function presenceSources(hass, area) {
  return (area?.all || []).filter((id) => id.startsWith("binary_sensor.")
    && ["occupancy", "presence", "motion"].includes(hass.states[id]?.attributes.device_class));
}

/**
 * What a camera's detection sensor saw, from its entity id: an integration that can tell things
 * apart makes one sensor per kind ("…_person_occupancy", "…_car_occupancy", "…_dog_occupancy").
 * null for everything else, a camera's "all" sensor included - that one only says something moved.
 */
export function detectKind(id) {
  if (/_(person|people|human)(_|$)/.test(id)) return "person";
  if (/_(car|vehicle|truck|bus|motorcycle|bicycle)(_|$)/.test(id)) return "car";
  if (/_(dog|cat|animal|pet|bird|horse)(_|$)/.test(id)) return "animal";
  return null;
}

/** Person before car before animal: the badge shows the one that matters most. */
const KIND_ORDER = ["person", "car", "animal"];

/** Devices that carry a camera: their detections say what the camera sees, not who is in a room. */
export const cameraDevices = (hass) =>
  new Set(Object.values(hass.entities || {}).filter((e) => e.device_id && e.entity_id?.startsWith("camera.")).map((e) => e.device_id));

/**
 * Is someone in this room? Presence and occupancy sensors count; when a room has one, plain motion sensors
 * there are left out (they drop off while you sit still, and are often the same device seen twice). Only a
 * room without them falls back to motion. { on, since, ids } or null when the room has no such sensor.
 */
export function roomPresence(hass, area, tracked, cameras, skip) {
  const kind = (id) => hass.states[id]?.attributes.device_class;
  const live = (id) => hass.states[id] && !["unavailable", "unknown"].includes(hass.states[id].state);
  // Things that move around themselves (a car's "moving", a phone) are no sign of someone in the room:
  // a sensor whose device also has a device tracker doesn't count.
  const moving = tracked || trackedDevices(hass);
  // "Other" is not a place: it holds everything without an area. A camera's person, car, dog and cat
  // detections would then decide for it, and a car on the street would read as someone in the room.
  // In a real room they still count - a camera with an area is looking at that room (A206).
  const cams = cameras || cameraDevices(hass);
  const watching = area?.id === "_other" ? cams : null;
  const bins = (area?.all || []).filter((id) => id.startsWith("binary_sensor.")
    && !moving.has(hass.entities?.[id]?.device_id)
    && !watching?.has(hass.entities?.[id]?.device_id)
    && !skip?.has(id));
  const presence = bins.filter((id) => ["occupancy", "presence"].includes(kind(id)));
  const ids = (presence.length ? presence : bins.filter((id) => kind(id) === "motion")).filter(live);
  if (!ids.length) return null;
  const on = ids.some((id) => hass.states[id].state === "on");
  const since = Math.max(...ids.map((id) => Date.parse(hass.states[id].last_changed || "") || 0));
  // What is being seen right now (A207). Only a camera can say; a plain presence sensor means a
  // person, and so does a camera sensor that does not name what it saw.
  const seen = new Set(ids.filter((id) => hass.states[id].state === "on" && cams.has(hass.entities?.[id]?.device_id))
    .map((id) => detectKind(id)).filter(Boolean));
  const what = on ? (KIND_ORDER.find((k) => seen.has(k)) || "person") : null;
  return { on, since, ids, kind: what };
}

/**
 * Music Assistant makes its own player for every speaker, usually without a room, next to the speaker's
 * own player (Apple TV/AirPlay, Sonos, Cast …) that has one. The room then showed the speaker's player,
 * idle, while Music Assistant's played elsewhere. So: a Music Assistant player without a room takes the
 * room of its twin (same name, or same device name, from another integration); and while it is
 * available, the room shows it instead of a twin with the same name.
 */
function linkMusicAssistant(hass, model, areas) {
  const reg = (id) => hass.entities?.[id];
  const nameOf = (id) => (hass.states[id]?.attributes.friendly_name || "").trim().toLowerCase();
  const devName = (id) => { const d = hass.devices?.[reg(id)?.device_id]; return (d?.name_by_user || d?.name || "").trim().toLowerCase(); };
  const players = model.all.filter((id) => id.startsWith("media_player."));
  const ma = players.filter((id) => reg(id)?.platform === "music_assistant");
  const move = (id, from, to) => {
    for (const list of ["tiles", "all"]) {
      from[list] = from[list].filter((x) => x !== id);
      if (!to[list].includes(id)) to[list].push(id);
    }
    model.areaOf[id] = to.id;
  };
  for (const id of ma) {
    const others = players.filter((o) => o !== id && reg(o)?.platform !== "music_assistant");
    const twin = others.find((o) => nameOf(o) && nameOf(o) === nameOf(id) && model.areaOf[o] !== "_other")
      || others.find((o) => devName(o) && devName(o) === devName(id) && model.areaOf[o] !== "_other");
    if (twin && model.areaOf[id] === "_other") move(id, model.unassigned, areas.get(model.areaOf[twin]));
    // Still without a room: a copy of a player that lives elsewhere under another name. No tile under
    // Other then (and so not in the media list either).
    if (model.areaOf[id] === "_other") model.unassigned.tiles = model.unassigned.tiles.filter((x) => x !== id);
    // In its room, the Music Assistant player stands for a twin of the same name (while it is there at all).
    const area = areas.get(model.areaOf[id]);
    const same = others.filter((o) => model.areaOf[o] === model.areaOf[id] && nameOf(o) === nameOf(id));
    if (area && same.length && hass.states[id]?.state !== "unavailable") area.tiles = area.tiles.filter((x) => !same.includes(x));
  }
}

/** Signature of the parts of hass that change the model (registries), not states. */
export function registrySignature(hass) {
  // Media players come and go with their reachability (see buildModel): which ones are down is part of it.
  return [hass.areas, hass.devices, hass.entities, hass.floors, downPlayers(hass)];
}
/** The media players that can't be reached right now, as one string. */
const downPlayers = (hass) => Object.keys(hass.states).filter((id) => id.startsWith("media_player.") && hass.states[id].state === "unavailable").sort().join(",");

export function isOn(st) {
  if (!st) return false;
  const s = st.state;
  switch (domainOf(st.entity_id)) {
    case "cover":
    case "valve":
      return s === "open" || s === "opening" || s === "closing";
    case "climate":
    case "water_heater":
      return s !== "off" && s !== "unavailable";
    case "media_player":
      return s === "playing" || s === "paused" || s === "on" || s === "buffering";
    case "lock":
      return s === "unlocked" || s === "open" || s === "opening" || s === "jammed";
    case "vacuum":
    case "lawn_mower":
      return s === "cleaning" || s === "mowing" || s === "returning";
    case "alarm_control_panel":
      return s.startsWith("armed") || s === "triggered";
    case "binary_sensor":
    case "light":
    case "switch":
    case "fan":
    case "input_boolean":
    case "humidifier":
    case "siren":
      return s === "on";
    case "script":
      return s === "on";
    default:
      return false;
  }
}
