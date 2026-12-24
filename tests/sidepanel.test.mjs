// The Panel layout's sidebar: which tabs show it (#86), and whether it is folded away (#117).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { sideFolded, sideShownOn, countLimit, AGENDA_MAX, TODO_MAX, SIDE_DEFAULTS } = await import(LIB + "sidepanel.js");

test("A172: folding is per screen, off until it is folded (#117)", () => {
  // Nothing set: the sidebar is there, as before.
  assert.equal(sideFolded({}), false);
  assert.equal(sideFolded(undefined), false);
  assert.equal(sideFolded({ sideFolded: false }), false);
  // Only the exact yes counts, so a stray value cannot fold it away.
  assert.equal(sideFolded({ sideFolded: true }), true);
  assert.equal(sideFolded({ sideFolded: "yes" }), false);
  assert.equal(sideFolded({ sideFolded: 1 }), false);
});

test("A172: folding and hiding the sidebar on a tab are two different things (#117, #86)", () => {
  // A tab without a sidebar (#86) stays without one, folded or not; folding is the screen's own choice.
  assert.equal(sideShownOn({ hideOn: ["security"] }, "security"), false);
  assert.equal(sideShownOn({ hideOn: ["security"] }, "home"), true);
  assert.equal(sideShownOn({}, "home"), true);
  assert.equal(sideShownOn({ hideOn: ["page:garden"] }, "page:garden"), false);
  assert.equal(sideShownOn(undefined, undefined), true);
});

test("A207: the sidebar width per screen, automatic without a known value", async () => {
  const { sideWidthOf } = await import(LIB + "layouts.js");
  assert.equal(sideWidthOf({ sideWidth: 340 }), 340);
  assert.equal(sideWidthOf({ sideWidth: "380" }), 380);
  assert.equal(sideWidthOf({}), null);
  assert.equal(sideWidthOf({ sideWidth: 0 }), null);
  assert.equal(sideWidthOf({ sideWidth: 999 }), null, "only the offered widths");
  assert.equal(sideWidthOf(undefined), null);
});

test("A260: the count choice for events and reminders, old values stay usable (#184)", async () => {
  // Events: automatic, 3, 6, all. Reminders: 3, 6, all (no automatic; 3 is the default).
  assert.deepEqual(AGENDA_MAX, [0, 3, 6, "all"]);
  assert.deepEqual(TODO_MAX, [3, 6, "all"]);
  assert.equal(SIDE_DEFAULTS.todoMax, 3);
  assert.equal(SIDE_DEFAULTS.agendaMax, 0, "automatic stays the default");
  // Automatic: 0, unset, null, empty and nonsense all mean "fit it to the rest" (null).
  assert.equal(countLimit(0), null);
  assert.equal(countLimit(undefined), null);
  assert.equal(countLimit(null), null);
  assert.equal(countLimit(""), null);
  assert.equal(countLimit("nonsense"), null);
  // The offered numbers, and "all".
  assert.equal(countLimit(3), 3);
  assert.equal(countLimit(6), 6);
  assert.equal(countLimit("all"), Infinity);
  // Values saved before the change still count, they are just no longer offered.
  assert.equal(countLimit(5), 5);
  assert.equal(countLimit(8), 8);
  assert.equal(countLimit(12), 12);
});

test("A210: the blocks of Home in their own order, a hidden one left out, unknown keys ignored", async () => {
  const { homeBlockOrder, HOME_BLOCKS } = await import(LIB + "layouts.js");
  assert.deepEqual(homeBlockOrder({}), HOME_BLOCKS);
  assert.deepEqual(homeBlockOrder({}), ["greeting", "chips", "scenes", "notices", "rooms"]);
  assert.deepEqual(homeBlockOrder({ homeBlocks: { order: ["notices", "chips"] } }), ["greeting", "notices", "chips", "scenes", "rooms"]);
  assert.deepEqual(homeBlockOrder({ homeBlocks: { order: ["chips", "greeting"] } }), ["chips", "greeting", "scenes", "notices", "rooms"]);
  assert.deepEqual(homeBlockOrder({ homeBlocks: { order: ["rooms", "nonsense", "chips"], hidden: ["scenes"] } }), ["greeting", "rooms", "chips", "notices"]);
  assert.deepEqual(homeBlockOrder({ homeBlocks: null }), HOME_BLOCKS);
  assert.deepEqual(homeBlockOrder(undefined), HOME_BLOCKS);
});
