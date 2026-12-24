import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";
const { awayText, forgotDefaults, phones } = await import(LIB + "away.js");
test("the chip says what the holiday mode does", () => {
  const d = (v, running) => ({ config: { vacation: v }, running });
  assert.equal(awayText(d({ on: false })), "Aus");
  assert.equal(awayText(d({ on: true, end: "2027-01-03" })), "An bis 3.1.");
  assert.equal(awayText(d({ on: true }, true)), "Simuliert gerade");
  assert.equal(awayText(null), "Aus");
});
test("first choice: windows, doors and the kitchen; phones by their push service", () => {
  const w = { state: "off", attributes: { device_class: "window" } };
  const hass = { ...fakeHass({ states: { "binary_sensor.f": w, "light.kueche": "on", "light.flur": "on", "switch.kueche_led": "off" }, entities: { "switch.kueche_led": { entity_category: "config" } } }), services: { notify: { mobile_app_iphone: {}, alexa: {} } } };
  assert.deepEqual(forgotDefaults(hass, [{ name: "Küche", all: ["light.kueche", "switch.kueche_led"] }, { name: "Flur", all: ["light.flur", "binary_sensor.f"] }]), ["light.kueche", "binary_sensor.f"]);
  assert.deepEqual(phones(hass), ["mobile_app_iphone"]);
});
