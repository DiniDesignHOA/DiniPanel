import { test } from "node:test";
import assert from "node:assert/strict";
import { findCards, isCardKey, cardOf, cardSize } from "../custom_components/hauspanel/frontend/lib/owncards.js";

const a = { type: "markdown" }, b = { type: "tile" }, st = { type: "vertical-stack", cards: [b] };
const cfg = { views: [{ cards: [a] }, { sections: [{ cards: [st] }] }] };

test("lists cards from views and sections, stacks give their children", () => {
  assert.deepEqual(findCards(cfg).map((f) => f.card), [a, st, b]);
});

test("card keys", () => {
  assert.ok(isCardKey("crd:x") && !isCardKey("lnk:x"));
  assert.equal(cardOf({ ownCards: { x: a } }, "crd:x"), a);
});

test("cardSize: old span values keep working, width and height are free", () => {
  assert.deepEqual(cardSize({}, 4), { gridColumn: "span 1", height: 0 });
  assert.deepEqual(cardSize({ span: 2 }, 4), { gridColumn: "span 2", height: 0 });
  assert.equal(cardSize({ span: 3 }, 4).gridColumn, "1 / -1"); // 3 was "the whole row"
  assert.equal(cardSize({ width: 3 }, 6).gridColumn, "span 3");
  assert.equal(cardSize({ width: 0 }, 6).gridColumn, "1 / -1");
  assert.equal(cardSize({ width: 5 }, 3).gridColumn, "1 / -1"); // never wider than the grid
  assert.equal(cardSize({ width: 2, height: 640.4 }, 4).height, 640);
  assert.equal(cardSize({ height: -5 }, 4).height, 0);
});
