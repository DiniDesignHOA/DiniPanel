// iPhone layout: a fixed tab bar at the bottom, a top bar with a back button, and a stack of screens
// (Home → room, Rooms → room). Swiping in from the left edge goes back too.
import { h, icon, bindTapHold } from "./util.js";
import { switchLights } from "./switching.js";
import { isOn } from "./model.js";
import { renderHome, renderPage, roomView, roomStats, roomTemp, onText, switchRoom, roomsByFloor, floorHeading, presenceBadge, setPresence } from "./layouts.js";
import { t } from "./i18n.js";
import { roomPresence, trackedOf, camerasOf, presenceSkip, cardPicture } from "./model.js";

/** Phones: the smaller side of the screen is under 500 px (iPhone in portrait and landscape). */
export const isPhoneScreen = () => Math.min(window.innerWidth, window.innerHeight) < 500;

/**
 * The layout drawn (A262): `forced` is the panel's own (the MobilePanel "phone", the SecurityPanel "security"),
 * `dev` this screen's choices, `phoneScreen` whether the screen is phone-sized right now. The MobilePanel keeps the
 * phone view unless this screen picked another layout for it (dev.mobileLayout, never taken over from the HausPanel):
 * Tiles and Panel then show the phone view while the screen is small and the chosen layout once it is big, so a
 * folding phone switches when it opens. The HausPanel as before.
 */
export function pickLayout({ forced, dev = {}, phoneScreen = false }) {
  if (forced === "phone") {
    const m = dev.mobileLayout;
    if (m === "grid" || m === "sidebar") return phoneScreen ? "phone" : m;
    if (m === "list") return "list";
    return "phone";
  }
  if (forced) return forced;
  const d = dev.layout;
  if (d === "phone" || d === "security") return d;
  // "Single room" is taken out for now: devices that used it get Tiles.
  if (d === "focus") return phoneScreen ? "phone" : "grid";
  if ((d === "grid" || d === "sidebar") && phoneScreen) return "phone";
  return d;
}

/**
 * The phone's own way of showing the rooms (A202). The panel's roomsView is shared with tablets on the same
 * panel, which know other values: cards → two per line, rows → one per line, fit → compact. Without a choice:
 * the old roomsGrid switch, else one per line.
 */
export function phoneRoomsView(s) {
  const v = s?.roomsView;
  if (v === "list" || v === "grid" || v === "compact") return v;
  if (v === "cards") return "grid";
  if (v === "rows") return "list";
  if (v === "fit") return "compact";
  return s?.roomsGrid ? "grid" : "list";
}

/** The list on the Rooms tab, by floor: one row per room with what is on, the temperature and a power button. */
function roomList(ctx) {
  // Rows or half-width cards (two per line), switched with the small buttons on top (in edit mode only).
  // "list": one per line · "grid": two per line as cards · "compact": two per line, as low as a row.
  const mode = phoneRoomsView(ctx.settings.s);
  const grid = mode !== "list";
  const list = h("div", { class: `hp-ph-rooms ${grid ? "grid" : ""} ${mode === "compact" ? "compact" : ""}` });
  const view = (m, ic, label) => {
    const b = h("button", { class: `hp-ph-view ${mode === m ? "active" : ""}`, "aria-label": label, title: label }, icon(ic));
    b.addEventListener("click", () => mode !== m && ctx.settings.update((x) => { x.roomsView = m; }));
    return b;
  };
  const switcher = h("div", { class: "hp-ph-views" }, view("list", "mdi:view-agenda-outline", t("rooms_rows")),
    view("grid", "mdi:view-grid-outline", t("rooms_grid")), view("compact", "mdi:view-module-outline", t("rooms_compact")));
  const groups = roomsByFloor(ctx);
  for (const a of groups.flatMap((g) => [g, ...g.rooms])) {
    if (a.rooms) {
      const head = floorHeading(groups, a, "hp-ph-floor", ctx);
      if (head) list.append(head);
      continue;
    }
    const sub = h("small", {});
    const power = h("button", { class: "hp-power", "aria-label": t("power") }, icon("mdi:power"));
    const ic = h("div", { class: "hp-tile-icon" }, icon(a.icon || "mdi:texture-box"));
    // Room names hyphenate in the user's language when two per line ("Schlaf-zimmer").
    const nameEl = h("b", { lang: ctx.hass.locale?.language || ctx.hass.language || "de" }, a.name || t("other"));
    const text = h("div", { class: "hp-ph-room-text" }, nameEl, sub);
    // Someone in the room, for people who switched it on (presence sensors; motion only without one).
    const pres = presenceBadge();
    fitName(nameEl);
    const row = mode === "grid"
      ? h("div", { class: "hp-card hp-ph-room small", role: "button", tabindex: "0" }, h("div", { class: "hp-ph-room-top" }, ic, pres, power), text)
      : mode === "compact"
        ? h("div", { class: "hp-card hp-ph-room mini", role: "button", tabindex: "0" }, ic, text, pres, power)
        : h("div", { class: "hp-card hp-ph-room", role: "button", tabindex: "0" }, ic, text, pres, power, icon("mdi:chevron-right", "hp-ph-chev"));
    // Room pictures (A202): like the tablet's room cards, behind one or two rooms per line.
    const pic = mode !== "compact" && ctx.settings.s.roomPics ? cardPicture(a.picture) : null;
    if (pic) {
      row.classList.add("pic");
      row.style.setProperty("--hp-room-pic", `url(${JSON.stringify(pic)})`);
    }
    let stats;
    power.addEventListener("pointerdown", (e) => e.stopPropagation());
    power.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!ctx.editing) switchRoom(ctx, stats, !stats.on);
    });
    bindTapHold(row, { canStart: () => !ctx.editing, tap: () => ctx.tapRoom(a.id), hold: () => ctx.holdRoom(a.id) });
    row.update = () => {
      stats = roomStats(ctx, a);
      row.classList.toggle("lit", stats.lightsOn > 0);
      row.classList.toggle("idle", !stats.on);
      power.hidden = !stats.lights.length;
      const txt = [onText(stats), roomTemp(ctx, a)].filter(Boolean).join(" · ");
      if (sub.textContent !== txt) sub.textContent = txt;
      setPresence(pres, ctx.prefs?.roomMotion ? roomPresence(ctx.hass, a, trackedOf(ctx), camerasOf(ctx), presenceSkip(ctx, a.id)) : null);
    };
    row.update();
    ctx.live.push(row);
    list.append(row);
  }
  if (!list.children.length) return h("div", { class: "hp-empty" }, t("no_rooms"));
  return h("div", {}, switcher, list);
}

/** What the band beside the side status bar shows on the Rooms tab. Anything unknown: the floors. */
export const bandMode = (dev = {}) => (["floors", "views", "off"].includes(dev.band) ? dev.band : "floors");

/**
 * Which floor you are looking at, from the distance of each heading to the top edge: the last one
 * that has passed it. Scrolled to the very top, that is the first floor, which none has passed.
 */
export function floorAt(tops, edge = 28) {
  let at = 0;
  tops.forEach((v, i) => { if (v <= edge) at = i; });
  return at;
}

const litLights = (ctx, hass) => ctx.roomList().flatMap((a) => roomStats(ctx, a).lights).filter((id) => isOn(hass.states[id]));

/**
 * The band beside the side status bar on the Rooms tab (A203). A chip per floor jumps to it and
 * marks the one on screen; a chip for the lights that are on switches them off. The strip exists
 * only where the status bar reserves the space, and only with more than one floor or a light on -
 * an empty band would be worse than none.
 */
export function roomsBand(ctx, view) {
  if (bandMode(ctx.settings?.device) !== "floors") return null;
  const bar = h("div", { class: "hp-ph-floorbar" });
  const groups = roomsByFloor(ctx);
  const heads = [...view.querySelectorAll(".hp-ph-floor")];
  // The headings only exist from two floors on, and then one per group.
  if (heads.length === groups.length && groups.length > 1) {
    const chips = groups.map((g, i) => {
      const b = h("button", { class: "hp-ph-fchip" }, g.floor ? g.floor.name : t("no_floor"));
      b.addEventListener("click", () => heads[i].scrollIntoView({ behavior: "smooth", block: "start" }));
      bar.append(b);
      return b;
    });
    const spy = () => {
      const top = view.getBoundingClientRect().top;
      const at = floorAt(heads.map((hd) => hd.getBoundingClientRect().top - top));
      chips.forEach((c, i) => c.classList.toggle("active", i === at));
    };
    spy();
    // The list is thrown away and built again on every draw, and the listener goes with it.
    view.addEventListener("scroll", spy, { passive: true });
  }
  const lit = h("button", { class: "hp-ph-lit" }, icon("mdi:lightbulb-group"), h("b", {}));
  lit.addEventListener("click", () => { if (!ctx.editing) switchLights(ctx, litLights(ctx, ctx.hass), false); });
  lit.update = (hass = ctx.hass) => {
    const n = litLights(ctx, hass).length;
    lit.hidden = !n;
    lit.lastChild.textContent = String(n);
    const label = `${t("lights_on", { n })} · ${t("all_lights_off")}`;
    lit.title = label;
    lit.setAttribute("aria-label", label);
  };
  lit.update();
  ctx.live.push(lit);
  bar.append(lit);
  return bar.children.length > 1 || !lit.hidden ? bar : null;
}

/**
 * Every room tile keeps the same height: the name stays on one line and gets a little smaller
 * when it is too long ("Bathroom KG"), down to a floor, then ends in "…".
 */
const fitRO = typeof ResizeObserver !== "undefined" ? new ResizeObserver((es) => es.forEach((e) => fitNow(e.target))) : null;
function fitNow(el) {
  if (!el.isConnected || !el.clientWidth) return;
  el.style.fontSize = "";
  const base = parseFloat(getComputedStyle(el).fontSize) || 14;
  let size = base;
  while (el.scrollWidth > el.clientWidth + 0.5 && size > base * 0.78) {
    size -= 0.5;
    el.style.fontSize = `${size}px`;
  }
}
function fitName(el) {
  fitRO?.observe(el);
}

/** The screen below the top bar for the current tab and room. */
export function renderPhone(ctx) {
  const room = ctx.phoneRoom && ctx.roomList().find((a) => a.id === ctx.phoneRoom);
  if (room) return h("div", { class: "hp-layout hp-layout-phone" }, roomView(ctx, room, "grid", { hideName: true }));
  if (ctx.tab === "home") {
    const home = renderHome(ctx, "grid");
    home.classList.add("hp-layout-phone");
    // Gates, garage, locks and doors live in the Security chip's popup (arranged there), not on Home.
    return home;
  }
  if (ctx.tab === "rooms") return h("div", { class: "hp-layout hp-layout-phone" }, roomList(ctx));
  const page = ctx._page();
  if (!page) return null;
  const view = renderPage(ctx, "grid", { ...page, title: null });
  view.classList.add("hp-layout-phone");
  return view;
}

/** Swiping in from the left edge goes one screen back. */
export function bindEdgeSwipe(el, canBack, back) {
  let start = null;
  el.addEventListener("touchstart", (e) => {
    const p = e.touches[0];
    start = e.touches.length === 1 && p.clientX < 28 && canBack() ? { x: p.clientX, y: p.clientY } : null;
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (!start) return;
    const p = e.changedTouches[0];
    const dx = p.clientX - start.x;
    const dy = Math.abs(p.clientY - start.y);
    start = null;
    if (dx > 70 && dy < 60) back();
  }, { passive: true });
}
