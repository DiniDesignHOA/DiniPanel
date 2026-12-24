// DiniPanel: pages made of boxes that can be edited on the panel itself (robot vacuum, ControlRoom).
// A box can be moved, hidden, renamed, given a height and its own rows; own boxes can be added. Everything is kept in
// one setting per page: { order: [id], [id]: { title, col: "left"|"right"|"wide", hidden, height, rows: [{ e, l }] } }.
import { h, icon, domainOf, entityName } from "./util.js";
import { openSheet, addDialog } from "./dialogs.js";
import { sortable } from "./drag.js";

export const COLS = ["left", "right", "wide"];
export const OWN = "own:";
const NAMES = { left: "Links", right: "Rechts", wide: "Ganze Breite" };

/** Where every box goes: own choice first, then the default. Unknown ids in the setting are ignored. */
export function boxLayout(saved, defs) {
  const s = saved || {};
  const own = Object.keys(s).filter((k) => k.startsWith(OWN) && s[k]).map((id) => ({ id, col: "right" }));
  const all = new Map([...defs, ...own].map((d) => [d.id, d]));
  // Boxes nobody has sorted yet keep their place behind the box they follow by default.
  const order = (Array.isArray(s.order) ? s.order : []).filter((id) => all.has(id));
  let last = -1;
  for (const id of all.keys()) {
    const at = order.indexOf(id);
    if (at >= 0) { last = at; continue; }
    if (order.length && last < 0 && !id.startsWith(OWN)) { order.unshift(id); last = 0; continue; }
    if (id.startsWith(OWN) || last < 0) order.push(id);
    else order.splice(++last, 0, id);
    last = order.indexOf(id);
  }
  const out = { left: [], right: [], wide: [], hidden: [] };
  for (const id of new Set(order)) {
    const c = s[id] || {};
    if (c.hidden) { out.hidden.push(id); continue; }
    out[COLS.includes(c.col) ? c.col : all.get(id).col].push(id);
  }
  return out;
}

/** "main_brush_left" → "main_brush": what a wear sensor, its hours left and its reset button have in common. */
const keyOf = (hass, id) => {
  const e = hass.entities?.[id];
  return e?.translation_key || id.split(".")[1];
};

/** The hours left and the reset button that belong to a wear sensor (Dreame/Mova: same device, same stem). */
export function wearParts(hass, id) {
  const dev = hass.entities?.[id]?.device_id;
  if (!dev) return { time: null, reset: null };
  const mates = Object.values(hass.entities).filter((e) => e.device_id === dev && hass.states[e.entity_id]).map((e) => e.entity_id);
  const key = keyOf(hass, id).replace(/_left$/, "");
  const stems = [...new Set([key, key.replace(/_dirty$/, ""), key.replace(/_cleaning$/, "")])];
  const find = (domain, names) => {
    for (const n of names) {
      const hit = mates.find((m) => domainOf(m) === domain && keyOf(hass, m) === n) || mates.find((m) => domainOf(m) === domain && m.endsWith(`_${n}`));
      if (hit) return hit;
    }
    return null;
  };
  return { time: find("sensor", stems.map((k) => `${k}_time_left`)), reset: find("button", stems.map((k) => `reset_${k}`)) };
}

const label = (hass, row) => row.l || entityName(hass, row.e) || row.e;
const text = (hass, st) => (hass.formatEntityState ? hass.formatEntityState(st) : [st.state, st.attributes.unit_of_measurement].filter(Boolean).join(" "));

/** One row: a value, or something to set, press or switch, by the kind of entity. `bar`: percent values as a bar. */
export function rowEl(ctx, row, bar = false) {
  const id = row.e;
  const d = domainOf(id);
  const st0 = ctx.hass.states[id];
  if (!st0) return null;
  const call = (domain, service, data = {}) => ctx.hass.callService(domain, service, { entity_id: id, ...data });
  if (bar && st0.attributes.unit_of_measurement === "%") {
    const parts = wearParts(ctx.hass, id);
    const val = h("b", {});
    const fill = h("u", {});
    const sub = h("small", { class: "hp-muted" });
    const name = label(ctx.hass, row);
    const reset = parts.reset ? h("button", { class: "hp-round ghost small", "aria-label": `${name} zurücksetzen`, title: "Zurücksetzen" }, icon("mdi:restore")) : null;
    reset?.addEventListener("click", () => ctx.confirm({
      title: `${name} zurücksetzen?`, text: "Nur bestätigen, wenn du das Teil gerade gereinigt oder getauscht hast. Der Zähler beginnt dann wieder bei 100 %.",
      ok: "Zurücksetzen", onOk: () => ctx.hass.callService("button", "press", { entity_id: parts.reset }),
    }));
    const el = h("div", { class: "hp-vacpage-bar" }, h("div", {}, h("span", {}, name), val, reset), h("i", {}, fill), sub);
    el.update = (hass) => {
      const st = hass.states[id];
      const v = Number(st?.state);
      const ok = st && st.state !== "" && Number.isFinite(v);
      val.textContent = ok ? `${Math.round(v)} %` : "–";
      fill.style.width = `${ok ? Math.max(0, Math.min(100, v)) : 0}%`;
      el.classList.toggle("low", ok && v <= 10);
      const t = parts.time && hass.states[parts.time];
      const left = t && Number.isFinite(Number(t.state)) ? `noch ${text(hass, t)}` : "";
      sub.textContent = ok && v <= 10 ? ["Bitte reinigen oder tauschen", left].filter(Boolean).join(", ") : left;
      sub.hidden = !sub.textContent;
    };
    el.update(ctx.hass);
    return el;
  }
  let ctl;
  if (d === "select" || d === "input_select") {
    ctl = h("select", { "aria-label": label(ctx.hass, row) });
    ctl.addEventListener("change", () => call(d, "select_option", { option: ctl.value }));
  } else if (d === "number" || d === "input_number") {
    ctl = h("input", { type: "number", "aria-label": label(ctx.hass, row), min: st0.attributes.min, max: st0.attributes.max, step: st0.attributes.step });
    ctl.addEventListener("change", () => call(d, "set_value", { value: Number(ctl.value) }));
  } else if (["button", "input_button", "scene", "script"].includes(d)) {
    ctl = h("button", { class: "hp-chip small" }, icon("mdi:play"), "Ausführen");
    ctl.addEventListener("click", () => call(d, d.endsWith("button") ? "press" : "turn_on"));
  } else if (["switch", "light", "input_boolean", "fan"].includes(d)) {
    ctl = h("button", { class: "hp-switch", role: "switch", "aria-label": label(ctx.hass, row) }, h("span"));
    ctl.addEventListener("click", () => call("homeassistant", "toggle"));
  } else {
    ctl = h("b", { role: "button", tabindex: "0" });
    ctl.addEventListener("click", () => !ctx.editing && ctx.openDetailsPlain?.(id));
  }
  const el = h(["select", "input"].includes(ctl.localName) ? "label" : "div", { class: "hp-vacpage-row" }, h("span", {}, label(ctx.hass, row)), ctl);
  el.update = (hass) => {
    const st = hass.states[id];
    if (!st) return;
    if (ctl.localName === "select") {
      const opts = [...new Set([...(st.attributes.options || []), st.state])];
      if (ctl.dataset.opts !== opts.join("|")) {
        ctl.dataset.opts = opts.join("|");
        ctl.replaceChildren(...opts.map((o) => h("option", { value: o }, hass.formatEntityState ? hass.formatEntityState(st, o) : o)));
      }
      ctl.value = st.state;
      ctl.disabled = st.state === "unavailable";
    } else if (ctl.localName === "input") {
      if (ctl.getRootNode().activeElement !== ctl) ctl.value = st.state;
    } else if (ctl.localName === "b") ctl.textContent = text(hass, st);
    else if (ctl.classList.contains("hp-switch")) {
      ctl.classList.toggle("on", st.state === "on");
      ctl.setAttribute("aria-checked", String(st.state === "on"));
    } else ctl.disabled = st.state === "unavailable";
  };
  el.update(ctx.hass);
  return el;
}

/** Move an entry of a list by d places (a copy; out of range changes nothing). */
export function moved(list, i, d) {
  const out = [...list];
  const j = i + d;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/**
 * The page. `defs`: [{ id, title, col, lead?: element(s) with .update, rows?: [{ e, l }], bar?, fixed? }].
 * `fixed` boxes have no rows to pick. `candidates()` lists the entities offered first when a row is added.
 */
export function boxPage(ctx, { store, defs, candidates = () => [], cls = "" }) {
  const saved = () => ctx.settings.s[store] || {};
  const cfgOf = (id) => saved()[id] || {};
  const set = (id, change) => ctx.settings.update((x) => {
    const all = { ...(x[store] || {}) };
    all[id] = { ...(all[id] || {}), ...change };
    for (const [k, v] of Object.entries(all[id])) if (v === undefined || v === null || v === "") delete all[id][k];
    x[store] = all;
  });
  const drop = (id) => ctx.settings.update((x) => {
    const all = { ...(x[store] || {}) };
    delete all[id];
    x[store] = all;
  });
  const byId = new Map(defs.map((d) => [d.id, d]));
  const defOf = (id) => byId.get(id) || { id, title: "Eigene Karte", col: "right", rows: [] };
  const titleOf = (id) => cfgOf(id).title || defOf(id).title;
  const rowsOf = (id) => (Array.isArray(cfgOf(id).rows) ? cfgOf(id).rows : defOf(id).rows || []).filter((r) => r?.e);
  const lay = boxLayout(saved(), defs);

  const build = (id) => {
    const def = defOf(id);
    const cfg = cfgOf(id);
    const rows = def.fixed ? [] : rowsOf(id).map((r) => rowEl(ctx, r, !!def.bar)).filter(Boolean);
    const lead = [def.lead].flat().filter(Boolean);
    // Nothing to show: the box stays away, except while editing.
    if (!lead.length && !rows.length && !ctx.editing) return null;
    const parts = [...lead, ...rows];
    const inner = def.bare ? h("div", { class: "hp-pbox-bare" }, ...parts)
      : h("div", { class: "hp-card hp-vacpage-box" }, h("div", { class: "hp-label" }, titleOf(id)), ...parts,
        !parts.length ? h("small", { class: "hp-muted" }, "Noch leer. Mit dem Stift Zeilen hinzufügen.") : null);
    if (cfg.height) { inner.style.height = `${cfg.height}px`; inner.classList.add("sized"); }
    const el = h("div", { class: "hp-pbox", dataset: { key: id } }, inner);
    if (ctx.editing) {
      const b = (ic, name, fn) => h("button", { class: "hp-round", "aria-label": `${titleOf(id)}: ${name}`, title: name, onclick: fn }, icon(ic));
      el.append(h("div", { class: "hp-owncard-edit" },
        h("span", { class: "hp-round hp-handle", title: "Ziehen" }, icon("mdi:drag")),
        b("mdi:pencil-outline", "Bearbeiten", () => editBox(id)),
        b("mdi:arrow-left-right", "Andere Spalte", () => {
          const now = COLS.find((c) => lay[c].includes(id));
          set(id, { col: COLS[(COLS.indexOf(now) + 1) % COLS.length] });
        }),
        b(id.startsWith(OWN) ? "mdi:delete-outline" : "mdi:minus", id.startsWith(OWN) ? "Löschen" : "Ausblenden", () => (id.startsWith(OWN)
          ? ctx.confirm({ title: `„${titleOf(id)}“ löschen?`, text: "Die Karte und ihre Zeilen verschwinden von dieser Seite.", ok: "Löschen", danger: true, onOk: () => drop(id) })
          : set(id, { hidden: true })))));
    }
    el.update = (hass) => { for (const p of parts) p.update?.(hass); };
    return el;
  };

  function editBox(id) {
    const def = defOf(id);
    const sheet = openSheet(ctx, { title: "Karte bearbeiten", subtitle: titleOf(id), cls: "tall" });
    const draw = () => {
      const cfg = cfgOf(id);
      const title = h("input", { class: "hp-input", type: "text", value: cfg.title || "", placeholder: def.title, "aria-label": "Titel" });
      title.addEventListener("change", () => set(id, { title: title.value.trim() }));
      const col = COLS.find((c) => boxLayout(saved(), defs)[c].includes(id)) || def.col;
      const cols = h("div", { class: "hp-seg" }, COLS.map((c) => h("button", { class: c === col ? "active" : "", onclick: () => { set(id, { col: c }); draw(); } }, NAMES[c])));
      const hv = h("b", {}, cfg.height ? `${cfg.height} px` : "Automatisch");
      const range = h("input", { type: "range", min: "0", max: "1200", step: "20", value: String(cfg.height || 0), style: "width:100%", "aria-label": "Höhe" });
      range.addEventListener("input", () => { hv.textContent = Number(range.value) ? `${range.value} px` : "Automatisch"; });
      range.addEventListener("change", () => set(id, { height: Number(range.value) || null }));
      const parts = [
        ...(def.bare ? [] : [h("div", { class: "hp-label" }, "Titel"), title]),
        h("div", { class: "hp-label" }, "Platz"), cols,
        h("div", { class: "hp-label" }, "Höhe: ", hv), range,
      ];
      if (!def.fixed) {
        const rows = rowsOf(id);
        const save = (list) => { set(id, { rows: list }); draw(); };
        const btn = (ic, name, fn, off) => h("button", { class: "hp-round small", "aria-label": name, title: name, disabled: !!off, onclick: fn }, icon(ic));
        parts.push(h("div", { class: "hp-label" }, "Zeilen"), h("div", { class: "hp-qlist hp-pbox-rows" }, rows.map((r, i) => {
          const name = h("input", { class: "hp-input", type: "text", value: r.l || "", placeholder: entityName(ctx.hass, r.e) || r.e, "aria-label": "Name der Zeile" });
          name.addEventListener("change", () => { const l = [...rows]; l[i] = { ...r, l: name.value.trim() }; save(l); });
          return h("div", { class: "hp-qrow" }, h("div", { class: "hp-qrow-text" }, name, h("small", {}, ctx.hass.states[r.e] ? r.e : `${r.e} (nicht vorhanden)`)),
            btn("mdi:chevron-up", "Nach oben", () => save(moved(rows, i, -1)), i === 0),
            btn("mdi:chevron-down", "Nach unten", () => save(moved(rows, i, 1)), i === rows.length - 1),
            btn("mdi:minus", "Entfernen", () => save(rows.filter((_, j) => j !== i))));
        })));
        const add = (e) => { const now = rowsOf(id); if (!now.some((r) => r.e === e)) save([...now, { e }]); };
        const offer = candidates().filter((e) => !rows.some((r) => r.e === e));
        const tools = h("div", { class: "hp-cardedit-btns" });
        if (offer.length) tools.append(h("button", { class: "hp-chip", onclick: () => pickSheet(offer, add) }, icon("mdi:plus"), "Zeile von diesem Gerät"));
        tools.append(h("button", { class: "hp-chip", onclick: () => addDialog(ctx, { container: `box:${store}`, autoItems: [], entitiesOnly: true, title: "Zeile hinzufügen", onPick: add }) }, icon("mdi:magnify-plus-outline"), "Anderes Gerät"));
        parts.push(tools);
      }
      if (saved()[id] && !id.startsWith(OWN)) {
        parts.push(h("div", { class: "hp-cardedit-btns" }, h("button", { class: "hp-chip", onclick: () => { drop(id); draw(); } }, icon("mdi:restore"), "Karte auf Standard zurücksetzen")));
      }
      sheet.body.replaceChildren(...parts);
    };
    draw();
  }

  function pickSheet(ids, onPick) {
    const sheet = openSheet(ctx, { title: "Zeile hinzufügen", cls: "tall" });
    const q = h("input", { class: "hp-input", type: "search", placeholder: "Suchen" });
    const list = h("div", { class: "hp-add-list" });
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      list.replaceChildren(...ids.filter((e) => !s || `${entityName(ctx.hass, e)} ${e}`.toLowerCase().includes(s)).map((e) => {
        const row = h("button", { class: "hp-add-row" }, h("div", { class: "hp-add-text" }, h("div", {}, entityName(ctx.hass, e) || e), h("small", {}, text(ctx.hass, ctx.hass.states[e]))), icon("mdi:plus"));
        row.addEventListener("click", () => { onPick(e); row.disabled = true; row.classList.add("there"); });
        return row;
      }));
    };
    q.addEventListener("input", draw);
    draw();
    sheet.body.append(q, list);
  }

  const live = [];
  const column = (c) => {
    const box = h("div", { class: `hp-pbox-col ${c}` });
    for (const id of lay[c]) {
      const el = build(id);
      if (!el) continue;
      live.push(el);
      box.append(el);
    }
    // Dropped inside its column: the order of this column, the other ones as they were.
    sortable(box, { handle: ".hp-handle", axis: "y", onDrop: (keys) => ctx.settings.update((x) => {
      const next = { ...lay, [c]: keys };
      x[store] = { ...(x[store] || {}), order: [...next.left, ...next.right, ...next.wide, ...lay.hidden] };
    }) });
    return box;
  };
  const left = column("left"), right = column("right"), wide = column("wide");
  const solo = !left.children.length || !right.children.length;
  const root = h("div", { class: `hp-pboxes ${cls}` }, h("div", { class: `hp-vacpage ${solo ? "solo" : ""}` }, left, right), wide);
  if (ctx.editing) {
    root.append(h("div", { class: "hp-edit-tools" },
      h("button", { class: "hp-chip", onclick: async () => {
        const title = await ctx.prompt("Titel der neuen Karte", "");
        if (title === null) return;
        const id = OWN + Math.random().toString(36).slice(2, 9);
        set(id, { title: title || "Eigene Karte", rows: [] });
        editBox(id);
      } }, icon("mdi:playlist-plus"), "Werte-Karte hinzufügen"),
      ...lay.hidden.map((id) => h("button", { class: "hp-chip", onclick: () => set(id, { hidden: null }) }, icon("mdi:eye-outline"), `${titleOf(id)} einblenden`)),
      Object.keys(saved()).length ? h("button", { class: "hp-chip", onclick: () => ctx.confirm({ title: "Alles auf Standard?", text: "Reihenfolge, Titel, Zeilen und eigene Werte-Karten dieser Seite gehen verloren.", ok: "Zurücksetzen", danger: true, onOk: () => ctx.settings.update((x) => { delete x[store]; }) }) }, icon("mdi:restore"), "Seite zurücksetzen") : null));
  }
  root.update = (hass) => { for (const el of live) el.update(hass); };
  ctx.live.push(root);
  return root;
}
