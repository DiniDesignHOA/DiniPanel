// Fit the main grid of Home and of a room on one screen (wall tablets): pick columns and card height so nothing scrolls.
// Only ever shrinks: when everything fits at the normal size, nothing changes.

const MIN_W = 100; // narrowest card
const MIN_H = 80; // lowest card
const NARROW = 700; // phones and small windows keep scrolling

const spanOf = (...vals) => {
  for (const v of vals) {
    const m = /span\s+(\d+)/.exec(v || "");
    if (m) return Number(m[1]);
  }
  return 1;
};

/**
 * Rows needed for these items with c columns. Without separators the grid fills gaps (grid-auto-flow: dense);
 * with one, tiles stay below their separator (#132), so placing only goes forward from the last item.
 */
export function rowsFor(items, c) {
  return placeRows(items, c).rows;
}

/**
 * The rows a separator sits on (#132, A194), counted from 0. A separator takes no more room than a heading,
 * so its row is low; everything else keeps the tile height.
 */
export function sepRows(items, c) {
  return placeRows(items, c).seps;
}

/** The row template for these items: the tile height, and "auto" (as low as the separator) on separator rows. */
export function rowTemplate(items, c, tile = "var(--hp-tile-h)") {
  const { rows, seps } = placeRows(items, c);
  return Array.from({ length: rows }, (_, r) => (seps.includes(r) ? "auto" : tile)).join(" ");
}

function placeRows(items, c) {
  const sparse = items.some((it) => it.full);
  let curR = 0;
  let curC = 0;
  const rows = [];
  const seps = [];
  const free = (r, col, w, hgt) => {
    for (let y = r; y < r + hgt; y++) for (let x = col; x < col + w; x++) if (rows[y]?.[x]) return false;
    return true;
  };
  for (const it of items) {
    const w = it.full ? c : Math.min(it.w, c);
    let placed = false;
    for (let r = sparse ? curR : 0; !placed; r++) {
      for (let col = sparse && r === curR ? curC : 0; col + w <= c; col++) {
        if (!free(r, col, w, it.h)) continue;
        for (let y = r; y < r + it.h; y++) {
          rows[y] = rows[y] || [];
          for (let x = col; x < col + w; x++) rows[y][x] = true;
        }
        placed = true;
        if (it.full) seps.push(r);
        curR = r;
        curC = col + w;
        break;
      }
    }
  }
  return { rows: rows.length, seps };
}

const gridItems = (grid) => [...grid.children]
  .filter((el) => getComputedStyle(el).display !== "none")
  .map((el) => {
    const s = getComputedStyle(el);
    return { w: spanOf(s.gridColumnStart, s.gridColumnEnd, el.style.gridColumn), h: spanOf(s.gridRowStart, s.gridRowEnd), full: el.classList.contains("hp-sep") };
  });

/**
 * A grid with separators gets low rows for them (#132, A194): without this every separator took a whole row of
 * tile height. Runs whenever the grid changes size, on phones as well.
 */
export function applySepRows(grid) {
  if (!grid?.classList.contains("has-sep") || !grid.isConnected) return;
  const cs = getComputedStyle(grid);
  if (cs.display !== "grid") return;
  const c = cs.gridTemplateColumns.split(" ").filter(Boolean).length;
  if (!c) return;
  const tpl = rowTemplate(gridItems(grid), c);
  if (grid.style.gridTemplateRows !== tpl) grid.style.gridTemplateRows = tpl;
}

/** Keeps the separator rows low while the grid lives. */
export function watchSepRows(grid) {
  if (typeof ResizeObserver === "undefined" || !grid?.classList.contains("has-sep")) return;
  new ResizeObserver(() => applySepRows(grid)).observe(grid);
}

/**
 * Which side the status bar sits on when it runs down the side of the screen (iPhone Duo, A198): only upright
 * (h > w) and with more than RAIL_MIN px of side inset. Normal iPhones report 0 at the sides upright, and in
 * landscape the notch is handled by the landscape rules, so both give null.
 */
const RAIL_MIN = 8;
export function railSide({ l = 0, r = 0 } = {}, w = 0, h = 0) {
  if (!(h > w)) return null;
  if (r > RAIL_MIN && r >= l) return "right";
  if (l > RAIL_MIN) return "left";
  return null;
}

/**
 * How a popup sits on an iPhone Duo with the side status bar (A201). Each kind of popup has its place, so the
 * same popup always looks the same: 0, a window below the status bar (the default, a device popup like a light
 * or the washing machine); 1, a page whose title sits next to the status bar (popups that asked for it); 2, the
 * same page with its picture (a ring, a dial) next to the status bar too, once the popup has one. Without the
 * side status bar every popup is the usual window.
 */
export function duoMode({ rail = null, page = false, hasHero = false } = {}) {
  if (!rail || !page) return 0;
  return hasHero ? 2 : 1;
}

/**
 * A page on the Duo comes from the bottom like every popup. If it fits below the status bar it stays below it
 * (like a window) and its head takes the full width; otherwise it reaches up next to the status bar and keeps
 * clear of it. need: the popup's height with all its content, avail: the room below the status bar. Decided
 * while it loads, then kept after the first tap, so nothing moves sideways when a list opens.
 */
export function duoClear({ page = false, need = 0, avail = 0, touched = false, was = false } = {}) {
  if (!page) return false;
  if (touched) return !!was;
  return need > 0 && need <= avail + 1;
}

/**
 * Two-column popups (A200), the step after duoMode: a popup that still scrolls puts its details side by side.
 * The screen setting popupCols is "auto" (only with the side status bar, the iPhone Duo), "on" or "off".
 * Below COLS_MIN px of content width two columns get too narrow for the buttons in them, so a small iPhone
 * stays single-column even when it is switched on.
 */
export const COLS_MIN = 360;
export function colsOn(setting = "auto", rail = null) {
  if (setting === "on") return true;
  if (setting === "off") return false;
  return !!rail;
}
export function colsStep({ on = false, width = 0, overflows = false, always = false, touched = false } = {}) {
  // always: a popup that wants its two columns from the start (the room tiles). Otherwise only when it would
  // scroll, and never after a tap in it: a list that opens must not rearrange the whole popup.
  return !!on && width >= COLS_MIN && (!!always || (!touched && !!overflows));
}

/** Favourites grid columns (A198): as many 68 px columns as fit, but always an even number, at least 2. */
export const FAV_MIN = 68;
export function favCols(width, gap = 12, min = FAV_MIN) {
  let n = Math.floor((width + gap) / (min + gap));
  if (n % 2) n -= 1;
  return Math.max(2, n);
}

/** Sets an even column count on a favourites grid, unless fitting or a fixed count has set one. */
export function applyFavCols(grid) {
  if (!grid?.classList.contains("hp-favgrid") || !grid.isConnected) return;
  if (grid.classList.contains("hp-fit") || grid.dataset.fixedCols) return;
  const W = grid.clientWidth;
  if (!W) return;
  const gap = parseFloat(getComputedStyle(grid).columnGap) || 12;
  const tpl = `repeat(${favCols(W, gap)}, minmax(0, 1fr))`;
  if (grid.style.gridTemplateColumns !== tpl) grid.style.gridTemplateColumns = tpl;
}

/** Keeps a favourites grid at an even column count while it lives. */
export function watchFavCols(grid) {
  if (typeof ResizeObserver === "undefined" || !grid?.classList.contains("hp-favgrid")) return;
  new ResizeObserver(() => applyFavCols(grid)).observe(grid);
}

/** Height left for el inside the scroller, after what sits above and below it. */
function spaceFor(scroller, el) {
  const sTop = scroller.getBoundingClientRect().top - scroller.scrollTop;
  const top = el.getBoundingClientRect().top - sTop;
  let padBottom = 0;
  for (let node = el.parentElement; node; node = node.parentElement) {
    padBottom += parseFloat(getComputedStyle(node).paddingBottom) || 0;
    if (node === scroller) break;
  }
  // What follows the element (edit tools, more sections), not the empty space below it.
  const bottom = el.getBoundingClientRect().bottom;
  let last = bottom;
  for (let node = el; node && node !== scroller; node = node.parentElement) {
    for (let sib = node.nextElementSibling; sib; sib = sib.nextElementSibling) {
      const r = sib.getBoundingClientRect();
      if (r.height) last = Math.max(last, r.bottom);
    }
  }
  return scroller.clientHeight - top - padBottom - (last - bottom);
}

/**
 * Height for el down to the bar at the bottom, for a page that does not scroll. In the Sidebar layout the main
 * side keeps a lot of room below for scrolling past the bar; `hp-fitted` drops it (taken off again by the caller
 * when the page has to scroll after all).
 */
function spaceToDock(scroller, el) {
  scroller.classList.toggle("hp-fitted", scroller.classList.contains("hp-side-main"));
  const H = spaceFor(scroller, el);
  const dock = scroller.getRootNode().querySelector?.(".hp-dock");
  const root = scroller.getRootNode();
  const top = (b) => (b?.getClientRects().length ? b.getBoundingClientRect().top : Infinity);
  // The now-playing strip sits over the bar: the page ends above it.
  const dockTop = Math.min(top(dock), top(root.querySelector?.(".hp-mini:not([hidden])")));
  return Math.min(H, dockTop - 12 - el.getBoundingClientRect().top);
}

/** Camera wall: the number of columns that shows every camera (16:9) as big as possible, without scrolling. */
function fitCamWall(scroller, wall) {
  wall.style.removeProperty("grid-template-columns");
  wall.style.removeProperty("max-width");
  if (window.innerWidth < NARROW) return;
  const n = wall.children.length;
  const gap = parseFloat(getComputedStyle(wall).rowGap) || 12;
  const W = wall.parentElement.clientWidth;
  const H = spaceFor(scroller, wall);
  if (H < 120) return;
  let best = { c: 1, w: 0 };
  for (let c = 1; c <= Math.min(n, 6); c++) {
    const rows = Math.ceil(n / c);
    const byWidth = (W - gap * (c - 1)) / c;
    const byHeight = ((H - gap * (rows - 1)) / rows) * 16 / 9;
    const w = Math.min(byWidth, byHeight);
    if (w > best.w + 1) best = { c, w };
  }
  wall.style.gridTemplateColumns = `repeat(${best.c}, minmax(0, 1fr))`;
  // Limited by height: narrower and centred, so the cards keep their shape.
  const width = best.c * best.w + gap * (best.c - 1);
  if (width < W - 2) wall.style.maxWidth = `${Math.floor(width)}px`;
}

/** Energy page on a tablet: exactly the height that is left, chart and list share it. */
function fitEnergy(scroller, el) {
  el.classList.remove("fit");
  el.style.removeProperty("height");
  if (window.innerWidth < NARROW || window.innerHeight < 560) return;
  const H = spaceToDock(scroller, el);
  if (H < 360) return scroller.classList.remove("hp-fitted");
  el.classList.add("fit");
  el.style.height = `${Math.floor(H)}px`;
}

// Rooms tab, "Fit to screen": compact room rows, as many columns and as tall as the screen allows.
const ROOM_H = 58; // a compact row at scale 1
const ROOM_W = 230; // ... and the width it looks right at
const ROOM_MIN_H = 40; // lowest row; below that the list scrolls
const ROOM_MAX_H = 110;
const ROOM_MIN_W = 150;

/**
 * Columns, row height and scale for `counts` rooms per floor in a W×H box. `headH` is the height of all floor
 * headings together, `heads` how many there are (each is a grid row of its own). `scroll`: even the smallest
 * rows do not fit.
 */
export function planRoomsFit(counts, W, H, { heads = 0, headH = 0, gap = 8, cols = 0 } = {}) {
  const n = counts.reduce((a, b) => a + b, 0);
  if (!n || W <= 0 || H <= 0) return null;
  const maxC = Math.max(1, Math.min(n, Math.floor((W + gap) / (ROOM_MIN_W + gap))));
  // A column count chosen by hand is kept, even where the rows end up narrower than they would be
  // otherwise: that is what choosing it means. Only the row height is still worked out (#107).
  const from = cols > 0 ? cols : 1;
  const to = cols > 0 ? cols : maxC;
  let best = null;
  for (let c = from; c <= to; c++) {
    const rows = counts.reduce((a, k) => a + Math.ceil(k / c), 0);
    const w = (W - gap * (c - 1)) / c;
    const rh = (H - headH - gap * (rows + heads - 1)) / rows;
    const score = Math.min(rh, w * (ROOM_H / ROOM_W)); // as big as possible, without flat or skinny rows
    if (!best || score > best.score + 0.5) best = { c, w, rh, score };
  }
  const scroll = best.rh < ROOM_MIN_H;
  const rh = Math.max(ROOM_MIN_H, Math.min(ROOM_MAX_H, best.rh));
  const scale = Math.max(0.7, Math.min(1.35, rh / ROOM_H, best.w / ROOM_W));
  return { cols: best.c, rowH: Math.floor(rh), scale: Math.round(scale * 100) / 100, scroll };
}

function fitRooms(scroller, box, fixed = 0) {
  for (const p of ["grid-template-columns", "--hp-fr-h", "--hp-fr-s"]) box.style.removeProperty(p);
  box.classList.remove("sized");
  if (window.innerWidth < NARROW) return; // a small window: compact rows that scroll
  const heads = [...box.children].filter((el) => el.classList.contains("hp-rooms-floor"));
  const counts = [];
  for (const el of box.children) {
    if (el.classList.contains("hp-rooms-floor")) counts.push(0);
    else if (counts.length) counts[counts.length - 1]++;
    else counts.push(1);
  }
  const headH = heads.reduce((a, el) => a + el.getBoundingClientRect().height + (parseFloat(getComputedStyle(el).marginTop) || 0), 0);
  const gap = parseFloat(getComputedStyle(box).rowGap) || 8;
  const H = spaceToDock(scroller, box) - 2;
  const plan = planRoomsFit(counts.filter(Boolean), box.clientWidth, H, { heads: heads.length, headH, gap, cols: fixed });
  if (!plan || plan.scroll) scroller.classList.remove("hp-fitted");
  if (!plan) return;
  box.style.gridTemplateColumns = `repeat(${plan.cols}, minmax(0, 1fr))`;
  box.style.setProperty("--hp-fr-h", `${plan.rowH}px`);
  box.style.setProperty("--hp-fr-s", String(plan.scale));
  box.classList.add("sized");
}

// Tile size per device: "auto" fills the screen (fewer tiles, bigger tiles, no scrolling); s/m/l is a fixed size.
// [width, height] factors: Small fits one more column than Medium but stays almost as tall, so it does not look squeezed.
// Compact: one column more than Medium on a wall tablet (4 instead of 3 next to the panel), still easy to read.
const SCALE = { s: [0.82, 0.93], c: [0.93, 0.88], m: [1, 1], l: [1.25, 1.25] };
const MAX_H = 240; // auto: tallest card
const MAX_W = 340; // auto: widest card

// Tile height per device on top of the size: lower cards fit one more row.
export const HEIGHTS = { normal: 1, low: 0.92, lower: 0.85 };

/**
 * "Fill screen": columns and card height for these items in a W×H box. `cols` fixes the number of columns
 * (only the height is worked out); otherwise the count that gives the most balanced cards. `scroll`: even the
 * lowest cards do not fit, so the page scrolls a little.
 */
export function planTiles(items, W, H, { gap = 12, cols = 0, sepH = 0, even = false } = {}) {
  if (!items.length || W <= 0 || H < MIN_H) return null;
  const cFrom = cols || Math.max(1, Math.floor((W + gap) / (MAX_W + gap)));
  const cTo = cols || Math.max(cFrom, Math.floor((W + gap) / (MIN_W + gap)));
  let best = null;
  for (let c = cFrom; c <= cTo; c++) {
    // Favourites take 2 or 4 columns each: an odd count leaves one empty (A198).
    if (even && !cols && c % 2 && cTo > 1) continue;
    const w = (W - gap * (c - 1)) / c;
    const { rows, seps } = placeRows(items, c);
    // Separator rows are only as high as a heading (sepH, measured), the rest share what is left.
    const low = sepH > 0 ? seps.length : 0;
    const h = Math.min(MAX_H, (H - gap * (rows - 1) - low * sepH) / Math.max(1, rows - low));
    if (h < MIN_H) continue;
    const score = Math.min(w * 0.85, h); // balanced cards beat flat or skinny ones
    if (!best || score > best.score) best = { c, w, h, score };
  }
  // Too much for one screen: as small as sensible, then it scrolls a little.
  if (!best) {
    const c = even && !cols && cTo % 2 && cTo > 1 ? cTo - 1 : cTo;
    return { c, w: (W - gap * (c - 1)) / c, h: MIN_H, scroll: true };
  }
  return { c: best.c, w: best.w, h: best.h, scroll: false };
}

/** A fixed number of columns per device (A89): 2 to 6, anything else is "auto" (0). */
/**
 * The column choice for a view (#77, #107): "home" takes tileCols, "room" (a single room) tileColsRoom
 * and "rooms" (the Rooms tab with every room card) tileColsRooms. Both of those fall back to tileCols
 * until they are set, so a choice made before holds everywhere it used to.
 */
export const colsFor = (dev, view) => {
  if (view === "room" || view === true) return dev?.tileColsRoom ?? dev?.tileCols ?? "auto";
  if (view === "rooms") return dev?.tileColsRooms ?? dev?.tileCols ?? "auto";
  return dev?.tileCols ?? "auto";
};

export const fixedCols = (v) => (Number.isInteger(Number(v)) && Number(v) >= 2 && Number(v) <= 6 ? Number(v) : 0);

/**
 * The height of a room card when the Rooms tab is set to a number of rows (A237, #160): the height that is left
 * below the page's top and one floor heading, shared by the rows and the gaps between them. A floor with its
 * pictures then fills one screen. Never below `min`, so a card keeps room for its name and buttons.
 */
export function roomRowHeight(avail, rows, { headH = 0, gap = 12, min = 96 } = {}) {
  const n = Math.max(1, Math.round(Number(rows) || 1));
  const h = (avail - headH - gap * (n - 1)) / n;
  return Math.max(min, Math.floor(Number.isFinite(h) ? h : min));
}

export function fitToScreen(main, { editing = false, size = "auto", height = "normal", cols = "auto", colsRoom = cols, colsRooms = cols, roomRows = 0 } = {}) {
  const scroller = main.querySelector(".hp-side-main") || main.querySelector(".hp-layout");
  // The room list on the left reaches down to the bottom of the screen.
  if (scroller) scroller.style.setProperty("--hp-avail", `${scroller.clientHeight}px`);
  scroller?.classList.remove("hp-fitted");
  const wall = scroller?.querySelector(".hp-camwall:not(.edit)");
  if (wall) return fitCamWall(scroller, wall);
  // The Rooms tab has a column count of its own (#77, #107). The views that do not fit to the screen
  // are laid out by the stylesheet, so a fixed count is set here rather than there.
  const rooms = scroller?.querySelector(".hp-rooms-all");
  if (rooms) {
    const fixed = fixedCols(colsRooms);
    rooms.style.removeProperty("grid-template-columns");
    if (rooms.classList.contains("fit")) return fitRooms(scroller, rooms, fixed);
    if (fixed) rooms.style.gridTemplateColumns = `repeat(${fixed}, minmax(0, 1fr))`;
    // A fixed number of rows of room cards (A237): their height from what is visible.
    rooms.classList.remove("rowsfit");
    rooms.style.removeProperty("--hp-roomcard-h");
    const rows = Number(roomRows) || 0;
    if (rows > 0 && rooms.classList.contains("cards")) {
      const head = rooms.querySelector(".hp-rooms-floor");
      const top = rooms.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const gap = parseFloat(getComputedStyle(rooms).rowGap) || 12;
      const pad = parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
      const hgt = roomRowHeight(scroller.clientHeight - top - pad, rows, { headH: head ? head.getBoundingClientRect().height + gap : 0, gap });
      rooms.style.setProperty("--hp-roomcard-h", `${hgt}px`);
      rooms.classList.add("rowsfit");
    }
    return undefined;
  }
  const energy = scroller?.querySelector(".hp-energy");
  if (energy) return fitEnergy(scroller, energy);
  const grid = scroller?.querySelector(".hp-overview, .hp-room-view .hp-items.grid");
  if (!grid) return;
  for (const p of ["grid-template-columns", "--hp-tile-h", "--hp-tile-min"]) grid.style.removeProperty(p);
  grid.classList.remove("hp-fit", "tight", "tighter", "roomy");
  delete grid.dataset.fixedCols;
  applyFavCols(grid);
  if (window.innerWidth < NARROW) return; // phones keep scrolling (the sidebar layout is narrower, but still a tablet)

  const auto = !SCALE[size];
  let cs = getComputedStyle(grid);
  if (!auto) {
    const [kw, k] = SCALE[size];
    const kh = k * (HEIGHTS[height] || 1);
    const tileH = Math.round(parseFloat(cs.getPropertyValue("--hp-tile-h")) * kh);
    grid.style.setProperty("--hp-tile-min", `${Math.round(parseFloat(cs.getPropertyValue("--hp-tile-min")) * kw)}px`);
    grid.style.setProperty("--hp-tile-h", `${tileH}px`);
    grid.classList.toggle("roomy", kh > 1);
    // Low cards get the tighter padding and smaller icons, so nothing is cut off.
    if (kh < 1) grid.classList.add("hp-fit");
    grid.classList.toggle("tight", tileH < 112);
    grid.classList.toggle("tighter", tileH < 96);
    cs = getComputedStyle(grid);
  }
  // A fixed number of columns, also while editing and with a fixed size (then the height stays as chosen).
  const n = fixedCols(grid.closest(".hp-room-view") ? colsRoom : cols);
  if (n) { grid.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`; grid.dataset.fixedCols = String(n); }
  applySepRows(grid);
  // A fixed size is kept as chosen, even if that means scrolling; only "fill screen" fits everything.
  if (editing || !auto) return;

  const gap = parseFloat(cs.rowGap) || 12;
  const W = grid.clientWidth;
  const H = spaceFor(scroller, grid);
  const items = gridItems(grid);
  const sep = grid.querySelector(":scope > .hp-sep");
  const best = planTiles(items, W, H, { gap, cols: n, sepH: sep ? sep.getBoundingClientRect().height : 0, even: grid.classList.contains("hp-favgrid") });
  if (!best) return;

  grid.style.gridTemplateColumns = `repeat(${best.c}, minmax(0, 1fr))`;
  applySepRows(grid);
  grid.style.setProperty("--hp-tile-h", `${Math.floor(best.h)}px`);
  grid.classList.add("hp-fit");
  grid.classList.toggle("tight", best.h < 112 || best.w < 150);
  grid.classList.toggle("tighter", best.h < 96 || best.w < 128);
  grid.classList.toggle("roomy", best.h >= 150 && best.w >= 190);
}
