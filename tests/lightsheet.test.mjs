// Light popups (A256, #181): the light twin of the stylesheet. Dark mode is never touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { lightSheetCss, lightBody, lightSelector, inkAlpha, KEEP_DARK } = await import(LIB + "lightsheet.js");
const { STYLES } = await import(LIB + "styles.js");

test("A256: white glass becomes ink, warm white text becomes dark, solid white stays; nothing else is repeated", () => {
  assert.equal(lightBody("background: rgba(255,255,255,.08); padding: 4px"), "background: rgba(43,33,37,0.048)");
  assert.equal(lightBody("color: #f7efe9; font-size: 12px"), "color: #2b2125");
  assert.equal(lightBody("color: rgba(247,239,233,.6)"), "color: rgba(43,33,37,.6)");
  assert.equal(lightBody("background: rgba(255,255,255,.85)"), null, "a white button stays white");
  assert.equal(lightBody("color: #fff; background: var(--hp-glass)"), null);
  assert.equal(inkAlpha(0.01), 0.03);
  assert.equal(inkAlpha(0.4), 0.24);
});

test("A256: rules are scoped to a light sheet that does not keep its dark design", () => {
  const sheet = ':where(.hp-root[data-theme="light"] .hp-layer .hp-sheet:not(.keep-dark))';
  assert.equal(lightSelector(".hp-qrow + .hp-qrow"), `${sheet} .hp-qrow + .hp-qrow`);
  assert.equal(lightSelector(".hp-sheet.settings .x"), ':where(.hp-root[data-theme="light"] .hp-layer) .hp-sheet:where(:not(.keep-dark)).settings .x');
  assert.equal(lightSelector(".hp-sheet-sub"), `${sheet} .hp-sheet-sub`);
  assert.equal(lightSelector(".hp-backdrop"), ':where(.hp-root[data-theme="light"] .hp-layer) .hp-backdrop');
});

test("A256: the whole stylesheet: every new rule needs light mode, pictures and the special popups are left alone", () => {
  const css = lightSheetCss(STYLES);
  const rules = css.split("\n").filter(Boolean);
  assert.ok(rules.length > 40, `${rules.length} rules`);
  for (const r of rules) assert.match(r, /data-theme="light"/);
  assert.doesNotMatch(css, /\.hp-cam|\.hp-wx-|\.hp-player-art|has-art|\.hp-app-glass/);
  assert.ok(css.includes(".hp-sheet:not(.keep-dark)) .hp-qrow-text small"));
  // A257: only the camera and the big player stay dark; the special popups follow light mode.
  assert.deepEqual(KEEP_DARK, ["player", "camera"]);
});
