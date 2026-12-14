// Modes: the switches and helpers someone uses as modes (guest, party, cleaning) behind one chip on Home.
// Nothing is guessed here: the modes are picked by hand (Settings → Home → Status chips, or Customise
// in the popup) and kept as a panel setting, in the order they were sorted into.
import { h, icon, domainOf, entityName, toggleSwitch, fmtState } from "./util.js";
import { isOn } from "./model.js";
import { entityIcon, stateText, confirmFirst } from "./domains.js";
import { openSheet, addDialog } from "./dialogs.js";
import { sortable } from "./drag.js";
import { btn } from "./popkit.js";
import { t } from "./i18n.js";

/**
 * Things that switch on and off (helpers and switches), dropdowns (input_select, select; #83) and date and
 * time helpers (input_datetime; A264, #191), like the start and end of a holiday.
 */
export const MODE_DOMAINS = ["input_boolean", "switch", "input_select", "select", "input_datetime"];
const DROPDOWN = ["input_select", "select"];
export const isDropdown = (id) => DROPDOWN.includes(domainOf(id));
export const isDatetime = (id) => domainOf(id) === "input_datetime";
/** Only a switch can have helpers under it: one that is on opens them. */
export const canParent = (id) => ["input_boolean", "switch"].includes(domainOf(id));

/** Every picked mode, helpers under another mode included, in their order. */
export const allModeIds = (s) => (s?.modes || []).filter((id) => typeof id === "string" && MODE_DOMAINS.includes(domainOf(id)));

/**
 * The helpers under each mode (A264): { parent: [kids] }, only those that are picked and whose parent is a
 * picked switch, each kid under one parent only, never under itself.
 */
export function modeKids(s) {
  const all = new Set(allModeIds(s));
  const seen = new Set();
  const out = {};
  for (const [parent, kids] of Object.entries(s?.modeKids || {})) {
    if (!all.has(parent) || !canParent(parent) || !Array.isArray(kids)) continue;
    const list = kids.filter((k) => k !== parent && all.has(k) && !seen.has(k));
    list.forEach((k) => seen.add(k));
    if (list.length) out[parent] = list;
  }
  // A parent that is itself under another one stands on its own again: only one level.
  for (const k of seen) delete out[k];
  return out;
}

/** The parent of each helper under a mode: { kid: parent }. */
export const parentOf = (s) => Object.fromEntries(Object.entries(modeKids(s)).flatMap(([p, ks]) => ks.map((k) => [k, p])));

/**
 * The modes of this panel on the first level, in their order (helpers under a mode are not counted twice);
 * anything else that found its way into the setting is left out.
 */
export const modeIds = (s) => {
  const under = parentOf(s);
  return allModeIds(s).filter((id) => !under[id]);
};

/** The helpers under a mode show while it is on, or when they were opened with the arrow. */
export const kidsShown = (parentOn, opened) => !!parentOn || !!opened;

/** Which field a date and time helper needs: "date", "time" or both ("datetime-local"); Safari 15 has all three. */
export function datetimeKind(st) {
  const a = st?.attributes || {};
  const date = a.has_date !== false;
  const time = a.has_time === true || (a.has_time == null && /\d:\d/.test(st?.state || ""));
  if (date && time) return "datetime-local";
  return time && !date ? "time" : date ? "date" : "time";
}

/** The helper's state as the field wants it: "2026-12-20", "08:30" or "2026-12-20T08:30". Empty while unknown. */
export function datetimeValue(st) {
  const s = String(st?.state || "");
  if (!/\d/.test(s) || ["unknown", "unavailable"].includes(s)) return "";
  const kind = datetimeKind(st);
  const date = (s.match(/\d{4}-\d{2}-\d{2}/) || [""])[0];
  const time = (s.match(/\d{2}:\d{2}/) || [""])[0];
  if (kind === "date") return date;
  if (kind === "time") return time;
  return date && time ? `${date}T${time}` : "";
}

/** The fields for input_datetime.set_datetime from the field's value; null for an empty or broken value. */
export function datetimeService(st, value) {
  const v = String(value || "");
  const kind = datetimeKind(st);
  if (kind === "date") return /^\d{4}-\d{2}-\d{2}$/.test(v) ? { date: v } : null;
  if (kind === "time") return /^\d{2}:\d{2}(:\d{2})?$/.test(v) ? { time: v.length === 5 ? `${v}:00` : v } : null;
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2})?$/.exec(v);
  return m ? { datetime: `${m[1]} ${m[2]}${m[3] || ":00"}` } : null;
}

/**
 * The modes that are really there and which of them are on: { ids, on }, or null when none of the picked
 * ones exists any more (then Home shows no chip at all). One that can't be reached stays in the list,
 * but doesn't count as on.
 */
export function modesSummary(hass, ids) {
  const live = (ids || []).filter((id) => hass?.states?.[id]);
  if (!live.length) return null;
  // A dropdown is never "on": it shows its option instead. A date or time is never on either.
  return { ids: live, on: live.filter((id) => !isDropdown(id) && !isDatetime(id) && isOn(hass.states[id])), picks: live.filter(isDropdown) };
}

/** What the chip says: all off, the name of the only one that is on, or how many are on. */
export function modesText(hass, sum) {
  if (!sum) return "";
  // Nothing switched on: the option of each dropdown (two at most), if there are any.
  const picks = (sum.picks || []).filter((id) => !["unavailable", "unknown"].includes(hass.states[id]?.state))
    .map((id) => fmtState(hass, hass.states[id]) || hass.states[id].state);
  if (!sum.on.length && picks.length) return picks.slice(0, 2).join(" · ");
  if (!sum.on.length) return t("all_off");
  return sum.on.length === 1 ? entityName(hass, sum.on[0]) : t("n_on", { n: sum.on.length });
}

/** The modes popup: one line per mode with its state and a switch, and a way to pick them. */
export function openModes(ctx) {
  const sheet = openSheet(ctx, { title: t("modes"), cls: "qsheet" });
  const sub = h("div", { class: "hp-sheet-sub" });
  sheet.el.querySelector(".hp-sheet-titles").append(sub);
  const list = h("div", { class: "hp-qlist" });
  const edit = btn("mdi:pencil-outline", t("customise"));
  // Picking or sorting shows here right away, not only with the next state from Home Assistant.
  edit.addEventListener("click", () => openModesEdit(ctx, () => draw(ctx.hass)));
  sheet.body.append(list, h("div", { class: "hp-sheet-actions" }, edit));

  let rows = [];
  let sig = null;
  const opened = new Set(); // modes whose helpers were opened with the arrow
  const here = (hass) => modeIds(ctx.settings.s).filter((id) => hass.states[id]);
  const kidsHere = (hass, id) => (modeKids(ctx.settings.s)[id] || []).filter((k) => hass.states[k]);
  const lineOf = (hass, id) => (isDropdown(id) ? dropdownRow(hass, id) : isDatetime(id) ? datetimeRow(hass, id) : switchRow(hass, id));
  const build = (hass) => {
    rows = here(hass).flatMap((id) => {
      const el = lineOf(hass, id);
      const kids = kidsHere(hass, id);
      if (!kids.length) return [el];
      // Helpers under a mode: indented below it, folded until the mode is on or the arrow opens them.
      const kidEls = kids.map((k) => { const r = lineOf(hass, k); r.classList.add("hp-mode-kid"); return r; });
      const arrow = h("button", { class: "hp-round ghost small hp-mode-more", "aria-label": t("modes_more") }, icon("mdi:chevron-down"));
      arrow.addEventListener("click", (e) => {
        e.stopPropagation();
        if (opened.has(id)) opened.delete(id); else opened.add(id);
        el.upd(ctx.hass);
      });
      el.querySelector(".hp-qrow-text").after(arrow);
      const own = el.upd;
      el.upd = (hs) => {
        own(hs);
        const show = kidsShown(isOn(hs.states[id]), opened.has(id));
        arrow.classList.toggle("open", show);
        // The arrow only matters while the mode is off: on, the helpers show anyway.
        arrow.hidden = isOn(hs.states[id]);
        kidEls.forEach((k) => { k.hidden = !show; });
      };
      return [el, ...kidEls];
    });
    list.replaceChildren(...(rows.length ? rows : [h("div", { class: "hp-qempty" }, t("modes_empty"))]));
  };
  const switchRow = (hass, id) => {
      const ic = icon(entityIcon(hass, hass.states[id]));
      const state = h("small", {});
      const sw = toggleSwitch(isOn(hass.states[id]), () => { if (confirmFirst(ctx, id)) ctx.hass.callService(domainOf(id), "toggle", { entity_id: id }); });
      const el = h("div", { class: "hp-qrow", role: "button", tabindex: "0" },
        h("span", { class: "hp-qrow-ic" }, ic),
        h("div", { class: "hp-qrow-text" }, h("b", {}, entityName(hass, id)), state), sw);
      el.addEventListener("click", (e) => {
        if (e.target.closest(".hp-switch")) return;
        ctx.openDetails(id);
      });
      el.upd = (hs) => {
        const st = hs.states[id];
        const on = isOn(st);
        ic.icon = entityIcon(hs, st);
        state.textContent = stateText(hs, st);
        el.classList.toggle("on", on);
        sw.update(on);
      };
      return el;
  };
  // A date and time helper: its name, the value as Home Assistant says it, and a field to set it.
  const datetimeRow = (hass, id) => {
    const st0 = hass.states[id];
    const state = h("small", {});
    const field = h("input", { class: "hp-input hp-mode-dt", type: datetimeKind(st0), "aria-label": entityName(hass, id) });
    field.addEventListener("change", () => {
      const data = datetimeService(ctx.hass.states[id], field.value);
      if (data) ctx.hass.callService("input_datetime", "set_datetime", { entity_id: id, ...data });
    });
    const el = h("div", { class: "hp-qrow hp-mode-datetime" },
      h("span", { class: "hp-qrow-ic" }, icon(entityIcon(hass, st0))),
      h("div", { class: "hp-qrow-text" }, h("b", {}, entityName(hass, id)), state), field);
    el.upd = (hs) => {
      const st = hs.states[id];
      state.textContent = stateText(hs, st);
      // Not while it is being typed into.
      const v = datetimeValue(st);
      if (field.value !== v && field !== field.getRootNode().activeElement) field.value = v;
    };
    return el;
  };
  // A dropdown: its name and option, and every option as a chip to pick (the current one lit).
  const dropdownRow = (hass, id) => {
    const state = h("small", {});
    const chips = h("div", { class: "hp-modes hp-pk-chips hp-mode-opts" });
    const el = h("div", { class: "hp-qrow hp-mode-select" },
      h("span", { class: "hp-qrow-ic" }, icon(entityIcon(hass, hass.states[id]))),
      h("div", { class: "hp-qrow-text" }, h("b", {}, entityName(hass, id)), state, chips));
    let optSig = null;
    el.upd = (hs) => {
      const st = hs.states[id];
      state.textContent = stateText(hs, st);
      const opts = st?.attributes.options || [];
      if (opts.join("|") !== optSig) {
        optSig = opts.join("|");
        chips.replaceChildren(...opts.map((o) => {
          const b = h("button", { class: "hp-chip", dataset: { opt: o } }, hs.formatEntityAttributeValue?.(st, "options", o) || o);
          b.addEventListener("click", () => ctx.hass.callService(domainOf(id), "select_option", { entity_id: id, option: o }));
          return b;
        }));
      }
      chips.querySelectorAll(".hp-chip").forEach((b) => b.classList.toggle("active", b.dataset.opt === st?.state));
    };
    return el;
  };
  const draw = (hass) => {
    // Something picked or sorted in Customise: build the lines again.
    const next = `${here(hass).join()}|${JSON.stringify(modeKids(ctx.settings.s))}`;
    if (next !== sig) {
      sig = next;
      build(hass);
    }
    rows.forEach((r) => r.upd(hass));
    sub.textContent = modesText(hass, modesSummary(hass, modeIds(ctx.settings.s)));
  };
  draw(ctx.hass);
  sheet.updaters.push(draw);
  return sheet;
}

/** Picking the modes: drag to sort, minus removes one, "Add devices" brings switches and helpers in. */
export function openModesEdit(ctx, onChange = () => {}) {
  const sheet = openSheet(ctx, { title: t("modes_pick"), subtitle: t("modes"), cls: "tall" });
  // The box is "editing" on its own, so the handles show and dragging sorts, popup or not.
  const list = h("div", { class: "hp-add-list editing" });
  const save = (fn) => {
    ctx.settings.update((x) => { x.modes = fn(allModeIds(x)); });
    draw();
    onChange();
  };
  // "Belongs to" (A264): which switch a helper sits under; kept as modeKids next to modes.
  const setParent = (id, parent) => {
    ctx.settings.update((x) => {
      const kids = {};
      for (const [p, ks] of Object.entries(modeKids(x))) {
        const rest = ks.filter((k) => k !== id);
        if (rest.length) kids[p] = rest;
      }
      if (parent) kids[parent] = [...(kids[parent] || []), id];
      x.modeKids = kids;
    });
    draw();
    onChange();
  };
  function draw() {
    const hass = ctx.hass;
    const s = ctx.settings.s;
    const under = parentOf(s);
    const kids = modeKids(s);
    list.replaceChildren();
    for (const id of allModeIds(s)) {
      const st = hass.states[id];
      const minus = h("button", { class: "hp-round ghost", "aria-label": t("remove") }, icon("mdi:minus"));
      minus.addEventListener("click", () => {
        if (under[id] || kids[id]) {
          ctx.settings.update((x) => {
            const next = {};
            for (const [p, ks] of Object.entries(modeKids(x))) {
              if (p === id) continue;
              const rest = ks.filter((k) => k !== id);
              if (rest.length) next[p] = rest;
            }
            x.modeKids = next;
          });
        }
        save((all) => all.filter((x) => x !== id));
      });
      // A switch with helpers under it keeps them; anything else can go under a switch.
      const parents = allModeIds(s).filter((p) => p !== id && canParent(p) && !under[p]);
      const pick = !kids[id] && parents.length ? h("select", { class: "hp-select hp-mode-parent", "aria-label": t("modes_under") },
        h("option", { value: "" }, t("modes_under_none")),
        ...parents.map((p) => h("option", { value: p, selected: under[id] === p }, `${t("modes_under")} ${entityName(hass, p)}`))) : null;
      pick?.addEventListener("change", () => setParent(id, pick.value || null));
      const row = h("div", { class: `hp-add-row${under[id] ? " hp-mode-kid" : ""}`, dataset: { key: id } },
        h("span", { class: "hp-handle" }, icon("mdi:drag")),
        h("div", { class: "hp-tile-icon" }, icon(entityIcon(hass, st))),
        h("div", { class: "hp-add-text" }, h("div", {}, entityName(hass, id)), h("small", {}, st ? `${id} · ${stateText(hass, st)}` : id), ...(pick ? [pick] : [])),
        minus);
      list.append(row);
    }
    if (!list.children.length) list.append(h("div", { class: "hp-empty" }, t("modes_empty")));
  }
  sortable(list, { onDrop: (keys) => save(() => keys), handle: ".hp-handle", axis: "y" });
  const add = btn("mdi:plus", t("add_devices"), "primary");
  add.addEventListener("click", () => addDialog(ctx, {
    container: "_modes",
    autoItems: allModeIds(ctx.settings.s),
    domains: MODE_DOMAINS,
    onPick: (id) => save((all) => [...all.filter((x) => x !== id), id]),
  }));
  draw();
  sheet.body.append(h("p", { class: "hp-muted small" }, t("modes_edit_hint")), list, h("div", { class: "hp-sheet-actions" }, add));
  return sheet;
}
