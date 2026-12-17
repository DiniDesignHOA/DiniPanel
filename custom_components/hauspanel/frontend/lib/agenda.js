// Family calendar and reminders: counts by the clock, month view, reminders sheet, Today card.
import { h, icon, sameDay, startOfDay, addDays, formatTime, formatDate, firstWeekday } from "./util.js";
import { openSheet } from "./dialogs.js";
import { btn, twoTap } from "./popkit.js";
import { t } from "./i18n.js";

export const CAL_COLORS = ["#ffb547", "#5ac8fa", "#ff6b8b", "#7bd88f", "#b48cff", "#ff8f4d", "#4dd4c6", "#f5d547"];

/**
 * Home Assistant's own colour names (entity settings → calendar colour, stored as options.calendar.color),
 * with the value its default theme gives them, so they also work outside HA's CSS variables.
 */
const HA_COLORS = {
  primary: "#03a9f4", accent: "#ff9800", red: "#f44336", pink: "#e91e63", purple: "#926bc7", "deep-purple": "#6e41ab",
  indigo: "#3f51b5", blue: "#2196f3", "light-blue": "#03a9f4", cyan: "#00bcd4", teal: "#009688", green: "#4caf50",
  "light-green": "#8bc34a", lime: "#cddc39", yellow: "#ffeb3b", amber: "#ffc107", orange: "#ff9800", "deep-orange": "#ff6f22",
  brown: "#795548", "light-grey": "#bdbdbd", grey: "#9e9e9e", "dark-grey": "#606060", "blue-grey": "#607d8b", black: "#000000", white: "#ffffff",
};

/** A calendar colour from Home Assistant as a CSS colour: a theme name or #hex; anything else is null. */
export function haCalColor(v) {
  if (typeof v !== "string") return null;
  const c = v.trim().toLowerCase();
  if (HA_COLORS[c]) return `var(--${c}-color, ${HA_COLORS[c]})`;
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(c) ? c : null;
}

/** The colour of a calendar: picked in HausPanel, then set in Home Assistant, then one by its place. */
export function calColor(calId, { own = {}, ha = {}, calendars = [] } = {}) {
  if (own[calId]) return own[calId];
  const fromHa = haCalColor(ha[calId]);
  if (fromHa) return fromHa;
  const i = calendars.indexOf(calId);
  return CAL_COLORS[(i < 0 ? 0 : i) % CAL_COLORS.length];
}

function parseCalDate(v) {
  if (!v) return null;
  if (v.dateTime) return { date: new Date(v.dateTime), allDay: false };
  if (v.date) {
    const [y, m, d] = v.date.split("-").map(Number);
    return { date: new Date(y, m - 1, d), allDay: true };
  }
  return null;
}

function parseDue(due) {
  if (!due) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(due)) {
    const [y, m, d] = due.split("-").map(Number);
    return { date: new Date(y, m - 1, d, 23, 59, 59), allDay: true };
  }
  return { date: new Date(due), allDay: false };
}

export class Agenda {
  constructor(ctx, onChange) {
    this.ctx = ctx;
    this.onChange = onChange;
    this.events = [];
    this.items = [];
    this._watch = new Map();
    /** Calendar colours set in Home Assistant, by entity id. */
    this.haColors = {};
    this._timer = setInterval(() => this.refresh(), 5 * 60 * 1000);
  }

  destroy() {
    clearInterval(this._timer);
  }

  calendars() {
    const sel = this.ctx.settings.s.calendars;
    return (sel ?? this.ctx.model.calendars).filter((id) => this.ctx.hass.states[id]);
  }

  todoLists() {
    const sel = this.ctx.settings.s.todos;
    return (sel ?? this.ctx.model.todos).filter((id) => this.ctx.hass.states[id]);
  }

  /** The calendar's colour: picked in HausPanel (house setting calColors), set in Home Assistant, otherwise one by its place. */
  color(calId) {
    return calColor(calId, { own: this.ctx.settings?.s?.calColors || {}, ha: this.haColors, calendars: this.ctx.model.calendars });
  }

  /** Reads the colours Home Assistant keeps for the calendars (entity registry options; needs no admin). */
  async loadColors() {
    const ids = this.ctx.model?.calendars || [];
    if (!ids.length || !this.ctx.hass?.callWS) return;
    try {
      const res = await this.ctx.hass.callWS({ type: "config/entity_registry/get_entries", entity_ids: ids });
      const out = {};
      for (const [id, e] of Object.entries(res || {})) if (e?.options?.calendar?.color) out[id] = e.options.calendar.color;
      this.haColors = out;
    } catch {
      // Keep what we had.
    }
  }

  /** Called on every hass update: refresh when a calendar or list changed. */
  watch(hass) {
    let changed = false;
    for (const id of [...this.calendars(), ...this.todoLists()]) {
      const st = hass.states[id];
      if (this._watch.get(id) !== st?.last_updated + st?.state) {
        this._watch.set(id, st?.last_updated + st?.state);
        changed = true;
      }
    }
    if (changed) this._refreshSoon();
  }

  _refreshSoon() {
    clearTimeout(this._soon);
    this._soon = setTimeout(() => this.refresh(), 300);
  }

  async fetchEvents(start, end, cals = this.calendars()) {
    const hass = this.ctx.hass;
    const out = [];
    await Promise.all(
      cals.map(async (cal) => {
        try {
          const res = await hass.callApi("GET", `calendars/${cal}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`);
          for (const ev of res) {
            const s = parseCalDate(ev.start);
            const e = parseCalDate(ev.end);
            if (!s) continue;
            // uid and recurrence_id to change or delete it later (A266); description to show it in the window.
            out.push({ cal, summary: ev.summary || "", location: ev.location, description: ev.description, uid: ev.uid, recurrenceId: ev.recurrence_id,
              rrule: ev.rrule, start: s.date, end: e?.date || s.date, allDay: s.allDay });
          }
        } catch (err) {
          console.warn("HausPanel: calendar", cal, err);
        }
      })
    );
    out.sort((a, b) => a.start - b.start);
    return out;
  }

  async refresh() {
    const today = startOfDay(new Date());
    const [events, items] = await Promise.all([this.fetchEvents(today, addDays(today, 14)), this.fetchItems(), this.loadColors()]);
    this.events = events;
    this.items = items;
    this.onChange();
  }

  async fetchItems() {
    const hass = this.ctx.hass;
    const out = [];
    await Promise.all(
      this.todoLists().map(async (list) => {
        try {
          const res = await hass.callWS({ type: "todo/item/list", entity_id: list });
          for (const it of res.items || []) {
            if (it.status !== "needs_action") continue;
            const due = parseDue(it.due);
            out.push({ list, uid: it.uid, summary: it.summary, due: due?.date || null, allDay: due?.allDay ?? true });
          }
        } catch (err) {
          console.warn("HausPanel: todo", list, err);
        }
      })
    );
    out.sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
    return out;
  }

  todayEvents() {
    const now = new Date();
    return this.events.filter((e) => (e.allDay ? sameDay(e.start, now) || (e.start <= now && e.end > now) : sameDay(e.start, now) || (e.start <= now && e.end > now)));
  }

  remainingToday() {
    const now = new Date();
    return this.todayEvents().filter((e) => e.allDay || e.end > now);
  }

  overdue() {
    const now = new Date();
    return this.items.filter((i) => i.due && i.due < now && !(i.allDay && sameDay(i.due, now)));
  }

  dueToday() {
    const now = new Date();
    return this.items.filter((i) => i.due && sameDay(i.due, now) && !(i.due < now && !i.allDay));
  }

  async complete(item) {
    await this.ctx.hass.callService("todo", "update_item", { entity_id: item.list, item: item.uid, status: "completed" });
    this.items = this.items.filter((i) => i !== item);
    this.onChange();
  }

  async addItem(list, summary) {
    await this.ctx.hass.callService("todo", "add_item", { entity_id: list, item: summary });
    this._refreshSoon();
  }
}

function eventRow(ctx, ev, onTap) {
  const hass = ctx.hass;
  const time = ev.allDay ? t("all_day") : `${formatTime(hass, ev.start)} – ${formatTime(hass, ev.end)}`;
  const el = h("div", { class: `hp-ev${onTap ? " tap" : ""}`, ...(onTap ? { role: "button", tabindex: "0" } : {}) },
    h("span", { class: "hp-ev-dot", style: { background: ctx.agenda.color(ev.cal) } }),
    h("div", { class: "hp-ev-text" }, h("div", { class: "hp-ev-title" }, ev.summary), h("small", {}, [time, ev.location].filter(Boolean).join(" · "))));
  if (onTap) el.addEventListener("click", (e) => { e.stopPropagation(); onTap(ev); });
  return el;
}

// ---------------------------------------------------------------- week view and events (A265, A266, #174)

/** The week that holds `date`, starting on `firstDay` (0 Sunday … 6 Saturday): { start, end (exclusive), days }. */
export function weekRange(date, firstDay = 1) {
  const d = startOfDay(date);
  const start = addDays(d, -((d.getDay() - firstDay + 7) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return { start, end: addDays(start, 7), days };
}

/** What a calendar lets HausPanel do, from its supported_features: add (1), delete (2), change (4). */
export function calFeatures(st) {
  const f = Number(st?.attributes?.supported_features) || 0;
  return { add: !!(f & 1), del: !!(f & 2), edit: !!(f & 4) };
}

const pad = (n) => String(n).padStart(2, "0");
/** A day as Home Assistant wants it: "2026-12-24", in local time. */
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localStamp = (d) => `${dayKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
const isoLocal = (d) => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;

/**
 * The fields for calendar.create_event (A266). All day: start_date and end_date, the end one day after the last
 * day (Home Assistant counts it exclusive); else start_date_time and end_date_time. Empty texts are left out.
 * `last` is the last day for all-day events, the end time otherwise.
 */
export function createEventData({ summary, allDay, start, last, location, description }) {
  const out = { summary: String(summary || "").trim() };
  if (allDay) Object.assign(out, { start_date: dayKey(start), end_date: dayKey(addDays(startOfDay(last < start ? start : last), 1)) });
  else Object.assign(out, { start_date_time: localStamp(start), end_date_time: localStamp(last > start ? last : new Date(start.getTime() + 3600000)) });
  if (location?.trim()) out.location = location.trim();
  if (description?.trim()) out.description = description.trim();
  return out;
}

/**
 * The websocket message to change an event (calendar/event/update): only this event, also in a series
 * (recurrence_id). The same rules for the dates as createEventData.
 */
export function updateEventMsg(calId, ev, fields) {
  const d = createEventData(fields);
  const event = { summary: d.summary,
    dtstart: fields.allDay ? d.start_date : isoLocal(fields.start),
    dtend: fields.allDay ? d.end_date : isoLocal(new Date(d.end_date_time.replace(" ", "T"))),
    location: d.location || "", description: d.description || "" };
  return { type: "calendar/event/update", entity_id: calId, uid: ev.uid, ...(ev.recurrenceId ? { recurrence_id: ev.recurrenceId } : {}), event };
}

/** The websocket message to delete an event; in a series only this one. */
export const deleteEventMsg = (calId, ev) => ({ type: "calendar/event/delete", entity_id: calId, uid: ev.uid, ...(ev.recurrenceId ? { recurrence_id: ev.recurrenceId } : {}) });

/**
 * The window to add or change an event. ev: the event to change, or null for a new one on `day`.
 * onDone: called after saving or deleting, to load the calendar again.
 */
function openEventEditor(ctx, { ev = null, day = new Date(), onDone = () => {} } = {}) {
  const hass = ctx.hass;
  const cals = ctx.agenda.calendars();
  const canAdd = cals.filter((c) => calFeatures(hass.states[c]).add);
  const feats = ev ? calFeatures(hass.states[ev.cal]) : { add: true, edit: true, del: false };
  const editable = !ev || feats.edit;
  const sheet = openSheet(ctx, { title: ev ? (editable ? t("cal_edit_event") : ev.summary) : t("cal_new_event"), subtitle: t("calendar"), cls: "tall" });
  const start0 = ev ? ev.start : (() => { const d = startOfDay(day); d.setHours(new Date().getHours() + 1); return d; })();
  // An all-day event ends the day before its exclusive end.
  const last0 = ev ? (ev.allDay ? addDays(ev.end, -1) : ev.end) : new Date(start0.getTime() + 3600000);
  let allDay = ev ? ev.allDay : false;

  const title = h("input", { class: "hp-input", placeholder: t("cal_title"), value: ev?.summary || "" });
  const calSel = h("select", { class: "hp-select" }, ...(ev ? [ev.cal] : canAdd).map((c) => h("option", { value: c, selected: ev?.cal === c }, hass.states[c]?.attributes.friendly_name || c)));
  if (ev) calSel.disabled = true;
  const allBtn = h("button", { class: "hp-chip" }, t("all_day"));
  const from = h("input", { class: "hp-input" });
  const to = h("input", { class: "hp-input" });
  const setKind = () => {
    const keepS = from.value;
    const keepE = to.value;
    from.type = to.type = allDay ? "date" : "datetime-local";
    allBtn.classList.toggle("active", allDay);
    // Carry the day over when switching, the time comes back as it was.
    const sDay = keepS ? keepS.slice(0, 10) : dayKey(start0);
    const eDay = keepE ? keepE.slice(0, 10) : dayKey(last0);
    from.value = allDay ? sDay : `${sDay}T${keepS.slice(11, 16) || `${pad(start0.getHours())}:${pad(start0.getMinutes())}`}`;
    to.value = allDay ? eDay : `${eDay}T${keepE.slice(11, 16) || `${pad(last0.getHours())}:${pad(last0.getMinutes())}`}`;
  };
  setKind();
  allBtn.addEventListener("click", () => { allDay = !allDay; setKind(); });
  const loc = h("input", { class: "hp-input", placeholder: t("cal_location"), value: ev?.location || "" });
  const desc = h("textarea", { class: "hp-input hp-ev-desc", placeholder: t("cal_description"), rows: 3 }, ev?.description || "");
  const err = h("div", { class: "hp-muted small hp-ev-err" });
  const parse = (v) => (allDay ? (() => { const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d); })() : new Date(v));
  const fields = () => ({ summary: title.value, allDay, start: parse(from.value), last: parse(to.value), location: loc.value, description: desc.value });

  const label = (txt, el) => h("label", { class: "hp-ev-field" }, h("small", {}, txt), el);
  const form = h("div", { class: "hp-ev-form" }, title, ...(ev ? [] : [label(t("calendar"), calSel)]), h("div", { class: "hp-ev-allday" }, allBtn),
    label(t("cal_from"), from), label(t("cal_to"), to), loc, desc, err);
  if (!editable) [title, from, to, loc, desc, allBtn].forEach((x) => { x.disabled = true; });
  const save = btn("mdi:check", t("save"), "primary");
  save.addEventListener("click", async () => {
    const f = fields();
    if (!f.summary.trim()) { err.textContent = t("cal_need_title"); title.focus(); return; }
    if (Number.isNaN(f.start.getTime()) || Number.isNaN(f.last.getTime())) { err.textContent = t("cal_need_time"); return; }
    save.disabled = true;
    try {
      if (ev) await hass.callWS(updateEventMsg(ev.cal, ev, f));
      else await hass.callService("calendar", "create_event", { entity_id: calSel.value, ...createEventData(f) });
      sheet.close();
      ctx.agenda._refreshSoon?.();
      onDone();
    } catch (e) {
      save.disabled = false;
      err.textContent = e?.message || String(e);
    }
  });
  const del = ev && feats.del ? btn("mdi:delete-outline", t("remove"), "danger") : null;
  if (del) twoTap(del, async () => {
    try {
      await hass.callWS(deleteEventMsg(ev.cal, ev));
      sheet.close();
      ctx.agenda._refreshSoon?.();
      onDone();
    } catch (e) {
      err.textContent = e?.message || String(e);
    }
  });
  sheet.body.append(form, h("div", { class: "hp-sheet-actions" }, ...(del ? [del] : []), ...(editable ? [save] : [])));
  if (!ev) setTimeout(() => title.focus(), 50);
  return sheet;
}

function itemRow(ctx, item, onDone) {
  const hass = ctx.hass;
  const now = new Date();
  const over = item.due && item.due < now && !(item.allDay && sameDay(item.due, now));
  const when = item.due
    ? sameDay(item.due, now) ? (item.allDay ? t("today") : formatTime(hass, item.due)) : formatDate(hass, item.due, { day: "numeric", month: "short" })
    : "";
  const check = h("button", { class: "hp-check", "aria-label": t("done") }, icon("mdi:check"));
  const row = h("div", { class: `hp-item ${over ? "overdue" : ""}` }, check,
    h("div", { class: "hp-ev-text" }, h("div", { class: "hp-ev-title" }, item.summary),
      h("small", {}, [when, hass.states[item.list]?.attributes.friendly_name].filter(Boolean).join(" · "))));
  check.addEventListener("click", async (e) => {
    e.stopPropagation();
    row.classList.add("done");
    await ctx.agenda.complete(item);
    onDone?.();
  });
  return row;
}

const VIEW_KEY = "hauspanel.calView";

/** Month (or week, A265) with the agenda of the chosen day: the parts, for the pop-up and for the Planner page. */
export function calendarParts(ctx) {
  const hass = ctx.hass;
  let month = new Date();
  month.setDate(1);
  month = startOfDay(month);
  let selected = startOfDay(new Date());
  let events = [];
  const grid = h("div", { class: "hp-month" });
  const dayList = h("div", { class: "hp-day-list" });
  const title = h("div", { class: "hp-month-title" });
  const prev = h("button", { class: "hp-round ghost", "aria-label": t("previous") }, icon("mdi:chevron-left"));
  const next = h("button", { class: "hp-round ghost", "aria-label": t("next") }, icon("mdi:chevron-right"));
  const todayBtn = h("button", { class: "hp-chip" }, t("today"));
  const firstDay = firstWeekday(hass);
  // Month or week (A265), kept per screen.
  let view = (() => { try { return localStorage.getItem(VIEW_KEY) === "week" ? "week" : "month"; } catch { return "month"; } })();
  // The chips sit in the head on a wide screen, above the calendar on a narrow one (only CSS decides).
  const viewChips = (cls) => {
    const m = h("button", { class: "hp-chip", dataset: { v: "month" } }, t("cal_month"));
    const w = h("button", { class: "hp-chip", dataset: { v: "week" } }, t("cal_week"));
    m.addEventListener("click", () => setView("month"));
    w.addEventListener("click", () => setView("week"));
    return h("div", { class: `hp-modes hp-pk-chips hp-cal-views ${cls}` }, m, w);
  };
  const views = viewChips("head");
  const viewsBody = viewChips("body");
  const week = h("div", { class: "hp-week" });
  const layout = h("div", { class: "hp-cal-layout" }, grid, dayList);
  const canAdd = () => ctx.agenda.calendars().some((c) => calFeatures(hass.states[c]).add);
  const canTouch = (e) => { const f = calFeatures(hass.states[e.cal]); return !!e.uid && (f.edit || f.del); };
  const reload = () => load();
  const tapEvent = (e) => (canTouch(e) ? openEventEditor(ctx, { ev: e, onDone: reload }) : null);
  const addOn = (day) => openEventEditor(ctx, { day, onDone: reload });
  const plusBtn = (day) => {
    const b = h("button", { class: "hp-round ghost small hp-cal-add", "aria-label": t("cal_new_event") }, icon("mdi:plus"));
    b.addEventListener("click", (e) => { e.stopPropagation(); addOn(day); });
    return b;
  };
  let weekStart = weekRange(new Date(), firstDay).start;
  const drawWeek = () => {
    const r = weekRange(weekStart, firstDay);
    title.textContent = `${formatDate(hass, r.start, { day: "numeric", month: "short" })} – ${formatDate(hass, addDays(r.end, -1), { day: "numeric", month: "short" })}`;
    week.replaceChildren(...r.days.map((day) => {
      const evs = events.filter((e) => sameDay(e.start, day) || (e.start < day && e.end > day));
      return h("div", { class: `hp-wk-day ${sameDay(day, new Date()) ? "today" : ""}` },
        h("div", { class: "hp-wk-head" }, h("small", {}, formatDate(hass, day, { weekday: "short" })), h("b", {}, String(day.getDate())), ...(canAdd() ? [plusBtn(day)] : [])),
        h("div", { class: "hp-wk-evs" }, ...(evs.length ? evs.map((e) => eventRow(ctx, e, canTouch(e) ? tapEvent : null)) : [h("div", { class: "hp-wk-free" }, "–")])));
    }));
  };

  const drawDay = () => {
    dayList.replaceChildren(
      h("div", { class: "hp-day-head" }, h("span", {}, formatDate(hass, selected, { weekday: "long", day: "numeric", month: "long" })), ...(canAdd() ? [plusBtn(selected)] : [])));
    const list = events.filter((e) => sameDay(e.start, selected) || (e.start < selected && e.end > selected));
    if (!list.length) dayList.append(h("div", { class: "hp-empty" }, t("no_events")));
    list.forEach((e) => dayList.append(eventRow(ctx, e, canTouch(e) ? tapEvent : null)));
  };
  const draw = () => {
    for (const b of [...views.children, ...viewsBody.children]) b.classList.toggle("active", b.dataset.v === view);
    layout.hidden = view !== "month";
    week.hidden = view !== "week";
    if (view === "week") { drawWeek(); return; }
    title.textContent = formatDate(hass, month, { month: "long", year: "numeric" });
    grid.replaceChildren();
    const base = new Date(2024, 0, 1 + ((firstDay + 6) % 7)); // the week starts here: Monday, Sunday or another day
    for (let i = 0; i < 7; i++) grid.append(h("div", { class: "hp-wd" }, formatDate(hass, addDays(base, i), { weekday: "short" })));
    const offset = (month.getDay() - firstDay + 7) % 7;
    const start = addDays(month, -offset);
    for (let i = 0; i < 42; i++) {
      const day = addDays(start, i);
      const evs = events.filter((e) => sameDay(e.start, day) || (e.start < day && e.end > day));
      const cell = h("button", {
        class: `hp-day ${day.getMonth() !== month.getMonth() ? "other" : ""} ${sameDay(day, new Date()) ? "today" : ""} ${sameDay(day, selected) ? "sel" : ""}`,
      }, h("span", {}, String(day.getDate())),
        h("div", { class: "hp-dots" }, evs.slice(0, 4).map((e) => h("i", { style: { background: ctx.agenda.color(e.cal) } }))));
      cell.addEventListener("click", () => {
        selected = day;
        draw();
      });
      grid.append(cell);
    }
    drawDay();
  };
  let loadNo = 0;
  const load = async () => {
    const no = ++loadNo;
    let start;
    let end;
    if (view === "week") ({ start, end } = weekRange(weekStart, firstDay));
    else {
      start = addDays(month, -((month.getDay() - firstDay + 7) % 7));
      end = addDays(start, 42);
    }
    const got = await ctx.agenda.fetchEvents(start, end);
    // Only the last one counts when someone taps through quickly.
    if (no !== loadNo) return;
    events = got;
    draw();
  };
  prev.addEventListener("click", () => {
    if (view === "week") weekStart = addDays(weekStart, -7);
    else month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    load();
  });
  next.addEventListener("click", () => {
    if (view === "week") weekStart = addDays(weekStart, 7);
    else month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    load();
  });
  todayBtn.addEventListener("click", () => {
    month = new Date(); month.setDate(1); month = startOfDay(month); selected = startOfDay(new Date());
    weekStart = weekRange(new Date(), firstDay).start;
    load();
  });
  const setView = (v) => {
    if (v === view) return;
    view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ }
    // The week of the chosen day, the month of the shown week.
    if (v === "week") weekStart = weekRange(selected, firstDay).start;
    else { month = new Date(weekStart.getFullYear(), weekStart.getMonth(), 1); }
    load();
  };
  const nav = h("div", { class: "hp-month-nav" }, views, todayBtn, prev, title, next);
  return { nav, body: [viewsBody, layout, week], start: () => { draw(); load(); } };
}

/** Full-screen month (or week, A265) with the agenda of the chosen day. */
export function openCalendar(ctx) {
  const cal = calendarParts(ctx);
  const sheet = openSheet(ctx, { title: t("calendar"), cls: "full", actions: cal.nav });
  if (!ctx.agenda.calendars().length) {
    sheet.body.append(h("div", { class: "hp-empty" }, t("no_calendars")));
    return;
  }
  sheet.body.append(...cal.body);
  cal.start();
}

/** The Planner page: the calendar on a card. */
export function plannerCalendar(ctx) {
  if (!ctx.agenda.calendars().length) return h("div", { class: "hp-card hp-planner" }, h("div", { class: "hp-empty" }, t("no_calendars")));
  const cal = calendarParts(ctx);
  const box = h("div", { class: "hp-card hp-planner" }, h("div", { class: "hp-planner-nav" }, cal.nav), ...cal.body);
  cal.start();
  return box;
}

export function openReminders(ctx) {
  const sheet = openSheet(ctx, { title: t("reminders"), cls: "tall" });
  const lists = ctx.agenda.todoLists();
  const draw = () => {
    sheet.body.replaceChildren();
    if (!lists.length) {
      sheet.body.append(h("div", { class: "hp-empty" }, t("no_lists")));
      return;
    }
    const input = h("input", { class: "hp-input", placeholder: t("new_reminder") });
    const listSel = h("select", { class: "hp-select" }, lists.map((l) => h("option", { value: l }, ctx.hass.states[l]?.attributes.friendly_name || l)));
    input.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" && input.value.trim()) {
        await ctx.agenda.addItem(listSel.value, input.value.trim());
        input.value = "";
      }
    });
    sheet.body.append(h("div", { class: "hp-add-reminder" }, input, lists.length > 1 ? listSel : null));
    const over = ctx.agenda.overdue();
    const today = ctx.agenda.dueToday();
    const rest = ctx.agenda.items.filter((i) => !over.includes(i) && !today.includes(i));
    const section = (label, items, cls) => {
      if (!items.length) return;
      sheet.body.append(h("div", { class: `hp-group-label ${cls || ""}` }, label));
      items.forEach((i) => sheet.body.append(itemRow(ctx, i, draw)));
    };
    section(t("overdue"), over, "red");
    section(t("today"), today);
    section(t("later"), rest);
    if (!ctx.agenda.items.length) sheet.body.append(h("div", { class: "hp-empty" }, t("all_done")));
  };
  draw();
  sheet.updaters.push(() => {
    if (sheet._items !== ctx.agenda.items) {
      sheet._items = ctx.agenda.items;
      if (!sheet.body.contains(document.activeElement)) draw();
    }
  });
  sheet._items = ctx.agenda.items;
}

/** Card on Home with what is left of the day. */
/** How many events and to-dos the Today card shows (house setting todayMax; 0 = all). */
export const TODAY_MAX = [3, 5, 8, 0];

/**
 * What the Today card lists: at most `max` events and `max` to-dos (0 = all, unknown = 3),
 * and how many are left over for "and n more".
 */
export function todayShown(evs, items, max) {
  const n = TODAY_MAX.includes(Number(max)) ? Number(max) : 3;
  const cut = (list) => (n ? list.slice(0, n) : [...list]);
  const e = cut(evs || []);
  const i = cut(items || []);
  return { evs: e, items: i, more: (evs || []).length + (items || []).length - e.length - i.length };
}

export function todayCard(ctx) {
  const el = h("div", { class: "hp-today", role: "button", tabindex: "0" });
  el.addEventListener("click", (e) => {
    if (ctx.editing) return;
    if (e.target.closest(".hp-check")) return;
    openCalendar(ctx);
  });
  el.update = () => {
    const evs = ctx.agenda.remainingToday();
    const items = [...ctx.agenda.overdue(), ...ctx.agenda.dueToday()];
    el.replaceChildren(h("div", { class: "hp-today-head" }, icon("mdi:calendar-today"), t("today")));
    if (!evs.length && !items.length) {
      el.append(h("div", { class: "hp-muted" }, t("today_free")));
      return;
    }
    const body = h("div", { class: "hp-today-body" });
    const shown = todayShown(evs, items, ctx.settings?.s?.todayMax);
    shown.evs.forEach((e) => body.append(eventRow(ctx, e)));
    shown.items.forEach((i) => body.append(itemRow(ctx, i)));
    const more = shown.more;
    if (more > 0) body.append(h("div", { class: "hp-muted" }, t("and_more", { n: more })));
    el.append(body);
  };
  el.update();
  return el;
}
