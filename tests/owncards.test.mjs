import { test } from "node:test";
import assert from "node:assert/strict";
import { findCards, isCardKey, cardOf } from "../custom_components/hauspanel/frontend/lib/owncards.js";

const a = { type: "markdown" }, b = { type: "tile" }, st = { type: "vertical-stack", cards: [b] };
const cfg = { views: [{ cards: [a] }, { sections: [{ cards: [st] }] }] };

test("lists cards from views and sections, stacks give their children", () => {
  assert.deepEqual(findCards(cfg).map((f) => f.card), [a, st, b]);
});

test("card keys", () => {
  assert.ok(isCardKey("crd:x") && !isCardKey("lnk:x"));
  assert.equal(cardOf({ ownCards: { x: a } }, "crd:x"), a);
});
