// The Modes chip: which of the picked switches and helpers count, and what the chip says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";

const { modeIds, modesSummary, modesText } = await import(LIB + "modes.js");
const { setLanguage, BUILTIN } = await import(LIB + "i18n.js");
await setLanguage("en");
const en = BUILTIN.en;

const hass = fakeHass({
  states: {
    "input_boolean.guest_mode": { state: "off", attributes: { friendly_name: "Guest mode" } },
    "input_boolean.party_mode": { state: "off", attributes: { friendly_name: "Party mode" } },
    "switch.christmas_lights": { state: "off", attributes: { friendly_name: "Christmas lights" } },
    "input_boolean.cleaning": { state: "unavailable", attributes: { friendly_name: "Cleaning" } },
  },
});
const set = (id, state) => { hass.states[id] = { ...hass.states[id], state }; };

test("nothing on: the chip says all off", () => {
  const sum = modesSummary(hass, ["input_boolean.guest_mode", "input_boolean.party_mode"]);
  assert.deepEqual(sum.ids, ["input_boolean.guest_mode", "input_boolean.party_mode"]);
  assert.deepEqual(sum.on, []);
  assert.equal(modesText(hass, sum), en.all_off);
});

test("one on: the chip says its name", () => {
  set("input_boolean.party_mode", "on");
  const sum = modesSummary(hass, ["input_boolean.guest_mode", "input_boolean.party_mode"]);
  assert.deepEqual(sum.on, ["input_boolean.party_mode"]);
  assert.equal(modesText(hass, sum), "Party mode");
});

test("two on: the chip counts them", () => {
  set("switch.christmas_lights", "on");
  const sum = modesSummary(hass, ["input_boolean.party_mode", "switch.christmas_lights"]);
  assert.equal(sum.on.length, 2);
  assert.equal(modesText(hass, sum), en.n_on.replace("{n}", "2"));
});

test("a mode that isn't there drops out, one that can't be reached stays but is not on", () => {
  const sum = modesSummary(hass, ["input_boolean.gone", "input_boolean.cleaning", "input_boolean.guest_mode"]);
  assert.deepEqual(sum.ids, ["input_boolean.cleaning", "input_boolean.guest_mode"]);
  assert.deepEqual(sum.on, []);
  assert.equal(modesText(hass, sum), en.all_off);
});

test("no mode at all: no chip", () => {
  assert.equal(modesSummary(hass, []), null);
  assert.equal(modesSummary(hass, ["input_boolean.gone"]), null);
  assert.equal(modesSummary(hass, undefined), null);
  assert.equal(modesText(hass, null), "");
});

test("only switches and helpers are kept, in their order", () => {
  assert.deepEqual(modeIds({ modes: ["switch.a", "input_boolean.b"] }), ["switch.a", "input_boolean.b"]);
  // Anything else that found its way into the setting is left out, so nothing unswitchable shows up.
  assert.deepEqual(modeIds({ modes: ["light.a", "scene.b", "switch.c", 7, null] }), ["switch.c"]);
  assert.deepEqual(modeIds({}), []);
  assert.deepEqual(modeIds(undefined), []);
});

test("dropdown helpers are modes too: never 'on', the chip shows their option (#83)", async () => {
  const { modeIds, modesSummary, modesText, isDropdown } = await import(LIB + "modes.js");
  assert.deepEqual(modeIds({ modes: ["input_select.house_mode", "select.heat_mode", "input_boolean.guest", "light.x"] }),
    ["input_select.house_mode", "select.heat_mode", "input_boolean.guest"]);
  const hass = fakeHass({ states: {
    "input_select.house_mode": { state: "Holiday", attributes: { options: ["Home", "Holiday"] } },
    "input_boolean.guest": { state: "off", attributes: { friendly_name: "Guest mode" } },
  } });
  delete hass.formatEntityState;
  const sum = modesSummary(hass, ["input_select.house_mode", "input_boolean.guest"]);
  assert.deepEqual(sum.on, []);
  assert.deepEqual(sum.picks, ["input_select.house_mode"]);
  assert.equal(modesText(hass, sum), "Holiday");
  hass.states["input_boolean.guest"].state = "on";
  assert.equal(modesText(hass, modesSummary(hass, ["input_select.house_mode", "input_boolean.guest"])), "Guest mode");
  assert.ok(isDropdown("select.x") && !isDropdown("switch.x"));
});

test("A264: which field a date and time helper needs, its value and the fields for set_datetime", async () => {
  const { datetimeKind, datetimeValue, datetimeService } = await import(LIB + "modes.js");
  const both = { state: "2026-12-20 08:30:00", attributes: { has_date: true, has_time: true } };
  const date = { state: "2026-12-20", attributes: { has_date: true, has_time: false } };
  const time = { state: "08:30:00", attributes: { has_date: false, has_time: true } };
  assert.deepEqual([datetimeKind(both), datetimeKind(date), datetimeKind(time)], ["datetime-local", "date", "time"]);
  assert.deepEqual([datetimeValue(both), datetimeValue(date), datetimeValue(time)], ["2026-12-20T08:30", "2026-12-20", "08:30"]);
  assert.equal(datetimeValue({ state: "unknown", attributes: { has_date: true } }), "");
  assert.deepEqual(datetimeService(both, "2026-12-24T18:00"), { datetime: "2026-12-24 18:00:00" });
  assert.deepEqual(datetimeService(date, "2026-12-24"), { date: "2026-12-24" });
  assert.deepEqual(datetimeService(time, "07:15"), { time: "07:15:00" });
  assert.equal(datetimeService(both, ""), null);
  assert.equal(datetimeService(date, "24.12.2026"), null);
});

test("A264: a date helper never counts as on, and helpers under a mode are not counted twice", async () => {
  const { modeIds, allModeIds, modeKids, kidsShown, modesSummary: sum } = await import(LIB + "modes.js");
  const s = {
    modes: ["input_boolean.holiday", "input_datetime.leave", "input_datetime.back", "input_boolean.guest", "sensor.nope"],
    modeKids: { "input_boolean.holiday": ["input_datetime.leave", "input_datetime.back", "input_datetime.ghost"], "input_datetime.leave": ["input_boolean.guest"] },
  };
  assert.deepEqual(allModeIds(s), ["input_boolean.holiday", "input_datetime.leave", "input_datetime.back", "input_boolean.guest"]);
  assert.deepEqual(modeKids(s), { "input_boolean.holiday": ["input_datetime.leave", "input_datetime.back"] }, "only picked kids, only under a switch");
  assert.deepEqual(modeIds(s), ["input_boolean.holiday", "input_boolean.guest"]);
  const hs = fakeHass({ states: {
    "input_boolean.holiday": { state: "on", attributes: {} },
    "input_datetime.leave": { state: "2026-12-20 08:00:00", attributes: { has_date: true, has_time: true } },
    "input_boolean.guest": { state: "off", attributes: {} },
  } });
  assert.deepEqual(sum(hs, allModeIds(s)).on, ["input_boolean.holiday"], "a date is never on");
  assert.equal(kidsShown(true, false), true, "mode on");
  assert.equal(kidsShown(false, false), false, "mode off, folded");
  assert.equal(kidsShown(false, true), true, "opened with the arrow");
});
