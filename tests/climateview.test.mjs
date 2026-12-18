import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHistory, chartPath } from "../custom_components/hauspanel/frontend/lib/climateview.js";

test("parseHistory: numbers only, oldest first, clipped to the window start", () => {
  const rows = [{ s: "20.5", lu: 2000 }, { s: "unavailable", lu: 3000 }, { s: "19.0", lu: 1000 }, { s: "21", lc: 4000 }];
  const p = parseHistory(rows, 1500 * 1000);
  assert.deepEqual(p.map((x) => x.v), [19, 20.5, 21]);
  assert.equal(p[0].t, 1500 * 1000);
});
test("chartPath: min/max, stepped line closes to the right edge, flat data gets a range", () => {
  const pts = [{ t: 0, v: 18 }, { t: 50, v: 22 }];
  const c = chartPath(pts, 0, 100, 100, 50);
  assert.equal(c.min, 18); assert.equal(c.max, 22);
  assert.match(c.line, /^M0\.0 46\.0 L50\.0 46\.0 L50\.0 4\.0 L100 4\.0$/);
  assert.ok(c.area.endsWith("Z"));
  const flat = chartPath([{ t: 0, v: 20 }], 0, 100, 100, 50);
  assert.equal(flat.min, 19.5); assert.equal(flat.max, 20.5);
});
test("chartPath: the target line value widens the range", () => {
  const c = chartPath([{ t: 0, v: 20 }, { t: 10, v: 21 }], 0, 100, 100, 50, [23]);
  assert.equal(c.max, 23);
});
test("chartPath: no points, no path", () => {
  assert.equal(chartPath([], 0, 1, 10, 10).line, "");
});

import { climateRooms } from "../custom_components/hauspanel/frontend/lib/climateview.js";
test("climateRooms: works on a panel whose roomList is a prototype method (no object spread)", () => {
  class Panel { constructor() { this.hass = { states: { "sensor.t": { state: "21.5", attributes: {} } } }; } roomList() { return [{ id: "a", name: "Flur", temperature: "sensor.t", humidity: null, tiles: [], all: [] }]; } }
  const p = new Panel();
  const rooms = climateRooms(p);
  assert.equal(rooms.length, 1);
  assert.equal(rooms[0].temp, 21.5);
  assert.equal(climateRooms(p, { states: { "sensor.t": { state: "19", attributes: {} } } })[0].temp, 19);
});

import { roomSensors } from "../custom_components/hauspanel/frontend/lib/climateview.js";
test("roomSensors: temperature and humidity sensors of a room, without thermostat helpers and printer temperatures", () => {
  const T = { device_class: "temperature", unit_of_measurement: "°C" };
  const hass = {
    entities: { "sensor.vt_reg": { platform: "versatile_thermostat" } },
    states: {
      "sensor.a": { state: "21.5", attributes: { ...T, friendly_name: "Flur Temperatur" } },
      "sensor.h": { state: "50", attributes: { device_class: "humidity", unit_of_measurement: "%", friendly_name: "Flur Feuchte" } },
      "sensor.vt_reg": { state: "23.5", attributes: { ...T, friendly_name: "Heizung Regulated temperature" } },
      "sensor.bed": { state: "60", attributes: { ...T, friendly_name: "Drucker Bed temperature" } },
      "sensor.off": { state: "unavailable", attributes: T },
      "sensor.pw": { state: "5", attributes: { device_class: "power" } },
    },
  };
  const r = roomSensors({ temperature: "sensor.a", humidity: "sensor.h", sensors: ["sensor.vt_reg", "sensor.bed", "sensor.off", "sensor.pw", "sensor.a"], all: [] }, hass);
  assert.deepEqual(r.map((x) => x.id), ["sensor.a", "sensor.h"]);
});
