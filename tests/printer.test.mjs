// The 3D printer popup (A261, #185): OctoPrint over its MQTT plugin and through the core integration, Bambu unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass } from "./fake.mjs";

const { printerOf, printerPhase, printerText, runningPrinters, octoText } = await import(LIB + "printer.js");

const plugin = (status = "Printing", paused = "off") => fakeHass({
  devices: { op: { id: "op", name: "Ender 3" } },
  entities: Object.fromEntries(["sensor.ender_3_print_status", "sensor.ender_3_print_progress", "sensor.ender_3_print_time_left", "sensor.ender_3_print_file",
    "sensor.ender_3_tool_0_temperature", "sensor.ender_3_tool_0_target", "sensor.ender_3_bed_temperature", "sensor.ender_3_bed_target", "sensor.ender_3_current_z",
    "switch.ender_3_pause_print", "button.ender_3_cancel_print"].map((id) => [id, { device_id: "op", platform: "mqtt" }])),
  states: {
    "sensor.ender_3_print_status": status, "sensor.ender_3_print_progress": "38",
    "sensor.ender_3_print_time_left": { state: "4500", attributes: { unit_of_measurement: "s" } }, "sensor.ender_3_print_file": "benchy.gcode",
    "sensor.ender_3_tool_0_temperature": "209.8", "sensor.ender_3_tool_0_target": "210", "sensor.ender_3_bed_temperature": "60", "sensor.ender_3_bed_target": "60",
    "sensor.ender_3_current_z": "4.2", "switch.ender_3_pause_print": paused, "button.ender_3_cancel_print": "unknown",
  },
});

test("A261: OctoPrint's plugin: printing shows progress, time left, nozzle, bed, file and its pause switch and cancel", () => {
  const hass = plugin();
  const p = printerOf(hass, "op");
  assert.ok(p);
  assert.equal(p.octo, true);
  assert.equal(p.nozzle, "sensor.ender_3_tool_0_temperature");
  assert.equal(p.nozzleT, "sensor.ender_3_tool_0_target");
  assert.equal(p.bedT, "sensor.ender_3_bed_target");
  assert.equal(p.job, "sensor.ender_3_print_file");
  assert.equal(p.z, "sensor.ender_3_current_z");
  assert.equal(p.pauseSw, "switch.ender_3_pause_print");
  assert.equal(p.stop, "button.ender_3_cancel_print");
  assert.equal(printerText(hass, p), "38 % · 1:15 h left");
  assert.deepEqual(runningPrinters(hass).map((x) => x.dev), ["op"]);
  assert.equal(octoText(printerPhase("Printing"), "Printing"), "Printing");
});

test("A261: the states as phases: Paused, Operational, Error, Finishing; Bambu's own values unchanged", () => {
  assert.equal(printerPhase("Paused"), "pause");
  assert.equal(printerPhase("Pausing"), "pause");
  assert.equal(printerPhase("printing_sd"), "running");
  assert.equal(printerPhase("Operational"), "idle");
  assert.equal(printerPhase("Error"), "failed");
  assert.equal(printerPhase("Finishing"), "finish");
  for (const s of ["running", "pause", "prepare", "finish", "failed", "idle"]) assert.equal(printerPhase(s), s);
  const hass = plugin("Paused", "on");
  assert.equal(printerText(hass, printerOf(hass, "op")), "Paused");
  assert.deepEqual(runningPrinters(plugin("Operational")), []);
});

test("A261: the core OctoPrint integration by its fixed English names; a Bambu printer as before", () => {
  const ids = ["sensor.octoprint_current_state", "sensor.octoprint_job_percentage", "sensor.octoprint_estimated_finish_time", "sensor.octoprint_current_file",
    "sensor.octoprint_actual_tool0_temp", "sensor.octoprint_target_tool0_temp", "sensor.octoprint_actual_bed_temp", "sensor.octoprint_target_bed_temp",
    "button.octoprint_pause_job", "button.octoprint_resume_job", "button.octoprint_stop_job"];
  const hass = fakeHass({
    entities: Object.fromEntries(ids.map((id) => [id, { device_id: "oc", platform: "octoprint", ...(id.endsWith("current_state") ? { translation_key: "status" } : {}) }])),
    states: { ...Object.fromEntries(ids.map((id) => [id, "unknown"])), "sensor.octoprint_current_state": "printing", "sensor.octoprint_job_percentage": "71" },
  });
  const p = printerOf(hass, "oc");
  assert.equal(p.status, "sensor.octoprint_current_state");
  assert.equal(p.pause, "button.octoprint_pause_job");
  assert.equal(p.resume, "button.octoprint_resume_job");
  assert.equal(p.stop, "button.octoprint_stop_job");
  assert.equal(p.end, "sensor.octoprint_estimated_finish_time");
  assert.deepEqual(runningPrinters(hass).map((x) => x.dev), ["oc"]);
  const bambu = fakeHass({
    entities: { "sensor.x1c_druckstatus": { device_id: "b", platform: "bambu_lab" }, "sensor.x1c_druckfortschritt": { device_id: "b", platform: "bambu_lab" },
      "button.x1c_pause": { device_id: "b", platform: "bambu_lab" } },
    states: { "sensor.x1c_druckstatus": "running", "sensor.x1c_druckfortschritt": "15", "button.x1c_pause": "unknown" },
  });
  const pb = printerOf(bambu, "b");
  assert.equal(pb.octo, false);
  assert.equal(pb.pause, "button.x1c_pause");
  assert.equal(printerText(bambu, pb), "15 %");
});
