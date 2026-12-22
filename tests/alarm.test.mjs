// DiniPanel: the alarm card and overlay helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { needsCode, entryDelay, alarmLabel } = await import(LIB + "alarm.js");

test("a code is asked for disarming whenever the alarm has one, for arming only when it wants one", () => {
  assert.equal(needsCode({ code_format: "number", code_arm_required: false }, "disarm"), true);
  assert.equal(needsCode({ code_format: "number", code_arm_required: false }, "arm_night"), false);
  assert.equal(needsCode({ code_format: "number", code_arm_required: true }, "arm_away"), true);
  assert.equal(needsCode({ code_format: null }, "disarm"), false);
});

test("the countdown follows the mode the alarm was in", () => {
  assert.equal(entryDelay("armed_night"), 30);
  assert.equal(entryDelay("armed_away"), 120);
  assert.equal(entryDelay("armed_vacation"), 60);
  assert.equal(alarmLabel("triggered"), "ALARM");
  assert.equal(alarmLabel("armed_night"), "Nacht");
});
