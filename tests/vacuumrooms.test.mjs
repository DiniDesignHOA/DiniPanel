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

import { ago, trackRun, estimate } from "../custom_components/hauspanel/frontend/lib/vacuumrooms.js";
test("ago: relative time words", () => {
  const now = new Date(2026, 11, 18, 15, 0).getTime();
  assert.equal(ago(now - 30000, now), "gerade eben");
  assert.equal(ago(now - 20 * 60000, now), "vor 20 Min.");
  assert.equal(ago(now - 3 * 3600000, now), "vor 3 Std.");
  assert.equal(ago(new Date(2026, 11, 17, 23, 0).getTime(), now), "gestern");
  assert.equal(ago(new Date(2026, 11, 14, 10, 0).getTime(), now), "vor 4 Tagen");
});
test("trackRun: records a room when the robot moves on, keeps a running average", () => {
  const tr = { seg: null, start: 0 };
  const t0 = 1_000_000;
  assert.deepEqual(trackRun({ running: true, current_segment: 1 }, {}, t0, tr), []);
  const out = trackRun({ running: true, current_segment: 2 }, {}, t0 + 10 * 60000, tr);
  assert.equal(out[0][0], 1); assert.equal(out[0][1].mins, 10); assert.equal(out[0][1].n, 1);
  const end = trackRun({ running: false, current_segment: 2 }, { 2: { mins: 20, n: 1 } }, t0 + 40 * 60000, tr);
  assert.equal(end[0][0], 2); assert.equal(end[0][1].mins, 25); // (20 + 30) / 2
  assert.deepEqual(trackRun({ running: false }, {}, t0 + 50 * 60000, tr), []);
});
test("trackRun: ignores runs under a minute", () => {
  const tr = { seg: null, start: 0 };
  trackRun({ running: true, current_segment: 1 }, {}, 0, tr);
  assert.deepEqual(trackRun({ running: false }, {}, 30000, tr), []);
});
test("estimate: sums minutes times repeats and counts rooms without data", () => {
  assert.deepEqual(estimate([1, 2, 3], { 1: { mins: 10 }, 2: { mins: 5.4 } }, 2), { mins: 31, unknown: 1 });
});
