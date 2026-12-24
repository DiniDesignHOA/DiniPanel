// Settings sheet: changes show live on the dashboard behind it.
import { h, icon, toggleSwitch, domainOf, entityName, fmtState } from "./util.js";
import { isStartPanel, panelPathOf } from "./defaultpanel.js";
import { carDevices, carName, carSlots, carImageUrl, carFuelCandidates } from "./car.js";
import { openSheet, confirmDialog, addDialog } from "./dialogs.js";
import { LAYOUTS, CAT_DEFAULTS, ONNOW_MAX, HOME_BLOCKS, allHomeBlocks } from "./layouts.js";
import { poolDevices, poolSlots, POOL_PICKS, poolCandidates } from "./pool.js";
import { SIDE_DEFAULTS, AGENDA_MAX, TODO_MAX, AGENDA_DAYS, sideCameras } from "./sidepanel.js";
import { CAMS_PER_PAGE } from "./securitypanel.js";
import { candidateEntities, hideMatcher, labelsOf } from "./model.js";
import { t } from "./i18n.js";
import { babyCamera, babyAreaOf, openBaby } from "./baby.js";
import { securityEditor } from "./overviews.js";
import { cameraList, CAM_CONTAINER } from "./securityview.js";
import { openMotionCams, motionCamPref, frigateCams } from "./visitors.js";
import { openWelcome } from "./welcome.js";
import { setupHints } from "./hints.js";
import { missingIntegrations, integrationLink, INTG_AREAS, asideIntegrations } from "./integrations.js";
import { noticesSection } from "./notices.js";
import { setPref } from "./userprefs.js";
import { takeSettings } from "./store.js";
import { WASTE_MARKS } from "./waste.js";
import { powerSensors, gridRate, solarName, gridMeters } from "./energy.js";
import { batteryKey, batteryName, socSensors, deviceSoc } from "./battery.js";
import { meterSensors, deviceName, houseAppliances } from "./usage.js";
import { doorbells, bellCameras, openers, bellEnabled, bellCamera, bellOpener, ringNow } from "./doorbell.js";
import { SAVER_MINUTES, saverLayout } from "./screensaver.js";
import { PHOTO_EVERY, PHOTO_ORDERS, photoEvery, openPhotoPicker, photoPairsOn } from "./photos.js";
import { camModes, NIGHT_ENTITY_DOMAINS } from "./nightview.js";
import { controlDevices } from "./camera.js";
import { linkList, linkSub, linkTarget, createLink } from "./links.js";
import { THEMES, DARK_CARDS, bgImageUrl } from "./look.js";
import { fuelStations, fuelPrefs, FUEL_KINDS, FUEL_LABEL } from "./fuel.js";
import { openDiagnostics } from "./diagnostics.js";
import { lockMode, choosePin } from "./editlock.js";
import { xmasPrefs, xmasDevices, xmasEnabled, openXmasEdit, openChristmas, openXmasIntro, seasonStart, seasonEnd } from "./christmas.js";
import { allModeIds, openModesEdit } from "./modes.js";
import { parcelsHaveOwners } from "./parcels.js";
import { tempSensors } from "./weather.js";
import { CAL_COLORS, haCalColor, TODAY_MAX } from "./agenda.js";
import { RULE_FEATURES, allRules, panelRules, ruleOff, tidyRules, userRules, withUserRules } from "./rules.js";
import { entityIcon, stateText } from "./domains.js";
import { travelSensors } from "./person.js";

/** Soft surface of lit cards. */
export const CARD_COLORS = {
  snow: "#ffffff", cream: "#f4ecda", sand: "#eee2c9", linen: "#e8e0d2", stone: "#e2ddd6", blush: "#f0dfe0", peach: "#f3e1cf", lilac: "#e4dcea",
  lavender: "#dfdcef", mist: "#dde3ea", sky: "#d5e3ee", mint: "#d7e8e1", sage: "#dfe6d9", ash: "#dcdbe0", white: "#f8f6f2",
};

/** Vivid colour for lit icons, light dots, sliders and counters. */
export const ACCENTS = {
  sea: "#6cc7b2", amber: "#f4c244", orange: "#f39c3c", coral: "#f07a5a", red: "#ef5f67", pink: "#f06fa5", violet: "#a985f5",
  indigo: "#7f86f6", ice: "#8fcbff", blue: "#4ea5f5", cyan: "#3cc7dd", teal: "#2fc4a2", green: "#5cc879", lime: "#b7d94a",
};

/** Backgrounds; "glow" fades in with the lights that are on. */
/**
 * The eight backgrounds. Besides the gradient each one carries the veil behind a popup, the thinner
 * veil behind the settings and the popup's own colour: those used to be fixed plum tones, which left
 * a brown haze over a slate or ocean house (#103). The tab bars and the edit button follow it too (A204).
 */
/** Sidebar widths to pick per screen (A207); 0 = automatic. */
export const SIDE_WIDTHS = [0, 250, 300, 340, 380];

export const BACKGROUNDS = {
  slate: { base: "radial-gradient(90% 70% at 75% 10%, #4a5f7c 0%, transparent 60%), radial-gradient(80% 70% at 10% 90%, #33465e 0%, transparent 60%), linear-gradient(160deg, #28354a, #171f2c)", glow: "radial-gradient(60% 50% at 32% 30%, rgba(255,235,190,.16), transparent 70%)", veil: "rgba(12,18,28,.5)", veilSoft: "rgba(16,24,36,.35)", sheet: "#1a2130", bar: "rgba(48,62,84,.55)", barSolid: "rgba(24,32,46,.78)", barShadow: "rgba(8,14,24,.35)", dock: "rgba(30,42,58,.72)" },
  plum: { base: "radial-gradient(120% 90% at 30% 20%, #5a3550 0%, #432639 45%, #2c1a28 100%)", glow: "radial-gradient(70% 60% at 32% 30%, rgba(255,190,200,.22), transparent 70%), radial-gradient(60% 50% at 85% 90%, rgba(255,170,120,.12), transparent 70%)", veil: "rgba(20,10,18,.5)", veilSoft: "rgba(30,15,25,.35)", sheet: "#1e1a1f", bar: "rgba(70,45,62,.55)", barSolid: "rgba(38,24,34,.78)", barShadow: "rgba(20,8,16,.35)", dock: "rgba(52,32,46,.72)" },
  dusk: { base: "radial-gradient(120% 90% at 30% 20%, #3c3a66 0%, #2b2a4c 45%, #1a1a30 100%)", glow: "radial-gradient(70% 60% at 30% 30%, rgba(190,170,255,.22), transparent 70%)", veil: "rgba(14,13,28,.5)", veilSoft: "rgba(20,19,38,.35)", sheet: "#1e1c2e", bar: "rgba(54,52,92,.55)", barSolid: "rgba(28,27,50,.78)", barShadow: "rgba(10,10,26,.35)", dock: "rgba(38,36,66,.72)" },
  ocean: { base: "radial-gradient(120% 90% at 30% 20%, #23506a 0%, #1b3a50 45%, #0f2231 100%)", glow: "radial-gradient(70% 60% at 30% 30%, rgba(140,220,255,.18), transparent 70%)", veil: "rgba(8,20,30,.5)", veilSoft: "rgba(12,28,40,.35)", sheet: "#13212c", bar: "rgba(34,72,96,.55)", barSolid: "rgba(16,36,50,.78)", barShadow: "rgba(4,16,26,.35)", dock: "rgba(20,46,62,.72)" },
  ember: { base: "radial-gradient(120% 90% at 30% 20%, #6a3a3a 0%, #4c2a2c 45%, #2c1819 100%)", glow: "radial-gradient(70% 60% at 30% 30%, rgba(255,170,120,.24), transparent 70%)", veil: "rgba(26,12,12,.5)", veilSoft: "rgba(36,18,18,.35)", sheet: "#271a1a", bar: "rgba(92,52,52,.55)", barSolid: "rgba(48,26,27,.78)", barShadow: "rgba(26,8,8,.35)", dock: "rgba(62,34,35,.72)" },
  forest: { base: "radial-gradient(120% 90% at 30% 20%, #3b5a44 0%, #2a4232 45%, #18261d 100%)", glow: "radial-gradient(70% 60% at 30% 30%, rgba(200,240,170,.16), transparent 70%)", veil: "rgba(10,22,14,.5)", veilSoft: "rgba(16,30,20,.35)", sheet: "#1a241c", bar: "rgba(52,80,60,.55)", barSolid: "rgba(26,40,30,.78)", barShadow: "rgba(8,20,12,.35)", dock: "rgba(32,52,38,.72)" },
  aurora: { base: "radial-gradient(120% 90% at 30% 20%, #2f5c5a 0%, #2b3d55 50%, #1e1c33 100%)", glow: "radial-gradient(70% 60% at 25% 25%, rgba(120,255,210,.18), transparent 70%), radial-gradient(60% 50% at 85% 85%, rgba(190,130,255,.16), transparent 70%)", veil: "rgba(10,20,26,.5)", veilSoft: "rgba(16,28,34,.35)", sheet: "#1c222b", bar: "rgba(42,78,82,.55)", barSolid: "rgba(24,34,48,.78)", barShadow: "rgba(8,16,22,.35)", dock: "rgba(28,46,56,.72)" },
  glass: { base: "radial-gradient(100% 80% at 78% 0%, #3f8cff 0%, transparent 62%), radial-gradient(90% 80% at 0% 100%, #1d55d6 0%, transparent 62%), linear-gradient(160deg, #123b92, #081a45)", glow: "radial-gradient(60% 50% at 30% 28%, rgba(170,215,255,.28), transparent 70%)", veil: "rgba(4,12,38,.55)", veilSoft: "rgba(6,18,52,.4)", sheet: "#0f1d3d", bar: "rgba(90,150,235,.32)", barSolid: "rgba(14,34,84,.8)", barShadow: "rgba(2,8,30,.4)", dock: "rgba(40,86,170,.5)" },
  graphite: { base: "radial-gradient(120% 90% at 30% 20%, #3c3a3e 0%, #2a292c 50%, #19181a 100%)", glow: "radial-gradient(70% 60% at 30% 30%, rgba(255,255,255,.08), transparent 70%)", veil: "rgba(14,14,15,.5)", veilSoft: "rgba(20,20,22,.35)", sheet: "#1d1c1e", bar: "rgba(58,56,60,.55)", barSolid: "rgba(30,29,32,.78)", barShadow: "rgba(10,10,12,.35)", dock: "rgba(40,39,42,.72)" },
};

/** Home Assistant's first screen: per user ("user") or for everyone ("system", admins only). */
async function getDefaultPanel(hass, scope) {
  try {
    const r = await hass.callWS({ type: `frontend/get_${scope}_data`, key: "core" });
    return r?.value?.default_panel;
  } catch {
    return undefined;
  }
}

async function setDefaultPanel(hass, scope, on, panel) {
  const r = await hass.callWS({ type: `frontend/get_${scope}_data`, key: "core" }).catch(() => ({}));
  const value = { ...(r?.value || {}) };
  if (on) value.default_panel = panel;
  else delete value.default_panel;
  await hass.callWS({ type: `frontend/set_${scope}_data`, key: "core", value });
}

const PANEL_TITLES = { hauspanel: "HausPanel", iphonepanel: "MobilePanel", securitypanel: "SecurityPanel" };
const panelTitle = (id) => PANEL_TITLES[id] || id;
/** The address a panel is reached at, for a file name people can read (#113). */
const PANEL_PATHS = { iphonepanel: "mobilepanel" };
export const panelFileName = (id) => PANEL_PATHS[id] || id;
/** A settings file may name the MobilePanel by its address or by its internal name (#113). */
export const panelIdOf = (name) => (name === "mobilepanel" ? "iphonepanel" : name);

const FOLD_AT = 6;
const unfolded = new Set();

/** A long list shows its first rows and a "Show all" button; open lists stay open while the window is. */
function foldRows(rows, key) {
  if (rows.length <= FOLD_AT + 2 || unfolded.has(key)) return rows;
  const more = h("button", { class: "hp-set-more" }, icon("mdi:chevron-down"), t("show_all_n", { n: rows.length }));
  const rest = rows.slice(FOLD_AT);
  for (const r of rest) r.hidden = true;
  more.addEventListener("click", () => { unfolded.add(key); for (const r of rest) r.hidden = false; more.remove(); });
  return [...rows.slice(0, FOLD_AT), ...rest, more];
}

/** How many of a pick list are switched on: "4 of 6 on" (#109). */
export const pickedText = (on, total) => t("picked_n_of_m", { n: on, m: total });

/**
 * Whether a header button shows: `header.calendar` or `header.reminders` when it was switched on or
 * off on its own, and the old `header.agenda` ("Calendar and reminders") while it has no value of its
 * own, so nothing gets lost (#170).
 */
export function agendaShown(header, which) {
  const v = header?.[which];
  if (typeof v === "boolean") return v;
  return header?.agenda !== false;
}

/** How many of a hiding list hide something: "2 of 40 hidden" (#109). */
export const hiddenText = (n, total) => t("hidden_n_of_m", { n, m: total });

/**
 * The order of a pick list: what was picked goes on top, and each part keeps its own order. `was` is
 * a yes/no per row, taken when the list is first drawn and then frozen, so a row switched off does
 * not jump away under the finger (the idea of onTop from A58) (#109).
 */
export function pickedFirst(items, was) {
  const on = (items || []).filter((x, i) => was?.[i]);
  const off = (items || []).filter((x, i) => !was?.[i]);
  return [...on, ...off];
}

// What was picked in each list when it was first drawn, and which lists have been opened. Both last
// as long as the settings window: next time it opens, every long list starts folded again.
const frozenTop = new Map();

/** Forgets what was folded and frozen. Called when the settings open. */
export function resetFolds() {
  unfolded.clear();
  frozenTop.clear();
}

/**
 * A pick list, folded away behind one line that sums it up ("4 of 6 on"), with what is picked on top.
 * A tap opens it and it stays open while this window is. These lists used to stand open, so the pages
 * with cameras, speakers or calendars ran on for screens (#109).
 *
 * A row that is not picked carries the class "off" — that is how all of these lists already mark it.
 */
function fold(list, key, label, { isOn = (r) => !r.classList.contains("off"), summary = pickedText, reorder = true } = {}) {
  const rows = [...list.children];
  const on = rows.filter(isOn);
  // A list that keeps its own order (the hiding lists put what hides something on top already) is left as it is.
  if (reorder) {
    if (!frozenTop.has(key)) frozenTop.set(key, rows.map(isOn));
    const ordered = pickedFirst(rows, frozenTop.get(key));
    if (ordered.length === rows.length) list.replaceChildren(...ordered);
  }
  if (rows.length < FOLD_AT) return list;
  // The head stays above the open list, so a tap folds it back in (A235, #154).
  const box = h("div", { class: "hp-foldbox" });
  const head = h("div", { class: "hp-set-row hp-fold-head", role: "button", tabindex: "0" },
    h("div", { class: "hp-set-label" }, h("span", {}, label || t("show_all")), h("small", {}, summary(on.length, rows.length))),
    icon("mdi:chevron-right"));
  const show = (open) => {
    if (open) unfolded.add(key);
    else unfolded.delete(key);
    box.classList.toggle("open", open);
    head.setAttribute("aria-expanded", String(open));
    box.replaceChildren(head, ...(open ? [list] : []));
  };
  const toggle = () => show(!unfolded.has(key));
  head.addEventListener("click", toggle);
  head.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  show(unfolded.has(key));
  return box;
}

function row(label, control, hint) {
  return h("div", { class: "hp-set-row" }, h("div", { class: "hp-set-label" }, h("span", {}, label), hint ? h("small", {}, hint) : null), control);
}

/** A heading with its hint above a rounded list of rows. */
function section(title, ...children) {
  const kids = children.filter(Boolean);
  const hint = kids[0]?.classList?.contains("hp-muted") ? kids.shift() : null;
  if (hint) hint.className = "hp-set-hint";
  return h("div", { class: "hp-set-block" },
    h("div", { class: "hp-set-head" }, title), hint,
    h("div", { class: "hp-set-section" }, ...kids));
}

/** Step-by-step guides on GitHub, and the one that fits each settings tab. */
const GUIDES = "https://github.com/alpacalabs-de/hauspanel/blob/main/docs/";
const GUIDE_OF = { home: "edit", rooms: "areas", security: "security", look: "look", device: "wall-tablet",
  screen: "wall-tablet", saver: "wall-tablet", navigation: "pages", agenda: "agenda", hide: "hiding", system: "own-settings", access: "access" };

/** Icon colour per settings tab. */
const TAB_COLORS = { security: "#ef5f67", home: "#6cc7b2", rooms: "#f6c945", look: "#f06fa5", device: "#4ea5f5",
  screen: "#3cc7dd", saver: "#7f86f6", navigation: "#a985f5", agenda: "#f39c3c", hide: "#8f9bab", system: "#7f8ea3", access: "#5cc879" };

/**
 * The areas, grouped by who they are for: what only this screen sees, what everyone on this
 * dashboard sees, and the rest. That is the line the code itself draws (setDevice against the
 * shared settings) and the one people get wrong, so the list says it out loud.
 */
export const SET_GROUPS = [
  { key: "screen", keys: ["device", "screen", "saver"] },
  { key: "dash", keys: ["home", "rooms", "security", "navigation", "look"] },
  // What the pages are fed from, rather than what they look like: the calendars and the weather
  // HausPanel reads, and the devices it is to leave alone. These used to sit with the pages and in
  // a drawer called "hiding and system", where nobody looked for them.
  { key: "data", keys: ["agenda", "hide"] },
  { key: "rest", keys: ["system", "access"] },
];

/** Every area a group names, so none can be forgotten when one is added. */
export const groupedKeys = () => SET_GROUPS.flatMap((g) => g.keys);

/** Icons to pick from for an own page; a new page takes the first one no page has yet. */
export const PAGE_ICONS = ["mdi:star-outline", "mdi:sofa-outline", "mdi:baby-face-outline", "mdi:tree-outline", "mdi:car", "mdi:flower-outline",
  "mdi:gamepad-variant-outline", "mdi:briefcase-outline", "mdi:home-outline", "mdi:bed-outline", "mdi:silverware-fork-knife", "mdi:washing-machine",
  "mdi:garage", "mdi:pool", "mdi:dog", "mdi:cat", "mdi:lightbulb-outline", "mdi:flash-outline", "mdi:solar-power", "mdi:shield-home-outline",
  "mdi:television", "mdi:music", "mdi:chart-line", "mdi:tools",
  // #162: appended, so the first one a page gets stays the same for pages made before.
  "mdi:robot-vacuum", "mdi:robot-mower-outline", "mdi:weather-partly-cloudy", "mdi:thermometer", "mdi:water-outline",
  "mdi:mailbox-outline", "mdi:printer-3d", "mdi:wrench-outline",
  // DiniPanel: the calendar symbols of the Planner tab, so an own page can look the same.
  "mdi:calendar-month-outline", "mdi:calendar-outline", "mdi:calendar-clock-outline"];

export function nextPageIcon(pages) {
  return PAGE_ICONS.find((ic) => !pages.some((p) => p.icon === ic)) || PAGE_ICONS[pages.length % PAGE_ICONS.length];
}

export function openSettings(ctx) {
  resetFolds();
  const sheet = openSheet(ctx, { title: t("settings"), subtitle: t("settings_sub"), cls: "settings" });
  // null: the list of areas. A phone starts there and pushes a page; a wide window always has one open.
  let tab = null;
  let query = ""; // what is typed into the search over all settings
  let jump = null; // what a search hit said, to find its row again once the page is drawn
  // Which blocks of a page are open. Only while this window is: a page starts as its headings.
  const openBlocks = {};
  // Which integration groups are folded open. Only while this window is open: next time it starts
  // over, so nobody has to remember what they folded away weeks ago (#78).
  const intgOpen = {};
  let asideOpen = false;
  const S = ctx.settings;
  const isAdmin = !!ctx.hass.user?.is_admin;
  // A setting of a feature an admin switched off for everybody who is not one: shown greyed out, with a short hint.
  const ruled = (el, feature) => (el && ruleOff(ctx, feature)
    ? h("div", { class: "hp-ruled" }, el, h("small", { class: "hp-ruled-hint" }, icon("mdi:shield-account-outline"), " ", t("rules_by_admin")))
    : el);
  // Which dashboard this is: HausPanel shows everything, MobilePanel and SecurityPanel only what they use.
  const panelId = ctx._panelId || "hauspanel";
  // The MobilePanel with another layout than the phone view picked for this screen (A262) shows what the HausPanel shows.
  const mobile = ctx._forceLayout === "phone";
  const mobileMain = mobile && ["grid", "sidebar", "list"].includes(ctx.settings.device.mobileLayout);
  const kind = mobile && !mobileMain ? "phone" : ctx._forceLayout === "security" ? "security" : "main";
  const defaultPanel = { user: undefined, system: undefined };
  Promise.all([getDefaultPanel(ctx.hass, "user"), isAdmin ? getDefaultPanel(ctx.hass, "system") : undefined]).then(([u, sys]) => {
    defaultPanel.user = u;
    defaultPanel.system = sys;
    draw();
  });

  // A small sheet with a grid of icons for one of the own pages.
  const pickPageIcon = (p) => {
    const pick = openSheet(ctx, { title: t("page_icon"), subtitle: p.title });
    pick.body.append(h("div", { class: "hp-iconpick" }, ...PAGE_ICONS.map((ic) =>
      h("button", { class: `hp-iconpick-opt ${ic === p.icon ? "active" : ""}`, "aria-label": ic.slice(4), onclick: () => {
        S.renamePage(p.id, p.title, ic);
        pick.close();
        draw();
      } }, icon(ic)))));
  };

  // Rules for everyone: who is picked, where, and the people of Home Assistant (admins only may list them).
  const ruleState = { who: "", where: "all", users: null };
  if (isAdmin) {
    Promise.resolve().then(() => ctx.hass.callWS({ type: "config/auth/list" }))
      .then((l) => { ruleState.users = Array.isArray(l) ? l : []; }, () => { ruleState.users = []; })
      .then(() => { if (sheet.body.isConnected) draw(); });
  }
  const accessPane = (s) => {
    const R = ruleState;
    const adminUser = (u) => !!u.is_owner || (u.group_ids || []).includes("system-admin");
    // People the rules can hold for first, admins (never affected) after them.
    const people = (R.users || []).filter((u) => u && !u.system_generated)
      .sort((a, b) => adminUser(a) - adminUser(b) || String(a.name || "").localeCompare(String(b.name || "")));
    const own = userRules(s);
    const person = people.find((u) => u.id === R.who && !adminUser(u));
    if (!person) R.who = "";
    const draw2 = () => draw();
    // 1. What it is, in one line (more on a tap).
    const about = h("details", { class: "hp-rules-about" }, h("summary", {}, icon("mdi:information-outline"), t("rules_hint_short")),
      h("p", {}, t("rules_hint"), " ", t("rules_scope_hint")));
    // 2. Who: everyone who is not an admin, or one person.
    const chip = (id, name, state, ic, disabled = false) => {
      const b = h("button", { class: `hp-rules-person ${R.who === id ? "active" : ""}` }, icon(ic),
        h("span", { class: "hp-rules-person-text" }, h("span", {}, name), state ? h("small", {}, state) : null));
      if (disabled) b.disabled = true;
      else b.addEventListener("click", () => { R.who = id; draw2(); });
      return b;
    };
    const who = h("div", { class: "hp-rules-who" },
      chip("", t("rules_who_default"), null, "mdi:account-group-outline"),
      ...people.map((u) => adminUser(u)
        ? chip(u.id, u.name || u.id, t("rules_state_admin"), "mdi:shield-account-outline", true)
        : chip(u.id, u.name || u.id, own[u.id] ? t("rules_state_own") : t("rules_state_default"), own[u.id] ? "mdi:account-cog-outline" : "mdi:account-outline")));
    const out = [about, section(t("rules_who"), who)];
    // 3. Where: only the default has both levels; a person's own rules hold on all dashboards.
    if (!person) {
      const seg = h("div", { class: "hp-seg hp-rules-where" }, [["all", "mdi:view-dashboard-variant-outline", "rules_all"], ["here", "mdi:monitor-dashboard", "rules_here"]].map(([v, ic, l]) => {
        const b = h("button", { class: R.where === v ? "active" : "" }, icon(ic), t(l));
        b.addEventListener("click", () => { R.where = v; draw2(); });
        return b;
      }));
      out.push(section(t("rules_where"), seg));
    }
    // 5. A person without own rules uses the default: one line and a button to start their own from a copy of it.
    if (person && !own[person.id]) {
      const start = h("button", { class: "hp-chip" }, icon("mdi:account-cog-outline"), t("rules_own_for", { name: person.name || "" }));
      start.addEventListener("click", () => { S.update((x) => { x.adminRulesUsers = withUserRules(x, person.id, allRules(x)); }); draw2(); });
      out.push(section(person.name || "", h("p", { class: "hp-muted small" }, t("rules_own_hint", { name: person.name || "" })),
        h("div", { class: "hp-rules-uses" }, h("span", {}, icon("mdi:account-group-outline"), t("rules_uses_default")), start)));
      return out;
    }
    // 4. Two cards: hidden devices and features, for the set being edited.
    const level = person ? "user" : R.where;
    const get = (x) => (level === "user" ? userRules(x)[person.id] || tidyRules(null) : level === "all" ? allRules(x) : panelRules(x));
    const put = (x, cur) => {
      if (level === "user") x.adminRulesUsers = withUserRules(x, person.id, cur);
      else x[level === "all" ? "adminRulesAll" : "adminRules"] = cur;
    };
    const setRules = (fn) => { S.update((x) => { const cur = get(x); fn(cur); put(x, cur); }); draw2(); };
    const r = get(s);
    // What is set for all dashboards shows under "Only this dashboard" as set, marked, and can't be changed there.
    const inherited = level === "here" ? allRules(s) : null;
    const fromAll = () => h("span", { class: "hp-rules-tag" }, icon("mdi:view-dashboard-variant-outline"), t("rules_all"));
    const list = h("div", { class: "hp-rules-list" });
    const ids = inherited ? [...new Set([...inherited.exclude, ...r.exclude])] : r.exclude;
    for (const id of ids) {
      const st = ctx.hass.states[id];
      let end;
      if (inherited?.exclude.includes(id)) end = fromAll();
      else {
        end = h("button", { class: "hp-round ghost", "aria-label": t("remove") }, icon("mdi:minus"));
        end.addEventListener("click", () => setRules((c) => { c.exclude = c.exclude.filter((x) => x !== id); }));
      }
      list.append(h("div", { class: "hp-add-row" },
        h("div", { class: "hp-tile-icon" }, icon(entityIcon(ctx.hass, st))),
        h("div", { class: "hp-add-text" }, h("div", {}, st?.attributes.friendly_name || id), h("small", {}, st ? `${id} · ${stateText(ctx.hass, st)}` : id)),
        end));
    }
    if (!ids.length) list.append(h("p", { class: "hp-muted small" }, t("rules_none")));
    const addB = h("button", { class: "hp-chip" }, icon("mdi:plus"), t("add_devices"));
    addB.addEventListener("click", () => addDialog(ctx, {
      container: level === "all" ? "_rulesAll" : level === "here" ? "_rules" : "_rulesUser", autoItems: ids, entitiesOnly: true, title: t("rules_devices"),
      onPick: (id) => setRules((c) => { if (!c.exclude.includes(id)) c.exclude.push(id); }),
    }));
    // A switch per feature: on = they have it, off = only admins.
    let offN = 0;
    const feats = RULE_FEATURES.map(([k, ic]) => {
      const label = h("span", {}, icon(ic), " ", t(`rules_f_${k}`));
      if (inherited?.off.includes(k)) {
        offN++;
        const sw = toggleSwitch(false, () => {});
        sw.disabled = true;
        return row(label, h("div", { class: "hp-rules-set" }, fromAll(), sw));
      }
      if (r.off.includes(k)) offN++;
      return row(label, toggleSwitch(!r.off.includes(k), () => setRules((c) => { c.off = c.off.includes(k) ? c.off.filter((x) => x !== k) : [...c.off, k]; })));
    });
    if (person) out.push(h("div", { class: "hp-rules-for" }, icon("mdi:account-cog-outline"), h("span", {}, t("rules_user_hint", { name: person.name || "" }))));
    out.push(section(`${t("rules_devices")} · ${ids.length}`, list, h("div", { class: "hp-set-row-end" }, addB)));
    out.push(section(`${t("rules_features")} · ${offN}`, h("p", { class: "hp-muted small" }, t("rules_features_hint")), ...feats));
    if (person) {
      const back = h("button", { class: "hp-chip" }, icon("mdi:backup-restore"), t("rules_back_default"));
      back.addEventListener("click", () => { S.update((x) => { x.adminRulesUsers = withUserRules(x, person.id, null); }); draw2(); });
      out.push(h("div", { class: "hp-set-row-end hp-rules-back" }, back));
    }
    return out;
  };
  const hideState = { query: "" };
  const noticeState = { noticeQuery: "" };
  const draw = () => {
    const scroll = sheet.body.querySelector(".hp-set-pane")?.scrollTop || 0;
    const s = S.s;
    const dev = S.device;
    const look = s.look;
    sheet.body.replaceChildren();
    const groups = {};
    const add = (key, ...els) => (groups[key] ||= []).push(...els);

    // Layout (each device remembers its own). Only HausPanel lets you pick; the other two have a fixed layout.
    const camsRow = () => row(t("cams_per_page"), h("div", { class: "hp-seg" }, CAMS_PER_PAGE.map((n) => {
      const b = h("button", { class: (dev.camsPerPage || 6) === n ? "active" : "" }, String(n));
      b.addEventListener("click", () => { S.setDevice("camsPerPage", n); draw(); });
      return b;
    })), t("cams_per_page_hint"));
    const sidebarRow = () => row(t("hide_sidebar"), toggleSwitch(dev.hideSidebar, () => { S.setDevice("hideSidebar", !dev.hideSidebar); draw(); }), t("hide_sidebar_hint"));
    // Effects: automatic (lite on slow screens), full, or lite.
    const liteRow = () => row(t("lite_label"), h("div", { class: "hp-seg" }, [["auto", "lite_auto"], ["off", "lite_full"], ["on", "lite_on"]].map(([v, l]) => {
      const b = h("button", { class: (dev.lite || "auto") === v ? "active" : "" }, t(l));
      b.addEventListener("click", () => { S.setDevice("lite", v); draw(); });
      return b;
    })), (dev.lite || "auto") === "auto" && ctx._slow ? t("lite_hint_slow") : t("lite_hint"));
    // Two-column popups (A200): automatic (only with the status bar on the side, the iPhone Duo), on or off.
    const colsRow = () => row(t("popup_cols"), h("div", { class: "hp-seg" }, [["auto", "lite_auto"], ["on", "on"], ["off", "off"]].map(([v, l]) => {
      const b = h("button", { class: (dev.popupCols || "auto") === v ? "active" : "" }, t(l));
      b.addEventListener("click", () => { S.setDevice("popupCols", v); draw(); });
      return b;
    })), t("popup_cols_hint"));
    // The band beside the side status bar (folding phones): what the Rooms tab puts in it.
    const bandRow = () => (ctx.railSide ? row(t("set_band"), h("div", { class: "hp-seg" }, [["floors", "band_floors"], ["views", "band_views"], ["off", "off"]].map(([v, l]) => {
      const b = h("button", { class: (dev.band || "floors") === v ? "active" : "" }, t(l));
      b.addEventListener("click", () => { S.setDevice("band", v); draw(); });
      return b;
    })), t("set_band_hint")) : null);
    // Screensaver (wall layouts only): after how long, darker at night, and a button to see it.
    const saverRows = () => {
      if (!saverLayout(ctx.layout)) return [];
      const on = Number(dev.saver) || 0;
      const pick = row(t("saver"), h("div", { class: "hp-seg" }, SAVER_MINUTES.map((n) => {
        const b = h("button", { class: on === n ? "active" : "" }, n ? t("saver_min", { n }) : t("off"));
        b.addEventListener("click", () => { S.setDevice("saver", n); draw(); });
        return b;
      })), t("saver_hint"));
      if (!on) return [pick];
      const dim = row(t("saver_dim"), toggleSwitch(dev.saverDim !== false, () => { S.setDevice("saverDim", dev.saverDim === false); draw(); }), t("saver_dim_hint"));
      const tryBtn = h("button", { class: "hp-chip" }, icon("mdi:clock-outline"), t("saver_try"));
      tryBtn.addEventListener("click", () => ctx._saver?.tryNow());
      // Photos from a folder or album of Home Assistant's media sources, picked in a small browser.
      const chosen = dev.saverPhotos;
      const pickBtn = h("button", { class: "hp-chip" }, icon("mdi:image-multiple-outline"), h("span", {}, chosen ? dev.saverPhotosName || t("photos_folder") : t("photos_choose")));
      pickBtn.addEventListener("click", () => openPhotoPicker(ctx, ({ id, title }) => {
        S.setDevice("saverPhotosName", title);
        S.setDevice("saverPhotos", id);
        draw();
      }));
      const photoCtl = h("div", { class: "hp-set-chips" }, pickBtn);
      if (chosen) {
        const off = h("button", { class: "hp-chip", "aria-label": t("remove") }, icon("mdi:close"));
        off.addEventListener("click", () => { S.setDevice("saverPhotos", null); S.setDevice("saverPhotosName", null); draw(); });
        photoCtl.append(off);
      }
      const rows = [pick, row(t("photos"), photoCtl, t("photos_hint"))];
      if (chosen) {
        const every = photoEvery(dev);
        rows.push(row(t("photos_every"), h("div", { class: "hp-seg" }, PHOTO_EVERY.map((n) => {
          const b = h("button", { class: every === n ? "active" : "" }, n < 60 ? t("photos_sec", { n }) : t("saver_min", { n: n / 60 }));
          b.addEventListener("click", () => { S.setDevice("saverPhotoEvery", n); draw(); });
          return b;
        }))));
        const order = dev.saverPhotoOrder === "newest" ? "newest" : "random";
        rows.push(row(t("photos_order"), h("div", { class: "hp-seg" }, PHOTO_ORDERS.map((v) => {
          const b = h("button", { class: order === v ? "active" : "" }, t(`photos_${v}`));
          b.addEventListener("click", () => { S.setDevice("saverPhotoOrder", v); draw(); });
          return b;
        }))));
        rows.push(row(t("photos_pairs"), toggleSwitch(photoPairsOn(dev), () => { S.setDevice("saverPhotoPairs", !photoPairsOn(dev)); draw(); }), t("photos_pairs_hint")));
      }
      // Darker at night (A211): by the sun, two times or a switch, like the night view; a dark clock or plain black.
      const dimRows = [];
      if (dev.saverDim !== false) {
        const when = dev.saverDimWhen || "sun";
        dimRows.push(row(t("nv_when"), h("div", { class: "hp-seg" }, [["sun", t("nv_sun")], ["time", t("nv_time")], ["entity", t("nv_entity")]].map(([v, label]) => {
          const b = h("button", { class: when === v ? "active" : "" }, label);
          b.addEventListener("click", () => { S.setDevice("saverDimWhen", v === "sun" ? null : v); draw(); });
          return b;
        }))));
        if (when === "entity") {
          const ids = Object.keys(ctx.hass.states).filter((id) => NIGHT_ENTITY_DOMAINS.includes(domainOf(id)))
            .sort((a, b) => entityName(ctx.hass, a).localeCompare(entityName(ctx.hass, b)));
          const sel = h("select", { class: "hp-select" }, h("option", { value: "" }, "–"), ...ids.map((id) => h("option", { value: id }, `${entityName(ctx.hass, id)} (${id})`)));
          sel.value = dev.saverDimEntity || "";
          sel.addEventListener("change", () => S.setDevice("saverDimEntity", sel.value || null));
          const r = row(t("nv_entity"), sel);
          r.classList.add("stack");
          dimRows.push(r);
        }
        if (when === "time") {
          const from = h("input", { type: "time", class: "hp-input hp-nv-timein", value: dev.saverDimFrom || "22:00" });
          const to = h("input", { type: "time", class: "hp-input hp-nv-timein", value: dev.saverDimTo || "06:00" });
          from.addEventListener("change", () => from.value && S.setDevice("saverDimFrom", from.value));
          to.addEventListener("change", () => to.value && S.setDevice("saverDimTo", to.value));
          dimRows.push(row(t("nv_from_to"), h("div", { class: "hp-notice-ctl" }, from, h("span", { class: "hp-muted" }, "–"), to)));
        }
        const look = dev.saverDimLook === "black" ? "black" : "clock";
        dimRows.push(row(t("saver_look"), h("div", { class: "hp-seg" }, [["clock", t("saver_look_clock")], ["black", t("saver_look_black")]].map(([v, label]) => {
          const b = h("button", { class: look === v ? "active" : "" }, label);
          b.addEventListener("click", () => { S.setDevice("saverDimLook", v === "clock" ? null : v); draw(); });
          return b;
        }))));
      }
      return [...rows, dim, ...dimRows, row(t("saver_preview"), tryBtn)];
    };
    // Night view (wall layouts only): at night this tablet turns into a security screen.
    const nightRows = () => {
      if (!saverLayout(ctx.layout)) return [];
      const on = !!dev.night;
      const rows = [row(t("nv_title"), toggleSwitch(on, () => { S.setDevice("night", !on); draw(); }), t("nv_hint"))];
      if (!on) return rows;
      const when = dev.nightWhen || "sun";
      rows.push(row(t("nv_when"), h("div", { class: "hp-seg" }, [["sun", t("nv_sun")], ["time", t("nv_time")], ["entity", t("nv_entity")]].map(([v, label]) => {
        const b = h("button", { class: when === v ? "active" : "" }, label);
        b.addEventListener("click", () => { S.setDevice("nightWhen", v); draw(); });
        return b;
      })), when === "sun" ? t("nv_sun_hint") : when === "entity" ? t("nv_entity_hint") : null));
      if (when === "entity") {
        // Switches and helpers that report on and off, by name.
        const ids = Object.keys(ctx.hass.states).filter((id) => NIGHT_ENTITY_DOMAINS.includes(domainOf(id)))
          .sort((a, b) => entityName(ctx.hass, a).localeCompare(entityName(ctx.hass, b)));
        const sel = h("select", { class: "hp-select" }, h("option", { value: "" }, "–"),
          ...ids.map((id) => h("option", { value: id }, `${entityName(ctx.hass, id)} (${id})`)));
        sel.value = dev.nightEntity || "";
        sel.addEventListener("change", () => S.setDevice("nightEntity", sel.value || null));
        const r = row(t("nv_entity"), sel);
        r.classList.add("stack");
        rows.push(r);
      }
      if (when === "time") {
        const from = h("input", { type: "time", class: "hp-input hp-nv-timein", value: dev.nightFrom || "22:00" });
        const to = h("input", { type: "time", class: "hp-input hp-nv-timein", value: dev.nightTo || "06:00" });
        from.addEventListener("change", () => from.value && S.setDevice("nightFrom", from.value));
        to.addEventListener("change", () => to.value && S.setDevice("nightTo", to.value));
        rows.push(row(t("nv_from_to"), h("div", { class: "hp-notice-ctl" }, from, h("span", { class: "hp-muted" }, "–"), to)));
      }
      const saver = dev.nightSaver || "replace";
      rows.push(row(t("nv_saver"), h("div", { class: "hp-seg" }, [["replace", t("nv_saver_replace")], ["both", t("nv_saver_both")]].map(([v, label]) => {
        const b = h("button", { class: saver === v ? "active" : "" }, label);
        b.addEventListener("click", () => { S.setDevice("nightSaver", v); draw(); });
        return b;
      })), t("nv_saver_hint")));
      // Each camera: tap to go through big (live), small and off.
      const cams = cameraList(ctx).items;
      if (cams.length) {
        const chosen = dev.nightCams || {};
        const modes = camModes(cams, chosen);
        const NEXT = { big: "small", small: "off", off: "big" };
        const chips = h("div", { class: "hp-nv-chips" }, cams.map((id) => {
          const m = modes[id];
          const b = h("button", { class: `hp-chip nv-${m}` }, icon(m === "big" ? "mdi:play-circle-outline" : m === "small" ? "mdi:image-outline" : "mdi:eye-off-outline"),
            `${ctx.hass.states[id]?.attributes.friendly_name || id} · ${t(`nv_cam_${m}`)}`);
          b.addEventListener("click", () => { S.setDevice("nightCams", { ...modes, [id]: NEXT[m] }); draw(); });
          return b;
        }));
        rows.push(h("div", { class: "hp-nv-camset" }, h("p", { class: "hp-muted small" }, t("nv_cams_hint")), chips));
      }
      const tryBtn = h("button", { class: "hp-chip" }, icon("mdi:shield-moon-outline"), t("saver_try"));
      tryBtn.addEventListener("click", () => ctx._night?.tryNow());
      rows.push(row(t("saver_preview"), tryBtn));
      return rows;
    };
    // The blocks of Home: their order, and an eye to hide one (A210).
    const homeBlocksSection = () => {
      const label = { greeting: "Begrüßung", chips: t("hb_chips"), scenes: t("scenes"), notices: t("notices"), rooms: t("hb_rooms") };
      const ic = { greeting: "mdi:hand-wave-outline", chips: "mdi:chip", scenes: "mdi:palette-outline", notices: "mdi:bell-outline", rooms: "mdi:view-grid-outline" };
      const hidden = new Set(s.homeBlocks?.hidden || []);
      const order = allHomeBlocks((s.homeBlocks?.order || []).filter((k) => HOME_BLOCKS.includes(k)));
      const save = (o, hid) => { S.update((x) => { x.homeBlocks = { order: o, hidden: [...hid] }; }); ctx.rerender?.(); draw(); };
      const list = h("div", { class: "hp-qlist" }, ...order.map((k, i) => {
        const btn = (icn, label2, onTap, show = true) => {
          if (!show) return h("span", { class: "hp-round small", style: "visibility:hidden" });
          const b = h("button", { class: "hp-round small", "aria-label": label2, title: label2 }, icon(icn));
          b.addEventListener("click", onTap);
          return b;
        };
        const move = (d) => () => { const o = [...order]; [o[i], o[i + d]] = [o[i + d], o[i]]; save(o, hidden); };
        const off = hidden.has(k);
        const eye = btn(off ? "mdi:eye-off-outline" : "mdi:eye-outline", off ? t("show") : t("hide"), () => {
          const hid = new Set(hidden);
          if (off) hid.delete(k); else hid.add(k);
          save(order, hid);
        });
        return h("div", { class: `hp-qrow ${off ? "off" : ""}` }, h("span", { class: "hp-qrow-ic" }, icon(ic[k])),
          h("div", { class: "hp-qrow-text" }, h("b", {}, label[k])),
          btn("mdi:chevron-up", t("move_up"), move(-1), i > 0), btn("mdi:chevron-down", t("move_down"), move(1), i < order.length - 1), eye);
      }));
      const changed = !!(s.homeBlocks?.order?.length || s.homeBlocks?.hidden?.length);
      const reset = changed ? h("button", { class: "hp-btn" }, icon("mdi:restore"), t("hb_reset")) : null;
      reset?.addEventListener("click", () => { S.update((x) => { x.homeBlocks = null; }); ctx.rerender?.(); draw(); });
      return section(t("home_blocks"), h("p", { class: "hp-muted small" }, t("home_blocks_hint")), list, reset);
    };
    // Side panel cameras: the chosen ones first, in their order (up moves one), then the others to switch on.
    const sideCamsPick = (side, setSide) => {
      const chosen = sideCameras(ctx.hass, side);
      const nameOf = (id) => ctx.hass.states[id]?.attributes.friendly_name || id;
      const rest = Object.keys(ctx.hass.states).filter((id) => id.startsWith("camera.") && !chosen.includes(id)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
      const list = h("div", { class: "hp-qlist hp-side-campick" }, ...[...chosen, ...rest].map((id) => {
        const i = chosen.indexOf(id);
        const on = i >= 0;
        const sw = toggleSwitch(on, () => setSide({ cameras: on ? chosen.filter((x) => x !== id) : [...chosen, id] }));
        const up = on && i > 0 ? h("button", { class: "hp-round small", "aria-label": t("move_up"), title: t("move_up") }, icon("mdi:chevron-up")) : null;
        up?.addEventListener("click", () => {
          const next = [...chosen];
          [next[i - 1], next[i]] = [next[i], next[i - 1]];
          setSide({ cameras: next });
        });
        return h("div", { class: `hp-qrow ${on ? "" : "off"}` }, h("span", { class: "hp-qrow-ic" }, on ? h("b", {}, String(i + 1)) : icon("mdi:cctv")),
          h("div", { class: "hp-qrow-text" }, h("b", {}, nameOf(id))), up, sw);
      }));
      return h("div", { class: "hp-side-camset" }, h("p", { class: "hp-muted small" }, chosen.length ? t("side_cams_hint") : t("set_cams_motion_none")),
        rest.length || chosen.length ? fold(list, "sidecams", t("set_cams")) : null);
    };
    // Cameras: which ones the Security page shows (for everyone), and whose movements the security
    // popup lists (only for the signed-in user). Before, both were only in edit mode and the popup.
    const camerasSection = () => {
      const { items, hidden, extra } = cameraList(ctx);
      const all = [...items, ...hidden.filter((id) => !items.includes(id) && ctx.hass.states[id])];
      if (!all.length && !frigateCams(ctx.hass).length) return null;
      const nameOf = (id) => ctx.hass.states[id]?.attributes.friendly_name || id;
      const devs = controlDevices(ctx.hass);
      const list = h("div", { class: "hp-qlist" }, ...all.map((id) => {
        const shown = items.includes(id);
        const sw = toggleSwitch(shown, () => {
          if (shown) ctx.hideItem(CAM_CONTAINER, id);
          else if (extra.has(id)) { S.unhide(CAM_CONTAINER, id); S.add(CAM_CONTAINER, id, []); }
          else S.unhide(CAM_CONTAINER, id);
          draw();
        });
        // Controls from another device, like a Reolink camera whose picture comes through Frigate (#59).
        const ctl = devs.length ? (() => {
          const own = ctx.hass.entities?.[id]?.device_id;
          const ownName = ctx.hass.devices?.[own]?.name_by_user || ctx.hass.devices?.[own]?.name || nameOf(id);
          const sel = h("select", { class: "hp-select hp-cam-ctlpick", "aria-label": t("cam_control") },
            h("option", { value: "" }, t("set_energy_auto", { name: ownName })),
            ...devs.filter((d) => d.id !== own).map((d) => h("option", { value: d.id }, d.name)));
          sel.value = s.camControl?.[id] || "";
          sel.addEventListener("click", (e) => e.stopPropagation());
          sel.addEventListener("change", () => S.update((x) => {
            const m = { ...(x.camControl || {}) };
            if (sel.value) m[id] = sel.value;
            else delete m[id];
            x.camControl = Object.keys(m).length ? m : null;
          }));
          return h("label", { class: "hp-cam-ctlrow" }, h("small", {}, t("cam_control")), sel);
        })() : null;
        // The last movements from the camera's own clips in the media browser, without Frigate (A239, #161).
        const clipRow = shown ? (() => {
          const cur = s.camClips?.[id];
          const setClips = (v) => S.update((x) => {
            const m = { ...(x.camClips || {}) };
            if (v) m[id] = v;
            else delete m[id];
            x.camClips = Object.keys(m).length ? m : null;
          });
          const b = h("button", { class: "hp-chip small" }, icon("mdi:filmstrip"), cur ? cur.title || t("cam_clips") : t("cam_clips_pick"));
          b.addEventListener("click", (e) => { e.stopPropagation(); openPhotoPicker(ctx, (v) => { setClips(v); draw(); }, { clips: true, title: t("cam_clips") }); });
          const x = cur ? h("button", { class: "hp-round ghost small", "aria-label": t("remove") }, icon("mdi:close")) : null;
          x?.addEventListener("click", (e) => { e.stopPropagation(); setClips(null); draw(); });
          return h("div", { class: "hp-cam-clips" }, b, x);
        })() : null;
        return h("div", { class: `hp-qrow ${shown ? "" : "off"}` }, h("span", { class: "hp-qrow-ic" }, icon("mdi:cctv")),
          h("div", { class: "hp-qrow-text" }, h("b", {}, nameOf(id)), shown ? ctl : null, clipRow), sw);
      }));
      const motionSub = h("small", {}, "…");
      motionCamPref(ctx.hass).then((own) => {
        motionSub.textContent = own == null ? t("set_cams_motion_default") : own.length ? own.map(nameOf).join(", ") : t("set_cams_motion_none");
      });
      const pickBtn = h("button", { class: "hp-chip" }, icon("mdi:cctv"), t("set_cams_motion_pick"));
      pickBtn.addEventListener("click", () => openMotionCams(ctx, items, draw));
      const motion = frigateCams(ctx.hass).length
        ? h("div", { class: "hp-set-row" }, h("div", { class: "hp-set-label" },
            h("span", {}, t("set_cams_motion"), " ", h("span", { class: "hp-set-own" }, t("only_you"))), motionSub), pickBtn)
        : null;
      return ruled(section(t("set_cams"), h("p", { class: "hp-muted small" }, t("set_cams_hint")),
        all.length ? h("div", { class: "hp-set-sub" }, t("set_cams_page")) : null, all.length ? fold(list, "cams", t("set_cams_page")) : null, motion), "cameras");
    };
    // The MobilePanel picks its layout under a key of its own (A262), the phone view first and no Security.
    const layKey = mobile ? "mobileLayout" : "layout";
    const chosen = mobile ? dev.mobileLayout || "phone" : dev.layout;
    if (kind === "main" || mobile) {
      const lay = h("div", { class: "hp-layout-pick" });
      const opts = mobile ? ["phone", "grid", "sidebar", "list"].map((id) => LAYOUTS.find((l) => l.id === id)) : LAYOUTS;
      for (const l of opts) {
        const b = h("button", { class: `hp-layout-opt ${chosen === l.id ? "active" : ""}` },
          icon(l.icon), h("b", {}, t(`layout_${l.id}`)), h("small", {}, t(`layout_${l.id}_desc`)));
        b.addEventListener("click", () => {
          S.setDevice(layKey, l.id);
          draw();
        });
        lay.append(b);
      }
      add("device", section(t("layout"), lay, h("p", { class: "hp-muted small" }, t(mobile ? "layout_mobile_hint" : "layout_hint"))));
    }
    if (kind === "main") {
      // Tile size only where tiles are fitted to the screen.
      if (["grid", "sidebar"].includes(chosen)) {
        const sizes = h("div", { class: "hp-seg" }, ["auto", "s", "c", "m", "l"].map((k) => {
          const b = h("button", { class: (dev.tileSize || "auto") === k ? "active" : "" }, t(`size_${k}`));
          b.addEventListener("click", () => { S.setDevice("tileSize", k); draw(); });
          return b;
        }));
        // Height only matters for a fixed size; "fill screen" picks its own.
        const heights = (dev.tileSize || "auto") === "auto" ? null : h("div", { class: "hp-seg" }, ["normal", "low", "lower"].map((k) => {
          const b = h("button", { class: (dev.tileHeight || "normal") === k ? "active" : "" }, t(`height_${k}`));
          b.addEventListener("click", () => { S.setDevice("tileHeight", k); draw(); });
          return b;
        }));
        const cols = h("div", { class: "hp-seg" }, ["auto", "2", "3", "4", "5", "6"].map((k) => {
          const b = h("button", { class: String(dev.tileCols || "auto") === k ? "active" : "" }, k === "auto" ? t("cols_auto") : k);
          b.addEventListener("click", () => { S.setDevice("tileCols", k); draw(); });
          return b;
        }));
        // The room cards of the Rooms tab and the tiles inside one room each get their own count
        // (#77, #107); until one is set, the count for Home holds.
        const colsPick = (key) => h("div", { class: "hp-seg" }, ["auto", "2", "3", "4", "5", "6"].map((k) => {
          const b = h("button", { class: String(dev[key] ?? dev.tileCols ?? "auto") === k ? "active" : "" }, k === "auto" ? t("cols_auto") : k);
          b.addEventListener("click", () => { S.setDevice(key, k); draw(); });
          return b;
        }));
        const colsRooms = colsPick("tileColsRooms");
        // How many rows of room cards fill the Rooms tab (A237, #160): their height follows.
        const roomRows = h("div", { class: "hp-seg" }, [0, 1, 2, 3, 4].map((k) => {
          const b = h("button", { class: Number(dev.roomRows || 0) === k ? "active" : "" }, k ? String(k) : t("cols_auto"));
          b.addEventListener("click", () => { S.setDevice("roomRows", k || null); draw(); });
          return b;
        }));
        const colsRoom = colsPick("tileColsRoom");
        add("device", section(t("tile_size"), sizes, h("p", { class: "hp-muted small" }, t("tile_size_hint")),
          heights ? row(t("tile_height"), heights, t("tile_height_hint")) : null,
          row(t("tile_cols_home"), cols, t("tile_cols_hint")),
          row(t("tile_cols_rooms"), colsRooms),
          row(t("room_rows"), roomRows, t("room_rows_hint")),
          row(t("tile_cols_room"), colsRoom)));
      }
      if (chosen === "sidebar") {
        const side = { ...SIDE_DEFAULTS, ...(s.side || {}) };
        const setSide = (patch) => { S.update((x) => { x.side = { ...side, ...patch }; }); draw(); };
        const rows = [];
        for (const [k, ic, label] of [["weather", "mdi:weather-partly-cloudy", t("weather")], ["agenda", "mdi:calendar-blank-outline", t("upcoming")],
          ["alarm", "mdi:shield-home-outline", "Alarmanlage"], ["status", "mdi:home-outline", t("home_status")], ["scenes", "mdi:palette-outline", t("scenes")], ["onnow", "mdi:lightbulb-on-outline", t("on_now")],
          ["rooms", "mdi:format-list-bulleted", t("side_rooms")], ["camera", "mdi:cctv", t("cameras")]]) {
          rows.push(row(h("span", {}, icon(ic), " ", label), toggleSwitch(!!side[k], () => setSide({ [k]: !side[k] }))));
          // Scenes: two small buttons per row, or one large one with the whole name.
          if (k === "scenes" && side.scenes) {
            rows.push(row(t("side_scenes_size"), h("div", { class: "hp-seg" }, [[false, t("side_scenes_small")], [true, t("side_scenes_big")]].map(([v, label2]) => {
              const b = h("button", { class: !!side.scenesBig === v ? "active" : "" }, label2);
              b.addEventListener("click", () => setSide({ scenesBig: v }));
              return b;
            }))));
          }
          // Calendar: how many events and how far ahead.
          if (k === "agenda" && side.agenda) {
            const seg = (key, opts, label2) => h("div", { class: "hp-seg" }, opts.map((v) => {
              const b = h("button", { class: (side[key] ?? SIDE_DEFAULTS[key]) === v ? "active" : "" }, label2(v));
              b.addEventListener("click", () => setSide({ [key]: v }));
              return b;
            }));
            rows.push(row(t("side_agenda_count"), seg("agendaMax", AGENDA_MAX, (v) => (v === "all" ? t("today_all") : v ? String(v) : t("automatic"))), t("side_agenda_hint")));
            // Reminders due today get the same choice as the events (#184).
            rows.push(row(t("side_todo_count"), seg("todoMax", TODO_MAX, (v) => (v === "all" ? t("today_all") : String(v)))));
            rows.push(row(t("side_agenda_days"), seg("agendaDays", AGENDA_DAYS, (v) => (v === 1 ? t("today") : t("maint_days", { n: v })))));
          }
          if (k === "camera" && side.camera) rows.push(sideCamsPick(side, setSide));
        }
        // Tabs in the sidebar instead of the bar at the bottom (#93), and the tabs where the sidebar steps aside (#86).
        rows.push(row(h("span", {}, icon("mdi:tab"), " ", t("side_tabs")), toggleSwitch(!!side.tabs, () => setSide({ tabs: !side.tabs })), t("side_tabs_hint")));
        const tabsNow = ctx._tabs().items;
        const hideOn = new Set(side.hideOn || []);
        const tabChips = h("div", { class: "hp-modes hp-pk-chips" }, tabsNow.filter((k) => !k.startsWith("lnk:")).map((k) => {
          const b = h("button", { class: `hp-chip ${hideOn.has(k) ? "active" : ""}` }, icon(ctx.tabIcon(k)), ctx.tabLabel(k));
          b.addEventListener("click", () => {
            const next = new Set(hideOn);
            if (next.has(k)) next.delete(k);
            else next.add(k);
            setSide({ hideOn: [...next] });
          });
          return b;
        }));
        // How wide the sidebar is on this screen (A207); automatic as before (300 px, 250 px on small screens).
        rows.push(row(t("side_width"), h("div", { class: "hp-seg" }, SIDE_WIDTHS.map((w) => {
          const b = h("button", { class: (dev.sideWidth || 0) === w ? "active" : "" }, w ? String(w) : t("automatic"));
          b.addEventListener("click", () => { S.setDevice("sideWidth", w || null); draw(); });
          return b;
        })), t("side_width_hint")));
        const hr = row(t("side_hide_on"), tabChips, t("side_hide_on_hint"));
        hr.classList.add("stack");
        rows.push(hr);
        add("device", section(t("side_panel"), h("p", { class: "hp-muted small" }, t("side_panel_hint")), ...rows));
      }
      add("screen", section(t("set_screen"), sidebarRow(), liteRow(), colsRow(), bandRow(), chosen === "security" ? camsRow() : null, ...saverRows()));
      if (saverLayout(ctx.layout)) add("saver", section(t("nv_title"), ...nightRows()));
    } else if (kind === "security") {
      add("screen", section(t("set_screen"), camsRow(), sidebarRow(), liteRow(), colsRow(), bandRow()));
    }

    // Look
    // Card colours as small lit cards, highlight colours as round dots with a check mark.
    const swatches = (map, key) => {
      const cards = key === "cardColor";
      const box = h("div", { class: cards ? "hp-cardpick" : "hp-accentpick" });
      for (const [name, val] of Object.entries(map)) {
        const active = look[key] === name;
        const b = cards
          ? h("button", { class: `hp-cardpick-opt ${active ? "active" : ""}`, title: name, "aria-label": name, style: { background: val } },
            h("span", { class: "hp-cardpick-dot" }), h("span", { class: "hp-cardpick-line" }))
          : h("button", { class: `hp-accentpick-opt ${active ? "active" : ""}`, title: name, "aria-label": name, style: { background: val } },
            active ? icon("mdi:check") : null);
        b.addEventListener("click", () => {
          S.update((x) => { x.look[key] = name; });
          draw();
        });
        box.append(b);
      }
      return box;
    };
    /**
     * A background picture of your own (#105). Home Assistant's own image store takes it (JPEG, PNG or
     * GIF, 10 MB at most) and serves it without a login, which is what a wall tablet needs. Uploading
     * needs a login but no admin rights, so the button is there for everyone (checked against
     * homeassistant/components/image_upload and helpers/http.py at 2025.6.0).
     */
    const ownBackground = () => {
      const url = bgImageUrl(look.bgImage);
      // A picture nobody wants any more is of no use in Home Assistant either. If the delete is
      // refused the setting still goes, so the picture is off the panel in any case.
      const forget = (id) => { try { ctx.hass.callWS({ type: "image/delete", image_id: id }); } catch { /* fine */ } };
      const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/gif", hidden: true });
      file.addEventListener("change", async () => {
        const f = file.files?.[0];
        file.value = "";
        if (!f) return;
        try {
          const body = new FormData();
          body.append("file", f);
          const res = await ctx.hass.fetchWithAuth("/api/image/upload", { method: "POST", body });
          const img = res.ok ? await res.json() : null;
          if (!img?.id) throw new Error("upload");
          const old = look.bgImage;
          S.update((x) => { x.look.bgImage = img.id; });
          if (old && old !== img.id) forget(old);
          ctx.rerender?.();
          draw();
        } catch {
          ctx.toast(t("bg_failed"));
        }
      });
      const pick = h("button", { class: "hp-btn ghost" }, icon("mdi:image-outline"), url ? t("bg_change") : t("bg_pick"));
      pick.addEventListener("click", () => file.click());
      const drop = url ? h("button", { class: "hp-btn ghost" }, icon("mdi:close"), t("bg_remove")) : null;
      drop?.addEventListener("click", () => {
        forget(look.bgImage);
        S.update((x) => { delete x.look.bgImage; });
        ctx.rerender?.();
        draw();
      });
      return h("div", { class: "hp-bg-own-box" },
        h("div", { class: "hp-set-sub" }, t("bg_own")),
        url ? h("div", { class: "hp-bg-own", style: { backgroundImage: `url("${url}")` } }) : null,
        h("p", { class: "hp-muted small" }, t("bg_own_hint")),
        h("div", { class: "hp-row-btns" }, pick, drop), file);
    };
    const bgs = h("div", { class: "hp-bg-row" });
    for (const [name, bg] of Object.entries(BACKGROUNDS)) {
      const b = h("button", { class: `hp-bg-opt ${look.background === name && !look.bgImage ? "active" : ""}`, style: { background: `${bg.glow === "none" ? "" : bg.glow + ","} ${bg.base}` } }, h("span", {}, t(`bg_${name}`)));
      b.addEventListener("click", () => {
        // A gradient and a picture are one and the same choice, so picking a gradient drops the
        // picture as the background (#105). The picture itself stays in Home Assistant until removed.
        S.update((x) => { x.look.background = name; delete x.look.bgImage; });
        ctx.rerender?.();
        draw();
      });
      bgs.append(b);
    }
    const corners = h("div", { class: "hp-seg" }, ["square", "soft", "round"].map((c) => {
      const b = h("button", { class: look.corners === c ? "active" : "" }, t(`corners_${c}`));
      b.addEventListener("click", () => { S.update((x) => { x.look.corners = c; }); draw(); });
      return b;
    }));
    const tog = (path, val) => toggleSwitch(val, () => {
      S.update((x) => {
        const [a, b] = path;
        if (b) x[a][b] = !x[a][b];
        else x[a] = !x[a];
      });
      draw();
    });
    // A lit card that shows the chosen colours right away.
    const preview = h("div", { class: "hp-preview" },
      h("div", { class: "hp-tile on" },
        h("div", { class: "hp-tile-top" }, h("div", { class: "hp-tile-icon" }, icon("mdi:lightbulb")), h("span", { class: "hp-badge", style: { position: "static" } }, "2")),
        h("div", { class: "hp-tile-text" }, h("div", { class: "hp-tile-name" }, t("preview_room")), h("div", { class: "hp-tile-state" }, "75 %")),
        h("div", { class: "hp-slider mini", style: { marginTop: "10px" } }, h("div", { class: "hp-slider-fill", style: { width: "75%" } }))));
    // Mode (A140): this screen only, dark, light or like Home Assistant.
    const theme = THEMES.includes(dev.theme) ? dev.theme : "dark";
    const themeSeg = h("div", { class: "hp-seg" }, THEMES.map((v) => {
      const b = h("button", { class: theme === v ? "active" : "" }, t(`theme_${v}`));
      b.addEventListener("click", () => { S.setDevice("theme", v); ctx._applyLook?.(); draw(); });
      return b;
    }));
    // Cards that are on (A139): a fill in the card colour, or a glow edge in the highlight colour.
    const glow = look.litStyle === "glow";
    const litSeg = h("div", { class: "hp-seg" }, [["fill", t("lit_fill")], ["glow", t("lit_glow")]].map(([v, label]) => {
      const b = h("button", { class: (glow ? "glow" : "fill") === v ? "active" : "" }, label);
      b.addEventListener("click", () => { S.update((x) => { x.look.litStyle = v === "glow" ? "glow" : null; }); draw(); });
      return b;
    }));
    add("look", section(t("look"), row(h("span", {}, t("theme"), " ", h("span", { class: "hp-set-own" }, t("theme_screen"))), themeSeg, t("theme_hint")), preview,
      row(t("lit_style"), litSeg),
      glow ? null : h("div", { class: "hp-set-title" }, t("card_color")), glow ? null : h("small", {}, t("card_color_hint")),
      glow ? null : h("small", { class: "hp-set-sub" }, t("card_light")), glow ? null : swatches(CARD_COLORS, "cardColor"),
      glow ? null : h("small", { class: "hp-set-sub" }, t("card_dark")), glow ? null : swatches(DARK_CARDS, "cardColor"),
      h("div", { class: "hp-set-title" }, t("accent_color")), h("small", {}, t("accent_color_hint")), swatches(ACCENTS, "accent")),
      section(t("background"), h("p", { class: "hp-muted small" }, t("background_hint")), bgs, ownBackground(),
        row(t("follow_lights"), tog(["look", "followLights"], look.followLights !== false), t("follow_lights_hint")),
        row(t("weather_fx"), tog(["look", "weatherFx"], !!look.weatherFx), t("weather_fx_hint"))),
      section(t("style"),
        row(t("corners"), corners),
        row(t("frame"), tog(["look", "frame"], look.frame !== false)),
        row(t("glass"), tog(["look", "glass"], look.glass !== false), t("glass_hint")),
        row(t("ov_classic"), toggleSwitch(!!s.classicPopups, () => { S.update((x) => { x.classicPopups = !x.classicPopups; }); draw(); }), t("ov_classic_hint"))));

    // The people in the header, each with a switch. Nothing picked means everyone, as before.
    const personPick = () => {
      const all = Object.keys(ctx.hass.states).filter((id) => id.startsWith("person.") && !ctx.hass.entities?.[id]?.hidden).sort();
      if (all.length < 2) return null;
      const pick = Array.isArray(s.headerPersons) && s.headerPersons.length ? s.headerPersons : null;
      const list = h("div", { class: "hp-qlist" }, ...all.map((id) => {
        const on = !pick || pick.includes(id);
        return h("div", { class: `hp-qrow ${on ? "" : "off"}` }, h("span", { class: "hp-qrow-ic" }, icon("mdi:account-outline")),
          h("div", { class: "hp-qrow-text" }, h("b", {}, ctx.hass.states[id]?.attributes.friendly_name || id)),
          toggleSwitch(on, () => {
            S.update((x) => {
              const cur = new Set(Array.isArray(x.headerPersons) && x.headerPersons.length ? x.headerPersons : all);
              if (on) cur.delete(id);
              else cur.add(id);
              const next = all.filter((p) => cur.has(p));
              // Everyone on (or nobody left) is the same as no choice.
              x.headerPersons = next.length && next.length < all.length ? next : null;
            });
            ctx.rerender?.();
            draw();
          }));
      }));
      return h("div", { class: "hp-set-sub-block" }, h("p", { class: "hp-muted small" }, t("persons_pick_hint")), fold(list, "persons", t("header_persons")));
    };
    // Travel time home (#126): a Waze or Google travel time sensor per person, picked by hand.
    const travelPick = () => {
      const sensors = travelSensors(ctx.hass);
      if (!sensors.length) return null;
      const people = Object.keys(ctx.hass.states).filter((id) => id.startsWith("person.") && !ctx.hass.entities?.[id]?.hidden).sort();
      if (!people.length) return null;
      const nameOf = (id) => ctx.hass.states[id]?.attributes.friendly_name || id;
      return h("div", { class: "hp-set-sub-block" }, h("p", { class: "hp-muted small" }, t("pe_travel_hint")), ...people.map((p) => {
        const sel = h("select", { class: "hp-select" }, h("option", { value: "" }, t("pe_travel_none")), ...sensors.map((id) => h("option", { value: id }, nameOf(id))));
        sel.value = s.personTravel?.[p] || "";
        sel.addEventListener("change", () => S.update((x) => {
          const m = { ...(x.personTravel || {}) };
          if (sel.value) m[p] = sel.value; else delete m[p];
          x.personTravel = Object.keys(m).length ? m : null;
        }));
        const r = row(`${t("pe_way_home")} · ${nameOf(p)}`, sel);
        r.classList.add("stack");
        return r;
      }));
    };
    // Header and Home
    // The iPhone header has no calendar buttons; the security screen has no Home page.
    const headerSection = section(t("header"),
      row(t("show_clock"), tog(["header", "clock"], s.header.clock !== false), t("show_clock_hint")),
      row(t("show_date"), tog(["header", "date"], s.header.date)),
      row(t("show_weather"), tog(["header", "weather"], s.header.weather)),
      row(t("show_persons"), tog(["header", "persons"], s.header.persons !== false)),
      // Which people (#63): all by default; a choice here leaves Home Assistant alone.
      s.header.persons !== false ? personPick() : null,
      ruled(row(t("pe_map"), tog(["personMap"], !!s.personMap), t("pe_map_hint")), "personMap"),
      travelPick(),
      // Calendar and reminders can be switched off one by one; unset follows the old switch (#170).
      kind === "main" ? row(t("calendar"), tog(["header", "calendar"], agendaShown(s.header, "calendar"))) : null,
      kind === "main" ? row(t("reminders"), tog(["header", "reminders"], agendaShown(s.header, "reminders"))) : null,
      kind !== "security" ? row(t("today_card"), tog(["todayCard"], s.todayCard), t("today_card_hint")) : null,
      // Whether the Home screen shows "On now" at all, and how many entries (#129).
      kind !== "security" ? row(t("on_now"), tog(["onNow"], s.onNow !== false), t("on_now_hint")) : null,
      kind !== "security" && s.onNow !== false ? row(t("on_now_count"), h("div", { class: "hp-seg" }, ONNOW_MAX.map((v) => {
        const cur = ONNOW_MAX.includes(s.onNowMax) ? s.onNowMax : "auto";
        const b = h("button", { class: cur === v ? "active" : "" }, v === "auto" ? t("automatic") : v === "all" ? t("today_all") : String(v));
        b.addEventListener("click", () => { S.update((x) => { x.onNowMax = v === "auto" ? null : v; }); ctx.rerender?.(); draw(); });
        return b;
      }))) : null,
      // How many events and to-dos the card lists (#65).
      kind !== "security" && s.todayCard ? row(t("side_agenda_count"), h("div", { class: "hp-seg" }, TODAY_MAX.map((v) => {
        const cur = TODAY_MAX.includes(Number(s.todayMax)) ? Number(s.todayMax) : 3;
        const b = h("button", { class: cur === v ? "active" : "" }, v ? String(v) : t("today_all"));
        b.addEventListener("click", () => { S.update((x) => { x.todayMax = v === 3 ? null : v; }); ctx.rerender?.(); draw(); });
        return b;
      }))) : null);
    if (kind === "security") add("home", headerSection);
    if (kind !== "security") {
      const cats = { ...CAT_DEFAULTS, ...(s.cats || {}) };
      // Each chip's own options sit right under its switch, indented, while the chip is on (#108).
      const chipOpts = {
        waste: () => [
        // Whether the chip waits for a pickup or stays on Home all the time (#108).
        cats.waste ? ruled(row(t("waste_show"), h("div", { class: "hp-seg" }, [false, true].map((v) => {
          const on = (s.wasteAlways === true) === v;
          const b = h("button", { class: on ? "active" : "" }, t(v ? "waste_show_always" : "waste_show_soon"));
          b.addEventListener("click", () => { S.update((x) => { x.wasteAlways = v || null; }); ctx.rerender?.(); draw(); });
          return b;
        })), t("waste_show_hint")), "wasteAlways") : null,
        // After this time today's pickup counts as done and the chip shows tomorrow's (#99).
        cats.waste ? ruled(row(t("waste_done"), (() => {
          const inp = h("input", { class: "hp-input narrow", type: "time", value: typeof s.wasteDone === "string" ? s.wasteDone : "" });
          const clr = h("button", { class: "hp-round small", "aria-label": t("remove") }, icon("mdi:close"));
          inp.addEventListener("change", () => { S.update((x) => { x.wasteDone = inp.value || null; }); ctx.rerender?.(); });
          clr.addEventListener("click", () => { S.update((x) => { x.wasteDone = null; }); inp.value = ""; ctx.rerender?.(); });
          return h("div", { class: "hp-notice-ctl" }, inp, clr);
        })(), t("waste_done_hint")), "wasteDone") : null,
        // An edge on the chip when a pickup is due, and a slow blink if asked for (#101).
        cats.waste ? ruled(row(t("waste_mark"), h("div", { class: "hp-seg" }, WASTE_MARKS.map((v) => {
          const cur = WASTE_MARKS.includes(s.wasteMark) ? s.wasteMark : "off";
          const b = h("button", { class: cur === v ? "active" : "" }, t("waste_mark_" + v));
          b.addEventListener("click", () => { S.update((x) => { x.wasteMark = v === "off" ? null : v; }); ctx.rerender?.(); draw(); });
          return b;
        })), t("waste_mark_hint")), "wasteMark") : null,
        ],
        appliances: () => [
        // Whether the chip waits for a machine to run or stays on Home all the time (A209).
        cats.appliances ? ruled(row(t("waste_show"), h("div", { class: "hp-seg" }, [false, true].map((v) => {
          const on = (s.appliancesAlways === true) === v;
          const b = h("button", { class: on ? "active" : "" }, t(v ? "waste_show_always" : "app_show_running"));
          b.addEventListener("click", () => { S.update((x) => { x.appliancesAlways = v || null; }); ctx.rerender?.(); draw(); });
          return b;
        })), t("app_show_hint")), "appliancesAlways") : null,
        ],
        parcels: () => [
        // Parcels: "Only mine" is a choice of each person, and only there when a parcel says whom it belongs to.
        cats.parcels && parcelsHaveOwners(ctx.hass) ? h("div", { class: "hp-set-row" }, h("div", { class: "hp-set-label" },
          h("span", {}, icon("mdi:package-variant-closed"), " ", t("parcels_mine"), " ", h("span", { class: "hp-set-own" }, t("only_you"))), h("small", {}, t("parcels_mine_hint"))),
          toggleSwitch(!!ctx.prefs?.parcelsMine, () => { setPref(ctx, "parcelsMine", !ctx.prefs?.parcelsMine); draw(); ctx.rerender?.(); })) : null
        ],
        fuel: () => [
        // Fuel: which fuel the chip shows, and which stations count (all unless picked).
        cats.fuel && fuelStations(ctx.hass).length ? (() => {
          const fp = fuelPrefs(s);
          const setFuel = (fn) => { S.update((x) => { const f = { ...(x.fuel || {}) }; fn(f); x.fuel = f; }); ctx.rerender?.(); draw(); };
          // More than one fuel may be picked (a diesel and a petrol car), at least one always is (#68).
          const kinds = h("div", { class: "hp-seg" }, FUEL_KINDS.map((k) => {
            const on = fp.kinds.includes(k);
            const b = h("button", { class: on ? "active" : "" }, FUEL_LABEL[k]);
            b.addEventListener("click", () => setFuel((f) => {
              const next = on ? fp.kinds.filter((x) => x !== k) : [...fp.kinds, k];
              if (!next.length) return;
              f.kinds = FUEL_KINDS.filter((x) => next.includes(x));
              delete f.kind;
            }));
            return b;
          }));
          const all = fuelStations(ctx.hass);
          const list = h("div", { class: "hp-qlist" }, ...all.map((st) => {
            const on = !fp.stations || fp.stations.includes(st.dev);
            return h("div", { class: `hp-qrow ${on ? "" : "off"}` }, h("span", { class: "hp-qrow-ic" }, icon("mdi:gas-station")),
              h("div", { class: "hp-qrow-text" }, h("b", {}, st.name)),
              toggleSwitch(on, () => setFuel((f) => {
                const cur = new Set(fp.stations || all.map((x) => x.dev));
                if (on) cur.delete(st.dev);
                else cur.add(st.dev);
                const next = all.map((x) => x.dev).filter((d) => cur.has(d));
                f.stations = next.length && next.length < all.length ? next : null;
              })));
          }));
          return h("div", {}, row(t("fuel_kind"), kinds), h("div", { class: "hp-set-sub" }, t("fuel_stations")), fold(list, "fuel", t("fuel_stations")));
        })() : null
        ],
        energy: () => [
        // What the energy chip shows: the grid, or the whole house (grid, solar and battery together).
        cats.energy ? row(t("energy_chip_shows"), h("div", { class: "hp-seg" }, [["grid", t("grid")], ["house", t("ef_house")]].map(([v, label]) => {
          const b = h("button", { class: (s.energyChip === "house" ? "house" : "grid") === v ? "active" : "" }, label);
          b.addEventListener("click", () => { S.update((x) => { x.energyChip = v; }); draw(); });
          return b;
        })), t("energy_chip_hint")) : null
        ],
      };
      const chipsSection = section(t("cat_chips"), h("p", { class: "hp-muted small" }, t("cat_chips_hint")),
        ...[["light", "mdi:lightbulb-outline", t("cat_light")], ["climate", "mdi:thermometer", t("climate")], ["shades", "mdi:blinds-horizontal", t("shades")], ["security", "mdi:shield-outline", t("security")],
          ["energy", "mdi:lightning-bolt-outline", t("energy")], ["today", "mdi:calendar-blank-outline", t("cat_today")], ["waste", "mdi:delete-variant", t("waste")], ["parcels", "mdi:package-variant-closed", t("parcels")], ...(houseAppliances(ctx.hass).length ? [["appliances", "mdi:washing-machine", t("appliances")]] : []), ["maint", "mdi:wrench-outline", t("maintenance")], ["leave", "mdi:home-export-outline", t("leave_chip")],
          ...(fuelStations(ctx.hass).length ? [["fuel", "mdi:gas-station", t("fuel")]] : []) ].map(([k, ic, label]) => {
            // Whether a chip is there at all is decided on the screen, with the − and + in edit
            // mode; what is left here is what a chip can be asked beyond that. The name stays as a
            // heading - "Show the chip" says nothing without it.
            const o = cats[k] && chipOpts[k] ? chipOpts[k]().filter(Boolean) : [];
            return o.length ? ruled(h("div", { class: "hp-chip-opts" },
              h("div", { class: "hp-set-row hp-chip-opts-head" }, h("div", { class: "hp-set-label" }, h("span", {}, icon(ic), " ", label))), ...o), k) : null;
          }),
        // Modes: the chip only shows once switches or helpers are picked, so the picker sits right here.
        (() => {
          const picked = allModeIds(s);
          const pick = h("button", { class: "hp-btn ghost" }, icon("mdi:playlist-edit"), t("modes_pick"));
          pick.addEventListener("click", () => openModesEdit(ctx, draw));
          return row(h("span", {}, icon("mdi:toggle-switch-variant"), " ", t("modes")),
            h("div", { class: "hp-notice-ctl" }, pick, toggleSwitch(cats.modes, () => {
              S.update((x) => { x.cats = { ...(x.cats || {}), modes: !cats.modes }; });
              draw();
            })), picked.length ? t("n_devices", { n: picked.length }) : t("modes_empty"));
        })());
      // Christmas: one switch for the whole house; when on, which devices belong to it and a look at the popup.
      const xmOn = xmasEnabled(s);
      const xmBtns = (list) => h("div", { class: "hp-seg hp-xm-setbtns" }, ...list.map(([k, fn]) => {
        const b = h("button", {}, t(k));
        b.addEventListener("click", fn);
        return b;
      }));
      // When Christmas time is: from the first Advent or a date, until 7 January or a date. Stored as "MM-DD".
      const xmasTimeRows = () => {
        const p = xmasPrefs(s);
        const now = new Date();
        const y = now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear();
        const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const setP = (fn) => { S.update((x) => { const q = xmasPrefs(x); fn(q); x.xmas = q; }); draw(); ctx.rerender?.(); };
        const toMd = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.slice(5) : null);
        const byDate = !!p.from;
        const fromIn = h("input", { type: "date", class: "hp-input", value: iso(seasonStart(y, p)) });
        fromIn.addEventListener("change", () => { const v = toMd(fromIn.value); if (v) setP((q) => { q.from = v; }); });
        const startSeg = h("div", { class: "hp-seg" }, ...[[false, "xm_from_advent"], [true, "xm_from_date"]].map(([v, k]) => {
          const b = h("button", { class: byDate === v ? "active" : "" }, t(k));
          b.addEventListener("click", () => setP((q) => { if (v) q.from = toMd(iso(seasonStart(y, q))) || "12-01"; else delete q.from; }));
          return b;
        }));
        const toIn = h("input", { type: "date", class: "hp-input", value: iso(seasonEnd(y, p)) });
        toIn.addEventListener("change", () => { const v = toMd(toIn.value); if (v) setP((q) => { q.to = v; }); });
        return [row(t("xm_from"), h("div", { class: "hp-xm-time" }, startSeg, byDate ? fromIn : null)),
          row(t("xm_to"), h("div", { class: "hp-xm-time" }, toIn), t("xm_time_hint"))];
      };
      const xmasSection = section(t("xm_title"), h("p", { class: "hp-muted small" }, t("xm_setting_intro")),
        row(t("xm_switch"), toggleSwitch(xmOn, () => { S.update((x) => { x.xmas = { ...xmasPrefs(x), on: !xmOn }; }); draw(); ctx.rerender?.(); })),
        xmOn ? row(t("xm_devices"), xmBtns([["xm_edit", () => openXmasEdit(ctx)], ["xm_open", () => openChristmas(ctx)]]), t("xm_setting_hint", { n: xmasDevices(ctx.hass, xmasPrefs(s)).length })) : null,
        ...(xmOn ? xmasTimeRows() : []),
        // Christmas lights out of "On now": they glow every evening and would push the rest down.
        xmOn ? row(t("xm_hide_on_now"), toggleSwitch(!!xmasPrefs(s).hideOnNow, () => {
          S.update((x) => { const q = xmasPrefs(x); if (q.hideOnNow) delete q.hideOnNow; else q.hideOnNow = true; x.xmas = q; });
          draw(); ctx.rerender?.();
        }), t("xm_hide_on_now_hint")) : null,
        row(t("xm_intro_again"), xmBtns([["wel_again", () => openXmasIntro(ctx)]])));
      const style = s.homeStyle === "favorites" ? "favorites" : "rooms";
      const pick = (v, ic, label, hint) => {
        const b = h("button", { class: `hp-home-style ${style === v ? "active" : ""}` }, icon(ic), h("b", {}, label), h("small", {}, hint));
        b.addEventListener("click", () => { S.update((x) => { x.homeStyle = v; }); draw(); });
        return b;
      };
      add("home", section(t("home_style"),
        h("div", { class: "hp-home-styles" },
          pick("rooms", "mdi:view-grid-outline", t("home_style_rooms"), t("home_style_rooms_hint")),
          pick("favorites", "mdi:star-outline", t("home_style_fav"), t("home_style_fav_hint")))), homeBlocksSection(), chipsSection, xmasSection,
        noticesSection(ctx, S, draw, noticeState, { section, row }));
      add("rooms", section(t("rooms"),
        // Hue rooms and zones as lights of their own; only where Hue has some.
        Object.values(ctx.hass.states).some((st) => st.attributes?.is_hue_group === true)
          ? row(t("hue_groups"), toggleSwitch(!!s.hueGroups, () => { S.update((x) => { x.hueGroups = !x.hueGroups; }); draw(); }), t("hue_groups_hint")) : null,
        // What a tap on a room opens, as two clear choices (holding opens the other one).
        row(t("rp_tap"), h("div", { class: "hp-seg" }, [[true, "rp_tap_glance"], [false, "rp_tap_page"]].map(([v, l]) => {
          const b = h("button", { class: (s.roomPopup !== false) === v ? "active" : "" }, t(l));
          b.addEventListener("click", () => { S.update((x) => { x.roomPopup = v; }); draw(); });
          return b;
        })), t("rp_tap_hint")),
        // Motion in the room popup: a choice of each person, not of the panel.
        h("div", { class: "hp-set-row" }, h("div", { class: "hp-set-label" },
          h("span", {}, t("rp_motion_setting"), " ", h("span", { class: "hp-set-own" }, t("only_you"))), h("small", {}, t("rp_motion_setting_hint"))),
          toggleSwitch(!!ctx.prefs?.roomMotion, () => { setPref(ctx, "roomMotion", !ctx.prefs?.roomMotion); draw(); })),
        row(t("scene_confirm_setting"), toggleSwitch(s.sceneConfirm !== false, () => {
          S.update((x) => { x.sceneConfirm = x.sceneConfirm === false; });
          draw();
        }), t("scene_confirm_hint")),
        row(t("group_shades"), toggleSwitch(!!s.groupShades, () => {
          S.update((x) => { x.groupShades = !x.groupShades; });
          draw();
        }), t("group_shades_hint")),
        row(t("room_names"), h("div", { class: "hp-seg" }, [["cut", "room_names_cut"], ["shrink", "room_names_shrink"], ["wrap", "room_names_wrap"]].map(([v, l]) => {
          const b = h("button", { class: (s.roomNames || "cut") === v ? "active" : "" }, t(l));
          b.addEventListener("click", () => { S.update((x) => { x.roomNames = v; }); draw(); });
          return b;
        })), t("room_names_hint")),
        row(t("room_pics"), toggleSwitch(!!s.roomPics, () => {
          S.update((x) => { x.roomPics = !x.roomPics; });
          draw();
        }), t("room_pics_hint")),
        row(t("temp_decimal"), toggleSwitch(!!s.tempDecimal, () => {
          S.update((x) => { x.tempDecimal = !x.tempDecimal; });
          draw();
        }), t("temp_decimal_hint"))));
      // Security: the popup behind the Security chip, its doors and when they may be open, the good night check.
      const ed = securityEditor(ctx);
      add("security",
        // Folded like the other long lists, with a summary on top (A219, #154); the order stays, it is set here.
        section(t("ov_watched_label"), h("p", { class: "hp-muted small" }, t("set_sec_items_hint")),
          fold(ed.items, "secitems", t("ov_watched_label"), { reorder: false, isOn: (r) => r.classList.contains("hp-qrow") && !r.classList.contains("off"),
            summary: (n) => t("sec_watched_n_of_m", { n, m: ed.items.querySelectorAll(".hp-qrow").length }) })),
        section(t("set_sec_popup"), h("p", { class: "hp-muted small" }, t("set_sec_popup_hint")), ed.parts),
        // The summary on top of the Security page (A240, #163).
        section(t("sec_summary"), (() => {
          const sel = h("select", { class: "hp-select" }, ...["always", "open", "off"].map((v) => h("option", { value: v }, t(`sec_summary_${v}`))));
          sel.value = ["open", "off"].includes(s.secSummary) ? s.secSummary : "always";
          sel.addEventListener("change", () => S.update((x) => { x.secSummary = sel.value === "always" ? null : sel.value; }));
          return row(t("sec_summary_show"), sel, t("sec_summary_hint"));
        })()),
        camerasSection(),
        section(t("gn_title"), row(t("gn_setting"), toggleSwitch(s.nightCheck === true, () => {
          S.update((x) => { x.nightCheck = x.nightCheck !== true; });
          draw();
        }), t("gn_setting_hint"))));
      // Speakers and TVs: one switch each; off hides the player everywhere in HausPanel (Settings → Hiding).
      {
        const hiddenIds = new Set(s.hide?.entities || []);
        const ids = [...new Set([...ctx.model.media, ...[...hiddenIds].filter((id) => id.startsWith("media_player.") && ctx.hass.states[id])])]
          .sort((a, b) => (ctx.hass.states[a]?.attributes.friendly_name || a).localeCompare(ctx.hass.states[b]?.attributes.friendly_name || b));
        if (ids.length) {
          const where = (id) => ctx.model.areaById.get(ctx.model.areaOf[id])?.name || "";
          const list = h("div", { class: "hp-qlist" }, ...ids.map((id) => {
            const shown = !hiddenIds.has(id);
            const sw = toggleSwitch(shown, () => {
              S.update((x) => {
                const ents = new Set(x.hide?.entities || []);
                if (shown) ents.add(id); else ents.delete(id);
                x.hide = { ...(x.hide || {}), entities: [...ents] };
              });
              draw();
            });
            const st = ctx.hass.states[id];
            return h("div", { class: `hp-qrow ${shown ? "" : "off"}` }, h("span", { class: "hp-qrow-ic" }, icon(st?.attributes.device_class === "tv" ? "mdi:television" : "mdi:speaker")),
              h("div", { class: "hp-qrow-text" }, h("b", {}, st?.attributes.friendly_name || id), h("small", {}, [where(id), ctx.hass.entities?.[id]?.platform === "music_assistant" ? "Music Assistant" : ""].filter(Boolean).join(" · "))), sw);
          }));
          add("rooms", section(t("players"), h("p", { class: "hp-muted small" }, t("set_players_hint")), fold(list, "players", t("players"))));
        }
      }
      // Pools (A217): pick sensors, pump, heater and light by hand; the automatic choice stays as the default.
      const poolDevs = poolDevices(ctx.hass);
      if (poolDevs.length) {
        const nameOf = (id) => entityName(ctx.hass, id);
        const rows = [];
        for (const dev of poolDevs) {
          const auto = poolSlots(ctx.hass, dev, null);
          const own = s.poolPick?.[dev] || {};
          const dn = ctx.hass.devices?.[dev]?.name_by_user || ctx.hass.devices?.[dev]?.name || t("pool_title");
          rows.push(h("div", { class: "hp-group-label" }, dn));
          for (const [k, doms, label] of POOL_PICKS) {
            const autoText = auto[k] ? t("set_energy_auto", { name: nameOf(auto[k]) }) : "–";
            const sel = h("button", { class: "hp-chip hp-pool-pick" }, icon(own[k] ? "mdi:pencil-outline" : "mdi:auto-fix"),
              h("span", {}, own[k] ? `${nameOf(own[k])}` : autoText));
            const save = (id) => S.update((x) => {
              const all = { ...(x.poolPick || {}) };
              const mine = { ...(all[dev] || {}) };
              if (id) mine[k] = id;
              else delete mine[k];
              if (Object.keys(mine).length) all[dev] = mine;
              else delete all[dev];
              x.poolPick = Object.keys(all).length ? all : null;
            });
            let mineNow = own[k] || null;
            sel.addEventListener("click", () => entityPickDialog(ctx, { title: t(label), items: poolCandidates(ctx.hass, dev, k), ic: "mdi:pool",
              heads: { device: dn, pool: t("pool_title"), other: t("other") }, current: mineNow, autoText, onPick: (id) => {
              save(id);
              mineNow = id;
              sel.replaceChildren(icon(id ? "mdi:pencil-outline" : "mdi:auto-fix"), h("span", {}, id ? nameOf(id) : autoText));
              r.dataset.picked = id ? "1" : "";
            } }));
            const r = row(t(label), sel);
            r.classList.add("stack");
            r.dataset.picked = own[k] ? "1" : "";
            rows.push(r);
          }
        }
        const total = POOL_PICKS.length * poolDevs.length;
        add("rooms", section(t("pool_title"), h("p", { class: "hp-muted small" }, t("pool_pick_hint")),
          fold(h("div", {}, ...rows), "poolpick", t("pool_title"), { reorder: false, isOn: (r) => r.dataset.picked === "1", summary: (n) => t("picked_n_of_m", { n, m: total }) })));
      }
      // Cars (A231, #148): a fuel sensor and a picture of its own, picked by hand.
      const cars = carDevices(ctx.hass);
      if (cars.length) {
        const nameOf = (id) => entityName(ctx.hass, id);
        const setCar = (dev, k, v) => S.update((x) => {
          const all = { ...(x.carPick || {}) };
          const mine = { ...(all[dev] || {}) };
          if (v) mine[k] = v;
          else delete mine[k];
          if (Object.keys(mine).length) all[dev] = mine;
          else delete all[dev];
          x.carPick = Object.keys(all).length ? all : null;
        });
        const rows = [];
        for (const dev of cars) {
          const own = s.carPick?.[dev] || {};
          const dn = carName(ctx.hass, dev) || t("car_title");
          rows.push(h("div", { class: "hp-group-label" }, dn));
          const auto = carSlots(ctx.hass, dev).fuel;
          const autoText = auto ? t("set_energy_auto", { name: nameOf(auto) }) : "–";
          let mineNow = own.fuel || null;
          const fuelB = h("button", { class: "hp-chip hp-pool-pick" }, icon(mineNow ? "mdi:pencil-outline" : "mdi:auto-fix"), h("span", {}, mineNow ? nameOf(mineNow) : autoText));
          const fr = row(t("car_fuel_sensor"), fuelB);
          fr.classList.add("stack");
          fr.dataset.picked = mineNow ? "1" : "";
          fuelB.addEventListener("click", () => entityPickDialog(ctx, { title: t("car_fuel_sensor"), items: carFuelCandidates(ctx.hass, dev), ic: "mdi:gas-station",
            heads: { device: dn, fuel: t("car_fuel"), other: t("other") }, current: mineNow, autoText, onPick: (id) => {
              setCar(dev, "fuel", id);
              mineNow = id;
              fuelB.replaceChildren(icon(id ? "mdi:pencil-outline" : "mdi:auto-fix"), h("span", {}, id ? nameOf(id) : autoText));
              fr.dataset.picked = id ? "1" : "";
            } }));
          const img = h("input", { class: "hp-input", type: "url", placeholder: "/local/car.png", value: own.image || "" });
          const ir = row(t("car_picture"), img, t("car_picture_hint"));
          ir.classList.add("stack");
          ir.dataset.picked = own.image ? "1" : "";
          img.addEventListener("change", () => {
            const v = img.value.trim();
            if (v && !carImageUrl(v)) { ctx.toast(t("car_picture_bad")); img.value = s.carPick?.[dev]?.image || ""; return; }
            setCar(dev, "image", v || null);
            ir.dataset.picked = v ? "1" : "";
          });
          rows.push(fr, ir);
        }
        add("rooms", section(t("car_title"), h("p", { class: "hp-muted small" }, t("car_pick_hint")),
          fold(h("div", {}, ...rows), "carpick", t("car_title"), { reorder: false, isOn: (r) => r.dataset.picked === "1", summary: (n) => t("picked_n_of_m", { n, m: cars.length * 2 }) })));
      }
      // Energy: which sensor shows the power right now. Totals and costs stay with Home Assistant's energy settings.
      const raw = ctx.energyPrefsRaw;
      if (raw?.energy_sources?.length || raw?.device_consumption?.length) {
        const pick = s.energyPick || {};
        const nameOf = (id) => ctx.hass.states[id]?.attributes.friendly_name || id;
        const sensors = powerSensors(ctx.hass);
        const setPick = (fn) => { S.update((x) => { const p = JSON.parse(JSON.stringify(x.energyPick || {})); fn(p); x.energyPick = p; }); draw(); };
        const picker = (cur, auto, onPick, canHide = false, list = sensors) => {
          const sel = h("select", { class: "hp-select" },
            h("option", { value: "" }, auto ? t("set_energy_auto", { name: nameOf(auto) }) : t("set_energy_nothing")),
            ...(canHide ? [h("option", { value: "none" }, t("set_energy_hide"))] : []),
            ...list.map((id) => h("option", { value: id }, nameOf(id))));
          sel.value = cur || "";
          sel.addEventListener("change", () => onPick(sel.value || null));
          return sel;
        };
        const src = raw.energy_sources || [];
        const grid = src.find((x) => x.type === "grid");
        const suns = src.filter((x) => x.type === "solar" && x.stat_energy_from);
        // Sensor names are long: the label above, the picker in full width below it.
        const stack = (el) => { el.classList.add("stack"); return el; };
        const rows = [];
        if (grid) rows.push(stack(row(t("set_energy_grid"), picker(pick.grid, gridRate(grid), (v) => setPick((p) => { p.grid = v; })))));
        // Several grid meters, like the three phases of a Shelly 3EM (#135): show them as one on the energy page.
        if (gridMeters(raw).length > 1) {
          const merge = !!s.gridMerge;
          rows.push(row(t("grid_merge"), toggleSwitch(merge, () => { S.update((x) => { x.gridMerge = !merge; }); draw(); }), t("grid_merge_hint")));
        }
        // One picker per solar source, so a house with two inverters can name both.
        suns.forEach((sun, i) => {
          const label = suns.length > 1
            ? `${t("set_energy_solar")} · ${solarName(ctx.hass, { energy: sun.stat_energy_from, rate: sun.stat_rate, name: sun.name }, true)}`
            : t("set_energy_solar");
          const cur = pick.solarBy?.[sun.stat_energy_from] || (i === 0 ? pick.solar : null);
          rows.push(stack(row(label, picker(cur, sun.stat_rate, (v) => setPick((p) => {
            p.solarBy ||= {};
            if (v) p.solarBy[sun.stat_energy_from] = v; else delete p.solarBy[sun.stat_energy_from];
            if (i === 0) delete p.solar;
          })))));
        });
        // The battery: its power sensor (Home Assistant does not always have one) and how full it is.
        const batts = src.filter((x) => x.type === "battery");
        const socs = socSensors(ctx.hass);
        batts.forEach((b, i) => {
          const key = batteryKey(b, i);
          const shape = { from: b.stat_energy_from || null, to: b.stat_energy_to || null, rate: b.stat_rate || null, soc: b.stat_soc || null, name: b.name || null };
          const tag = batts.length > 1 ? ` · ${batteryName(ctx.hass, shape, true)}` : "";
          const set = (fn) => setPick((p) => {
            p.batteryBy ||= {};
            const cur = { ...(p.batteryBy[key] || {}) };
            fn(cur);
            if (cur.power || cur.soc) p.batteryBy[key] = cur; else delete p.batteryBy[key];
          });
          rows.push(stack(row(`${t("set_energy_battery")}${tag}`,
            picker(pick.batteryBy?.[key]?.power, b.stat_rate, (v) => set((c) => { if (v) c.power = v; else delete c.power; })))));
          rows.push(stack(row(`${t("battery_soc")}${tag}`,
            picker(pick.batteryBy?.[key]?.soc, (b.stat_soc && ctx.hass.states[b.stat_soc] ? b.stat_soc : null) || deviceSoc(ctx.hass, shape),
              (v) => set((c) => { if (v) c.soc = v; else delete c.soc; }), false, socs))));
        });
        const devs = (raw.device_consumption || []).filter((d) => d.stat_consumption);
        const devRows = devs.map((d) => stack(row(d.name || deviceName(ctx.hass, d.stat_consumption),
          picker(pick.devices?.[d.stat_consumption], d.stat_rate || meterSensors(ctx.hass, d.stat_consumption).power,
            (v) => setPick((p) => { p.devices ||= {}; if (v) p.devices[d.stat_consumption] = v; else delete p.devices[d.stat_consumption]; }), true))));
        const open = h("button", { class: "hp-chip" }, icon("mdi:open-in-new"), t("set_energy_open"));
        open.addEventListener("click", () => { history.pushState(null, "", "/config/energy"); window.dispatchEvent(new CustomEvent("location-changed")); });
        add("rooms", ruled(section(t("energy"), h("p", { class: "hp-muted small" }, t("set_energy_hint")),
          ...rows,
          devRows.length ? h("div", { class: "hp-set-sub" }, t("set_energy_devices")) : null, ...foldRows(devRows, "energy"),
          h("div", { class: "hp-set-row-end" }, open)), "energy"));
      }
    }

    // Doorbell: camera full screen with an open button when it rings.
    const bells = doorbells(ctx.hass);
    if (bells.length) {
      const bell = bells[0];
      const nameOf = (id) => ctx.hass.states[id]?.attributes.friendly_name || id;
      const setBell = (k, v) => S.update((x) => { x.doorbell = { ...(x.doorbell || {}), [k]: v }; });
      const on = bellEnabled(ctx);
      const cam = h("select", { class: "hp-select" }, bellCameras(ctx.hass).map((id) => h("option", { value: id }, nameOf(id))));
      cam.value = bellCamera(ctx, bell) || "";
      cam.addEventListener("change", () => setBell("camera", cam.value));
      const op = h("select", { class: "hp-select" }, h("option", { value: "" }, t("doorbell_none")), openers(ctx.hass, bell).map((id) => h("option", { value: id }, nameOf(id))));
      op.value = bellOpener(ctx, bell) || "";
      op.addEventListener("change", () => setBell("opener", op.value));
      const test = h("button", { class: "hp-chip" }, icon("mdi:bell-ring-outline"), t("doorbell_test"));
      test.addEventListener("click", () => ringNow(ctx, bell));
      add("security", section(t("doorbell"), h("p", { class: "hp-muted small" }, t("doorbell_hint")),
        row(t("doorbell_show"), toggleSwitch(on, () => { setBell("enabled", !on); draw(); })),
        on ? row(t("doorbell_camera"), cam) : null,
        on ? row(t("doorbell_opener"), op) : null,
        on ? h("div", { class: "hp-set-row-end" }, test) : null));
    }

    // Baby monitor: which camera, which room (for temperature and the tile).
    {
      const nameOf = (id) => ctx.hass.states[id]?.attributes.friendly_name || id;
      const setBaby = (k, v) => S.update((x) => { x.baby = { ...(x.baby || {}), [k]: v }; });
      const cams = Object.keys(ctx.hass.states).filter((id) => id.startsWith("camera.") && !/letzte|letztes|_person$|_car$|snapshot|browser_mod/i.test(id))
        .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
      const cur = babyCamera(ctx);
      const cam = h("select", { class: "hp-select" }, h("option", { value: "" }, t("baby_off")), cams.map((id) => h("option", { value: id }, nameOf(id))));
      cam.value = cur || "";
      cam.addEventListener("change", () => { setBaby("camera", cam.value); draw(); });
      const room = h("select", { class: "hp-select" }, ctx.model.areas.map((a) => h("option", { value: a.id }, a.name)));
      if (cur) room.value = babyAreaOf(ctx, cur) || "";
      room.addEventListener("change", () => setBaby("area", room.value));
      const test = h("button", { class: "hp-chip" }, icon("mdi:baby-face-outline"), t("baby_open"));
      test.addEventListener("click", () => { const c = babyCamera(ctx); if (c) openBaby(ctx, c); });
      add("security", ruled(section(t("baby_title"), h("p", { class: "hp-muted small" }, t("baby_set_hint")),
        row(t("doorbell_camera"), cam),
        cur ? row(t("room"), room) : null,
        cur ? h("div", { class: "hp-set-row-end" }, test) : null), "baby"));
    }

    // Calendars, lists, weather
    // Each shown calendar gets its colour: automatic (by its place) or one of the calendar colours.
    const calColorPick = (id) => {
      const own = s.calColors?.[id] || "";
      const set = (v) => {
        S.update((x) => {
          const m = { ...(x.calColors || {}) };
          if (v) m[id] = v;
          else delete m[id];
          x.calColors = Object.keys(m).length ? m : null;
        });
        ctx.rerender?.();
        draw();
      };
      const box = h("div", { class: "hp-calcolor", role: "group", "aria-label": t("cal_color") });
      // Automatic takes the colour set in Home Assistant, when there is one; it shows as a dot.
      const fromHa = haCalColor(ctx.agenda?.haColors?.[id]);
      const auto = h("button", { class: `hp-calcolor-opt auto ${own ? "" : "active"}`, title: t("automatic"), "aria-label": t("automatic") },
        fromHa ? h("i", { class: "hp-calcolor-ha", style: { background: fromHa } }) : null, t("cal_color_auto"));
      auto.addEventListener("click", () => set(""));
      box.append(auto);
      for (const c of CAL_COLORS) {
        const b = h("button", { class: `hp-calcolor-opt ${own === c ? "active" : ""}`, title: c, "aria-label": c, style: { background: c } }, own === c ? icon("mdi:check") : null);
        b.addEventListener("click", () => set(c));
        box.append(b);
      }
      return box;
    };
    const pickList = (ids, key) => {
      const sel = s[key] ?? ids;
      const box = h("div", {});
      for (const id of ids) {
        const on = sel.includes(id);
        // A calendar's row and its colours are one entry, so the fold counts and sorts them together (#109).
        const item = h("div", { class: on ? "" : "off" });
        box.append(item);
        item.append(row(ctx.hass.states[id]?.attributes.friendly_name || id, toggleSwitch(on, () => {
          S.update((x) => {
            const cur = new Set(x[key] ?? ids);
            if (cur.has(id)) cur.delete(id);
            else cur.add(id);
            x[key] = [...cur];
          });
          ctx.agenda.refresh();
          draw();
        })));
        if (key === "calendars" && on) item.append(calColorPick(id));
      }
      if (!ids.length) box.append(h("div", { class: "hp-muted small" }, t("none_found")));
      return fold(box, key, t(key === "calendars" ? "calendars" : "reminder_lists"));
    };
    const wsel = h("select", { class: "hp-select" },
      h("option", { value: "" }, ctx.model.weather.length ? t("automatic") : t("open_meteo")),
      ctx.model.weather.map((w) => h("option", { value: w }, ctx.hass.states[w]?.attributes.friendly_name || w)));
    wsel.value = s.weather || "";
    wsel.addEventListener("change", () => {
      S.update((x) => { x.weather = wsel.value || null; });
      ctx.weather.start();
    });
    if (kind !== "security") {
      add("agenda",
        section(t("calendars"), pickList(ctx.model.calendars, "calendars")),
        section(t("reminder_lists"), pickList(ctx.model.todos, "todos")));
    }
    // The temperature on top can come from an own sensor outside; icon and forecast stay with the weather.
    const temps = tempSensors(ctx.hass);
    if (s.weatherTemp && !temps.includes(s.weatherTemp)) temps.unshift(s.weatherTemp);
    const tsel = h("select", { class: "hp-select" }, h("option", { value: "" }, t("weather_temp_auto")),
      temps.map((id) => h("option", { value: id }, ctx.hass.states[id]?.attributes.friendly_name || id)));
    tsel.value = s.weatherTemp || "";
    tsel.addEventListener("change", () => { S.update((x) => { x.weatherTemp = tsel.value || null; }); ctx.rerender?.(); });
    const trow = row(t("weather_temp"), tsel, t("weather_temp_hint"));
    trow.classList.add("stack"); // the hint is long: the choice goes below it, full width
    add("agenda", section(t("weather"), row(t("weather_source"), wsel), trow));

    // Navigation and own pages
    const pages = h("div", {});
    for (const p of s.pages) {
      pages.append(h("div", { class: "hp-set-row" },
        h("div", { class: "hp-set-label" }, h("span", {}, icon(p.icon), " ", p.title)),
        h("div", { class: "hp-row-btns" },
          h("button", { class: "hp-round ghost", "aria-label": t("page_icon"), onclick: () => pickPageIcon(p) }, icon(p.icon)),
          h("button", { class: "hp-round ghost", "aria-label": t("rename"), onclick: async () => {
            const v = await ctx.prompt(t("page_name"), p.title);
            if (v) { S.renamePage(p.id, v); draw(); }
          } }, icon("mdi:pencil")),
          h("button", { class: "hp-round ghost danger", "aria-label": t("remove"), onclick: () => ctx.confirm({
            title: p.title, text: t("remove_page_q"), ok: t("remove"), danger: true,
            onOk: () => { S.removePage(p.id); draw(); },
          }) }, icon("mdi:delete-outline")))));
    }
    pages.append(h("button", { class: "hp-chip", onclick: async () => {
      const v = await ctx.prompt(t("page_name"), "");
      if (v) {
        S.addPage(v, nextPageIcon(s.pages));
        draw();
      }
    } }, icon("mdi:plus"), t("new_page")));
    if (kind !== "security") {
      add("home", headerSection);
    }
    add("navigation", section(t("pages"), h("p", { class: "hp-muted small" }, t("pages_hint")), pages,
      h("p", { class: "hp-muted small" }, t("dock_hint"))));
    // Links (#69): a name, an icon and where it goes; as a tile through Add devices, or as a tab here.
    const setLink = (id, fn) => S.update((x) => {
      const all = { ...(x.links || {}) };
      const l = fn(all[id] ? { ...all[id] } : null);
      if (l) all[id] = l;
      else delete all[id];
      x.links = Object.keys(all).length ? all : null;
    });
    const linkBox = h("div", {}, ...linkList(s).map((l) => {
      const iconBtn = h("button", { class: "hp-round ghost", "aria-label": t("page_icon") }, icon(l.icon));
      iconBtn.addEventListener("click", () => {
        const pick = openSheet(ctx, { title: t("page_icon"), subtitle: l.name });
        pick.body.append(h("div", { class: "hp-iconpick" }, ...[...new Set(["mdi:link-variant", "mdi:open-in-new", "mdi:view-dashboard-outline", "mdi:doorbell-video", ...PAGE_ICONS])].map((ic) =>
          h("button", { class: `hp-iconpick-opt ${ic === l.icon ? "active" : ""}`, "aria-label": ic.slice(4), onclick: () => {
            setLink(l.id, (x) => x && { ...x, icon: ic });
            pick.close();
            ctx.rerender?.();
            draw();
          } }, icon(ic)))));
      });
      const edit = h("button", { class: "hp-round ghost", "aria-label": t("rename") }, icon("mdi:pencil"));
      edit.addEventListener("click", async () => {
        const name = (await ctx.prompt(t("link_name"), l.name))?.trim();
        if (!name) return;
        const url = (await ctx.prompt(t("link_url"), l.url))?.trim();
        if (!url) return;
        if (!linkTarget(url)) { ctx.toast(t("link_bad")); return; }
        setLink(l.id, (x) => x && { ...x, name, url });
        ctx.rerender?.();
        draw();
      });
      const del = h("button", { class: "hp-round ghost danger", "aria-label": t("remove") }, icon("mdi:delete-outline"));
      del.addEventListener("click", () => ctx.confirm({ title: l.name, text: t("link_remove_q"), ok: t("remove"), danger: true,
        onOk: () => { setLink(l.id, () => null); ctx.rerender?.(); draw(); } }));
      const tab = toggleSwitch(l.tab, () => { setLink(l.id, (x) => x && { ...x, tab: !l.tab }); ctx.rerender?.(); draw(); });
      return h("div", { class: "hp-set-row" },
        h("div", { class: "hp-set-label" }, h("span", {}, icon(l.icon), " ", l.name), h("small", {}, linkSub(l.url))),
        h("div", { class: "hp-row-btns" }, iconBtn, edit, del, h("small", { class: "hp-muted" }, t("link_as_tab")), tab));
    }));
    const addLinkBtn = h("button", { class: "hp-chip" }, icon("mdi:link-variant-plus"), t("link_add"));
    addLinkBtn.addEventListener("click", async () => { if (await createLink(ctx)) { ctx.rerender?.(); draw(); } });
    linkBox.append(addLinkBtn);
    add("navigation", section(t("links"), h("p", { class: "hp-muted small" }, t("links_hint")), linkBox));

    // This device
    const startToggle = (scope) => toggleSwitch(isStartPanel(defaultPanel[scope], panelId), async () => {
      const on = !isStartPanel(defaultPanel[scope], panelId);
      try {
        await setDefaultPanel(ctx.hass, scope, on, panelPathOf(panelId));
        defaultPanel[scope] = on ? panelPathOf(panelId) : undefined;
        ctx.toast(on ? t("start_on") : t("start_off"));
      } catch (e) {
        ctx.toast(t("start_failed"));
      }
      draw();
    });
    // Own settings for this person on this dashboard, or the ones everybody shares.
    add("system", section(t("whose_settings"),
      row(t("personal_settings"), toggleSwitch(!!S.personal, async () => {
        try {
          await S.setPersonal(!S.personal);
          ctx.toast(S.personal ? t("personal_on") : t("personal_off"));
        } catch {
          ctx.toast(t("personal_failed"));
        }
        draw();
      }), t("personal_settings_hint", { user: ctx.hass.user?.name || "", panel: panelTitle(panelId) }))));
    // Lock Edit and the settings on every screen: only admins, or with a PIN (a house setting).
    {
      const mode = lockMode(S.s);
      const setLock = (m, pin) => S.update((x) => { x.editLock = m; if (pin !== undefined) x.editPin = pin; });
      const seg = h("div", { class: "hp-seg" }, [["off", t("lock_off")], ["admins", t("lock_admins")], ["pin", t("lock_pin")]].map(([m, label]) => {
        const b = h("button", { class: mode === m ? "active" : "" }, label);
        // Only an admin can lock it to admins: everyone else would lock themselves out.
        if (m === "admins" && !isAdmin) b.disabled = true;
        b.addEventListener("click", () => {
          if (m === mode) return;
          if (m === "pin") choosePin(ctx, (hash) => { setLock("pin", hash); ctx.toast(t("lock_set")); draw(); });
          else { setLock(m, m === "off" ? null : undefined); draw(); }
        });
        return b;
      }));
      const change = mode === "pin" ? h("button", { class: "hp-chip" }, icon("mdi:form-textbox-password"), t("lock_change_pin")) : null;
      change?.addEventListener("click", () => choosePin(ctx, (hash) => { setLock("pin", hash); ctx.toast(t("lock_set")); draw(); }));
      // On the Access page, not on System: it is the same question as the rules below it, and it is
      // the one everybody asks first. Non-admins see it too, with the "admins only" button disabled.
      add("access", section(t("lock_label"), row(t("lock_who"), seg, t("lock_hint")), change ? row(t("lock_pin"), change) : null));
    }
    // Rules for everyone (own tab "Access", admins only): devices and features kept from people who are not admins.
    // Who: the default for everyone (`adminRulesAll`, all dashboards, or `adminRules`, only this one) or one person
    // with own rules for all dashboards (`adminRulesUsers`), which replace the default for them.
    if (isAdmin) {
      add("access", ...accessPane(s));
    }
    // Back up and restore: the settings of this panel (yours or the shared ones, whichever you see) as a file.
    {
      const exp = h("button", { class: "hp-chip" }, icon("mdi:download-outline"), t("backup_export"));
      exp.addEventListener("click", () => {
        const data = { hauspanel: ctx.version, panel: panelId, exported: new Date().toISOString(), settings: JSON.parse(JSON.stringify(S.s)) };
        const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: `hauspanel-${panelFileName(panelId)}-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      });
      const file = h("input", { type: "file", accept: ".json,application/json", hidden: true });
      const imp = h("button", { class: "hp-chip" }, icon("mdi:upload-outline"), t("backup_import"));
      imp.addEventListener("click", () => file.click());
      file.addEventListener("change", async () => {
        const f = file.files?.[0];
        file.value = "";
        if (!f) return;
        let data;
        try { data = JSON.parse(await f.text()); } catch { data = null; }
        if (!data || typeof data.settings !== "object" || !("hauspanel" in data)) { ctx.toast(t("backup_bad")); return; }
        confirmDialog(ctx, { title: t("backup_import"), text: t("backup_import_confirm", { panel: panelTitle(panelIdOf(data.panel) || panelId), date: (data.exported || "").slice(0, 10) }), ok: t("backup_import_ok"), danger: true,
          onOk: () => {
            // The rules for all dashboards (and per person) are not this panel's: a backup leaves them as they are.
            S.update((x) => {
              const keep = { adminRulesAll: x.adminRulesAll, adminRulesUsers: x.adminRulesUsers };
              for (const k of Object.keys(x)) delete x[k];
              Object.assign(x, JSON.parse(JSON.stringify(data.settings)));
              for (const [k, v] of Object.entries(keep)) if (v === undefined) delete x[k]; else x[k] = v;
            }, "import");
            ctx.toast(t("backup_done"));
            draw();
          } });
      });
      // Take settings from another panel: just the house (hidden devices, door windows, cameras …) or everything.
      const others = Object.keys(PANEL_TITLES).filter((id) => id !== panelId);
      const from = h("select", { class: "hp-select" }, others.map((id) => h("option", { value: id }, panelTitle(id))));
      let mode = "house";
      const modes = h("div", { class: "hp-seg" }, [["house", "take_house"], ["all", "take_all"]].map(([v, l]) => {
        const b = h("button", { class: v === mode ? "active" : "" }, t(l));
        b.addEventListener("click", () => { mode = v; modes.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b)); });
        return b;
      }));
      const take = h("button", { class: "hp-chip" }, icon("mdi:swap-horizontal"), t("take_go"));
      take.addEventListener("click", async () => {
        let src;
        try {
          src = (await ctx.hass.callWS({ type: "hauspanel/settings/get", panel: from.value }))?.settings;
        } catch { src = null; }
        if (!src || typeof src !== "object") { ctx.toast(t("take_failed")); return; }
        const fromName = panelTitle(from.value);
        confirmDialog(ctx, { title: t("take_title"), text: t(mode === "all" ? "take_confirm_all" : "take_confirm_house", { from: fromName, to: panelTitle(panelId) }), ok: t("take_ok"), danger: mode === "all",
          onOk: () => {
            const next = takeSettings(S.s, src, mode);
            S.update((x) => { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, next); }, "take");
            ctx.toast(t("take_done", { from: fromName }));
            draw();
          } });
      });
      add("system", section(t("backup_title"), h("p", { class: "hp-muted small" }, t("backup_hint")),
        h("div", { class: "hp-set-row-end hp-backup-btns" }, exp, imp, file),
        row(t("take_label"), from, t("take_hint")),
        h("div", { class: "hp-set-row-end hp-take-btns" }, modes, take)));
    }
    add("system", section(t("when_opening"),
      row(t("start_screen"), startToggle("user"), t("start_screen_hint")),
      isAdmin ? row(t("start_screen_all"), startToggle("system"), t("start_screen_all_hint")) : null));

    // A quiet thank-you link next to the version; opens Ko-fi in a new tab.
    {
      const again = h("button", { class: "hp-chip" }, icon("mdi:hand-wave-outline"), t("wel_again"));
      again.addEventListener("click", () => { sheet.close(); setTimeout(() => openWelcome(ctx), 250); });
      add("system", section(t("wel_title"), row(t("wel_again_label"), again, t("wel_again_hint"))));
    }
    // Something wrong? Versions, panel, layout and device in a few lines for the issue.
    {
      const diag = h("button", { class: "hp-chip" }, icon("mdi:bug-outline"), t("diag_btn"));
      diag.addEventListener("click", () => openDiagnostics(ctx));
      add("system", section(t("diag_label"), row(t("diag_btn"), diag, t("diag_hint"))));
    }
    add("system", h("p", { class: "hp-muted small center hp-set-version" }, `HausPanel ${ctx.version}`, " · ",
      h("a", { href: "https://ko-fi.com/alpacalabs", target: "_blank", rel: "noopener" }, t("support_link"))));

    // Hiding: device types, integrations, text rules and single entities, everywhere in HausPanel.
    add("hide", ...hidePane(ctx, S, draw, hideState));

    const TABS = [
      ["home", "mdi:home-outline", kind === "security" ? t("header") : t("set_tab_start")],
      ["rooms", "mdi:sofa-outline", t("set_tab_rooms")],
      ["security", "mdi:shield-outline", t("security")],
      ["look", "mdi:palette-outline", t("look")],
      ["device", kind === "security" ? "mdi:cctv" : "mdi:view-grid-outline", t("set_tab_layout")],
      ["screen", "mdi:tablet-dashboard", t("set_tab_screen")],
      ["saver", "mdi:weather-night", t("nv_title")],
      kind !== "security" ? ["navigation", "mdi:dock-bottom", t("navigation")] : null,
      ["agenda", kind === "security" ? "mdi:weather-partly-cloudy" : "mdi:calendar-blank-outline", kind === "security" ? t("weather") : t("agenda_weather")],
      ["hide", "mdi:eye-off-outline", t("hiding")],
      ["system", "mdi:cog-outline", t("system")],
      ["access", "mdi:account-lock-outline", t("set_tab_access")],
    ].filter((x) => x && groups[x[0]]?.length);
    const TAB_BY = Object.fromEntries(TABS.map((x) => [x[0], x]));
    if (tab && !groups[tab]) tab = null;
    // A text that is not there yet reads as its own key: show nothing rather than "layout_grid".
    const txt = (key) => {
      const v = t(key);
      return v === key ? "" : v;
    };
    /**
     * One short line per area, so the list says what is set without being opened. Only where that
     * line is honest and short: an area with nothing to say shows nothing at all.
     */
    const SUMMARY = {
      device: () => txt(`layout_${(ctx._forceLayout === "phone" ? dev.mobileLayout || "phone" : dev.layout) || "grid"}`),
      screen: () => txt(`lite_${dev.lite || "auto"}`),
      look: () => txt(`bg_${look.background || "slate"}`),
      home: () => {
        const cats = { ...CAT_DEFAULTS, ...(s.cats || {}) };
        const keys = Object.keys(cats);
        return t("picked_n_of_m", { n: keys.filter((k) => cats[k]).length, m: keys.length });
      },
      hide: () => {
        const hd = s.hide || {};
        const n = ["entities", "domains", "platforms", "patterns"].reduce((a, k) => a + (hd[k]?.length || 0), 0);
        return n ? t("hidden_n", { n }) : "";
      },
      system: () => ctx.version || "",
    };
    // The list of areas: on a wide window it stands at the side, on a phone it is the first page.
    const rootList = () => {
      const box = h("nav", { class: "hp-set-nav" });
      const field = h("input", { class: "hp-set-q", type: "search", value: query, placeholder: t("set_search"), "aria-label": t("set_search") });
      const clear = h("button", { class: "hp-set-qx", "aria-label": t("cancel"), hidden: !query }, icon("mdi:close-circle"));
      const list = h("div", { class: "hp-set-navlist" });
      box.append(h("div", { class: "hp-set-qbox" }, icon("mdi:magnify", "hp-set-qic"), field, clear), list);

      const byGroup = () => {
        for (const g of SET_GROUPS) {
          const rows = g.keys.filter((k) => TAB_BY[k]);
          if (!rows.length) continue;
          list.append(h("div", { class: "hp-set-ghdr" }, t(`set_grp_${g.key}`)));
          const card = h("div", { class: "hp-set-card" });
          rows.forEach((key, i) => {
            const [, ic, label] = TAB_BY[key];
            const val = SUMMARY[key] ? SUMMARY[key]() : "";
            const tile = h("span", { class: "hp-set-tile" }, icon(ic));
            tile.style.background = TAB_COLORS[key] || "#7f8ea3";
            const b = h("button", { class: `hp-set-item ${tab === key ? "active" : ""}` }, tile,
              h("span", { class: "hp-set-item-lbl" }, label),
              val ? h("span", { class: "hp-set-item-val" }, val) : null,
              icon("mdi:chevron-right", "hp-set-item-go"));
            b.addEventListener("click", () => {
              tab = key;
              draw();
              const p = sheet.body.querySelector(".hp-set-pane");
              if (p) p.scrollTop = 0;
            });
            if (i) card.append(h("div", { class: "hp-set-isep" }));
            card.append(b);
          });
          list.append(card);
          // The footer says who the group is for. The wording is the one the panel already uses.
          const hint = g.key === "screen" ? t("scope_device") : g.key === "rest" ? "" : t("scope_shared", { panel: panelTitle(panelId) });
          if (hint) list.append(h("p", { class: "hp-set-gft" }, hint));
        }
      };

      // Every row of every page is already built before a page is ever opened, so searching is
      // reading what is there: nothing is rendered twice and no page's own work runs early.
      const rowsOf = (key) => (groups[key] || []).flatMap((el) => [
        ...(el?.classList?.contains("hp-set-row") ? [el] : []),
        ...(el?.querySelectorAll ? [...el.querySelectorAll(".hp-set-row")] : []),
      ]);
      const found = () => {
        const q = query.trim().toLowerCase();
        const out = [];
        for (const [key, , label] of TABS) {
          for (const r of rowsOf(key)) {
            const lbl = (r.querySelector(".hp-set-label > span")?.textContent || "").trim();
            if (!lbl) continue;
            const hint = (r.querySelector(".hp-set-label small")?.textContent || "").trim();
            if (!lbl.toLowerCase().includes(q) && !hint.toLowerCase().includes(q)) continue;
            out.push({ key, label, lbl, hint, row: r });
            if (out.length >= 40) return out;
          }
        }
        return out;
      };
      const fill = () => {
        list.replaceChildren();
        clear.hidden = !query;
        // One letter would list almost everything, which helps nobody.
        if (query.trim().length < 2) { byGroup(); return; }
        const hits = found();
        if (!hits.length) { list.append(h("p", { class: "hp-set-gft" }, t("set_search_none"))); return; }
        const card = h("div", { class: "hp-set-card" });
        hits.forEach((hit, i) => {
          const b = h("button", { class: "hp-set-item" },
            h("span", { class: "hp-set-item-lbl" }, hit.lbl),
            h("span", { class: "hp-set-item-val" }, hit.label),
            icon("mdi:chevron-right", "hp-set-item-go"));
          b.addEventListener("click", () => {
            // A folded block would hide the row the hit points at, so its block is opened first.
            const head = hit.row.closest?.(".hp-set-block")?.querySelector(".hp-set-head")?.textContent;
            if (head) (openBlocks[hit.key] ||= new Set()).add(head);
            tab = hit.key;
            query = "";
            // Not the element: every draw builds the pages anew, so by the time the page is on
            // screen that one is a stale copy. Its words survive, and they find it again.
            jump = hit.lbl;
            draw();
          });
          if (i) card.append(h("div", { class: "hp-set-isep" }));
          card.append(b);
        });
        list.append(card);
      };
      field.addEventListener("input", () => { query = field.value; fill(); });
      clear.addEventListener("click", () => { query = ""; field.value = ""; fill(); field.focus(); });
      fill();
      return box;
    };
    // Worth a look: rooms without a floor, devices without a room … on top of the first tab, each with its guide.
    const de = /^de/i.test(ctx.hass.locale?.language || ctx.hass.language || "");
    const guideUrl = (anchor) => `${GUIDES}${de ? "guides.de.md" : "guides.md"}#${anchor}`;
    const hints = kind === "security" ? [] : setupHints(ctx);
    if (hints.length) {
      const list = h("div", { class: "hp-qlist" }, ...hints.map((x) => h("a", { class: "hp-qrow hp-hint", href: guideUrl(x.guide), target: "_blank", rel: "noopener" },
        h("span", { class: "hp-qrow-ic" }, icon(x.icon)), h("div", { class: "hp-qrow-text" }, h("b", {}, t(`hint_${x.key}`, { n: x.n })), h("small", {}, t(`hint_${x.key}_fix`))),
        icon("mdi:open-in-new", "hp-hint-go"))));
      (groups.system ||= []).push(section(t("hints_title"), h("p", { class: "hp-muted small" }, t("hints_hint")), list));
    }
    // Integrations worth adding (#78): the ones HausPanel reads that are not set up here, by area; each can be put aside.
    const missing = kind === "security" ? [] : missingIntegrations(ctx.hass.config?.components, ctx.prefs?.intgHidden);
    // Even with nothing missing there can be something put aside, and that needs a way back (#78).
    if (missing.length || asideIntegrations(ctx.hass.config?.components, ctx.prefs?.intgHidden).length) {
      const isAdmin = !!ctx.hass.user?.is_admin;
      const rows = [];
      // One row per integration, with the eye that puts it aside or brings it back (#78).
      const intgRow = (it, aside) => {
        const href = integrationLink(it, isAdmin);
        const eye = h("button", { class: "hp-round small", "aria-label": aside ? t("show") : t("hide"), title: aside ? t("show") : t("hide") },
          icon(aside ? "mdi:eye-outline" : "mdi:eye-off-outline"));
        eye.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const was = ctx.prefs?.intgHidden || [];
          setPref(ctx, "intgHidden", aside ? was.filter((d) => d !== it.domain) : [...new Set([...was, it.domain])]);
          setTimeout(draw, 80);
        });
        const text = h("div", { class: "hp-qrow-text" }, h("b", {}, it.name), h("small", {}, `${t(`intg_${it.domain}`)} · ${it.repo ? "HACS" : "Home Assistant"}`));
        const inner = [h("span", { class: "hp-qrow-ic" }, icon(it.repo ? "mdi:github" : "mdi:home-assistant")), text, href ? icon("mdi:open-in-new", "hp-hint-go") : null, eye];
        if (!href) return h("div", { class: `hp-qrow ${aside ? "off" : ""}` }, ...inner);
        const a = h("a", { class: `hp-qrow hp-hint ${aside ? "off" : ""}`, href, target: it.repo ? "_blank" : "_self", rel: "noopener" }, ...inner);
        if (!it.repo) a.addEventListener("click", (e) => { e.preventDefault(); history.pushState(null, "", href); window.dispatchEvent(new CustomEvent("location-changed")); });
        return a;
      };
      // A group label that folds its own rows away. The list runs long in a house with few
      // integrations, and most people only care about one or two areas (#78).
      const fold = (key, label, n, open, onTap) => {
        const el = h("div", { class: `hp-group-label hp-fold ${open ? "open" : ""}`, role: "button", tabindex: "0" },
          icon(open ? "mdi:chevron-down" : "mdi:chevron-right"), h("span", {}, label), h("span", { class: "hp-count" }, String(n)));
        el.addEventListener("click", onTap);
        el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } });
        return el;
      };
      for (const area of INTG_AREAS) {
        const here = missing.filter((x) => x.area === area);
        if (!here.length) continue;
        const open = intgOpen[area] === true; // A218: start folded, a tap opens one
        rows.push(fold(area, t(`intg_area_${area}`), here.length, open, () => { intgOpen[area] = !open; draw(); }));
        if (open) for (const it of here) rows.push(intgRow(it, false));
      }
      // At the bottom, what was put aside — the only way back to it.
      const aside = asideIntegrations(ctx.hass.config?.components, ctx.prefs?.intgHidden);
      if (aside.length) {
        rows.push(fold("aside", t("intg_aside"), aside.length, asideOpen, () => { asideOpen = !asideOpen; draw(); }));
        if (asideOpen) for (const it of aside) rows.push(intgRow(it, true));
      }
      (groups.system ||= []).push(section(t("intg_title"), h("p", { class: "hp-muted small" }, t(isAdmin ? "intg_hint" : "intg_hint_user")), h("div", { class: "hp-qlist" }, ...rows)));
    }
    // Who a tab's settings are for: this screen only, just you, or everyone on this dashboard.
    const scope = tab === "device" ? ["mdi:tablet", t("scope_device")]
      : tab === "system" || tab === "hide" || tab === "access" ? null
        : S.personal ? ["mdi:account-outline", t("scope_personal", { user: ctx.hass.user?.name || "", panel: panelTitle(panelId) })]
          : ["mdi:account-multiple-outline", t("scope_shared", { panel: panelTitle(panelId) })];
    const note = scope ? h("div", { class: "hp-set-scope" }, icon(scope[0]), h("span", {}, scope[1])) : null;
    // One line on what the tab is for, so a first look makes sense.
    // … and a link to the step-by-step guide for it (German page when HausPanel speaks German).
    // The stylesheet puts the list at the side from a container width of 1100px; below that the
    // window is one column, so the list and a page cannot stand side by side and the list pushes the
    // page instead, as on iOS. Measured on the panel, which is what the container queries measure.
    const narrow = (ctx.clientWidth || window.innerWidth) < 1100;
    if (!narrow && !tab) tab = TABS[0][0];
    sheet.body.classList.toggle("set-root", narrow && !tab);
    if (narrow && !tab) {
      sheet.body.append(rootList());
      return;
    }
    const guide = guideUrl(GUIDE_OF[tab] || "guides");
    const introKey = ["screen", "saver"].includes(tab) ? "device" : tab;
    const intro = h("p", { class: "hp-set-intro" }, t(`set_intro_${introKey}`), " ",
      h("a", { class: "hp-set-guide", href: guide, target: "_blank", rel: "noopener" }, icon("mdi:help-circle-outline"), t("set_guide")));
    /**
     * A page with more than two blocks opens as a list of its headings, and what you touch opens.
     * Home alone has nine blocks, which is a page that scrolls for a minute before it says anything.
     * Two or three rows are quicker to read than to fold, so a short page stays as it was.
     */
    const foldBlocks = (els) => {
      const blocks = els.filter((e) => e?.classList?.contains("hp-set-block"));
      if (blocks.length <= 2) return els;
      const open = (openBlocks[tab] ||= new Set());
      for (const b of blocks) {
        const head = b.querySelector(".hp-set-head");
        if (!head) continue;
        const key = head.textContent || "";
        b.classList.toggle("folded", !open.has(key));
        head.setAttribute("role", "button");
        head.setAttribute("tabindex", "0");
        head.append(icon("mdi:chevron-down", "hp-set-fold-go"));
        const flip = () => {
          if (open.has(key)) open.delete(key);
          else open.add(key);
          draw();
        };
        head.addEventListener("click", flip);
        head.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            flip();
          }
        });
      }
      return els;
    };
    const pane = h("div", { class: "hp-set-pane" }, ...foldBlocks([intro, note, ...(groups[tab] || [])].filter(Boolean)));
    // A phone shows one thing at a time: the list, or a page with a way back. Anything wider keeps
    // the list at the side, where it also says which page is open.
    const back = h("button", { class: "hp-set-back" }, icon("mdi:chevron-left"), h("span", {}, t("settings")));
    back.addEventListener("click", () => { tab = null; draw(); });
    sheet.body.append(narrow ? h("div", { class: "hp-set-bar" }, back, h("b", {}, TAB_BY[tab]?.[2] || "")) : rootList(), pane);
    pane.scrollTop = scroll;
    // Coming from the search: the row is the very element the page holds, so it can simply be
    // brought into view and lit for a moment, instead of being searched for a second time.
    if (jump) {
      const want = jump;
      jump = null;
      requestAnimationFrame(() => {
        const row = [...pane.querySelectorAll(".hp-set-row")]
          .find((r) => (r.querySelector(".hp-set-label > span")?.textContent || "").trim() === want);
        if (!row) return;
        row.scrollIntoView({ block: "center" });
        row.classList.add("hp-set-hit");
        setTimeout(() => row.classList.remove("hp-set-hit"), 1800);
      });
    }
  };
  draw();
}

const domainName = (hass, d) => {
  const n = hass.localize?.(`component.${d}.entity_component._.name`) || d.charAt(0).toUpperCase() + d.slice(1).replace(/_/g, " ");
  return d.startsWith("input_") ? `${n} (${t("helper")})` : n;
};
const platformName = (state, p) => state.names?.[p] || p;
const nEntities = (n) => t(n === 1 ? "one_entity" : "n_entities", { n });
const nameOf = (hass, id) => hass.states[id]?.attributes.friendly_name || id;

/** Rows whose key is in `top` first, the rest after, each in their own order. */
export function onTop(rows, keys, top) {
  return [...rows.filter((r, i) => top.has(keys[i])), ...rows.filter((r, i) => !top.has(keys[i]))];
}

function hidePane(ctx, S, draw, state) {
  const hass = ctx.hass;
  const hide = { labels: {}, ...(S.s.hide || { entities: [], domains: [], platforms: [], patterns: [] }) };
  const all = candidateEntities(hass);
  const why = hideMatcher(hass, hide);
  const hiddenCount = all.filter((id) => why(id)).length;

  const change = (fn) => {
    S.update((x) => {
      x.hide = { entities: [], domains: [], platforms: [], patterns: [], ...(x.hide || {}) };
      fn(x.hide);
    }, "hide");
    draw();
  };
  const toggleIn = (list, v) => (h) => {
    const set = new Set(h[list]);
    if (set.has(v)) set.delete(v);
    else set.add(v);
    h[list] = [...set];
  };
  const count = (pred) => all.filter(pred).length;

  // Device types
  const domains = [...new Set(all.map((id) => id.split(".")[0]))].sort((a, b) => domainName(hass, a).localeCompare(domainName(hass, b)));
  const domBox = h("div", {});
  // Two kinds with the same name (a button and an event button …) get their id to tell them apart.
  const nameCount = {};
  for (const d of domains) nameCount[domainName(hass, d)] = (nameCount[domainName(hass, d)] || 0) + 1;
  const domRows = domains.map((d) => {
    const n = count((id) => id.startsWith(d + "."));
    const name = domainName(hass, d);
    const r = row(nameCount[name] > 1 ? `${name} (${d})` : name, toggleSwitch(hide.domains.includes(d), () => change(toggleIn("domains", d))), nEntities(n));
    if (hide.domains.includes(d)) r.dataset.hid = "1";
    return r;
  });
  // Kinds and integrations that hide something stay on top, so they are never folded away. Which
  // ones is taken when the settings open: a row switched on stays where it is under the finger.
  state.topDom ||= new Set(hide.domains);
  state.topPlat ||= new Set(hide.platforms);
  // Folded like the other long lists, with how many hide something (#109).
  const hidFold = { isOn: (r) => r.dataset.hid === "1", summary: hiddenText, reorder: false };
  domBox.append(fold(h("div", {}, ...onTop(domRows, domains, state.topDom)), "hide-domains", t("device_types"), hidFold));

  // Integrations
  const plats = {};
  for (const id of all) {
    const p = hass.entities?.[id]?.platform;
    if (p) plats[p] = (plats[p] || 0) + 1;
  }
  // Integration names come from their manifests, once.
  if (!state.names) {
    state.names = {};
    hass.callWS({ type: "manifest/list", integrations: Object.keys(plats) }).then((list) => {
      for (const m of list) state.names[m.domain] = m.name;
      draw();
    }).catch(() => {});
  }
  const platBox = h("div", {});
  const platList = Object.entries(plats).sort((a, b) => platformName(state, a[0]).localeCompare(platformName(state, b[0])));
  const platRows = platList.map(([p, n]) => {
    const r = row(platformName(state, p), toggleSwitch(hide.platforms.includes(p), () => change(toggleIn("platforms", p))), nEntities(n));
    if (hide.platforms.includes(p)) r.dataset.hid = "1";
    return r;
  });
  platBox.append(fold(h("div", {}, ...onTop(platRows, platList.map(([p]) => p), state.topPlat)), "hide-platforms", t("integrations"), hidFold));

  // Text rules
  const patBox = h("div", {});
  for (const p of hide.patterns) {
    const one = hideMatcher(hass, { patterns: [p] });
    patBox.append(h("div", { class: "hp-set-row" },
      h("div", { class: "hp-set-label" }, h("span", {}, icon("mdi:text-search"), " ", p), h("small", {}, t("n_matches", { n: count((id) => one(id)) }))),
      h("button", { class: "hp-round ghost danger", "aria-label": t("remove"), onclick: () => change((x) => { x.patterns = x.patterns.filter((v) => v !== p); }) }, icon("mdi:delete-outline"))));
  }
  const patInput = h("input", { class: "hp-input", placeholder: t("pattern_placeholder") });
  const addPat = () => {
    const v = patInput.value.trim();
    if (v && !hide.patterns.includes(v)) change((x) => { x.patterns = [...x.patterns, v]; });
  };
  patInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addPat(); });
  const patPreview = h("small", { class: "hp-muted" });
  patInput.addEventListener("input", () => {
    const v = patInput.value.trim();
    if (!v) { patPreview.textContent = ""; return; }
    const one = hideMatcher(hass, { patterns: [v] });
    const hits = all.filter((id) => one(id));
    patPreview.textContent = t("n_matches", { n: hits.length }) + (hits.length ? ": " + hits.slice(0, 4).map((id) => nameOf(hass, id)).join(", ") + (hits.length > 4 ? " …" : "") : "");
  });
  patBox.append(h("div", { class: "hp-pat-add" }, patInput, h("button", { class: "hp-chip", onclick: addPat }, icon("mdi:plus"), t("add"))), patPreview);

  // Single entities: search, or the ones hidden one by one
  const results = h("div", {});
  const search = h("input", { class: "hp-input", type: "search", placeholder: t("search_entities"), value: state.query });
  const drawResults = () => {
    const q = state.query.trim().toLowerCase();
    const cur = S.s.hide || hide;
    const curWhy = hideMatcher(hass, cur);
    const list = q
      ? all.filter((id) => id.toLowerCase().includes(q) || nameOf(hass, id).toLowerCase().includes(q))
      : (cur.entities || []).filter((id) => hass.states[id]);
    list.sort((a, b) => nameOf(hass, a).localeCompare(nameOf(hass, b)));
    results.replaceChildren();
    for (const id of list.slice(0, 60)) {
      const reason = curWhy(id);
      const byRule = reason && reason !== "entity";
      const sw = toggleSwitch(!!reason, () => {
        if (byRule) return;
        S.update((x) => {
          x.hide = { entities: [], domains: [], platforms: [], patterns: [], ...(x.hide || {}) };
          toggleIn("entities", id)(x.hide);
        }, "hide");
        draw();
      });
      if (byRule) sw.classList.add("locked");
      results.append(row(nameOf(hass, id), sw, byRule ? `${id} · ${t("hidden_by_" + reason)}` : id));
    }
    if (!list.length) results.append(h("div", { class: "hp-muted small" }, q ? t("none_found") : t("no_single_hidden")));
    else if (list.length > 60) results.append(h("div", { class: "hp-muted small" }, t("more_results", { n: list.length - 60 })));
  };
  search.addEventListener("input", () => { state.query = search.value; drawResults(); });
  drawResults();

  // Labels (#72, #79): the ones used on entities or devices, each off, everywhere or only from security.
  const used = {};
  for (const id of all) for (const l of new Set(labelsOf(hass, id))) used[l] = (used[l] || 0) + 1;
  // Names and icons from the label registry; read again when a label turns up that it didn't know yet.
  state.labels ||= {};
  const unknown = Object.keys(used).filter((l) => !state.labels[l]).sort().join();
  if (unknown && state.labelsAsked !== unknown) {
    state.labelsAsked = unknown;
    Promise.resolve().then(() => hass.callWS({ type: "config/label_registry/list" })).then((list) => {
      for (const l of list || []) state.labels[l.label_id] = l;
      draw();
    }).catch(() => {});
  }
  const labelBox = h("div", {});
  const labelList = Object.entries(used).sort((a, b) => (state.labels[a[0]]?.name || a[0]).localeCompare(state.labels[b[0]]?.name || b[0]));
  for (const [id, n] of labelList) {
    const cur = hide.labels?.[id] || "off";
    const l = state.labels[id];
    const seg = h("div", { class: "hp-seg" }, [["off", t("off")], ["all", t("hide_label_all")], ["security", t("hide_label_security")]].map(([v, label]) => {
      const b = h("button", { class: cur === v ? "active" : "" }, label);
      b.addEventListener("click", () => change((x) => {
        const m = { ...(x.labels || {}) };
        if (v === "off") delete m[id];
        else m[id] = v;
        x.labels = m;
      }));
      return b;
    }));
    const r = row(h("span", {}, icon(l?.icon || "mdi:label-outline"), " ", l?.name || id), seg, nEntities(n));
    r.classList.add("stack");
    if (cur !== "off") r.dataset.hid = "1";
    labelBox.append(r);
  }
  // Labels that hide something on top, frozen while the settings are open like the kinds above.
  state.topLabel ||= new Set(Object.keys(hide.labels || {}));
  const labelFolded = fold(h("div", {}, ...onTop([...labelBox.children], labelList.map(([id]) => id), state.topLabel)), "hide-labels", t("labels"), hidFold);
  labelBox.replaceChildren(labelFolded);
  return [
    h("p", { class: "hp-muted small" }, t("hiding_intro", { n: hiddenCount, m: all.length })),
    section(t("single_entities"), h("p", { class: "hp-muted small" }, t("single_entities_hint")), search, results),
    section(t("text_rules"), h("p", { class: "hp-muted small" }, t("text_rules_hint")), patBox),
    section(t("device_types"), h("p", { class: "hp-muted small" }, t("device_types_hint")), domBox),
    section(t("integrations"), h("p", { class: "hp-muted small" }, t("integrations_hint")), platBox),
    labelList.length ? section(t("labels"), h("p", { class: "hp-muted small" }, t("labels_hint")), labelBox) : null,
  ].filter(Boolean);
}

/**
 * Picks an entity by hand with a search (A230 pool, A231 car): items [{ id, group }] in the order to show, heads
 * names each group; the last group ("other") only shows once someone searches. "Automatic" on top clears the pick.
 */
function entityPickDialog(ctx, { title, items, heads, current, autoText, onPick, ic = "mdi:pencil-outline" }) {
  const hass = ctx.hass;
  const sheet = openSheet(ctx, { title, cls: "small" });
  const search = h("input", { class: "hp-input", type: "search", placeholder: t("search") });
  const list = h("div", { class: "hp-add-list" });
  const full = (id) => String(hass.states[id]?.attributes.friendly_name || entityName(hass, id));
  const pickRow = (id, text, sub, rowIc, on) => {
    const r = h("button", { class: `hp-add-row ${on ? "there" : ""}` }, h("div", { class: "hp-tile-icon" }, icon(rowIc)),
      h("div", { class: "hp-add-text" }, h("div", {}, text), h("small", {}, sub)), on ? icon("mdi:check") : null);
    r.addEventListener("click", () => { sheet.close(); onPick(id); });
    return r;
  };
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const hits = items.filter((x) => (q ? `${full(x.id)} ${x.id}`.toLowerCase().includes(q) : x.group !== "other")).slice(0, 150);
    const rows = q ? [] : [pickRow(null, t("automatic"), autoText, "mdi:auto-fix", !current)];
    let head = null;
    for (const x of hits) {
      if (x.group !== head) { head = x.group; rows.push(h("div", { class: "hp-add-group" }, heads[x.group] || "")); }
      const st = hass.states[x.id];
      rows.push(pickRow(x.id, full(x.id), `${fmtState(hass, st) || st?.state || ""} · ${x.id}`, ic, current === x.id));
    }
    if (q && !hits.length) rows.push(h("div", { class: "hp-empty" }, t("nothing_found")));
    list.replaceChildren(...rows);
  };
  search.addEventListener("input", render);
  render();
  sheet.body.append(search, list);
  setTimeout(() => search.focus(), 50);
}
