// Lights marked "not counted" (a word clock, an aquarium): they keep their tile, but no count,
// no dot and no group button takes them along.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeHass, LIB } from "./fake.mjs";

const { countedLights } = await import(LIB + "model.js");
const { roomStats, onText } = await import(LIB + "layouts.js");
const { editToggle, canTapSwitch, tapSwitches } = await import(LIB + "tile.js");

/** A context with just enough of HausPanel for roomStats: the states and the panel settings. */
const ctx = (hass, s = {}) => ({
  hass,
  settings: { s, arrange: (_id, items, exists) => ({ items: items.filter(exists), hidden: [] }) },
});

const area = (id, tiles) => ({ id, name: id, tiles });

test("countedLights leaves out the marked lights and nothing else", () => {
  const ids = ["light.a", "light.b", "light.c"];
  assert.deepEqual(countedLights({ uncounted: { "light.b": true } }, ids), ["light.a", "light.c"]);
  // No setting at all, an empty list, and a mark for something that is not in the list.
  assert.deepEqual(countedLights({}, ids), ids);
  assert.deepEqual(countedLights(undefined, ids), ids);
  assert.deepEqual(countedLights({ uncounted: { "light.z": true } }, ids), ids);
  assert.deepEqual(countedLights({ uncounted: { "light.a": true } }, []), []);
});

test("a room with only a not counted light on says all off and shows no dot for it", () => {
  const hass = fakeHass({ states: { "light.word_clock": "on", "light.ceiling": "off" } });
  const a = area("living", ["light.word_clock", "light.ceiling"]);
  const before = roomStats(ctx(hass), a);
  assert.equal(before.on, 1);
  assert.equal(before.total, 2);
  assert.equal(before.lightsOn, 1);
  assert.deepEqual(before.dotIds, ["light.word_clock", "light.ceiling"]);

  const after = roomStats(ctx(hass, { uncounted: { "light.word_clock": true } }), a);
  assert.equal(after.on, 0);
  assert.equal(after.total, 1);
  assert.equal(after.lightsOn, 0);
  assert.deepEqual(after.lights, ["light.ceiling"]);
  assert.deepEqual(after.dotIds, ["light.ceiling"]);
  // The tile itself stays in the room, it is only left out of the counting.
  assert.ok(after.items.includes("light.word_clock"));
  assert.equal(onText(after), onText({ total: 1, on: 0 }));
});

test("a room without a mark counts as before, sockets keep their own dot", () => {
  const hass = fakeHass({ states: { "light.a": "on", "light.b": "on", "switch.plug": "on" } });
  const s = roomStats(ctx(hass, { uncounted: {} }), area("office", ["light.a", "light.b", "switch.plug"]));
  assert.equal(s.on, 2);
  assert.equal(s.total, 2);
  assert.deepEqual(s.lights, ["light.a", "light.b"]);
  assert.deepEqual(s.dotIds, ["light.a", "light.b", "switch.plug"]);
});

test("editToggle: counting for lights, meter only for measuring sockets, nothing else", () => {
  const hass = fakeHass({
    states: {
      "light.ceiling": "on",
      "switch.plug": { state: "on" },
      "switch.ac": "off",
      "sensor.plug_power": { state: "42", attributes: { device_class: "power" } },
      "media_player.tv": "off",
    },
    entities: {
      "switch.plug": { device_id: "d1" },
      "sensor.plug_power": { device_id: "d1" },
      "switch.ac": { device_id: "d2" },
    },
  });
  assert.equal(editToggle(ctx(hass), "light.ceiling"), "count");
  // A socket only gets the button when something at its device measures power.
  assert.equal(editToggle(ctx(hass), "switch.plug"), "meter");
  assert.equal(editToggle(ctx(hass), "switch.ac"), null);
  // Already set to meter only: the button stays, so it can be switched back.
  assert.equal(editToggle(ctx(hass, { meters: { "switch.ac": true } }), "switch.ac"), "meter");
  // Anything else, a bundle key, a separator and an entity that is gone.
  assert.equal(editToggle(ctx(hass), "media_player.tv"), null);
  assert.equal(editToggle(ctx(hass), "wbx:garden"), null);
  assert.equal(editToggle(ctx(hass), "sep:1"), null);
  assert.equal(editToggle(ctx(hass), "light.gone"), null);
  assert.equal(editToggle(ctx(hass), undefined), null);
});

test("every light of a room not counted: no lights left to switch", () => {
  const hass = fakeHass({ states: { "light.aquarium": "on" } });
  const s = roomStats(ctx(hass, { uncounted: { "light.aquarium": true } }), area("hall", ["light.aquarium"]));
  assert.deepEqual(s.lights, []);
  assert.equal(s.total, 0);
  assert.equal(s.lightsOn, 0);
});

// Mail (Fabrizio): the Light chip on Home did not always count every light that was on, while the
// room cards did. Home now counts what the room cards count, room by room, Other included.
const { homeLights, homeLightRooms } = await import(LIB + "layouts.js");

/** Rooms as HausPanel lists them, with roomList like the panel's. */
const homeCtx = (hass, rooms, s = {}) => ({ ...ctx(hass, s), roomList: () => rooms });
const group = (members, state = "on") => ({ state, attributes: { entity_id: members } });

test("Home counts a group that stands in for hidden lamps, and a light without a room", () => {
  const hass = fakeHass({
    states: { "light.attic_all": group(["light.attic_a", "light.attic_b"]), "light.attic_a": "on", "light.attic_b": "on", "light.loose": "on", "light.ceiling": "off" },
    entities: { "light.attic_all": { platform: "group" } },
  });
  // The attic's lamps are hidden, so its group is the tile (see model.test.mjs); the loose lamp sits under Other.
  const rooms = [area("attic", ["light.attic_all"]), area("kitchen", ["light.ceiling"]), area("_other", ["light.loose"])];
  const c = homeCtx(hass, rooms);
  assert.deepEqual(homeLights(c), ["light.attic_all", "light.ceiling", "light.loose"]);
  assert.equal(homeLights(c).filter((id) => hass.states[id].state === "on").length, 2, "what the room cards add up to");
  assert.deepEqual(homeLightRooms(c).map((r) => [r.a.id, r.ids]), [["attic", ["light.attic_all"]], ["kitchen", ["light.ceiling"]], ["_other", ["light.loose"]]]);
});

test("a group next to one of its lamps elsewhere in the house counts once, through the lamp", () => {
  const hass = fakeHass({
    states: { "light.all_down": group(["light.ceiling", "light.desk"]), "light.ceiling": "on", "light.desk": "off" },
    entities: { "light.all_down": { platform: "group" } },
  });
  const c = homeCtx(hass, [area("hall", ["light.all_down"]), area("kitchen", ["light.ceiling"])]);
  assert.deepEqual(homeLights(c), ["light.ceiling"], "the group would switch and count the lamp twice");
  assert.deepEqual(homeLightRooms(c).map((r) => r.a.id), ["kitchen"]);
  // The same lamp added to two rooms by hand counts once too.
  const twice = homeCtx(hass, [area("kitchen", ["light.ceiling"]), area("office", ["light.ceiling", "light.desk"])]);
  assert.deepEqual(homeLights(twice), ["light.ceiling", "light.desk"]);
});

test("a light marked not counted stays out of Home's count", () => {
  const hass = fakeHass({ states: { "light.word_clock": "on", "light.ceiling": "on" } });
  const c = homeCtx(hass, [area("living", ["light.word_clock", "light.ceiling"])], { uncounted: { "light.word_clock": true } });
  assert.deepEqual(homeLights(c), ["light.ceiling"]);
});

// A84 (#57): "On now" lists a light group that stands in for hidden lamps, like the light popup counts it.
const { onNowIds } = await import(LIB + "layouts.js");
const onNowCtx = (hass, rooms, all, s = {}) => ({ ...homeCtx(hass, rooms, s), model: { all } });

test("On now: a group for hidden lamps is in, other helpers stay out", () => {
  const hass = fakeHass({
    states: {
      "light.attic_all": group(["light.attic_a", "light.attic_b"]), "light.attic_a": "on", "light.attic_b": "on",
      "light.ceiling": "on", "light.tpl": "on", "light.kiosk_screen": "on", "light.bm": "on", "light.helper_group": group(["light.ceiling"]),
      "switch.desk_plug": "on",
    },
    entities: {
      "light.attic_all": { platform: "group" }, "light.helper_group": { platform: "group" },
      "light.tpl": { platform: "template" }, "light.bm": { platform: "browser_mod" },
    },
  });
  // The attic's lamps are hidden (not in model.all); its group is the attic's tile.
  const rooms = [area("attic", ["light.attic_all"]), area("kitchen", ["light.ceiling", "light.tpl"])];
  const all = ["light.ceiling", "light.tpl", "light.kiosk_screen", "light.bm", "light.helper_group", "switch.desk_plug"];
  assert.deepEqual(onNowIds(onNowCtx(hass, rooms, all)), ["light.ceiling", "switch.desk_plug", "light.attic_all"]);
});

test("On now: a group next to one of its own lamps stays out, an off group too", () => {
  const hass = fakeHass({
    states: { "light.down": group(["light.ceiling", "light.desk"]), "light.ceiling": "on", "light.desk": "on" },
    entities: { "light.down": { platform: "group" } },
  });
  // The desk lamp is hidden, the ceiling lamp is not: the ceiling lamp is listed, the group would show it twice.
  const c = onNowCtx(hass, [area("hall", ["light.down"]), area("kitchen", ["light.ceiling"])], ["light.ceiling"]);
  assert.deepEqual(onNowIds(c), ["light.ceiling"]);
  // A lamp marked "not counted" is still listed on its own, so its group stays out as well.
  const marked = onNowCtx(hass, [area("hall", ["light.down"]), area("kitchen", ["light.ceiling"])], ["light.ceiling"], { uncounted: { "light.ceiling": true } });
  assert.deepEqual(onNowIds(marked), ["light.ceiling"]);
  const off = fakeHass({
    states: { "light.attic_all": group(["light.attic_a"], "off"), "light.attic_a": "off" },
    entities: { "light.attic_all": { platform: "group" } },
  });
  assert.deepEqual(onNowIds(onNowCtx(off, [area("attic", ["light.attic_all"])], [])), []);
});

test("Hue rooms and zones: groups by default, lights of their own with the switch; group helpers unchanged (Fabrizio)", async () => {
  const { buildModel, dedupeGroups, setHueGroups } = await import(LIB + "model.js");
  const { fakeHass } = await import("./fake.mjs");
  const hass = fakeHass({
    areas: { living: { area_id: "living", name: "Living" } },
    states: {
      "light.lamp_a": "on", "light.lamp_b": "on",
      "light.hue_zone_sofa": { state: "on", attributes: { is_hue_group: true, hue_type: "zone", entity_id: ["light.lamp_a", "light.lamp_b"] } },
      "light.all_living": { state: "on", attributes: { entity_id: ["light.lamp_a", "light.lamp_b"] } },
    },
    entities: {
      "light.lamp_a": { area_id: "living", platform: "hue" }, "light.lamp_b": { area_id: "living", platform: "hue" },
      "light.hue_zone_sofa": { area_id: "living", platform: "hue" }, "light.all_living": { area_id: "living", platform: "group" },
    },
  });
  const ids = ["light.lamp_a", "light.lamp_b", "light.hue_zone_sofa", "light.all_living"];
  try {
    setHueGroups(false);
    let m = buildModel(hass, {});
    let a = m.areas.find((x) => x.id === "living");
    assert.ok(a.groups.includes("light.hue_zone_sofa") && !a.tiles.includes("light.hue_zone_sofa"));
    assert.deepEqual(dedupeGroups(hass, ids), ["light.lamp_a", "light.lamp_b"]);
    setHueGroups(true);
    m = buildModel(hass, {});
    a = m.areas.find((x) => x.id === "living");
    assert.ok(a.tiles.includes("light.hue_zone_sofa") && m.lights.includes("light.hue_zone_sofa"));
    assert.ok(a.groups.includes("light.all_living"), "a group helper stays a group");
    assert.deepEqual(dedupeGroups(hass, ids), ["light.lamp_a", "light.lamp_b", "light.hue_zone_sofa"]);
  } finally {
    setHueGroups(false);
  }
});

// --- A149 (#97): "tap switches" per tile --------------------------------------------------------
test("A149: only tiles with one thing to switch are offered 'tap switches' (#97)", () => {
  const hass = fakeHass({
    states: {
      "light.ceiling": "on",
      "switch.plug": { state: "on" },
      "cover.blind": { state: "open", attributes: { device_class: "blind" } },
      "valve.water": { state: "closed" },
      "media_player.tv": "off",
      // No single obvious action: these keep opening their controls on a tap.
      "climate.living": { state: "heat" },
      "water_heater.boiler": { state: "eco" },
      "vacuum.robot": "docked",
      "sensor.plug_power": { state: "42", attributes: { device_class: "power" } },
    },
    entities: { "switch.plug": { device_id: "d1" }, "sensor.plug_power": { device_id: "d1" } },
  });
  for (const id of ["light.ceiling", "switch.plug", "cover.blind", "valve.water", "media_player.tv"]) {
    assert.equal(canTapSwitch(ctx(hass), id), true, id);
  }
  for (const id of ["climate.living", "water_heater.boiler", "vacuum.robot", "sensor.plug_power"]) {
    assert.equal(canTapSwitch(ctx(hass), id), false, id);
  }
  // A row carries its own switch already, so there is nothing to offer there.
  assert.equal(canTapSwitch(ctx(hass), "light.ceiling", "row"), false);
  // A socket set to "meter only" must not switch at all, nor a power sensor shown as a device.
  assert.equal(canTapSwitch(ctx(hass, { meters: { "switch.plug": true } }), "switch.plug"), false);
  assert.equal(canTapSwitch(ctx(hass, { powerDevices: { "sensor.plug_power": {} } }), "sensor.plug_power"), false);
  // A bundle key, a separator and an entity that is gone.
  assert.equal(canTapSwitch(ctx(hass), "wbx:garden"), false);
  assert.equal(canTapSwitch(ctx(hass), "sep:1"), false);
  assert.equal(canTapSwitch(ctx(hass), "light.gone"), false);
  assert.equal(canTapSwitch(ctx(hass), undefined), false);
});

test("A149: nothing switches on a tap until it is set, one tile at a time (#97)", () => {
  const hass = fakeHass({ states: { "light.ceiling": "on", "light.lamp": "on" } });
  // No default per kind: a fresh panel behaves exactly as before.
  assert.equal(tapSwitches(ctx(hass), "light.ceiling"), false);
  const set = ctx(hass, { tapToggle: { "light.ceiling": true } });
  assert.equal(tapSwitches(set, "light.ceiling"), true);
  assert.equal(tapSwitches(set, "light.lamp"), false, "the setting is per tile");
});

test("Light overview (variant C, 14.12.): lamps on, rooms with a lamp on, average brightness of the lamps that are on", async () => {
  const { lightSummary } = await import(LIB + "overviews.js");
  const st = (state, b) => ({ state, attributes: b == null ? {} : { brightness: b } });
  const hass = fakeHass({ states: { "light.a": st("on", 255), "light.b": st("on", 128), "light.c": st("off"), "light.d": st("on"), "light.e": st("off") } });
  const rooms = [{ a: { name: "Wohnzimmer" }, ids: ["light.a", "light.b", "light.c"] }, { a: { name: "Büro" }, ids: ["light.d"] }, { a: { name: "Flur" }, ids: ["light.e"] }];
  assert.deepEqual(lightSummary(hass, rooms), { on: 3, rooms: 2, avg: 83 });
  assert.deepEqual(lightSummary(fakeHass({ states: {} }), rooms), { on: 0, rooms: 0, avg: 0 });
});
