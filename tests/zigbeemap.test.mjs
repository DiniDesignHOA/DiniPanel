import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";
const { packMap, parents, pairs, affine, mapRooms, spread, lqiClass, zigbeeDevices, mapCameras, roomGrid } = await import(LIB + "zigbeemap.js");
const n = (id, type) => ({ ieeeAddr: id, friendlyName: id, type });
// Like Zigbee2MQTT: target is the asked device, source its neighbour; relationship says what the neighbour is to it.
const l = (source, target, lqi, relationship) => ({ source: { ieeeAddr: source }, target: { ieeeAddr: target }, lqi, relationship });
const raw = {
  nodes: [n("C", "Coordinator"), n("R1", "Router"), n("R2", "Router"), n("E", "EndDevice"), n("F", "EndDevice")],
  links: [l("R1", "C", 200, 2), l("R2", "C", 20, 2), l("R2", "R1", 120, 2), l("R1", "R2", 110, 2), l("E", "R2", 60, 1), l("E", "C", 90, 3), l("ghost", "C", 5, 1)],
};

test("who hangs on whom: known for battery devices, the best way for mains devices", () => {
  const p = parents(packMap(raw, 1));
  assert.deepEqual(p.E, { parent: "R2", lqi: 60, sure: true });
  assert.deepEqual(p.R1, { parent: "C", lqi: 200, sure: false });
  assert.deepEqual(p.R2, { parent: "R1", lqi: 110, sure: false });
  assert.equal(p.F, undefined);
  assert.equal(p.C, undefined);
});
test("links to unknown devices go, both directions count once with the weaker value", () => {
  const m = packMap(raw, 1);
  assert.equal(m.links.length, 6);
  assert.equal(pairs(m).find((x) => [x.a, x.b].sort().join() === "R1,R2").lqi, 110);
  assert.deepEqual([lqiClass(200), lqiClass(60), lqiClass(20), lqiClass(null)], ["good", "fair", "weak", "none"]);
});
const calibration_points = [{ vacuum: { x: 0, y: 0 }, map: { x: 100, y: 400 } }, { vacuum: { x: 1000, y: 0 }, map: { x: 120, y: 400 } }, { vacuum: { x: 0, y: 1000 }, map: { x: 100, y: 380 } }];
test("robot coordinates to pixels and back", () => {
  const f = affine(calibration_points);
  assert.deepEqual(f.to(5000, 5000).map(Math.round), [200, 300]);
  assert.deepEqual(f.from(200, 300).map(Math.round), [5000, 5000]);
  assert.equal(affine([]), null);
  assert.deepEqual(mapRooms({ calibration_points, rooms: { 1: { name: "Küche", x0: 0, y0: 0, x1: 5000, y1: 5000 }, 2: { name: "leer" } } }), { "küche": [100, 300, 200, 400] });
});
test("places stay inside the room", () => {
  for (const k of [1, 2, 5, 9]) {
    const p = spread([10, 10, 110, 60], k);
    assert.equal(p.length, k);
    assert.ok(p.every(([x, y]) => x > 10 && x < 110 && y > 10 && y < 60));
    assert.equal(new Set(p.map(String)).size, k);
  }
  assert.equal(Object.keys(roomGrid(["a", "b", "c"]).rooms).length, 3);
});
test("Home Assistant's device of a Zigbee address, and the maps with rooms (a saved one first)", () => {
  const hass = fakeHass({ devices: { d: { id: "d", identifiers: [["mqtt", "zigbee2mqtt_0x00158D0001ABCDEF"]] }, b: { id: "b", identifiers: [["mqtt", "zigbee2mqtt_bridge_0x00124b0001abcdef"]] } },
    states: { "camera.movi_current_map": { state: "x", attributes: { calibration_points, rooms: { 1: {} } } }, "camera.movi_saved_map": { state: "x", attributes: { calibration_points, rooms: { 1: {} } } }, "camera.tuer": "idle" } });
  assert.equal(zigbeeDevices(hass)["0x00158d0001abcdef"].id, "d");
  assert.equal(Object.keys(zigbeeDevices(hass)).length, 1);
  assert.deepEqual(mapCameras(hass), ["camera.movi_saved_map", "camera.movi_current_map"]);
});
