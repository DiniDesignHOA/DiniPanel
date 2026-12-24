import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";
const { boxLayout, moved, wearParts } = await import(LIB + "pagebox.js");
const defs = [{ id: "map", col: "left" }, { id: "rooms", col: "left" }, { id: "status", col: "right" }, { id: "care", col: "right" }];

test("boxes stand in their default places without a setting", () => {
  assert.deepEqual(boxLayout(null, defs), { left: ["map", "rooms"], right: ["status", "care"], wide: [], hidden: [] });
});
test("moved, hidden and own boxes; ids that no longer exist are left out", () => {
  const l = boxLayout({ order: ["rooms", "gone", "map", "care", "status"], care: { col: "wide" }, status: { hidden: true }, "own:x": { title: "Neu" } }, defs);
  assert.deepEqual(l, { left: ["rooms", "map"], right: ["own:x"], wide: ["care"], hidden: ["status"] });
});
test("a box that comes with an update takes its default place in a saved order", () => {
  const l = boxLayout({ order: ["map", "status", "care"] }, defs);
  assert.deepEqual(l.left, ["map", "rooms"]);
  assert.deepEqual(l.right, ["status", "care"]);
  assert.deepEqual(boxLayout({ order: ["rooms"] }, defs).left, ["map", "rooms"]);
});
test("rows move by one place and stop at the ends", () => {
  assert.deepEqual(moved([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(moved([1, 2, 3], 0, -1), [1, 2, 3]);
});
test("a wear sensor finds its hours and its reset button (keys of the Dreame integration)", () => {
  const e = (tk) => ({ device_id: "d", translation_key: tk });
  const entities = { "sensor.m_a": e("sensor_dirty_left"), "sensor.m_b": e("sensor_dirty_time_left"), "button.m_c": e("reset_sensor"), "sensor.m_d": e("main_brush_left"), "sensor.m_e": e("main_brush_time_left"), "button.m_f": e("reset_main_brush"), "button.m_g": e("reset_side_brush") };
  const hass = fakeHass({ states: Object.fromEntries(Object.keys(entities).map((k) => [k, "1"])), entities });
  assert.deepEqual(wearParts(hass, "sensor.m_a"), { time: "sensor.m_b", reset: "button.m_c" });
  assert.deepEqual(wearParts(hass, "sensor.m_d"), { time: "sensor.m_e", reset: "button.m_f" });
});
