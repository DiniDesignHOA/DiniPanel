import { test } from "node:test";
import assert from "node:assert/strict";
import { findCards, changed, takesCards } from "../custom_components/hauspanel/frontend/lib/owncards.js";

test("lists cards from views and sections, stacks with their children", () => {
  const a = { type: "markdown" }, b = { type: "tile" }, st = { type: "vertical-stack", cards: [b] };
  assert.deepEqual(findCards({ views: [{ cards: [a] }, { sections: [{ cards: [st] }] }] }), [a, st, b]);
});

test("moves and removes entries", () => {
  assert.deepEqual(changed([1, 2, 3], 2, -1), [1, 3, 2]);
  assert.deepEqual(changed([1, 2, 3], 1, 0), [1, 3]);
});

test("which tabs take cards", () => {
  assert.ok(takesCards("home") && takesCards("vacuum") && takesCards("page:x"));
  assert.ok(!takesCards("rooms") && !takesCards("lnk:a"));
});
