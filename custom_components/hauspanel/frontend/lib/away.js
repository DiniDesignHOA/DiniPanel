// DiniPanel: the popup for holiday mode and "forgotten on leaving". Home Assistant runs both (away.py); this sets them.
import { h, icon, domainOf, entityName, toggleSwitch } from "./util.js";
import { openSheet, addDialog } from "./dialogs.js";

export const LAMPS = ["light", "switch", "input_boolean"];
const WATCH = ["binary_sensor", "light", "switch", "input_boolean", "cover", "lock", "media_player", "fan"];

/** Settings and state as Home Assistant has them; null with an older backend. */
export class AwayClient {
  constructor(ctx, onChange) { this.ctx = ctx; this.onChange = onChange; this.data = null; }
  async start() {
    try {
      this._unsub = await this.ctx.hass.connection.subscribeMessage((m) => { this.data = m; this.onChange(); }, { type: "hauspanel/away/subscribe" });
    } catch { this.data = null; }
  }
  /** change(config) edits a copy, which is then sent. */
  async set(change) {
    const config = structuredClone(this.data.config);
    change(config);
    this.data = await this.ctx.hass.callWS({ type: "hauspanel/away/set", config });
    this.onChange();
  }
}

const shortDay = (iso) => { const [, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}.`; };

/** The line on the chip. */
export function awayText(data) {
  const v = data?.config?.vacation;
  if (!v?.on) return "Aus";
  if (data.running) return "Simuliert gerade";
  return v.end ? `An bis ${shortDay(v.end)}` : "An";
}

/** What is worth watching when leaving: doors and windows, and the lamps and plugs of the kitchen. */
export function forgotDefaults(hass, areas) {
  const out = [];
  for (const a of areas) {
    for (const id of a.all) {
      const dc = hass.states[id]?.attributes.device_class;
      if (id.startsWith("binary_sensor.") && ["window", "door", "opening"].includes(dc)) out.push(id);
      else if (/küche|kueche|kitchen/i.test(a.name || "") && ["light", "switch"].includes(domainOf(id)) && !hass.entities?.[id]?.entity_category) out.push(id);
    }
  }
  return [...new Set(out)];
}

/** The phones that can get a push. */
export const phones = (hass) => Object.keys(hass.services?.notify || {}).filter((s) => s.startsWith("mobile_app_")).sort();

export function openAway(ctx) {
  const client = ctx.away;
  const sheet = openSheet(ctx, { title: "Unterwegs", subtitle: "Läuft in Home Assistant, auch wenn das Tablet aus ist", cls: "tall" });
  if (!client?.data) {
    sheet.body.append(h("p", { class: "hp-muted" }, "Home Assistant läuft noch mit der alten Version. Bitte Home Assistant einmal neu starten."));
    return;
  }
  const save = async (fn) => {
    try { await client.set(fn); } catch (e) { ctx.toast(`Nicht gespeichert: ${e.message || e}`); }
    draw();
  };
  const row = (name, ctl, hint) => h("div", { class: "hp-set-row" }, h("div", { class: "hp-set-label" }, h("span", {}, name), hint ? h("small", {}, hint) : null), ctl);
  const chips = (ids, remove) => h("div", { class: "hp-away-ids" }, ids.map((id) => h("button", { class: "hp-chip small", "aria-label": `${entityName(ctx.hass, id)} entfernen`, onclick: () => remove(id) },
    ctx.hass.entities?.[id] || ctx.hass.states[id] ? entityName(ctx.hass, id) || id : id, icon("mdi:close"))));
  const adder = (label, domains, pick) => h("button", { class: "hp-chip", onclick: () => addDialog(ctx, { container: "away:pick", autoItems: [], domains, entitiesOnly: true, title: label, onPick: pick }) }, icon("mdi:plus"), label);
  const time = (v, set) => { const i = h("input", { class: "hp-input hp-nv-timein", type: "time", value: v }); i.addEventListener("change", () => i.value && set(i.value)); return i; };

  function draw() {
    const { config: { vacation: v, forgot: f }, lit, running, nobody } = client.data;
    const list = phones(ctx.hass);
    const state = !v.on ? "Aus" : !v.lamps.length ? "An, aber noch keine Lampen gewählt" : running ? `Läuft gerade${lit.length ? `: ${lit.map((id) => entityName(ctx.hass, id)).join(", ")}` : ""}`
      : v.only_empty && !nobody ? "Wartet, bis niemand mehr zu Hause ist" : "Wartet auf den Abend";
    const end = h("input", { class: "hp-input hp-nv-timein", type: "date", value: v.end || "", style: "width:160px" });
    end.addEventListener("change", () => save((c) => { c.vacation.end = end.value || null; }));
    sheet.body.replaceChildren(...[
      h("div", { class: "hp-label" }, icon("mdi:palm-tree"), " Urlaubsmodus"),
      row("Anwesenheit simulieren", toggleSwitch(v.on, () => save((c) => { c.vacation.on = !v.on; })), state),
      h("p", { class: "hp-muted small" }, "Schaltet abends zufällig einzelne Lampen an und aus, alle 8 bis 35 Minuten. Am Ende gehen nur die Lampen aus, die der Modus selbst angemacht hat."),
      chips(v.lamps, (id) => save((c) => { c.vacation.lamps = v.lamps.filter((x) => x !== id); })),
      adder("Lampe hinzufügen", LAMPS, (id) => save((c) => { if (!c.vacation.lamps.includes(id)) c.vacation.lamps.push(id); })),
      row("Beginn", h("div", { class: "hp-notice-ctl" }, h("div", { class: "hp-seg" },
        h("button", { class: v.from === "sunset" ? "active" : "", onclick: () => save((c) => { c.vacation.from = "sunset"; }) }, "Sonnenuntergang"),
        h("button", { class: v.from !== "sunset" ? "active" : "", onclick: () => save((c) => { if (v.from === "sunset") c.vacation.from = "18:00"; }) }, "Uhrzeit")),
      v.from !== "sunset" ? time(v.from, (x) => save((c) => { c.vacation.from = x; })) : null)),
      row("Ende", time(v.until, (x) => save((c) => { c.vacation.until = x; })), "Jeden Tag bis zu 20 Minuten früher"),
      row("Letzter Tag", end, "Danach schaltet sich der Modus selbst aus. Leer: bis du ihn ausschaltest"),
      row("Nur wenn niemand da ist", toggleSwitch(v.only_empty, () => save((c) => { c.vacation.only_empty = !v.only_empty; }))),
      h("div", { class: "hp-side-sep" }),
      h("div", { class: "hp-label" }, icon("mdi:bell-ring-outline"), " Beim Gehen vergessen"),
      row("Push aufs Handy", toggleSwitch(f.on, () => save((c) => {
        c.forgot.on = !f.on;
        // Switched on for the first time: start with what makes sense here.
        if (!f.on && !f.entities.length) c.forgot.entities = forgotDefaults(ctx.hass, ctx.model.areas);
        if (!f.on && !f.notify.length && list.length === 1) c.forgot.notify = list;
      })), "Wenn alle weg sind und davon noch etwas offen oder an ist"),
      f.on && !f.notify.length ? h("p", { class: "hp-away-warn" }, list.length ? "Bitte unten ein Handy wählen." : "Kein Handy mit der Home-Assistant-App gefunden.") : null,
      chips(f.entities, (id) => save((c) => { c.forgot.entities = f.entities.filter((x) => x !== id); })),
      adder("Gerät hinzufügen", WATCH, (id) => save((c) => { if (!c.forgot.entities.includes(id)) c.forgot.entities.push(id); })),
      row("Wie lange warten", h("div", { class: "hp-seg" }, [2, 5, 10, 15].map((m) => h("button", { class: f.minutes === m ? "active" : "", onclick: () => save((c) => { c.forgot.minutes = m; }) }, `${m} Min.`)))),
      ...list.map((s) => row(s.replace("mobile_app_", "").replace(/_/g, " "), toggleSwitch(f.notify.includes(s), () => save((c) => {
        c.forgot.notify = f.notify.includes(s) ? f.notify.filter((x) => x !== s) : [...f.notify, s];
      })), "Handy")),
      f.notify.length ? h("button", { class: "hp-chip", onclick: async () => {
        try { ctx.toast(`Gesendet: ${(await ctx.hass.callWS({ type: "hauspanel/away/test" })).message}`); } catch (e) { ctx.toast(String(e.message || e)); }
      } }, icon("mdi:send-outline"), "Test-Push senden") : null,
    ].filter(Boolean));
  }
  draw();
  let sig = JSON.stringify(client.data);
  sheet.updaters.push(() => {
    const now = JSON.stringify(client.data);
    // Not while a field is being filled in: the redraw would take it away.
    if (now === sig || sheet.body.contains(sheet.body.getRootNode().activeElement) && sheet.body.getRootNode().activeElement?.localName === "input") return;
    sig = now;
    draw();
  });
}
