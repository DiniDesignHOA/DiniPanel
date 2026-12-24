// DiniPanel: the greeting on Home, with the day in whole sentences: "Guten Abend, Marco. Zwei Fenster sind offen …".
// What it says is put together from what the panel knows anyway; which sentences and whose name are picked in edit mode.
import { h, icon, domainOf, entityName, formatTime, sameDay, startOfDay, addDays, toggleSwitch } from "./util.js";
import { openSheet } from "./dialogs.js";
import { openSecurity } from "./securityview.js";
import { homeLights } from "./layouts.js";
import { isOn, visiblePersons } from "./model.js";
import { vacuumIds } from "./vacuumpage.js";
import { runningPrinters } from "./printer.js";


const WORDS = ["kein", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];
/** Numbers up to twelve as words, like one would say them. */
export const word = (n) => WORDS[n] || String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** "A", "A und B", "A, B und C". */
export const list = (a) => (a.length < 2 ? a[0] || "" : `${a.slice(0, -1).join(", ")} und ${a.at(-1)}`);

export function hello(hour, names = []) {
  const g = hour >= 5 && hour < 11 ? "Guten Morgen" : hour >= 11 && hour < 17 ? "Guten Tag" : "Guten Abend";
  return names.length ? `${g}, ${list(names)}.` : `${g}.`;
}

const SKY = {
  sunny: "es ist sonnig", "clear-night": "der Himmel ist klar", partlycloudy: "es ist teils bewölkt", cloudy: "es ist bewölkt", rainy: "es regnet",
  pouring: "es regnet stark", snowy: "es schneit", "snowy-rainy": "es fällt Schneeregen", fog: "es ist neblig", windy: "es ist windig",
  "windy-variant": "es ist windig", lightning: "es gewittert", "lightning-rainy": "es gewittert und regnet", hail: "es hagelt",
};

/** The parts that can be switched off, in the order they are said. */
export const PARTS = [["windows", "Offene Fenster und Türen"], ["lights", "Lichter"], ["events", "Termine"], ["waste", "Müllabfuhr"], ["devices", "Saugroboter und 3D-Drucker"], ["weather", "Wetter"]];

const count = (n, one, many) => (n === 1 ? `Ein ${one}` : `${cap(word(n))} ${many}`);

/** One appointment as a sentence. `owner`: the name a calendar belongs to ("Manuel hat morgen um 08:00 Uhr Zahnarzt."). */
export function eventText(e, when) {
  const at = e.time ? ` um ${e.time} Uhr` : "";
  const what = String(e.summary || "einen Termin").trim();
  return e.owner ? `${e.owner} hat ${when}${at} ${what}.` : `${cap(when)}${at}: ${what}.`;
}

/** The sentences after the greeting. Everything comes in ready: names, numbers, lists. */
export function sentences(d, off = []) {
  const no = new Set(off);
  const out = [];
  const say = (part, s) => { if (s && !no.has(part)) out.push(s); };
  const win = d.windows || [], doors = d.doors || [];
  if (win.length) say("windows", `${count(win.length, "Fenster ist", "Fenster sind")} offen: ${list([...new Set(win)])}.`);
  if (doors.length) say("windows", `${list(doors)} ${doors.length > 1 ? "sind" : "ist"} offen.`);
  if (!win.length && !doors.length && d.watched) say("windows", "Alle Fenster und Türen sind zu.");
  if (d.lights) say("lights", `${d.lights === 1 ? "Ein Licht ist" : `${cap(word(d.lights))} Lichter sind`} an.`);
  const ev = [...(d.today || []).map((e) => eventText(e, "heute")), ...(d.tomorrow || []).map((e) => eventText(e, "morgen"))];
  for (const s of ev.slice(0, 3)) say("events", s);
  if (ev.length > 3) say("events", `Dazu ${ev.length === 4 ? "kommt ein weiterer Termin" : `kommen ${word(ev.length - 3)} weitere Termine`}.`);
  if (d.calendars && !ev.length) say("events", d.evening ? "Morgen steht nichts im Kalender." : d.morning ? "Heute steht nichts im Kalender." : "Heute steht nichts mehr im Kalender.");
  if (d.waste?.length) say("waste", `${d.wasteDay || "Morgen"} wird Müll abgeholt: ${list(d.waste)}.`);
  if (d.robot === "cleaning") say("devices", "Der Saugroboter putzt gerade.");
  if (d.robot === "error") say("devices", "Der Saugroboter braucht Hilfe.");
  if (d.printing) say("devices", "Der 3D-Drucker druckt gerade.");
  const w = d.weather;
  if (w && Number.isFinite(w.temp)) {
    const sky = SKY[w.condition];
    say("weather", `Draußen sind es ${Math.round(w.temp)} Grad${sky ? ` und ${sky}` : ""}.${!d.evening && Number.isFinite(w.high) && w.high > w.temp + 1 ? ` Heute werden es bis zu ${Math.round(w.high)} Grad.` : ""}`);
  }
  return out;
}

/** Everything the sentences need, read from the panel. */
export function greetingData(ctx, now = new Date()) {
  const hass = ctx.hass;
  const g = ctx.settings.s.greeting || {};
  const evening = now.getHours() >= 17;
  const open = openSecurity(ctx, hass).open.filter((id) => domainOf(id) !== "alarm_control_panel");
  const isWindow = (id) => hass.states[id]?.attributes.device_class === "window" || /fenster|window/i.test(`${id} ${hass.states[id]?.attributes.friendly_name || ""}`);
  const room = (id) => ctx.model.areaById.get(ctx.model.areaOf[id])?.name || entityName(hass, id);
  const events = (day) => (ctx.agenda?.events || [])
    .filter((e) => e.start < addDays(day, 1) && e.end > (sameDay(day, now) ? now : day))
    .map((e) => ({ summary: e.summary, owner: g.owners?.[e.cal] || "", time: e.allDay || e.start < day ? "" : formatTime(hass, e.start) }));
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const vac = vacuumIds(hass).map((id) => hass.states[id].state);
  const cur = ctx.weather?.current?.();
  const bins = ctx._waste?.list || [];
  const wasteOn = [today, tomorrow].find((d) => bins.some((p) => p.day && sameDay(new Date(p.day), d)) && !(sameDay(d, today) && now.getHours() >= 12));
  return {
    evening,
    morning: now.getHours() < 11,
    watched: (ctx.securityItems?.() || []).some((id) => ["window", "door", "opening"].includes(hass.states[id]?.attributes.device_class)),
    windows: open.filter(isWindow).map(room),
    doors: open.filter((id) => !isWindow(id)).map((id) => entityName(hass, id)),
    lights: homeLights(ctx).filter((id) => isOn(hass.states[id])).length,
    calendars: ctx.agenda?.calendars().length || 0,
    today: events(today),
    tomorrow: evening ? events(tomorrow) : [],
    waste: wasteOn ? [...new Set(bins.filter((p) => sameDay(new Date(p.day), wasteOn)).map((p) => p.what))] : [],
    wasteDay: wasteOn && sameDay(wasteOn, today) ? "Heute" : "Morgen",
    robot: vac.includes("error") ? "error" : vac.includes("cleaning") ? "cleaning" : "",
    printing: runningPrinters(hass).length > 0,
    weather: cur ? { temp: Number(cur.temperature), high: Number(cur.high ?? NaN), condition: cur.condition } : null,
  };
}

/** Who is greeted: everybody at home, by the name picked here or their first name. */
export const namesHome = (hass, ids, own = {}) => ids.filter((id) => hass.states[id]?.state === "home")
  .map((id) => own[id] ?? String(hass.states[id].attributes.friendly_name || "").split(" ")[0]).filter(Boolean);

function editSheet(ctx) {
  const sheet = openSheet(ctx, { title: "Begrüßung", subtitle: "Namen und Sätze", cls: "tall" });
  const patch = (fn) => ctx.settings.update((x) => { const g = { ...(x.greeting || {}) }; fn(g); x.greeting = g; });
  const row = (name, ctl) => h("div", { class: "hp-set-row" }, h("div", { class: "hp-set-label" }, h("span", {}, name)), ctl);
  const field = (map, id, ph) => {
    const g = ctx.settings.s.greeting || {};
    const i = h("input", { class: "hp-input", type: "text", value: g[map]?.[id] ?? "", placeholder: ph });
    i.addEventListener("change", () => patch((x) => {
      const m = { ...(x[map] || {}) };
      if (i.value.trim()) m[id] = i.value.trim(); else delete m[id];
      x[map] = m;
    }));
    return i;
  };
  const name = (id) => ctx.hass.states[id]?.attributes.friendly_name || id;
  const off = new Set(ctx.settings.s.greeting?.off || []);
  const persons = Object.keys(ctx.hass.states).filter((id) => id.startsWith("person."));
  const cals = ctx.agenda?.calendars() || [];
  const partSwitch = (k) => {
    const sw = toggleSwitch(!off.has(k), () => {
      if (off.has(k)) off.delete(k); else off.add(k);
      sw.update(!off.has(k));
      patch((x) => { x.off = [...off]; });
    });
    return sw;
  };
  sheet.body.append(...[
    persons.length ? h("div", { class: "hp-label" }, "So heißen wir") : null,
    ...persons.map((id) => row(name(id), field("names", id, String(name(id)).split(" ")[0]))),
    cals.length ? h("div", { class: "hp-label" }, "Wem gehört der Kalender?") : null,
    cals.length ? h("p", { class: "hp-muted small" }, "Mit Namen heißt es „Manuel hat morgen um 08:00 Uhr Zahnarzt.“, ohne Namen „Morgen um 08:00 Uhr: Zahnarzt.“") : null,
    ...cals.map((id) => row(name(id), field("owners", id, "ohne Namen"))),
    h("div", { class: "hp-label" }, "Was gesagt wird"),
    ...PARTS.map(([k, l]) => row(l, partSwitch(k))),
  ].filter(Boolean));
}

export function greetingBlock(ctx) {
  const title = h("b", {});
  const text = h("p", {});
  const el = h("div", { class: "hp-card hp-greet" }, title, text);
  if (ctx.editing) {
    el.append(h("button", { class: "hp-round hp-greet-edit", "aria-label": "Begrüßung bearbeiten", onclick: () => editSheet(ctx) }, icon("mdi:pencil-outline")));
  }
  const draw = () => {
    const now = new Date();
    const g = ctx.settings.s.greeting || {};
    const a = hello(now.getHours(), namesHome(ctx.hass, visiblePersons(ctx.hass, 5, ctx.settings.s.headerPersons), g.names));
    const b = sentences(greetingData(ctx, now), g.off).join(" ");
    if (title.textContent !== a) title.textContent = a;
    if (text.textContent !== b) text.textContent = b;
  };
  el.update = draw;
  el.sideRefresh = draw;
  draw();
  ctx.live.push(el);
  ctx.clocks.push(el);
  return el;
}
