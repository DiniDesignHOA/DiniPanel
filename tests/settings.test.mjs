// Settings: pure helpers behind the settings sheet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIB } from "./fake.mjs";

const { onTop } = await import(LIB + "settings.js");

test("hidden kinds: rows on top stay put when another one is switched on (A58)", () => {
  const keys = ["automation", "button", "light", "sensor", "switch"];
  // Taken when the settings open: only "sensor" hid something then.
  const top = new Set(["sensor"]);
  assert.deepEqual(onTop(keys, keys, top), ["sensor", "automation", "button", "light", "switch"]);
  // Switching on "light" later changes the setting, not the frozen set: same order, same place.
  assert.deepEqual(onTop(keys, keys, top), ["sensor", "automation", "button", "light", "switch"]);
  // Next time the settings open, the new set sorts it to the top.
  assert.deepEqual(onTop(keys, keys, new Set(["sensor", "light"])), ["light", "sensor", "automation", "button", "switch"]);
  // Rows and keys are separate lists (the rows are elements in the panel).
  assert.deepEqual(onTop(["A", "B", "C"], ["a", "b", "c"], new Set(["c"])), ["C", "A", "B"]);
});

test("own pages: a new page takes the first icon no page has yet (A60, A259)", async () => {
  const { PAGE_ICONS, nextPageIcon } = await import(LIB + "settings.js");
  // #162 (A259): eight more icons, appended at the end so the order of the old ones stays.
  const OLD_ICONS = ["mdi:star-outline", "mdi:sofa-outline", "mdi:baby-face-outline", "mdi:tree-outline", "mdi:car", "mdi:flower-outline",
    "mdi:gamepad-variant-outline", "mdi:briefcase-outline", "mdi:home-outline", "mdi:bed-outline", "mdi:silverware-fork-knife", "mdi:washing-machine",
    "mdi:garage", "mdi:pool", "mdi:dog", "mdi:cat", "mdi:lightbulb-outline", "mdi:flash-outline", "mdi:solar-power", "mdi:shield-home-outline",
    "mdi:television", "mdi:music", "mdi:chart-line", "mdi:tools"];
  assert.deepEqual(PAGE_ICONS.slice(0, OLD_ICONS.length), OLD_ICONS);
  assert.deepEqual(PAGE_ICONS.slice(OLD_ICONS.length), ["mdi:robot-vacuum", "mdi:robot-mower-outline", "mdi:weather-partly-cloudy",
    "mdi:thermometer", "mdi:water-outline", "mdi:mailbox-outline", "mdi:printer-3d", "mdi:wrench-outline",
    "mdi:calendar-month-outline", "mdi:calendar-outline", "mdi:calendar-clock-outline"]);
  assert.ok(PAGE_ICONS.length >= 16 && PAGE_ICONS.length <= 32);
  assert.equal(new Set(PAGE_ICONS).size, PAGE_ICONS.length);
  assert.ok(PAGE_ICONS.every((ic) => ic.startsWith("mdi:")));
  assert.equal(nextPageIcon([]), PAGE_ICONS[0]);
  // The first page got another icon: its old one is free again for the next.
  assert.equal(nextPageIcon([{ icon: PAGE_ICONS[3] }]), PAGE_ICONS[0]);
  assert.equal(nextPageIcon([{ icon: PAGE_ICONS[0] }, { icon: PAGE_ICONS[1] }]), PAGE_ICONS[2]);
  // All taken: round and round as before.
  const all = PAGE_ICONS.map((icon) => ({ icon }));
  assert.equal(nextPageIcon(all), PAGE_ICONS[0]);
  assert.equal(nextPageIcon([...all, { icon: "mdi:x" }]), PAGE_ICONS[1]);
});

// #48: the people at the top right can be switched off per screen; on by default, also for older settings.
test("header: people on by default, a screen setting (not part of the house)", async () => {
  const { DEFAULT_SETTINGS, HOUSE_KEYS } = await import(LIB + "store.js");
  assert.equal(DEFAULT_SETTINGS.header.persons, true);
  assert.equal(HOUSE_KEYS.includes("header"), false);
});

test("sidebar per page: hidden on the picked tabs only; tabs in the sidebar off by default (#86, #93)", async () => {
  const { sideShownOn, SIDE_DEFAULTS } = await import(LIB + "sidepanel.js");
  assert.equal(sideShownOn({}, "home"), true);
  assert.equal(sideShownOn({ hideOn: ["security"] }, "security"), false);
  assert.equal(sideShownOn({ hideOn: ["security"] }, "home"), true);
  assert.equal(sideShownOn({ hideOn: ["page:abc"] }, "page:abc"), false);
  assert.equal(sideShownOn({ hideOn: ["home"] }, undefined), false);
  assert.deepEqual([SIDE_DEFAULTS.tabs, SIDE_DEFAULTS.hideOn], [false, []]);
});

test("the look: light or dark per screen, and the colours of cards that are on (A139, A140)", async () => {
  const { isLight, litVars, DARK_CARDS, LIGHT_BACKGROUNDS } = await import(LIB + "look.js");
  const { BACKGROUNDS, CARD_COLORS } = await import(LIB + "settings.js");
  assert.equal(isLight(undefined, false), false, "dark by default");
  assert.equal(isLight("light", true), true);
  assert.equal(isLight("auto", false), true);
  assert.equal(isLight("auto", true), false);
  assert.equal(isLight("auto", undefined), false);
  // Today's look stays exactly as it was.
  assert.deepEqual([litVars({ cardColor: "cream", cardColors: CARD_COLORS })["--hp-lit"], litVars({ cardColor: "cream", cardColors: CARD_COLORS })["--hp-lit-text"]], [CARD_COLORS.cream, "#1e2833"]);
  // A dark card colour gets light text, the light mode a tint of the highlight colour.
  assert.equal(litVars({ cardColor: "petrol" })["--hp-lit"], DARK_CARDS.petrol);
  assert.equal(litVars({ cardColor: "petrol" })["--hp-lit-text"], "#f7efe9");
  assert.match(litVars({ cardColor: "petrol", light: true })["--hp-lit"], /color-mix/);
  assert.equal(litVars({ glow: true })["--hp-lit"], "var(--hp-glass)");
  assert.deepEqual(Object.keys(LIGHT_BACKGROUNDS).sort(), Object.keys(BACKGROUNDS).sort(), "every background has a light one");
  assert.equal(Object.keys(DARK_CARDS).length, 8);
  for (const k of Object.keys(DARK_CARDS)) assert.ok(!CARD_COLORS[k], `${k} is not also a light card colour`);
});

// --- A153 (#103): the veil and the popups follow the background ---------------------------------
test("A153: every background brings its own veil and popup colour, plum unchanged (#103)", async () => {
  const { BACKGROUNDS } = await import(LIB + "settings.js");
  const names = Object.keys(BACKGROUNDS);
  assert.equal(names.length, 9, "nine backgrounds");
  for (const name of names) {
    const b = BACKGROUNDS[name];
    for (const k of ["base", "glow", "veil", "veilSoft", "sheet"]) {
      assert.ok(b[k], `${name} has ${k}`);
    }
    assert.match(b.veil, /^rgba\(/, name);
    assert.match(b.veilSoft, /^rgba\(/, name);
    assert.match(b.sheet, /^#[0-9a-f]{6}$/i, name);
  }
  // Plum is the default and must look exactly as it did before: these were the fixed values.
  assert.equal(BACKGROUNDS.plum.veil, "rgba(20,10,18,.5)");
  assert.equal(BACKGROUNDS.plum.veilSoft, "rgba(30,15,25,.35)");
  assert.equal(BACKGROUNDS.plum.sheet, "#1e1a1f");
  // And no two backgrounds share a popup colour, or there would be no point to the change.
  assert.equal(new Set(names.map((n) => BACKGROUNDS[n].sheet)).size, 9);
});

// --- A156 (#105): a background picture of your own ----------------------------------------------
test("A156: only Home Assistant's own image ids become a picture URL (#105)", async () => {
  const { bgImageUrl } = await import(LIB + "look.js");
  const id = "0123456789abcdef0123456789abcdef";
  // Home Assistant serves only 256x256, 512x512 and the original; both squares are useless as a
  // background, so the original is what is asked for.
  assert.equal(bgImageUrl(id), `/api/image/serve/${id}/original`);
  assert.equal(bgImageUrl(id.toUpperCase()), `/api/image/serve/${id.toUpperCase()}/original`);
  // Anything that is not 32 hex characters gives nothing, so a stray setting cannot turn into a
  // request to somewhere else.
  for (const bad of ["", null, undefined, 42, "nope", id.slice(0, 31), `${id}0`, "../../etc/passwd",
    "0123456789abcdef0123456789abcdeg", `${id}/../x`, "http://example.com/x.png"]) {
    assert.equal(bgImageUrl(bad), null, String(bad));
  }
});

test("A156: the picture wins over the gradient, and the shade follows light or dark (#105)", async () => {
  const { backgroundOf } = await import(LIB + "look.js");
  const id = "0123456789abcdef0123456789abcdef";
  const sets = { dark: "DARK-GRADIENT", bright: "LIGHT-GRADIENT" };

  // No picture: the gradient of the chosen look, exactly as before.
  assert.equal(backgroundOf({ background: "slate" }, { ...sets, light: false }), "DARK-GRADIENT");
  assert.equal(backgroundOf({ background: "slate" }, { ...sets, light: true }), "LIGHT-GRADIENT");
  assert.equal(backgroundOf({}, {}), "");

  // With a picture: the picture, covering the screen, under a shade that keeps text readable.
  const dark = backgroundOf({ bgImage: id }, { ...sets, light: false });
  assert.ok(dark.includes(`url("/api/image/serve/${id}/original")`), dark);
  assert.ok(dark.includes("cover"), "it covers the screen");
  assert.ok(dark.includes("rgba(0,0,0,"), "darkened under the dark look");
  const bright = backgroundOf({ bgImage: id }, { ...sets, light: true });
  assert.ok(bright.includes("rgba(255,255,255,"), "lightened under the light look");
  assert.ok(!dark.includes("GRADIENT") && !bright.includes("GRADIENT"), "the gradient is out of the way");

  // A broken id falls back to the gradient rather than to an empty screen.
  assert.equal(backgroundOf({ background: "slate", bgImage: "nonsense" }, { ...sets, light: false }), "DARK-GRADIENT");
});

// --- A168 (#109): long pick lists fold away -----------------------------------------------------
test("A168: the summary says how many are on, and the picked ones come first (#109)", async () => {
  const { pickedText, pickedFirst } = await import(LIB + "settings.js");

  assert.equal(pickedText(4, 6), "4 of 6 on");
  assert.equal(pickedText(0, 3), "0 of 3 on");
  assert.equal(pickedText(6, 6), "6 of 6 on");

  // Picked first, each part keeping its own order, so the list reads the same way every time.
  assert.deepEqual(pickedFirst(["a", "b", "c", "d"], [false, true, false, true]), ["b", "d", "a", "c"]);
  assert.deepEqual(pickedFirst(["a", "b", "c"], [true, true, true]), ["a", "b", "c"], "all on: unchanged");
  assert.deepEqual(pickedFirst(["a", "b", "c"], [false, false, false]), ["a", "b", "c"], "none on: unchanged");
  // Nothing to go on: the list is left exactly as it is, rather than shuffled.
  assert.deepEqual(pickedFirst(["a", "b"], undefined), ["a", "b"]);
  assert.deepEqual(pickedFirst(["a", "b"], []), ["a", "b"]);
  assert.deepEqual(pickedFirst([], [true]), []);
  assert.deepEqual(pickedFirst(null, [true]), []);
  // Every row comes back exactly once, whatever was picked.
  const rows = ["a", "b", "c", "d", "e"];
  const out = pickedFirst(rows, [true, false, true, false, false]);
  assert.equal(out.length, rows.length);
  assert.deepEqual([...out].sort(), [...rows].sort());
});

test("On now shows automatic (6 narrow, 8 wide), 6, 10 or all entries (#129)", async () => {
  const { onNowLimit, ONNOW_MAX } = await import(LIB + "layouts.js");
  const { HOUSE_KEYS } = await import(LIB + "store.js");
  assert.equal(onNowLimit(undefined, true), 6);
  assert.equal(onNowLimit(null, false), 8);
  assert.equal(onNowLimit(6, false), 6);
  assert.equal(onNowLimit(10, true), 10);
  assert.equal(onNowLimit("all", true), Infinity);
  assert.equal(onNowLimit(7, false), 8, "anything else is automatic");
  assert.deepEqual(ONNOW_MAX, ["auto", 6, 10, "all"]);
  assert.ok(HOUSE_KEYS.includes("onNowMax"));
});

test("hiding lists fold with how many of them hide something (#109)", async () => {
  const { hiddenText, onTop } = await import(LIB + "settings.js");
  assert.equal(hiddenText(2, 40), "2 of 40 hidden");
  assert.equal(hiddenText(0, 7), "0 of 7 hidden");
  // What hides something stays on top, in its own order, the rest after it.
  assert.deepEqual(onTop(["a", "b", "c", "d"], ["light", "sensor", "switch", "button"], new Set(["switch", "light"])), ["a", "c", "b", "d"]);
});

test("A219: the doors, gates and locks under Settings → Security fold with a summary, keeping their own order (#154)", async () => {
  const { t } = await import(LIB + "i18n.js");
  assert.equal(t("sec_watched_n_of_m", { n: 5, m: 12 }), "5 of 12 watched");
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL(LIB + "settings.js"), "utf8");
  assert.match(src, /fold\(ed\.items, "secitems", t\("ov_watched_label"\), \{ reorder: false/);
});

// --- the settings list: areas grouped by who they are for ---------------------------------------
test("every settings area sits in exactly one group, and the groups are in reading order", async () => {
  const { SET_GROUPS, groupedKeys } = await import(LIB + "settings.js");

  // The order of the groups is the order of the list: this screen, the pages of this dashboard,
  // what feeds them, and the system. Calendars, weather and hidden devices used to sit with the
  // pages and in a drawer called "hiding and system", where nobody looked for them.
  assert.deepEqual(SET_GROUPS.map((g) => g.key), ["screen", "dash", "data", "rest"]);

  // Every area the settings know is placed. A new area that nobody puts in a group would simply
  // vanish from the list, with nothing to show it is missing — so this is the test that catches it.
  const all = groupedKeys();
  const expected = ["device", "screen", "saver", "home", "rooms", "security", "agenda",
    "navigation", "look", "hide", "system", "access"];
  assert.deepEqual([...all].sort(), [...expected].sort());
  // None twice: a key in two groups would draw two rows for one page.
  assert.equal(new Set(all).size, all.length);
  // The screen group holds what only this screen sees; nothing shared may slip in there.
  const screen = SET_GROUPS.find((g) => g.key === "screen").keys;
  assert.deepEqual(screen, ["device", "screen", "saver"]);
  for (const k of ["home", "rooms", "hide", "system"]) assert.ok(!screen.includes(k), k);
});

// --- "On now" can be switched off, not only counted -----------------------------------------------
test('"On now" is on until someone switches it off, and it belongs to the house', async () => {
  const { onNowShown } = await import(LIB + "layouts.js");
  const { DEFAULT_SETTINGS, HOUSE_KEYS } = await import(LIB + "store.js");
  // Until now there was only a count, so a panel that did not want the block at all had no way out.
  assert.equal(onNowShown({ onNow: false }), false);
  assert.equal(onNowShown({ onNow: true }), true);
  // Settings saved before this switch existed know nothing about it, and they keep what they had.
  assert.equal(onNowShown({}), true);
  assert.equal(onNowShown(undefined), true);
  assert.equal(onNowShown(null), true);
  // Nothing but a plain false turns it off, so a stray value does not hide the block.
  assert.equal(onNowShown({ onNow: 0 }), true);
  assert.equal(onNowShown({ onNow: "" }), true);
  // On by default, and the same for every screen in the house, like the count beside it.
  assert.equal(DEFAULT_SETTINGS.onNow, true);
  assert.ok(HOUSE_KEYS.includes("onNow"), "onNow ist eine Haus-Einstellung");
  assert.ok(HOUSE_KEYS.includes("onNowMax"), "die Anzahl war es schon");
});

// --- the search over every setting ----------------------------------------------------------------
test("the settings can be searched, and the search has its words in every language", async () => {
  const { STYLES } = await import(LIB + "styles.js");
  const i18n = await import(LIB + "i18n.js");
  const src = readFileSync(new URL("../custom_components/hauspanel/frontend/lib/settings.js", import.meta.url), "utf8");
  // Every row of every page is built before a page is opened, so the search reads what is there
  // instead of rendering each page again - no page does its own work early because of a search.
  assert.match(src, /const rowsOf = \(key\) => \(groups\[key\] \|\| \[\]\)\.flatMap/);
  // One letter would list almost everything.
  assert.match(src, /if \(query\.trim\(\)\.length < 2\) \{ byGroup\(\); return; \}/);
  // A hit opens the block its row sits in, or the row would be hidden behind a folded heading.
  assert.match(src, /\(openBlocks\[hit\.key\] \|\|= new Set\(\)\)\.add\(head\)/);
  // And the row is the very element the page shows, so it is brought into view, not searched again.
  // Every draw builds the pages anew, so a remembered element would be a stale copy by the time
  // the page is on screen. What the row says survives that, and finds it again.
  assert.match(src, /jump = hit\.lbl;/);
  assert.ok(!src.includes("jump = hit.row"), "kein gemerktes Element mehr");
  assert.match(src, /row\.scrollIntoView\(\{ block: "center" \}\)/);
  assert.match(STYLES, /\.hp-set-qbox \{/);
  assert.match(STYLES, /\.hp-set-hit \{/);
  // The words themselves: English and German say something, and no language is left out.
  for (const k of ["set_search", "set_search_none", "set_grp_data"]) {
    assert.ok(i18n.BUILTIN.en[k] && i18n.BUILTIN.de[k], k);
  }
  // The old drawer is gone: the group is now just the system.
  assert.equal(i18n.BUILTIN.en.set_grp_rest, "System");
});

// --- one bundled file instead of 87 ---------------------------------------------------------------
test("the language files are found whether the panel is bundled or not", async () => {
  const i18n = await import(LIB + "i18n.js");
  const panelSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/hauspanel.js", import.meta.url), "utf8");
  // Unbundled, i18n.js sits in lib/ and "./lang/" is right. In one bundled file it sits a floor
  // higher, and the same path would point into the void - the one dynamic import in the panel.
  assert.equal(i18n.currentLangBase(), "./lang/");
  i18n.setLangBase("/hauspanel_static/x/lib/lang/");
  assert.equal(i18n.currentLangBase(), "/hauspanel_static/x/lib/lang/");
  i18n.setLangBase("");
  assert.equal(i18n.currentLangBase(), "./lang/", "nichts faellt auf den Standard zurueck");
  // The panel says where they are, from its own address: that holds either way.
  assert.match(panelSrc, /setLangBase\(new URL\("\.\/lib\/lang\/", import\.meta\.url\)\.href\);/);
});


test("A204: the settings do not repeat what edit mode already does", () => {
  const fe = new URL("../custom_components/hauspanel/frontend/", import.meta.url);
  const setSrc = readFileSync(new URL("lib/settings.js", fe), "utf8");
  // Home cards and the tabs at the bottom are hidden by pointing at them, with a minus.
  assert.doesNotMatch(setSrc, /visible_tabs/);
  assert.doesNotMatch(setSrc, /home_cards/);
  // That is only allowed to be true while edit mode can bring them back - otherwise hiding one
  // would be a one-way door, and the settings were the only way through it.
  const layouts = readFileSync(new URL("lib/layouts.js", fe), "utf8");
  assert.match(layouts, /openHidden\(container, hidden, t\("tab_home"\)\)/);
  const panel = readFileSync(new URL("../custom_components/hauspanel/frontend/hauspanel.js", import.meta.url), "utf8");
  assert.match(panel, /openHidden\("dock", tabs\.hidden, t\("navigation"\)\)/);
  // And the keys nobody says any more are gone from every language, not just from English.
  for (const f of ["lib/i18n.js", "lib/lang/fr.js", "lib/lang/ru.js", "lib/lang/tr.js"]) {
    const s = readFileSync(new URL(f, fe), "utf8");
    assert.doesNotMatch(s, /visible_tabs:|home_cards:/);
  }
});


test("A205: no switch in the settings for what you can point at, no signpost to the next room", () => {
  const setSrc = readFileSync(new URL("../custom_components/hauspanel/frontend/lib/settings.js", import.meta.url), "utf8");
  // A status chip is taken off Home where it sits, in edit mode, and comes back the same way.
  assert.doesNotMatch(setSrc, /toggleSwitch\(cats\[k\]/);
  // What a chip can be asked beyond being there stays - and says which chip it belongs to.
  assert.match(setSrc, /hp-chip-opts-head/);
  // "Who may change anything" stands with the rest of the access rules, not on System.
  assert.match(setSrc, /add\("access", section\(t\("lock_label"\)/);
  assert.doesNotMatch(setSrc, /add\("system", section\(t\("lock_label"\)/);
  // No row whose only job is to open a page that is already in the list.
  assert.doesNotMatch(setSrc, /set_tab_access"\), row\(t\("rules_title"\)/);
  // Suggestions are not settings: they sit at the end of System instead of on top of Home.
  assert.match(setSrc, /\(groups\.system \|\|= \[\]\)\.push\(section\(t\("hints_title"\)/);
  assert.match(setSrc, /\(groups\.system \|\|= \[\]\)\.push\(section\(t\("intg_title"\)/);
  assert.doesNotMatch(setSrc, /groups\.home \|\|= \[\]/);
});

// #170: the header's calendar and reminders buttons can be switched off one by one; an unset one
// follows the old "Calendar and reminders" switch, so nobody loses what they had.
test("A245: header calendar and reminders fall back to the old switch one by one", async () => {
  const { agendaShown } = await import(LIB + "settings.js");
  // Old switch off → both buttons off.
  assert.equal(agendaShown({ agenda: false }, "calendar"), false);
  assert.equal(agendaShown({ agenda: false }, "reminders"), false);
  // Old switch on (or no old settings at all, which means the default: on) → both on.
  assert.equal(agendaShown({ agenda: true }, "calendar"), true);
  assert.equal(agendaShown({ agenda: true }, "reminders"), true);
  assert.equal(agendaShown({}, "calendar"), true);
  assert.equal(agendaShown({}, "reminders"), true);
  // Only one set on its own: the other one follows the old value.
  assert.equal(agendaShown({ agenda: true, calendar: false }, "calendar"), false);
  assert.equal(agendaShown({ agenda: true, calendar: false }, "reminders"), true);
  assert.equal(agendaShown({ agenda: false, reminders: true }, "reminders"), true);
  assert.equal(agendaShown({ agenda: false, reminders: true }, "calendar"), false);
  // Both set on their own: the old value plays no part any more.
  assert.equal(agendaShown({ agenda: false, calendar: true, reminders: true }, "calendar"), true);
  assert.equal(agendaShown({ agenda: false, calendar: true, reminders: true }, "reminders"), true);
});
