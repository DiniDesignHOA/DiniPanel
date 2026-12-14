// Notices: own entities that show on Home only while they say so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";

const { noticeActive, activeNotices, parseWhen, groupNotices, groupKey, shortNames } = await import(LIB + "notices.js");

test("a helper or switch shows while it is on", () => {
  const hass = fakeHass({ states: { "input_boolean.mail": "on", "binary_sensor.letterbox": "off", "switch.x": "unavailable" } });
  assert.equal(noticeActive(hass.states["input_boolean.mail"], { id: "input_boolean.mail" }), true);
  assert.equal(noticeActive(hass.states["binary_sensor.letterbox"], { id: "binary_sensor.letterbox" }), false);
  assert.equal(noticeActive(hass.states["switch.x"], { id: "switch.x" }), false);
});

test("a sensor shows at the states you enter, numbers compared", () => {
  const hass = fakeHass({ states: { "sensor.washer": "Finished", "sensor.mail_count": "2", "sensor.tank": "15,5" } });
  assert.equal(noticeActive(hass.states["sensor.washer"], { when: ["finished"] }), true, "case does not matter");
  assert.equal(noticeActive(hass.states["sensor.washer"], { when: [] }), false, "a sensor without states never shows");
  assert.equal(noticeActive(hass.states["sensor.mail_count"], { when: [">0"] }), true);
  assert.equal(noticeActive(hass.states["sensor.mail_count"], { when: [">=3"] }), false);
  assert.equal(noticeActive(hass.states["sensor.washer"], { when: ["<20"] }), false, "text is no number");
  assert.deepEqual(parseWhen(" done, finished ;  >0 ,"), ["done", "finished", ">0"]);
});

test("only the active notices, in their order", () => {
  const hass = fakeHass({ states: { "input_boolean.b": "on", "input_boolean.a": "on", "input_boolean.c": "off" } });
  const list = [{ id: "input_boolean.b" }, { id: "input_boolean.c" }, { id: "input_boolean.a" }, { id: "input_boolean.gone" }];
  assert.deepEqual(activeNotices(hass, list).map((n) => n.id), ["input_boolean.b", "input_boolean.a"]);
  assert.deepEqual(activeNotices(hass, undefined), []);
});

const POLLEN = [
  { id: "sensor.pollen_birch", group: "Pollen" },
  { id: "sensor.pollen_grass", group: "Pollen" },
  { id: "sensor.pollen_alder", group: " pollen " },
  { id: "input_boolean.mail" },
];

test("two notices of one group that show at once become one group, where the first one stood", () => {
  const out = groupNotices(POLLEN, ["input_boolean.mail", "sensor.pollen_birch", "sensor.pollen_grass"]);
  assert.deepEqual(out, [
    { id: "input_boolean.mail" },
    { group: "Pollen", key: "pollen", ids: ["sensor.pollen_birch", "sensor.pollen_grass"] },
  ]);
});

test("the group's name may be written differently, and spaces around it don't matter", () => {
  assert.equal(groupKey({ group: "  Pollen  " }), "pollen");
  assert.equal(groupKey({ group: "high  pollen" }), "high pollen");
  assert.equal(groupKey({}), "");
  const out = groupNotices(POLLEN, ["sensor.pollen_grass", "sensor.pollen_alder"]);
  assert.deepEqual(out, [{ group: "Pollen", key: "pollen", ids: ["sensor.pollen_grass", "sensor.pollen_alder"] }]);
});

test("alone in its group, and without a group, a notice stays a normal pill", () => {
  assert.deepEqual(groupNotices(POLLEN, ["sensor.pollen_birch"]), [{ id: "sensor.pollen_birch" }]);
  assert.deepEqual(groupNotices(POLLEN, ["input_boolean.mail", "sensor.pollen_alder"]),
    [{ id: "input_boolean.mail" }, { id: "sensor.pollen_alder" }]);
  assert.deepEqual(groupNotices([], ["sensor.unknown"]), [{ id: "sensor.unknown" }]);
  assert.deepEqual(groupNotices(POLLEN, []), []);
  assert.deepEqual(groupNotices(undefined, undefined), []);
});

test("the names in a group's line lose the beginning they share", () => {
  assert.deepEqual(shortNames(["Pollen Birch", "Pollen Grass"]), ["Birch", "Grass"]);
  assert.deepEqual(shortNames(["Pollen · Birch", "pollen · Grass"]), ["Birch", "Grass"], "case and separators aside");
  assert.deepEqual(shortNames(["Birch", "Grass"]), ["Birch", "Grass"], "nothing shared, nothing cut");
  assert.deepEqual(shortNames(["Pollen Birch", "Pollen Birchwood"]), ["Birch", "Birchwood"], "whole words only");
  assert.deepEqual(shortNames(["Pollen", "Pollen Grass"]), ["Pollen", "Pollen Grass"], "one would be left with nothing");
  assert.deepEqual(shortNames(["Pollen"]), ["Pollen"]);
  assert.deepEqual(shortNames([]), []);
});

test("own limits for the air heads-up; without a setting the defaults, nonsense falls back (#111)", async () => {
  const { airLimits, airRooms, CO2_HIGH, HUMID_HIGH, PM25_HIGH } = await import(LIB + "notices.js");
  const { HOUSE_KEYS } = await import(LIB + "store.js");
  const { fakeHass } = await import("./fake.mjs");
  assert.deepEqual(airLimits({}), { co2: CO2_HIGH, humidity: HUMID_HIGH, pm25: PM25_HIGH });
  assert.deepEqual(airLimits({ airLimits: { co2: 1000, humidity: 60, pm25: 15 } }), { co2: 1000, humidity: 60, pm25: 15 });
  assert.deepEqual(airLimits({ airLimits: { co2: 50, humidity: "x", pm25: 9999 } }), { co2: CO2_HIGH, humidity: HUMID_HIGH, pm25: PM25_HIGH });
  const hass = fakeHass({
    areas: { kitchen: { area_id: "kitchen", name: "Kitchen" } },
    states: { "sensor.kitchen_co2": { state: "1100", attributes: { device_class: "carbon_dioxide" } } },
    entities: { "sensor.kitchen_co2": { area_id: "kitchen" } },
  });
  assert.deepEqual(airRooms(hass).map((r) => r.area), [], "1100 ppm is fine by default");
  assert.deepEqual(airRooms(hass, airLimits({ airLimits: { co2: 1000 } })).map((r) => r.area), ["kitchen"]);
  assert.ok(HOUSE_KEYS.includes("airLimits"));
});

test("A197: a humidity sensor hidden under Settings → Hiding sets off no air heads-up, another one in the room still does (#138)", async () => {
  const { airRooms } = await import(LIB + "notices.js");
  const { fakeHass } = await import("./fake.mjs");
  const hum = (v) => ({ state: String(v), attributes: { device_class: "humidity" } });
  const hass = fakeHass({
    areas: { terrace: { area_id: "terrace", name: "Wintergarten" }, bath: { area_id: "bath", name: "Bath" } },
    states: { "sensor.terrace_humidity": hum(85), "sensor.bath_humidity": hum(50), "sensor.bath_humidity_2": hum(50) },
    entities: { "sensor.terrace_humidity": { area_id: "terrace" }, "sensor.bath_humidity": { area_id: "bath" }, "sensor.bath_humidity_2": { area_id: "bath" } },
  });
  // Without a rule: as before.
  assert.deepEqual(airRooms(hass).map((r) => r.area), ["terrace"]);
  assert.deepEqual(airRooms(hass, undefined, {}).map((r) => r.area), ["terrace"]);
  // Hidden by entity or by pattern: nothing.
  assert.deepEqual(airRooms(hass, undefined, { entities: ["sensor.terrace_humidity"] }), []);
  assert.deepEqual(airRooms(hass, undefined, { patterns: ["*terrace*"] }), []);
  // Two in the bath, the hidden one high: the other one still counts.
  hass.states["sensor.bath_humidity"].state = "90";
  hass.states["sensor.bath_humidity_2"].state = "75";
  const r = airRooms(hass, undefined, { entities: ["sensor.terrace_humidity", "sensor.bath_humidity"] });
  assert.deepEqual(r.map((x) => [x.area, x.humidity]), [["bath", 75]]);
});

test("A268: a helper notice carries the tick unless it is set to show only; other domains never do", async () => {
  const { noticeClears } = await import(LIB + "notices.js");
  assert.equal(noticeClears("input_boolean.mail", { id: "input_boolean.mail" }), true, "default as before");
  assert.equal(noticeClears("input_boolean.mail", undefined), true);
  assert.equal(noticeClears("input_boolean.mail", { id: "input_boolean.mail", check: false }), false, "show only");
  assert.equal(noticeClears("binary_sensor.mail", { id: "binary_sensor.mail", check: false }), false);
  assert.equal(noticeClears("binary_sensor.mail", { id: "binary_sensor.mail" }), false);
});

test("A267: the phone header and the tablet header both carry the calendar and reminders buttons", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../custom_components/hauspanel/frontend/hauspanel.js", import.meta.url), "utf8");
  const body = (name) => src.slice(src.indexOf(`  ${name}() {`), src.indexOf("\n  }\n", src.indexOf(`  ${name}() {`)));
  assert.match(body("_renderHeader"), /this\.agendaButtons\(\)/);
  assert.match(body("_renderPhoneHeader"), /this\.agendaButtons\(\)/);
});
