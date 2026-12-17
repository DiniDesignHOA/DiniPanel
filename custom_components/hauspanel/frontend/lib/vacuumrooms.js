// DiniPanel: the rooms of a Dreame robot as tiles ("Putzen"): tap rooms, pick the mode, start.
// Rooms come from the vacuum's `rooms` attribute (map name -> [{ id, name, icon }]).
import { h, icon } from "./util.js";
import { findEntity } from "./vacuumpage.js";

const MODES = {
  "Sweeping": "Nur saugen", "Mopping": "Nur wischen", "Sweeping and mopping": "Saugen + Wischen", "Mopping after sweeping": "Saugen, dann wischen",
};
export const modeLabel = (o) => MODES[o] || o;

/** The rooms of the shown map: own names applied, hidden ones left out unless `all`. */
export function roomList(attrs, cfg = {}, all = false) {
  const maps = attrs?.rooms && typeof attrs.rooms === "object" ? attrs.rooms : {};
  const list = maps[attrs?.selected_map] || Object.values(maps)[0] || [];
  const hidden = new Set(cfg.hidden || []);
  return list
    .filter((r) => r && r.id != null && (all || !hidden.has(r.id)))
    .map((r) => ({ id: r.id, name: (cfg.names || {})[r.id] || r.name || `Raum ${r.id}`, original: r.name, icon: r.icon || "mdi:home-outline", hidden: hidden.has(r.id) }));
}

/** "active" while the robot is in the room, "done" once it was finished in this run. */
export function roomState(attrs, id) {
  const has = (v) => Array.isArray(v) && v.includes(id);
  if (attrs?.current_segment === id && attrs?.running) return "active";
  if (has(attrs?.completed_segments)) return "done";
  if (has(attrs?.active_segments)) return "queued";
  return "";
}

const picked = new Set();

/** "vor 3 Std.", "gestern", "vor 4 Tagen" for the "last cleaned" line. */
export function ago(ts, now = Date.now()) {
  const m = Math.floor((now - ts) / 60000);
  if (!(m >= 0)) return "";
  if (m < 2) return "gerade eben";
  if (m < 60) return `vor ${m} Min.`;
  const hrs = Math.floor(m / 60);
  const day = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((day(now) - day(ts)) / 86400000);
  if (days === 0) return `vor ${hrs} Std.`;
  if (days === 1) return "gestern";
  return `vor ${days} Tagen`;
}

/** Remembers when each room was last cleaned and how long it takes (running average), from what the panel sees. */
export function trackRun(attrs, hist, now = Date.now(), tr = (trackRun.s ||= { seg: null, start: 0 })) {
  const out = [];
  const seg = attrs?.running ? attrs?.current_segment ?? null : null;
  if (tr.seg != null && tr.seg !== seg) {
    const mins = (now - tr.start) / 60000;
    if (mins >= 1) {
      const o = hist[tr.seg] || {};
      const n = Math.min(o.n || 0, 4);
      out.push([tr.seg, { last: now, mins: o.mins ? Math.round(((o.mins * n + mins) / (n + 1)) * 10) / 10 : Math.round(mins * 10) / 10, n: n + 1 }]);
    }
  }
  if (seg !== tr.seg) { tr.seg = seg; tr.start = now; }
  return out;
}

/** Minutes for the picked rooms, and how many had no value yet. */
export function estimate(ids, hist, repeats = 1) {
  let mins = 0, unknown = 0;
  for (const id of ids) { const m = hist[id]?.mins; if (m) mins += m * repeats; else unknown++; }
  return { mins: Math.round(mins), unknown };
}

const clock = (t) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

export function roomsBox(ctx, vac) {
  const box = h("div", { class: "hp-card hp-vacrooms" });
  const grid = h("div", { class: "hp-vacrooms-grid" });
  const modes = h("div", { class: "hp-seg hp-vacrooms-modes" });
  const sum = h("div", { class: "hp-vacrooms-sum" });
  const quick = h("div", { class: "hp-vacrooms-quick" });
  const start = h("button", { class: "hp-chip hp-vacrooms-start" }, icon("mdi:play"), "Starten");
  let repeats = 1;
  const rep = h("button", { class: "hp-chip", "aria-label": "Durchgänge" });
  rep.addEventListener("click", () => { repeats = (repeats % 3) + 1; draw(ctx.hass); });
  const cfg = () => ctx.settings.s.vacuumRooms || {};
  const modeSel = findEntity(ctx.hass, vac, ["cleaning_mode"]);

  start.addEventListener("click", async () => {
    if (!picked.size) return;
    const segments = [...picked];
    try {
      await ctx.hass.callService("dreame_vacuum", "vacuum_clean_segment", { entity_id: vac, segments, repeats });
      if (segments.length > 1) {
        const key = [...segments].sort((a, b) => a - b).join(",");
        ctx.settings.update((x) => { const c = (x.vacuumCombos ||= {}); c[key] = { ids: key.split(",").map(Number), n: (c[key]?.n || 0) + 1 }; });
      }
      picked.clear();
      draw(ctx.hass);
    } catch (e) {
      sum.textContent = `Start nicht möglich: ${e.message || e}`;
    }
  });

  function draw(hass) {
    const attrs = hass.states[vac]?.attributes;
    const hist = ctx.settings.s.vacuumHistory || {};
    const fin = trackRun(attrs, hist);
    if (fin.length) ctx.settings.update((x) => { const c = (x.vacuumHistory ||= {}); for (const [id, v] of fin) c[id] = v; });
    const rooms = roomList(attrs, cfg(), ctx.editing);
    const hiddenN = roomList(attrs, cfg(), true).filter((r) => r.hidden).length;
    for (const id of [...picked]) if (!rooms.some((r) => r.id === id)) picked.delete(id);
    grid.replaceChildren(...rooms.map((r) => {
      const st = roomState(attrs, r.id);
      const b = h("button", { class: `hp-vacroom ${picked.has(r.id) ? "sel" : ""} ${st} ${r.hidden ? "off" : ""}`, dataset: { id: String(r.id) } },
        icon(r.icon), h("span", {}, r.name), st === "active" ? h("small", {}, "saugt gerade") : st === "done" ? h("small", {}, "fertig") : hist[r.id]?.last ? h("small", { class: "hp-vacroom-ago" }, ago(hist[r.id].last)) : null);
      b.addEventListener("click", async () => {
        if (ctx.editing) {
          const name = await ctx.prompt("Raumname", r.name);
          if (name === null) return;
          ctx.settings.update((x) => {
            const c = (x.vacuumRooms ||= {});
            c.names = { ...(c.names || {}) };
            if (name.trim() && name.trim() !== r.original) c.names[r.id] = name.trim(); else delete c.names[r.id];
          });
          return;
        }
        if (picked.has(r.id)) picked.delete(r.id); else picked.add(r.id);
        draw(ctx.hass);
      });
      if (ctx.editing) {
        const m = h("span", { class: "hp-edit-minus" + (r.hidden ? " plus" : ""), role: "button", "aria-label": r.hidden ? "Einblenden" : "Ausblenden" }, icon(r.hidden ? "mdi:plus" : "mdi:minus"));
        m.addEventListener("pointerdown", (e) => e.stopPropagation());
        m.addEventListener("click", (e) => {
          e.stopPropagation();
          ctx.settings.update((x) => {
            const c = (x.vacuumRooms ||= {});
            const set = new Set(c.hidden || []);
            if (set.has(r.id)) set.delete(r.id); else set.add(r.id);
            c.hidden = [...set];
          });
        });
        b.append(m);
      }
      return b;
    }));
    const st = modeSel && hass.states[modeSel];
    const options = st?.attributes?.options || [];
    modes.hidden = !options.length;
    modes.replaceChildren(...options.map((o) => {
      const b = h("button", { class: st.state === o ? "active" : "" }, modeLabel(o));
      b.addEventListener("click", () => hass.callService("select", "select_option", { entity_id: modeSel, option: o }));
      return b;
    }));
    rep.replaceChildren(icon("mdi:repeat"), `${repeats}×`);
    const n = picked.size;
    const est = estimate([...picked], hist, repeats);
    const estTxt = est.mins ? ` · ca. ${est.mins} Min., fertig gegen ${clock(Date.now() + est.mins * 60000)}${est.unknown ? " (+ " + est.unknown + " ohne Erfahrungswert)" : ""}` : "";
    // Frequently used combinations as one-tap shortcuts.
    const combos = Object.values(ctx.settings.s.vacuumCombos || {}).filter((c) => c.n >= 2 && c.ids.every((id) => rooms.some((r) => r.id === id))).sort((a, b) => b.n - a.n).slice(0, 3);
    quick.hidden = !combos.length || ctx.editing;
    quick.replaceChildren(...combos.map((c) => {
      const b = h("button", { class: "hp-chip small" }, icon("mdi:star-outline"), c.ids.map((id) => rooms.find((r) => r.id === id)?.name).join(" + "));
      b.addEventListener("click", () => { picked.clear(); c.ids.forEach((id) => picked.add(id)); draw(ctx.hass); });
      return b;
    }));
    sum.textContent = n ? `${n} ${n === 1 ? "Raum" : "Räume"} ausgewählt${estTxt}` : rooms.length ? "Tippe die Räume an, die geputzt werden sollen." : "Keine Räume gefunden.";
    start.disabled = !n || !hass.services?.dreame_vacuum?.vacuum_clean_segment;
    box.hidden = !rooms.length && !ctx.editing;
    box.querySelector(".hp-vacrooms-restore")?.remove();
    if (ctx.editing && hiddenN) box.append(h("small", { class: "hp-muted hp-vacrooms-restore" }, `${hiddenN} ausgeblendet (grau, mit + wieder einblenden)`));
  }

  box.append(h("div", { class: "hp-label" }, "Putzen"), quick, grid, sum, modes, h("div", { class: "hp-vacrooms-actions" }, rep, start));
  box.update = draw;
  draw(ctx.hass);
  ctx.live.push(box);
  return box;
}
