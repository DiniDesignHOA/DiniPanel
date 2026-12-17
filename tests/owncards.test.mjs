import { test } from "node:test";
import assert from "node:assert/strict";
import { findCards, resolveLink, isCardKey, cardOf } from "../custom_components/hauspanel/frontend/lib/owncards.js";

const a = { type: "markdown" }, b = { type: "tile" }, st = { type: "vertical-stack", cards: [b] };
const cfg = { views: [{ cards: [a] }, { sections: [{ cards: [st] }] }] };

test("lists cards from views and sections, and every path leads back to its card", () => {
  const found = findCards(cfg);
  assert.deepEqual(found.map((f) => f.card), [a, st, b]);
  for (const f of found) assert.equal(resolveLink(cfg, f.path, f.card.type), f.card);
});

test("a link to a card that is gone or changed its type resolves to nothing", () => {
  assert.equal(resolveLink(cfg, ["views", 0, "cards", 5], "markdown"), null);
  assert.equal(resolveLink(cfg, ["views", 0, "cards", 0], "tile"), null);
});

test("card keys", () => {
  assert.ok(isCardKey("crd:x") && !isCardKey("lnk:x"));
  assert.equal(cardOf({ ownCards: { x: a } }, "crd:x"), a);
});
