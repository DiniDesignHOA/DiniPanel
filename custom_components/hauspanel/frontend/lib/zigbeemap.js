// DiniPanel: the Zigbee network on the floor plan. Zigbee2MQTT measures it on request (bridge/request/networkmap); the
// result is kept in the panel's settings, so every screen shows it. The floor plan is the robot vacuum's own map when
// there is one (rooms and scale come with it), a picture of yours, or plain room boxes.
import { h, icon } from "./util.js";
import { svgEl } from "./popkit.js";
import { openSheet } from "./dialogs.js";

export const COORD = "Coordinator";
/** good, fair or weak, from the link quality (0..255). */
export const lqiClass = (v) => (v == null ? "none" : v >= 100 ? "good" : v >= 50 ? "fair" : "weak");
export const LQI_WORD = { good: "gut", fair: "mittel", weak: "schwach", none: "unbekannt" };

/** What Zigbee2MQTT answers, boiled down: nodes [ieee, name, type], links [a, b, lqi, relation of a to b]. */
export function packMap(raw, at = Date.now()) {
  const nodes = (raw?.nodes || []).map((n) => [n.ieeeAddr, n.friendlyName || n.ieeeAddr, n.type || ""]);
  const known = new Set(nodes.map((n) => n[0]));
  const links = (raw?.links || []).map((l) => [l.source?.ieeeAddr ?? l.sourceIeeeAddr, l.target?.ieeeAddr ?? l.targetIeeeAddr, l.lqi ?? l.linkquality ?? 0, l.relationship ?? 3])
    .filter(([a, b]) => known.has(a) && known.has(b) && a !== b);
  const failed = (raw?.nodes || []).filter((n) => n.failed?.length).map((n) => n.ieeeAddr);
  return { at, nodes, links, failed };
}

/** Both directions of a pair as one link with the weaker value: { a, b, lqi }. */
export function pairs(map) {
  const out = new Map();
  for (const [a, b, lqi] of map.links) {
    const k = [a, b].sort().join("|");
    const o = out.get(k);
    if (!o) out.set(k, { a, b, lqi });
    else o.lqi = Math.min(o.lqi, lqi);
  }
  return [...out.values()];
}

/**
 * Who hangs on whom: { ieee: { parent, lqi, sure } }. A battery device's parent is known (the router lists it as its child,
 * relationship 1, or itself as child of the other, 0). Mains devices form a mesh without a fixed parent; for them it is the
 * way to the coordinator whose weakest hop is the strongest, marked with sure: false.
 */
export function parents(map) {
  const type = new Map(map.nodes.map((n) => [n[0], n[2]]));
  const out = {};
  const put = (child, parent, lqi) => { if (type.get(child) === "EndDevice" && (!out[child] || out[child].lqi < lqi)) out[child] = { parent, lqi, sure: true }; };
  for (const [a, b, lqi, rel] of map.links) {
    if (rel === 1) put(a, b, lqi); // a is a child of b
    else if (rel === 0) put(b, a, lqi); // a is the parent of b
  }
  const all = pairs(map);
  const root = map.nodes.find((n) => n[2] === COORD)?.[0];
  // Widest path from the coordinator over the routers.
  const best = new Map(root ? [[root, Infinity]] : []);
  const todo = new Set(map.nodes.filter((n) => n[2] !== "EndDevice").map((n) => n[0]));
  while (todo.size) {
    const u = [...todo].reduce((x, y) => ((best.get(y) || 0) > (best.get(x) || 0) ? y : x));
    todo.delete(u);
    if (!best.get(u)) break;
    for (const { a, b, lqi } of all) {
      const v = a === u ? b : b === u ? a : null;
      if (!v || !todo.has(v)) continue;
      const w = Math.min(best.get(u), lqi);
      if (w > (best.get(v) || 0)) { best.set(v, w); out[v] = { parent: u, lqi, sure: false }; }
    }
  }
  // A battery device no router named as its child: its strongest neighbour.
  for (const [id, , ty] of map.nodes) {
    if (ty !== "EndDevice" || out[id]) continue;
    const l = all.filter((x) => x.a === id || x.b === id).sort((x, y) => y.lqi - x.lqi)[0];
    if (l) out[id] = { parent: l.a === id ? l.b : l.a, lqi: l.lqi, sure: false };
  }
  return out;
}

/** From the robot's coordinates to the picture's pixels, out of three calibration points; null when they don't do. */
export function affine(points) {
  if (!Array.isArray(points) || points.length < 3) return null;
  const [p, q, r] = points;
  const [x0, y0, x1, y1, x2, y2] = [p.vacuum.x, p.vacuum.y, q.vacuum.x, q.vacuum.y, r.vacuum.x, r.vacuum.y];
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (!det) return null;
  const solve = (u0, u1, u2) => {
    const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det;
    const b = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / det;
    return [a, b, u0 - a * x0 - b * y0];
  };
  const X = solve(p.map.x, q.map.x, r.map.x), Y = solve(p.map.y, q.map.y, r.map.y);
  const d = X[0] * Y[1] - X[1] * Y[0];
  if (!d) return null;
  return {
    to: (x, y) => [X[0] * x + X[1] * y + X[2], Y[0] * x + Y[1] * y + Y[2]],
    from: (u, v) => { const a = u - X[2], b = v - Y[2]; return [(a * Y[1] - b * X[1]) / d, (b * X[0] - a * Y[0]) / d]; },
  };
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-zäöüß0-9]/g, "");

/** Cameras that are a robot map with rooms and calibration. A saved map comes first: it doesn't change while the robot drives. */
export function mapCameras(hass) {
  const score = (id) => (/saved|map_\d|gespeichert/i.test(`${id} ${hass.states[id].attributes.friendly_name}`) ? 1 : 0);
  return Object.keys(hass.states).filter((id) => /^(camera|image)\./.test(id) && affine(hass.states[id].attributes.calibration_points) && Object.keys(hass.states[id].attributes.rooms || {}).length)
    .sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

/** The rooms of the robot map in pixels: { name: [left, top, right, bottom] }. */
export function mapRooms(attrs) {
  const f = affine(attrs?.calibration_points);
  const out = {};
  if (!f) return out;
  for (const r of Object.values(attrs.rooms || {})) {
    if (!r?.name || [r.x0, r.y0, r.x1, r.y1].some((v) => !Number.isFinite(v))) continue;
    const [a, b] = f.to(r.x0, r.y0), [c, d] = f.to(r.x1, r.y1);
    out[norm(r.name)] = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  }
  return out;
}

/** n places spread over a rectangle, away from its edge. */
export function spread([x0, y0, x1, y1], n) {
  const w = x1 - x0, hgt = y1 - y0;
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * w) / Math.max(1, hgt)))));
  const rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - r * cols : cols;
    return [x0 + (w * ((i % cols) + 0.5)) / inRow, y0 + (hgt * (r + 0.5)) / rows];
  });
}

/** Boxes for rooms when there is no floor plan: a grid on 1000 pixels. */
export function roomGrid(names) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(names.length * 1.4)));
  const rows = Math.max(1, Math.ceil(names.length / cols));
  const w = 1000 / cols, hgt = 210;
  return { size: [1000, rows * hgt], rooms: Object.fromEntries(names.map((n, i) => [n, [(i % cols) * w + 8, Math.floor(i / cols) * hgt + 8, ((i % cols) + 1) * w - 8, (Math.floor(i / cols) + 1) * hgt - 8]])) };
}

/** The Home Assistant device of a Zigbee address (Zigbee2MQTT: "zigbee2mqtt_0x…"), by address. */
export function zigbeeDevices(hass) {
  const out = {};
  for (const d of Object.values(hass.devices || {})) {
    for (const [dom, id] of d.identifiers || []) {
      const m = dom === "mqtt" && !/_bridge_/.test(id) && /_(0x[0-9a-f]{16})$/i.exec(String(id));
      if (m) out[m[1].toLowerCase()] = d;
    }
  }
  return out;
}

const topicOf = (s) => (s.zigbeeTopic || "zigbee2mqtt").replace(/\/+$/, "");

/** Ask Zigbee2MQTT to measure and wait for the answer. Admins only: Home Assistant lets nobody else listen to MQTT. */
export async function scan(ctx, timeout = 300000) {
  const base = topicOf(ctx.settings.s);
  let unsub, timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Keine Antwort von Zigbee2MQTT")), timeout);
      ctx.hass.connection.subscribeMessage((m) => {
        let r;
        try { r = JSON.parse(m.payload); } catch { return; }
        if (r.status !== "ok") return reject(new Error(r.error || "Zigbee2MQTT meldet einen Fehler"));
        if (r.data?.type === "raw") resolve(packMap(r.data.value));
      }, { type: "mqtt/subscribe", topic: `${base}/bridge/response/networkmap` }).then((u) => {
        unsub = u;
        return ctx.hass.callService("mqtt", "publish", { topic: `${base}/bridge/request/networkmap`, payload: JSON.stringify({ type: "raw", routes: false }) });
      }).catch(reject);
    });
  } finally {
    clearTimeout(timer);
    unsub?.();
  }
}

// One measurement at a time, also when the page is drawn anew meanwhile.
let running = null;
const sizes = new Map();

export function zigbeeMapBox(ctx) {
  const S = ctx.settings;
  const map = S.s.zigbeeMap || null;
  const el = h("div", { class: "hp-zb" });
  const patch = (fn) => S.update((x) => { const o = { ...(x.zigbeePlan || {}) }; fn(o); x.zigbeePlan = o; });
  const plan = S.s.zigbeePlan || {};
  const cams = mapCameras(ctx.hass);
  const kind = plan.kind || (cams.length ? "robot" : "rooms");
  const cam = cams.includes(plan.camera) ? plan.camera : cams[0];
  const devs = zigbeeDevices(ctx.hass);

  const admin = !!ctx.hass.user?.is_admin;
  const go = h("button", { class: "hp-chip", disabled: !!running || !admin }, icon(running ? "mdi:progress-clock" : "mdi:radar"), running ? "Misst gerade …" : map ? "Neu messen" : "Netz messen");
  go.addEventListener("click", () => ctx.confirm({
    title: "Zigbee-Netz messen?", text: "Das dauert je nach Größe etwa 10 Sekunden bis 2 Minuten. Solange reagieren Zigbee-Geräte träger.", ok: "Messen",
    onOk: async () => {
      running = scan(ctx);
      ctx.rerender();
      try { const m = await running; running = null; S.update((x) => { x.zigbeeMap = m; }); ctx.toast(`${m.nodes.length} Geräte gemessen`); } catch (e) { running = null; ctx.toast(`Messen nicht möglich: ${e.message || e}`); ctx.rerender(); }
    },
  }));
  const head = h("div", { class: "hp-vacpage-btns" }, go);
  if (!admin) head.append(h("small", { class: "hp-muted" }, "Messen kann nur ein Admin."));
  if (map) {
    const all = h("button", { class: `hp-chip ${plan.all ? "lit" : ""}`, onclick: () => patch((o) => { o.all = !o.all; }) }, icon("mdi:vector-polyline"), plan.all ? "Nur Hauptwege" : "Alle Verbindungen");
    head.append(all, h("small", { class: "hp-muted" }, `Gemessen ${new Date(map.at).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}`));
  }
  if (ctx.editing) {
    const opts = [["robot", "Roboterkarte", cams.length], ["image", "Eigenes Bild", true], ["rooms", "Nur Räume", true]].filter((o) => o[2]);
    head.append(h("div", { class: "hp-seg" }, opts.map(([k, l]) => h("button", { class: kind === k ? "active" : "", onclick: async () => {
      if (k === "image") {
        const url = await ctx.prompt("Adresse des Bildes, z. B. /local/grundriss.png", plan.image || "/local/grundriss.png");
        if (!url) return;
        patch((o) => { o.kind = k; o.image = url; });
      } else patch((o) => { o.kind = k; });
    } }, l))));
    if (kind === "robot" && cams.length > 1) {
      const sel = h("select", { class: "hp-select", "aria-label": "Karte" }, cams.map((c) => h("option", { value: c, selected: c === cam }, ctx.hass.states[c].attributes.friendly_name || c)));
      sel.addEventListener("change", () => patch((o) => { o.camera = sel.value; }));
      head.append(sel);
    }
    if (plan.pos?.[kind]) head.append(h("button", { class: "hp-chip", onclick: () => patch((o) => { const p = { ...o.pos }; delete p[kind]; o.pos = p; }) }, icon("mdi:restore"), "Geräte neu verteilen"));
    if (map) head.append(h("small", { class: "hp-muted" }, "Geräte lassen sich jetzt an ihren Platz ziehen."));
  }
  el.append(head);
  if (!map) {
    el.append(h("p", { class: "hp-muted" }, "Noch keine Messung. Tippe auf „Netz messen“, dann siehst du hier, welches Gerät an welchem hängt und wo der Empfang schwach ist."));
    return el;
  }

  const up = parents(map);
  const info = new Map(map.nodes.map(([id, name, type]) => {
    const d = devs[String(id).toLowerCase()];
    const area = ctx.hass.areas?.[d?.area_id];
    return [id, { id, type, name: type === COORD ? "Zigbee-Stick" : d?.name_by_user || d?.name || name, room: area?.name || "", up: up[id] }];
  }));

  const stage = h("div", { class: `hp-zb-stage ${kind}` });
  el.append(stage);
  // Drawn once the size of the plan is known.
  const draw = ([W, H], rooms, f) => {
    stage.style.aspectRatio = `${W} / ${H}`;
    const pos = {};
    const own = plan.pos?.[kind] || {};
    const byRoom = new Map();
    for (const n of info.values()) {
      const p = own[n.id];
      if (p) { pos[n.id] = f ? f.to(p[0], p[1]) : [p[0] * W, p[1] * H]; continue; }
      const k = rooms[norm(n.room)] ? norm(n.room) : "";
      byRoom.set(k, [...(byRoom.get(k) || []), n]);
    }
    // Devices whose room is not on the plan wait in a strip at the bottom.
    for (const [k, list] of byRoom) spread(k ? rooms[k] : [0, H * 0.93, W, H], list.length).forEach((p, i) => { pos[list[i].id] = p; });
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none" });
    const lines = [];
    const line = (a, b, lqi, cls) => { const l = svgEl("line", { class: `${lqiClass(lqi)} ${cls}`, "vector-effect": "non-scaling-stroke" }); lines.push([l, a, b]); svg.append(l); };
    const main = new Set();
    for (const n of info.values()) if (n.up) main.add([n.id, n.up.parent].sort().join("|"));
    if (plan.all) for (const p of pairs(map)) if (!main.has([p.a, p.b].sort().join("|"))) line(p.a, p.b, p.lqi, "side");
    for (const n of info.values()) if (n.up) line(n.id, n.up.parent, n.up.lqi, "main");
    const place = () => { for (const [l, a, b] of lines) { l.setAttribute("x1", pos[a][0]); l.setAttribute("y1", pos[a][1]); l.setAttribute("x2", pos[b][0]); l.setAttribute("y2", pos[b][1]); } };
    place();
    stage.append(svg);
    for (const n of info.values()) {
      const q = n.type === COORD ? "coord" : lqiClass(n.up?.lqi);
      const b = h("button", { class: `hp-zb-node ${q} ${n.type === "EndDevice" ? "end" : "router"}`, "aria-label": n.name }, icon(n.type === COORD ? "mdi:zigbee" : n.type === "Router" ? "mdi:power-plug" : "mdi:battery"), h("span", {}, n.name));
      const at = () => { b.style.left = `${(Math.min(W, Math.max(0, pos[n.id][0])) / W) * 100}%`; b.style.top = `${(Math.min(H, Math.max(0, pos[n.id][1])) / H) * 100}%`; };
      at();
      if (ctx.editing) {
        b.addEventListener("pointerdown", (e) => {
          e.preventDefault(); e.stopPropagation();
          b.setPointerCapture(e.pointerId);
          const box = stage.getBoundingClientRect();
          let did = false;
          const mv = (ev) => { did = true; pos[n.id] = [Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width)) * W, Math.min(1, Math.max(0, (ev.clientY - box.top) / box.height)) * H]; at(); place(); };
          const done = () => {
            b.removeEventListener("pointermove", mv);
            if (!did) return;
            // On the robot's map the place is kept in the robot's own coordinates: the picture's cut-out may change.
            const p = f ? f.from(...pos[n.id]) : [pos[n.id][0] / W, pos[n.id][1] / H];
            patch((o) => { o.pos = { ...(o.pos || {}), [kind]: { ...(o.pos?.[kind] || {}), [n.id]: p.map((v) => Math.round(v * 10000) / 10000) } }; });
          };
          b.addEventListener("pointermove", mv);
          b.addEventListener("pointerup", done, { once: true });
          b.addEventListener("pointercancel", done, { once: true });
        });
      } else b.addEventListener("click", () => nodeSheet(ctx, n, info, map));
      stage.append(b);
    }
  };

  if (kind === "rooms") {
    const names = [...new Set([...info.values()].map((n) => n.room).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const g = roomGrid(names);
    for (const n of names) {
      const [x0, y0, x1, y1] = g.rooms[n];
      const [W, H] = [g.size[0], g.size[1] / 0.92];
      stage.append(h("div", { class: "hp-zb-room", style: `left:${(x0 / W) * 100}%;top:${(y0 / H) * 100}%;width:${((x1 - x0) / W) * 100}%;height:${((y1 - y0) / H) * 100}%` }, n));
    }
    draw([g.size[0], g.size[1] / 0.92], Object.fromEntries(Object.entries(g.rooms).map(([k, v]) => [norm(k), v])), null);
  } else {
    const st = kind === "robot" ? ctx.hass.states[cam] : null;
    const img = h("img", { alt: "Grundriss", draggable: "false" });
    const src = kind === "robot" ? cam : plan.image;
    const plot = () => {
      if (stage.querySelector("svg")) return;
      draw(sizes.get(src), st ? mapRooms(st.attributes) : {}, st ? affine(st.attributes.calibration_points) : null);
    };
    img.addEventListener("load", () => { sizes.set(src, [img.naturalWidth, img.naturalHeight]); plot(); });
    img.addEventListener("error", () => stage.replaceChildren(h("p", { class: "hp-muted" }, "Der Grundriss lässt sich gerade nicht laden.")));
    img.src = st ? st.attributes.entity_picture || `/api/camera_proxy/${cam}?token=${st.attributes.access_token}` : plan.image;
    stage.append(img);
    // Seen before: drawn right away at its full height, so the page doesn't jump when it is drawn anew.
    if (sizes.has(src)) plot();
  }

  // Who has a poor connection, worst first.
  const poor = [...info.values()].filter((n) => n.type !== COORD && (!n.up || lqiClass(n.up.lqi) !== "good")).sort((a, b) => (a.up?.lqi ?? -1) - (b.up?.lqi ?? -1));
  el.append(h("div", { class: "hp-zb-legend" }, ["good", "fair", "weak"].map((k) => h("span", { class: k }, h("i"), `Empfang ${LQI_WORD[k]}`)), h("span", {}, icon("mdi:power-plug"), "leitet weiter"), h("span", {}, icon("mdi:battery"), "mit Batterie")));
  el.append(h("div", { class: "hp-label" }, poor.length ? "Hier ist der Empfang nicht gut" : "Überall guter Empfang"));
  if (poor.length) {
    el.append(h("div", { class: "hp-qlist" }, poor.map((n) => {
      const r = h("div", { class: "hp-qrow", role: "button", tabindex: "0" }, h("span", { class: `hp-qrow-ic zb-${lqiClass(n.up?.lqi)}` }, icon("mdi:signal")),
        h("div", { class: "hp-qrow-text" }, h("b", {}, n.name), h("small", {}, [n.room, n.up ? `${n.up.sure ? "hängt an" : "bester Weg über"} ${info.get(n.up.parent)?.name}` : "keine Verbindung gemessen"].filter(Boolean).join(" · "))),
        h("span", { class: "hp-qrow-val" }, n.up ? `${n.up.lqi}` : "–"));
      r.addEventListener("click", () => nodeSheet(ctx, n, info, map));
      return r;
    })));
  }
  return el;
}

function nodeSheet(ctx, n, info, map) {
  const sheet = openSheet(ctx, { title: n.name, subtitle: [n.room, { Coordinator: "Zentrale", Router: "Steckdose oder Lampe, leitet weiter", EndDevice: "Batteriegerät" }[n.type]].filter(Boolean).join(" · "), cls: "qsheet" });
  const kids = [...info.values()].filter((x) => x.up?.parent === n.id);
  const near = pairs(map).filter((p) => p.a === n.id || p.b === n.id).map((p) => ({ n: info.get(p.a === n.id ? p.b : p.a), lqi: p.lqi })).sort((a, b) => b.lqi - a.lqi);
  const row = (x, lqi, sub) => h("div", { class: "hp-qrow" }, h("span", { class: `hp-qrow-ic zb-${lqiClass(lqi)}` }, icon("mdi:signal")), h("div", { class: "hp-qrow-text" }, h("b", {}, x.name), h("small", {}, sub || x.room)), h("span", { class: "hp-qrow-val" }, `${lqi} · ${LQI_WORD[lqiClass(lqi)]}`));
  sheet.body.append(...[
    n.up ? h("div", { class: "hp-label" }, n.up.sure ? "Hängt an" : "Bester Weg über") : null,
    n.up ? h("div", { class: "hp-qlist" }, row(info.get(n.up.parent), n.up.lqi)) : null,
    kids.length ? h("div", { class: "hp-label" }, `Daran hängen ${kids.length}`) : null,
    kids.length ? h("div", { class: "hp-qlist" }, kids.map((k) => row(k, k.up.lqi))) : null,
    near.length ? h("div", { class: "hp-label" }, "Alle Nachbarn") : null,
    near.length ? h("div", { class: "hp-qlist" }, near.map((x) => row(x.n, x.lqi))) : null,
    n.type !== COORD && lqiClass(n.up?.lqi) !== "good" ? h("p", { class: "hp-muted small" }, "Tipp: Eine Zigbee-Steckdose auf halbem Weg verbessert den Empfang. Danach neu messen.") : null,
  ].filter(Boolean));
}
