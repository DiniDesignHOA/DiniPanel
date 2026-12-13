// The phone's Rooms tab (A202): its own view, mapped from the tablet's choice on the same panel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIB } from "./fake.mjs";

const { phoneRoomsView, bandMode, floorAt } = await import(LIB + "phone.js");

test("A202: the tablet's room views map to the phone's own", () => {
  assert.equal(phoneRoomsView({ roomsView: "cards" }), "grid");
  assert.equal(phoneRoomsView({ roomsView: "rows" }), "list");
  assert.equal(phoneRoomsView({ roomsView: "fit" }), "compact");
  for (const v of ["list", "grid", "compact"]) assert.equal(phoneRoomsView({ roomsView: v }), v);
  assert.equal(phoneRoomsView({}), "list");
  assert.equal(phoneRoomsView({ roomsGrid: true }), "grid");
  assert.equal(phoneRoomsView({ roomsView: "nonsense" }), "list");
  assert.equal(phoneRoomsView(undefined), "list");
});

// --- a short, wide phone (a folding one): the head must not eat a third of the screen -------------
const { STYLES } = await import(LIB + "styles.js");
const panelSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/hauspanel.js", import.meta.url), "utf8");

test("two cameras fit side by side on a wide phone, one stays one on a narrow one", () => {
  // A folding phone gives the panel about 430 px, which is two cameras of a bit over 200 px. A
  // normal phone gives about 360 px and keeps one, because two would be postage stamps.
  assert.match(STYLES, /@container \(max-width: 430px\) \{ \.hp-camwall \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
  assert.ok(!STYLES.includes("@container (max-width: 560px) { .hp-camwall"), "die alte Grenze ist weg");
});

test("the name of a screen sits in the bar, not on a line of its own", () => {
  // It used to be an h1 in its own block under the bar, which cost nearly sixty pixels for one word.
  assert.match(panelSrc, /bar\.insertBefore\(h\("h1", \{ class: "hp-ph-h1" \}, this\.tabLabel\(this\.tab\)\), bar\.lastChild\)/);
  // And the block is only appended when there really is one (a room keeps its own title).
  assert.match(panelSrc, /hdr\.append\(bar, \.\.\.\(title \? \[title\] : \[\]\)\)/);
  // The line has to be able to give way, or a long name pushes the weather and the gear off the bar.
  assert.match(STYLES, /\.hp-ph-bar \.hp-ph-h1 \{[^}]*text-overflow: ellipsis/);
  assert.match(STYLES, /\.hp-ph-bar \.hp-ph-h1 \{[^}]*min-width: 0/);
});

test("the gate picture and the sun's arc give way on a phone", () => {
  const narrow = STYLES.slice(STYLES.indexOf("@media (max-width: 620px)"));
  assert.ok(narrow.length > 0, "der Block fuer schmale Schirme fehlt");
  // The gate's own picture says enough at two thirds of the size.
  assert.match(narrow, /\.hp-gate-frame \{ width: 96px; height: 70px; \}/);
  // And the sun becomes a card on the right instead of a band over the whole width, so the rooms
  // below it start much higher.
  assert.match(narrow, /\.hp-ov-sun \{ width: 196px; height: 58px; align-self: flex-end; margin-left: auto; \}/);
  // Its second line has to move too, or it keeps sitting in the corner the card no longer has.
  assert.match(narrow, /\.hp-ov-sun b \{ left: 12px; right: auto;/);
});

test("the gate and the shades become a page next to the side status bar", () => {
  const gate = readFileSync(new URL("../custom_components/hauspanel/frontend/lib/gate.js", import.meta.url), "utf8");
  const ov = readFileSync(new URL("../custom_components/hauspanel/frontend/lib/overviews.js", import.meta.url), "utf8");
  // On an iPhone Duo these two scrolled, because the title and the picture sat above the content
  // instead of beside the status bar, where a strip of screen stands empty (A201).
  assert.match(gate, /duo: \{ page: true, hero: "\.hp-gate-hero > \.hp-gate-frame", hide: "\.hp-gate-hero" \}/);
  // With the door up in the head, what stayed below was a card the width of the screen holding two
  // words, so the room and the state go up into the head too - and only there, or the card below
  // would say the same thing a second time on every other screen.
  assert.match(gate, /const upTop = sheet\.head\.classList\.contains\("duo-hero-on"\);/);
  assert.match(gate, /upTop \? \[areaName, status\.textContent, sinceEl\.textContent\]\.filter\(Boolean\)\.join\(" · "\) : \(areaName \|\| ""\)/);
  // The shades popup already asked to be a page, but named a picture it does not have, so nothing
  // ever moved up there. The sun's arc is the picture it really has.
  assert.match(ov, /cls: "appliance ov-shades", duo: \{ page: true, hero: "\.hp-ov-sun" \}/);
  assert.ok(!ov.includes('ov-shades", duo: { page: true, hero: ".hp-ov-hero > .hp-pr-dial" }'), "der alte Zeiger ist weg");
});

test("the security screen gives up its air before its pictures", () => {
  const short = STYLES.slice(STYLES.indexOf("@media (max-height: 900px)"));
  assert.ok(short.length > 0, "der Block fuer kurze Schirme fehlt");
  // Nine cameras came to a finger's width more than the screen has, so the gaps give way first.
  assert.match(short, /\.hp-root\.layout-phone \.hp-secview \{ gap: 10px; \}/);
  assert.match(short, /\.hp-root\.layout-phone \.hp-camwall \{ gap: 9px; \}/);
  assert.match(short, /\.hp-root\.layout-phone \.hp-secview-label \{ margin-top: 0; \}/);
});

test("the pictures next to the status bar are sized for the square they sit in", () => {
  // The ring was a tenth too big and read like a traffic light; its number came down with it.
  // duo.js fits the picture into a 140 px square and grows anything smaller back up to it, so a
  // narrower ring changed nothing on screen. At exactly 140 it sets no scale of its own, and the
  // one here is the one that counts.
  assert.match(STYLES, /\.duo-hero > \.hp-sec-ring\.duo-only \{ display: grid; width: 140px; height: 140px; scale: \.9; \}/);
  assert.ok(!STYLES.includes(".hp-sec-ring.duo-only { display: grid; width: 128px"), "die alte Ringgroesse ist weg");
  assert.ok(!STYLES.includes(".hp-sec-ring.duo-only { display: grid; width: 115px"), "der Zwischenstand ist weg");
  // The sun's arc is a band in the popup. Squeezed into the square it became a stripe with writing
  // too small to read, so up there it is a card of its own instead.
  // A square left a lot of empty sky above and below, so the tile is as flat as the drawing it holds.
  assert.match(STYLES, /\.duo-hero > \.hp-ov-sun \{ width: 140px; height: 88px;/);
  // Its two lines have to leave the corners the band put them in.
  assert.match(STYLES, /\.duo-hero > \.hp-ov-sun b \{ left: 12px; right: auto; top: auto; bottom: 7px;/);
  // And the card must not keep the band's "push me to the right", or it leaves the square.
  assert.match(STYLES, /\.duo-hero > \.hp-ov-sun \{[^}]*margin-left: 0;/);
});

test("the sun stays round and the gate's door stands on the floor of its square", () => {
  // The arc is drawn 340 x 150 and stretched to fill its box. In the band that is right; in the
  // square it turned the sun into an upright egg. At 62 px both sides scale alike again.
  assert.match(STYLES, /\.duo-hero > \.hp-ov-sun svg \{ inset: auto 0 auto 0; top: 50%; height: 62px; translate: 0 -50%; \}/);
  // 140 wide against 62 high is the same ratio as 340 against 150, give or take half a pixel.
  assert.ok(Math.abs(140 / 62 - 340 / 150) < 0.02, "Seitenverhaeltnis stimmt");
  // The door hung a finger's width above the name under it, because the square centres what it holds.
  assert.match(STYLES, /\.duo-hero > \.hp-gate-frame, \.duo-hero > \.hp-ov-sun \{ top: auto; bottom: 0; translate: -50% 0; \}/);
  assert.match(STYLES, /\.duo-hero > \.hp-gate-frame \{ transform-origin: center bottom; \}/);
});

test("a popup cannot be pulled sideways", () => {
  // Nothing in the settings is wider than the screen - measured: no element past the edge, no
  // container that scrolls horizontally, the document exactly as wide as the window. So the pull
  // is the browser rubber-banding, and it is forbidden at every level the panel owns.
  assert.match(STYLES, /:host, \.hp-root, \.hp-backdrop, \.hp-sheet, \.hp-sheet-body, \.hp-layout \{ overscroll-behavior-x: none; \}/);
  assert.match(STYLES, /\.hp-sheet, \.hp-backdrop \{ overflow-x: hidden; \}/);
});

test("the band the status bar reserves holds the security state instead of standing empty", () => {
  const panelSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/hauspanel.js", import.meta.url), "utf8");
  // Measured on the Duo: the head is 164 px on every screen but Home, and held a bar of 40.
  assert.match(panelSrc, /if \(!room && this\.tab === "security" && this\.railSide && !this\.editing\)/);
  assert.match(panelSrc, /title = h\("div", \{ class: "hp-ph-band" \}, sum\)/);
  // The view then leaves its own copy out, or the state would stand twice.
  assert.match(panelSrc, /&& !\(this\.railSide && this\.layout === "phone"\)/);
  // It still opens the security popup, as it does when it sits in the page.
  assert.match(panelSrc, /sum\.addEventListener\("click", \(\) => this\.openSecurityPopup\(\)\)/);
  // And it keeps clear of the status bar sideways.
  assert.match(STYLES, /:host\(\.rail-right\) \.hp-root\.layout-phone \.hp-ph-band \{ padding-right: var\(--hp-sa-r\); \}/);
});

test("the other screens give their own slim row to the band as well", () => {
  const panelSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/hauspanel.js", import.meta.url), "utf8");
  // Measured on the Duo: 164 px of head on every screen but Home, holding a bar of 40.
  assert.match(panelSrc, /const BAND_ROW = \{ energy: "\.hp-en-bar-top", rooms: "\.hp-ph-views" \};/);
  // Only next to the side status bar, and never twice in one head.
  assert.match(panelSrc, /layout === "phone" && this\.railSide && !this\.editing && !this\._header\.querySelector\(".hp-ph-band"\)/);
  // The row keeps its shape up there: at narrow widths the energy row turns into a column, which
  // would make it three times as tall in a band that has no room for that.
  assert.match(STYLES, /\.hp-ph-band > \.hp-en-bar-top \{ flex-direction: row;/);
});

test("A203: the band on Rooms shows the floors unless the screen says otherwise", () => {
  assert.equal(bandMode({}), "floors");
  assert.equal(bandMode({ band: "views" }), "views");
  assert.equal(bandMode({ band: "off" }), "off");
  // A value from a newer version, or a typo in a backup, must not empty the band.
  assert.equal(bandMode({ band: "nonsense" }), "floors");
  assert.equal(bandMode(), "floors");
});

test("A203: the chip marks the floor you are looking at", () => {
  // The numbers are each heading's distance to the top edge of the list.
  assert.equal(floorAt([0, 400, 900]), 0);
  assert.equal(floorAt([-120, 300, 800]), 0);
  assert.equal(floorAt([-500, -20, 600]), 1);
  assert.equal(floorAt([-900, -500, -4]), 2);
  // A heading that is still below the edge does not count yet.
  assert.equal(floorAt([-900, 40]), 0);
  assert.equal(floorAt([]), 0);
});

test("A203: Rooms fills the band itself, and the switcher is visible once it is up there", () => {
  const panelSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/hauspanel.js", import.meta.url), "utf8");
  assert.match(panelSrc, /this\.tab === "rooms" && roomsBand\(this, view\)/);
  // The phone's own switcher is hidden outside edit mode; in the band that rule has to give way.
  assert.match(STYLES, /\.hp-ph-band > \.hp-ph-views \{ display: flex;/);
  const phoneSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/lib/phone.js", import.meta.url), "utf8");
  // An empty band would be worse than none: it only appears with floors to jump to or a light on.
  assert.match(phoneSrc, /return bar\.children\.length > 1 \|\| !lit\.hidden \? bar : null;/);
  const setSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/lib/settings.js", import.meta.url), "utf8");
  // Only a screen that reserves such a strip is asked about it.
  assert.match(setSrc, /const bandRow = \(\) => \(ctx\.railSide \? row\(t\("set_band"\)/);
});

test("A262: the MobilePanel grows with the screen when it picked Tiles or Panel; without a choice it stays the phone view", async () => {
  const { pickLayout } = await import(LIB + "phone.js");
  const duoShut = true; const duoOpen = false; // 466×678 is phone-sized, 626×890 and 890×626 are not
  assert.equal(pickLayout({ forced: "phone", dev: {}, phoneScreen: duoShut }), "phone");
  assert.equal(pickLayout({ forced: "phone", dev: {}, phoneScreen: false }), "phone", "1280×800 without a choice: as today");
  assert.equal(pickLayout({ forced: "phone", dev: { layout: "sidebar" }, phoneScreen: false }), "phone", "the HausPanel's choice is never taken over");
  assert.equal(pickLayout({ forced: "phone", dev: { mobileLayout: "sidebar" }, phoneScreen: duoShut }), "phone");
  assert.equal(pickLayout({ forced: "phone", dev: { mobileLayout: "sidebar" }, phoneScreen: duoOpen }), "sidebar");
  assert.equal(pickLayout({ forced: "phone", dev: { mobileLayout: "grid" }, phoneScreen: duoOpen }), "grid");
  assert.equal(pickLayout({ forced: "phone", dev: { mobileLayout: "list" }, phoneScreen: duoShut }), "list", "Rows stay Rows");
  assert.equal(pickLayout({ forced: "phone", dev: { mobileLayout: "phone" }, phoneScreen: false }), "phone");
  // The HausPanel unchanged.
  assert.equal(pickLayout({ dev: { layout: "sidebar" }, phoneScreen: true }), "phone");
  assert.equal(pickLayout({ dev: { layout: "sidebar" }, phoneScreen: false }), "sidebar");
  assert.equal(pickLayout({ dev: { layout: "focus" }, phoneScreen: false }), "grid");
  assert.equal(pickLayout({ dev: { layout: "list" }, phoneScreen: true }), "list");
  assert.equal(pickLayout({ forced: "security", dev: { mobileLayout: "grid" } }), "security");
});
