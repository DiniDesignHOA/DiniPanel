// Links (#69): where a link goes, and only Home Assistant paths or http/https addresses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { linkTarget, linkSub, linkList, linkOf, isLinkKey } = await import(LIB + "links.js");
const { HOUSE_KEYS } = await import(LIB + "store.js");

test("a Home Assistant path, an address outside, and nothing else", () => {
  assert.deepEqual(linkTarget("/dashboard-klingel/live"), { kind: "ha", path: "/dashboard-klingel/live" });
  assert.deepEqual(linkTarget("  /config/energy "), { kind: "ha", path: "/config/energy" });
  assert.deepEqual(linkTarget("https://example.org/a?b=1"), { kind: "web", url: "https://example.org/a?b=1" });
  assert.deepEqual(linkTarget("http://192.168.1.5:8080"), { kind: "web", url: "http://192.168.1.5:8080" });
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "ftp://x", "dashboard", "", null, "/a b", "/a\\b"]) {
    assert.equal(linkTarget(bad), null, String(bad));
  }
  assert.equal(linkSub("https://example.org/x"), "example.org");
  assert.equal(linkSub("/lovelace/0"), "/lovelace/0");
  assert.equal(linkSub("javascript:x"), "–");
});

test("links from the house setting: by name, broken ones left out, keys lnk:<id>", () => {
  const s = { links: {
    a: { name: "Door", url: "/dashboard-door", icon: "mdi:doorbell-video", tab: true },
    b: { name: "Bad", url: "javascript:void(0)" },
    c: { name: "Weather", url: "https://example.org" },
  } };
  assert.deepEqual(linkList(s).map((l) => [l.key, l.name, l.tab]), [["lnk:a", "Door", true], ["lnk:c", "Weather", false]]);
  assert.equal(linkList(s)[1].icon, "mdi:link-variant");
  assert.equal(linkOf(s, "lnk:a").url, "/dashboard-door");
  assert.equal(linkOf(s, "lnk:zz"), null);
  assert.equal(linkOf(s, "light.x"), null);
  assert.ok(isLinkKey("lnk:a") && !isLinkKey("light.lnk"));
  assert.deepEqual(linkList({}), []);
  assert.ok(HOUSE_KEYS.includes("links"));
});

test("only a tab to another Home Assistant dashboard opens inside the panel", async () => {
  const { embedPath } = await import("../custom_components/hauspanel/frontend/lib/links.js");
  const p = (url, tab = true) => embedPath({ links: { a: { url, tab } } }, "lnk:a");
  assert.equal(p("/dashboard-saugroboter"), "/dashboard-saugroboter");
  assert.equal(p("/dashboard-saugroboter", false), null);
  assert.equal(p("https://example.org"), null);
  assert.equal(p("/mobilepanel"), null);
  assert.equal(p("/hauspanel/x"), null);
});
