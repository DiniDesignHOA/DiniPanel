// iPhone Duo (A199, A201): the status bar runs down the side of the screen at the top, and since A198 every
// popup starts below it. Each kind of popup has a fixed place there (duoMode in fit.js), so the same popup
// always looks the same: most stay a window below the status bar; a few that asked for it (a room, the
// overviews, the weather) become a full page with their title next to the status bar, and their picture (a
// ring, a dial) next to it too. Normal iPhones, tablets and every screen without the side status bar never
// get here.
import { h } from "./util.js";
import { duoMode, duoClear, colsOn, colsStep } from "./fit.js";

/** The square next to the status bar, in px, and how much a small picture may grow to fill it. */
const HERO = 140;
const GROW = 1.6;
const OUT = new Set(["settings", "small"]);

const railOf = (ctx) => (ctx.classList?.contains("rail-right") ? "right" : ctx.classList?.contains("rail-left") ? "left" : null);

/**
 * Watches one popup (from openSheet). opts: { page, cols, hero, hide, onStep }. page: on the Duo this popup is a full
 * page with its title next to the status bar, otherwise it stays a window. hero: a selector for the picture in
 * the popup's body that goes up there too (looked up when needed, so content added after openSheet counts).
 * hide: selectors in the body that go away while the picture sits up top. onStep(step): for anything else a
 * popup wants to move.
 * Returns a stop function, or null for popups that never move (settings, small questions).
 */
export function duoSheet(ctx, api, backdrop, opts = {}) {
  const sheet = api.el;
  const { head, body } = api;
  if ([...OUT].some((c) => sheet.classList.contains(c))) return null;
  const box = h("div", { class: "duo-hero" });
  let step = 0;
  let clear = false; // see setClear below
  // The tall head (X on top, title at the bottom, as high as the status bar) only where the page reaches up
  // next to the status bar or carries its picture up there. A page with little in it that fits below the
  // status bar keeps the head of a window, else a gap the height of the status bar sat above its title.
  const syncHead = () => head.classList.toggle("duo-head", step >= 2 || (step === 1 && !clear));
  let hero = null; // the moved picture
  let mark = null; // where it came from
  let from = null; // the element it came from
  let tint = false; // whether we set --c on it

  const overflows = () => body.scrollHeight > body.clientHeight + 1;
  const findHero = () => {
    if (!opts.hero) return null;
    for (const el of body.querySelectorAll(opts.hero)) if (!el.closest("[hidden]")) return el;
    return null;
  };
  const setStep = (s) => {
    if (s === step) return;
    step = s;
    backdrop.classList.toggle("duo-page", s >= 1);
    syncHead();
    opts.onStep?.(s);
  };
  const unhide = () => body.querySelectorAll(".duo-hidden").forEach((el) => el.classList.remove("duo-hidden"));
  const putBack = () => {
    if (!hero) return;
    hero.style.removeProperty("scale");
    if (tint) hero.style.removeProperty("--c");
    if (mark?.isConnected) mark.replaceWith(hero);
    else hero.remove();
    mark?.remove();
    from?.classList.remove("duo-from");
    hero = mark = from = null;
    tint = false;
  };
  // Moves the picture up (again: the weather popup draws its body anew) and shows the box only while the
  // part of the popup it came from is visible (the player hides its cover on the remote tab).
  const placeHero = () => {
    const el = findHero();
    if (el && el !== hero) {
      putBack();
      from = el.parentElement;
      mark = document.createComment("duo");
      el.before(mark);
      from?.classList.add("duo-from");
      box.append(el);
      if (!box.isConnected) head.prepend(box);
      hero = el;
      // Fit it into the square: the thermostat dial shrinks, the person's picture grows. Pointer maths uses
      // getBoundingClientRect, so dragging keeps working at any scale.
      const w = el.offsetWidth || HERO;
      const ht = el.offsetHeight || HERO;
      const s = Math.min(HERO / w, HERO / ht, GROW);
      if (Math.abs(s - 1) > 0.01) el.style.scale = s.toFixed(3);
    } else if (hero && !mark?.isConnected && !el) {
      putBack();
    }
    // Only touch what changes: a class set again would wake the observer below and keep it busy.
    if (opts.hide) body.querySelectorAll(opts.hide).forEach((x) => { if (!x.classList.contains("duo-hidden")) x.classList.add("duo-hidden"); });
    // The overview rings take their colour from the block they came from, and that changes with the state.
    if (hero && from?.isConnected) {
      const c = getComputedStyle(from).getPropertyValue("--c").trim();
      if (c && hero.style.getPropertyValue("--c") !== c) { hero.style.setProperty("--c", c); tint = true; }
    }
    const away = !hero || !mark?.isConnected || !!mark.parentElement?.closest("[hidden]");
    box.hidden = away;
    head.classList.toggle("duo-hero-on", !away);
  };
  // A page that fits below the status bar stays below it, without the gap for it in the head (duo-clear).
  const setClear = (c) => {
    if (c === clear) return;
    clear = c;
    backdrop.classList.toggle("duo-clear", c);
    syncHead();
  };
  const reset = () => {
    putBack();
    box.remove();
    unhide();
    head.classList.remove("duo-hero-on");
    setClear(false);
    setStep(0);
  };

  // Step 3 (A200): still scrolling, so the details go side by side. Only CSS (.hp-cols in styles.js).
  // opts.cols: side by side from the start next to the status bar. After the first tap nothing switches over.
  let cols = false;
  let touched = false;
  const touch = () => { touched = true; };
  sheet.addEventListener("pointerdown", touch, true);
  const setCols = (c) => {
    if (c === cols) return;
    cols = c;
    backdrop.classList.toggle("hp-cols", c);
  };
  const contentWidth = () => {
    const cs = getComputedStyle(body);
    return body.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  };

  // The popup's height with everything in it, and the room for it below the status bar.
  const fullHeight = () => sheet.offsetHeight - body.clientHeight + body.scrollHeight;
  const roomBelow = () => {
    const railH = parseFloat(getComputedStyle(ctx).getPropertyValue("--hp-rail-h")) || 164;
    return backdrop.clientHeight - railH - (parseFloat(getComputedStyle(backdrop).paddingBottom) || 0);
  };

  const measure = () => {
    if (!sheet.isConnected) return;
    const rail = railOf(ctx);
    const on = colsOn(ctx.settings?.device?.popupCols, rail);
    if (!on) setCols(false);
    if (!rail) {
      if (step) reset();
    } else if (opts.page) {
      // The picture may come a little later (the weather draws its body anew), so look for it each time. Once
      // up there it stays up while the popup is open, and placeHero takes care of it coming and going.
      if (step === 2 || duoMode({ rail, page: true, hasHero: !!findHero() }) === 2) {
        setStep(2);
        placeHero();
      } else {
        setStep(1);
      }
    }
    if (on && !cols && colsStep({ on, width: contentWidth(), overflows: overflows(), always: !!opts.cols && !!rail, touched })) setCols(true);
    if (rail && step >= 1) setClear(duoClear({ page: true, need: fullHeight(), avail: roomBelow(), touched, was: clear }));
  };

  let queued = 0;
  const schedule = () => {
    if (queued) return;
    queued = requestAnimationFrame(() => { queued = 0; measure(); });
  };
  const mo = new MutationObserver(schedule);
  mo.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
  // The host gets or loses the rail class when the Duo is opened or closed.
  const host = new MutationObserver(schedule);
  if (ctx instanceof Node) host.observe(ctx, { attributes: true, attributeFilter: ["class"] });
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
  ro?.observe(backdrop);
  // Two frames after opening the content is laid out; charts and forecasts come a little later.
  requestAnimationFrame(() => requestAnimationFrame(schedule));
  const timers = [1000, 2500].map((ms) => setTimeout(schedule, ms));
  return () => {
    sheet.removeEventListener("pointerdown", touch, true);
    mo.disconnect();
    host.disconnect();
    ro?.disconnect();
    timers.forEach(clearTimeout);
    if (queued) cancelAnimationFrame(queued);
  };
}
