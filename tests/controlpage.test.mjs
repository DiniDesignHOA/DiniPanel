import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";
const { proxmox, share, backupState, wearSensors, unifiGear, hasControl } = await import(LIB + "controlpage.js");
const DAY = 86400e3;

test("Proxmox: nodes, guests and storages by the integration's own keys", () => {
  const e = (d, k) => ({ platform: "proxmoxve", device_id: d, translation_key: k });
  const hass = fakeHass({
    states: { "sensor.a": "4", "sensor.b": "20", "sensor.c": "50", "binary_sensor.d": "on" },
    entities: { "sensor.a": e("n", "node_cpu"), "sensor.b": e("v", "vm_cpu"), "sensor.c": e("s", "storage_used_percentage"), "binary_sensor.d": e("c", "status") },
    devices: { n: { id: "n", name: "pve" }, v: { id: "v", name: "HAOS", model: "VM" }, s: { id: "s", name: "Storage local", model: "Storage" }, c: { id: "c", name: "scraper", model: "Container" } },
  });
  const p = proxmox(hass);
  assert.deepEqual(p.nodes.map((x) => x.name), ["pve"]);
  assert.deepEqual(p.guests.map((x) => [x.name, x.kind]), [["HAOS", "vm"], ["scraper", "container"]]);
  assert.deepEqual(p.storages.map((x) => x.name), ["Storage local"]);
  assert.equal(hasControl(hass), true);
});
test("a share works across units", () => {
  const u = (v, unit) => ({ state: v, attributes: { unit_of_measurement: unit } });
  const hass = fakeHass({ states: { "sensor.u": u("512", "MiB"), "sensor.t": u("2", "GiB"), "sensor.x": "unknown" } });
  assert.equal(share(hass, "sensor.u", "sensor.t"), 25);
  assert.equal(share(hass, "sensor.x", "sensor.t"), null);
});
test("backups: fine, too old, failed, none yet", () => {
  const now = Date.UTC(2026, 11, 25);
  const iso = (d) => new Date(now - d * DAY).toISOString();
  const mk = (last, tried) => fakeHass({
    states: { "sensor.l": last, "sensor.t": tried },
    entities: { "sensor.l": { platform: "backup", translation_key: "last_successful_automatic_backup" }, "sensor.t": { platform: "backup", translation_key: "last_attempted_automatic_backup" } },
  });
  assert.equal(backupState(mk(iso(1), iso(1)), now).level, "ok");
  assert.equal(backupState(mk(iso(5), iso(5)), now).level, "bad");
  assert.equal(backupState(mk(iso(1.5), iso(0.5)), now).failed, true);
  assert.equal(backupState(mk("unknown", "unknown"), now).level, "none");
  assert.equal(backupState(fakeHass({}), now), null);
});
test("disk wear: the Supervisor's sensor and SMART values, not the robot's brushes", () => {
  const pct = { state: "3", attributes: { unit_of_measurement: "%" } };
  const hass = fakeHass({ states: { "sensor.host_x": pct, "sensor.pve_ssd_wear_level": pct, "sensor.movi_side_brush_left": pct }, entities: { "sensor.host_x": { platform: "hassio", translation_key: "disk_life_time" } } });
  assert.deepEqual(wearSensors(hass), ["sensor.host_x", "sensor.pve_ssd_wear_level"]);
});
test("UniFi: own gear only, no phones", () => {
  const hass = fakeHass({
    states: { "sensor.gw": "connected", "device_tracker.phone": "home" },
    entities: { "sensor.gw": { platform: "unifi", device_id: "g", translation_key: "device_state" }, "device_tracker.phone": { platform: "unifi", device_id: "p" } },
    devices: { g: { id: "g", name: "Marcos CGU", manufacturer: "Ubiquiti Networks" }, p: { id: "p", name: "Phone", manufacturer: "Apple" } },
  });
  assert.deepEqual(unifiGear(hass).map((d) => d.name), ["Marcos CGU"]);
});
