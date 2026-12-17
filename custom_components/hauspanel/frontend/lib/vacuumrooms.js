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

export function roomsBox(ctx, vac) {
  const box = h("div", { class: "hp-card hp-vacrooms" });
  const grid = h("div", { class: "hp-vacrooms-grid" });
  const modes = h("div", { class: "hp-seg hp-vacrooms-modes" });
  const sum = h("div", { class: "hp-vacrooms-sum" });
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
      picked.clear();
      draw(ctx.hass);
    } catch (e) {
      sum.textContent = `Start nicht möglich: ${e.message || e}`;
    }
  });

  function draw(hass) {
    const attrs = hass.states[vac]?.attributes;
    const rooms = roomList(attrs, cfg(), ctx.editing);
    const hiddenN = roomList(attrs, cfg(), true).filter((r) => r.hidden).length;
    for (const id of [...picked]) if (!rooms.some((r) => r.id === id)) picked.delete(id);
    grid.replaceChildren(...rooms.map((r) => {
      const st = roomState(attrs, r.id);
      const b = h("button", { class: `hp-vacroom ${picked.has(r.id) ? "sel" : ""} ${st} ${r.hidden ? "off" : ""}`, dataset: { id: String(r.id) } },
        icon(r.icon), h("span", {}, r.name), st === "active" ? h("small", {}, "saugt gerade") : st === "done" ? h("small", {}, "fertig") : null);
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
    sum.textContent = n ? `${n} ${n === 1 ? "Raum" : "Räume"} ausgewählt` : rooms.length ? "Tippe die Räume an, die geputzt werden sollen." : "Keine Räume gefunden.";
    start.disabled = !n || !hass.services?.dreame_vacuum?.vacuum_clean_segment;
    box.hidden = !rooms.length && !ctx.editing;
    box.querySelector(".hp-vacrooms-restore")?.remove();
    if (ctx.editing && hiddenN) box.append(h("small", { class: "hp-muted hp-vacrooms-restore" }, `${hiddenN} ausgeblendet (grau, mit + wieder einblenden)`));
  }

  box.append(h("div", { class: "hp-label" }, "Putzen"), grid, sum, modes, h("div", { class: "hp-vacrooms-actions" }, rep, start));
  box.update = draw;
  draw(ctx.hass);
  ctx.live.push(box);
  return box;
}
