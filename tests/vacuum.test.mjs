// The robot vacuum popup: rooms to clean (A216, #145).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";

const { cleanAreas, pickedAreas, CLEAN_AREA, vacuumSlots } = await import(LIB + "vacuum.js");
const { durationMin } = await import(LIB + "popkit.js");

test("A216: the mapped areas of a robot that can clean by area, in Home Assistant's order", () => {
  const hass = fakeHass({ areas: { kitchen: { area_id: "kitchen", name: "Kitchen" }, bath: { area_id: "bath", name: "Bath" }, hall: { area_id: "hall", name: "Hall" } } });
  const st = { attributes: { supported_features: CLEAN_AREA | 8192 } };
  const options = { vacuum: { area_mapping: { bath: ["3"], kitchen: ["1", "2"], hall: [] } } };
  assert.deepEqual(cleanAreas(hass, st, options), [{ id: "kitchen", name: "Kitchen" }, { id: "bath", name: "Bath" }]);
  assert.deepEqual(cleanAreas(hass, { attributes: { supported_features: 8192 } }, options), [], "without the feature: as before");
  assert.deepEqual(cleanAreas(hass, st, {}), [], "nothing mapped yet");
  assert.deepEqual(cleanAreas(hass, st, undefined), []);
});

test("A216: picked areas keep the order they were tapped in, and ones that are gone drop out", () => {
  const areas = [{ id: "kitchen" }, { id: "bath" }];
  assert.deepEqual(pickedAreas(["bath", "kitchen"], areas), ["bath", "kitchen"]);
  assert.deepEqual(pickedAreas(["garage", "kitchen"], areas), ["kitchen"]);
  assert.deepEqual(pickedAreas([], areas), []);
});

test("A228: Roborock and Ecovacs sensors by their keys in any language, English endings as before", () => {
  const hass = fakeHass({
    states: {
      "vacuum.robbi": "docked", "sensor.robbi_reinigungsbereich": "23", "sensor.robbi_reinigungszeit": "1260", "sensor.robbi_status": "charging",
      "sensor.robbi_batterie": "88", "sensor.robbi_gesamtreinigungsbereich": "900",
      "vacuum.x20": "docked", "sensor.x20_cleaning_area": "12", "sensor.x20_cleaning_time": "30", "sensor.x20_filter_life_level": "70",
    },
    entities: {
      "vacuum.robbi": { device_id: "r", platform: "roborock" },
      "sensor.robbi_reinigungsbereich": { device_id: "r", platform: "roborock", translation_key: "cleaning_area" },
      "sensor.robbi_reinigungszeit": { device_id: "r", platform: "roborock", translation_key: "cleaning_time" },
      "sensor.robbi_status": { device_id: "r", platform: "roborock", translation_key: "status" },
      "sensor.robbi_gesamtreinigungsbereich": { device_id: "r", platform: "roborock", translation_key: "total_cleaning_area" },
      "sensor.robbi_batterie": { device_id: "r", platform: "roborock" },
      "vacuum.x20": { device_id: "x", platform: "xiaomi_miot" },
      "sensor.x20_cleaning_area": { device_id: "x", platform: "xiaomi_miot" },
      "sensor.x20_cleaning_time": { device_id: "x", platform: "xiaomi_miot" },
      "sensor.x20_filter_life_level": { device_id: "x", platform: "xiaomi_miot" },
    },
  });
  hass.states["sensor.robbi_batterie"].attributes.device_class = "battery";
  const r = vacuumSlots(hass, "r");
  assert.equal(r.area, "sensor.robbi_reinigungsbereich");
  assert.equal(r.time, "sensor.robbi_reinigungszeit");
  assert.equal(r.status, "sensor.robbi_status");
  assert.equal(r.battery, "sensor.robbi_batterie");
  const x = vacuumSlots(hass, "x");
  assert.equal(x.area, "sensor.x20_cleaning_area");
  assert.equal(x.time, "sensor.x20_cleaning_time");
  assert.equal(x.filter, "sensor.x20_filter_life_level");
});

test("A228: the cleaning time is read by its unit: seconds, minutes, hours, none", () => {
  const hass = fakeHass({ states: { "sensor.s": "1260", "sensor.m": "21", "sensor.h": "0.5", "sensor.n": "21", "sensor.x": "unknown" } });
  hass.states["sensor.s"].attributes.unit_of_measurement = "s";
  hass.states["sensor.m"].attributes.unit_of_measurement = "min";
  hass.states["sensor.h"].attributes.unit_of_measurement = "h";
  assert.equal(durationMin(hass, "sensor.s"), 21);
  assert.equal(durationMin(hass, "sensor.m"), 21);
  assert.equal(durationMin(hass, "sensor.h"), 30);
  assert.equal(durationMin(hass, "sensor.n"), 21);
  assert.equal(durationMin(hass, "sensor.x"), null);
  assert.equal(durationMin(hass, undefined), null);
});

test("A238: Roborock's mop intensity, mop mode and cleaning mode, config entities too, only from roborock, in that order", async () => {
  const { roborockSelects } = await import(LIB + "vacuum.js");
  const e = (key, extra = {}) => ({ device_id: "r", platform: "roborock", translation_key: key, entity_category: "config", ...extra });
  const hass = fakeHass({
    states: { "select.robbi_wischmodus": "standard", "select.robbi_wasserstaerke": "moderate", "select.robbi_reinigungsroute": "fast",
      "select.robbi_reinigungsmodus": "vacuum", "select.other_mop": "low" },
    entities: { "select.robbi_wischmodus": e("mop_mode"), "select.robbi_wasserstaerke": e("mop_intensity"), "select.robbi_reinigungsroute": e("cleaning_route"),
      "select.robbi_reinigungsmodus": e("cleaning_mode"), "select.other_mop": { device_id: "r", platform: "dreame_vacuum", translation_key: "mop_intensity" } },
  });
  assert.deepEqual(roborockSelects(hass, "r"), ["select.robbi_wasserstaerke", "select.robbi_wischmodus", "select.robbi_reinigungsmodus"]);
  assert.deepEqual(roborockSelects(hass, "x"), []);
});

test("A258: Dreame and Ecovacs get their cleaning mode and water as chips, by their own keys; nothing guessed from ids", async () => {
  const { vacuumSelects } = await import(LIB + "vacuum.js");
  const e = (dev, platform, key) => ({ device_id: dev, platform, translation_key: key, entity_category: "config" });
  const hass = fakeHass({
    states: { "select.l10_reinigungsmodus": "sweeping", "select.l10_wassermenge": "medium", "select.l10_saugstaerke": "standard",
      "select.deebot_arbeitsmodus": "vacuum_and_mop", "select.deebot_wassermenge": "high", "select.x_cleaning_mode": "a" },
    entities: { "select.l10_reinigungsmodus": e("d", "dreame_vacuum", "cleaning_mode"), "select.l10_wassermenge": e("d", "dreame_vacuum", "water_volume"),
      "select.l10_saugstaerke": e("d", "dreame_vacuum", "suction_level"),
      "select.deebot_arbeitsmodus": e("c", "ecovacs", "work_mode"), "select.deebot_wassermenge": e("c", "ecovacs", "water_amount"),
      "select.x_cleaning_mode": { device_id: "x", platform: "matter" } },
  });
  assert.deepEqual(vacuumSelects(hass, "d"), ["select.l10_reinigungsmodus", "select.l10_wassermenge"]);
  assert.deepEqual(vacuumSelects(hass, "c"), ["select.deebot_wassermenge", "select.deebot_arbeitsmodus"].reverse());
  assert.deepEqual(vacuumSelects(hass, "x"), [], "an id alone is not enough");
});

test("A270: suction levels carry Home Assistant's name, the raw value without one", async () => {
  const { fanLabel } = await import(LIB + "vacuum.js");
  const st = { entity_id: "vacuum.robo", state: "docked", attributes: { fan_speed: "max_plus" } };
  const names = { max_plus: "Max plus", quiet: "Quiet" };
  const hass = { formatEntityAttributeValue: (s, attr, v) => (attr === "fan_speed" ? names[v] : undefined) };
  assert.equal(fanLabel(hass, st, "max_plus"), "Max plus");
  assert.equal(fanLabel(hass, st, "turbo"), "turbo", "no name for this level");
  assert.equal(fanLabel({}, st, "max_plus"), "max_plus", "an older Home Assistant without the helper");
});
