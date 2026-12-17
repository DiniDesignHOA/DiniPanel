import { test } from "node:test";
import assert from "node:assert/strict";
import { roomList, roomState, modeLabel } from "../custom_components/hauspanel/frontend/lib/vacuumrooms.js";

const attrs = {
  selected_map: "Obsti",
  rooms: { Obsti: [{ id: 1, name: "Master Bedroom", icon: "mdi:bed" }, { id: 9, name: "Room 9" }, { id: 5, name: "Living Room", icon: "mdi:sofa" }], Other: [{ id: 1, name: "X" }] },
};

test("rooms of the shown map, own names and hidden rooms applied", () => {
  const list = roomList(attrs, { names: { 5: "Wohnzimmer" }, hidden: [9] });
  assert.deepEqual(list.map((r) => [r.id, r.name]), [[1, "Master Bedroom"], [5, "Wohnzimmer"]]);
  assert.equal(roomList(attrs, { hidden: [9] }, true).find((r) => r.id === 9).hidden, true);
  assert.equal(roomList(attrs).find((r) => r.id === 9).icon, "mdi:home-outline");
});

test("no rooms attribute gives an empty list", () => {
  assert.deepEqual(roomList({}), []);
  assert.deepEqual(roomList(undefined), []);
});

test("room state: where it is cleaning, what is finished", () => {
  assert.equal(roomState({ current_segment: 5, running: true }, 5), "active");
  assert.equal(roomState({ current_segment: 5, running: false }, 5), "");
  assert.equal(roomState({ completed_segments: [1] }, 1), "done");
  assert.equal(roomState({ active_segments: [2] }, 2), "queued");
});

test("mode names", () => {
  assert.equal(modeLabel("Sweeping and mopping"), "Saugen + Wischen");
  assert.equal(modeLabel("Unknown mode"), "Unknown mode");
});
