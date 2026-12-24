import { test } from "node:test";
import assert from "node:assert/strict";
import { findVacuumCards, vacuumStats } from "../custom_components/hauspanel/frontend/lib/vacuumpage.js";

test("finds vacuum cards inside views, sections and stacks, and nothing else", () => {
  const map = { type: "custom:xiaomi-vacuum-map-card", entity: "vacuum.movi" };
  const cfg = { views: [{ sections: [{ type: "grid", cards: [{ type: "vertical-stack", cards: [{ type: "markdown" }, map] }] }] }] };
  assert.deepEqual(findVacuumCards(cfg), [map]);
});

test("reads battery and wear from the robot's own device", () => {
  const e = (id, d) => ({ entity_id: id, device_id: d });
  const st = (v) => ({ state: v, attributes: { unit_of_measurement: "%" } });
  const hass = { entities: { "vacuum.m": e("vacuum.m", "a"), "sensor.m_filter_left": e("sensor.m_filter_left", "a"), "sensor.x_filter": e("sensor.x_filter", "b"), "sensor.m_battery_level": e("sensor.m_battery_level", "a") },
    states: { "vacuum.m": { state: "docked", attributes: {} }, "sensor.m_filter_left": st("53"), "sensor.x_filter": st("9"), "sensor.m_battery_level": st("88") } };
  const s = vacuumStats(hass, "vacuum.m");
  assert.equal(s.battery, 88);
  assert.deepEqual(s.wear.map((w) => w.value), [53]);
});

test("wear parts are found by the integration's key, whatever the entity is called, with German names", () => {
  const e = (id, k) => ({ entity_id: id, device_id: "a", translation_key: k });
  const st = (v) => ({ state: v, attributes: { unit_of_measurement: "%" } });
  const hass = { entities: { "vacuum.m": e("vacuum.m"), "sensor.m_sensor_cleaning": e("sensor.m_sensor_cleaning", "sensor_dirty_left"), "sensor.m_walze": e("sensor.m_walze", "fluffing_roller_dirty_left"), "sensor.m_dry": e("sensor.m_dry", "drying_left") },
    states: { "vacuum.m": { state: "docked", attributes: {} }, "sensor.m_sensor_cleaning": st("82"), "sensor.m_walze": st("20"), "sensor.m_dry": st("50") } };
  assert.deepEqual(vacuumStats(hass, "vacuum.m").wear.map((w) => w.name), ["Auflockerungswalze", "Sensoren"]);
});
