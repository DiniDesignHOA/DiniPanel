// "Who was there": the last people, cars and animals the outdoor cameras (Frigate) saw, as pictures with
// name or number plate when Frigate knows them, filterable, a tap shows the big picture.
import { h, icon, toggleSwitch, formatDate } from "./util.js";
import { openSheet } from "./dialogs.js";
import { t } from "./i18n.js";
import { clock } from "./popkit.js";
import { clipSources, cameraClips, clipUrl } from "./clips.js";

const INDOOR = /baby|nursery|kind|technik|wand|tablet|wohn|schlaf|buero|büro|office|flur|hallway|kueche|küche|kitchen/i;
const OUTSIDE = /outdoor|outside|garten|garden|einfahrt|driveway|drive|terrasse|terrace|patio|hof|yard|au(ß|ss)en|pool|carport|strasse|straße|street|eingang|entrance|front/i;
/** A camera inside the house: by its room (and that room's floor) when it has one, else by its name. */
function indoorCam(hass, id) {
  const e = hass.entities?.[id];
  const areaId = e?.area_id || hass.devices?.[e?.device_id]?.area_id;
  const area = areaId && hass.areas?.[areaId];
  if (area) return !OUTSIDE.test(`${area.area_id} ${area.name} ${area.floor_id || ""}`);
  return INDOOR.test(`${id} ${hass.states[id].attributes.camera_name}`);
}
export const LABEL_IC = { person: "mdi:account", car: "mdi:car", dog: "mdi:dog", cat: "mdi:cat", bicycle: "mdi:bicycle", motorcycle: "mdi:motorbike", package: "mdi:package-variant" };

/** Frigate's outdoor cameras: { instance, cameras: [frigate camera names], names: { cam: HA name } }. */
export function frigateOutdoor(hass, { only = null } = {}) {
  const cams = Object.keys(hass.states).filter((id) => id.startsWith("camera.") && hass.states[id].attributes.client_id && hass.states[id].attributes.camera_name);
  // With "only" (the cameras on the Security page): those, indoors or not.
  const outdoor = only ? cams.filter((id) => only.includes(id)) : cams.filter((id) => !indoorCam(hass, id));
  if (!outdoor.length) return null;
  const names = {};
  // Frigate's own camera name may differ from the entity id in case ("Einfahrt" vs einfahrt): ask for both.
  const keys = outdoor.flatMap((id) => {
    const a = hass.states[id].attributes;
    const key = id.split(".")[1].replace(/_frigate$/, "");
    const label = a.friendly_name || a.camera_name || key;
    names[key] = label;
    names[a.camera_name] = label;
    return [...new Set([key, a.camera_name])];
  });
  return { instance: hass.states[outdoor[0]].attributes.client_id, cameras: keys, names };
}

export async function loadVisits(hass, { hours = 24, labels = ["person", "car", "dog", "cat"], limit = 40, only = null } = {}) {
  const f = frigateOutdoor(hass, { only });
  if (!f) return [];
  try {
    const q = { type: "frigate/events/get", instance_id: f.instance, cameras: f.cameras, limit, has_snapshot: true, after: Math.floor(Date.now() / 1000 - hours * 3600) };
    if (labels) q.labels = labels;
    const r = await hass.callWS(q);
    const list = typeof r === "string" ? JSON.parse(r) : r;
    return (list || []).map((e) => ({ ...e, camName: f.names[e.camera] || e.camera, instance: f.instance }));
  } catch { return []; }
}

/**
 * Frigate's pictures and clips through the signed-in API (A263). The integration's notification proxy
 * (/api/frigate/<instance>/notifications/<id>/…) answers 403 to everyone once "unauthenticated notification event
 * proxy" is off, signed in or not. These work with a login: the thumbnail, the snapshot and the recording of the
 * event's time span (Frigate's own clip adds a few seconds before and after; PAD_S does the same). A running event
 * has no end yet: up to now. The animated preview only exists behind the proxy.
 */
export const PAD_S = 5;
// A parked car stays an event for hours (no end): the clip is its first two minutes, so a phone isn't sent 70 MB.
export const CLIP_MAX_S = 120;
export function frigatePaths(e, now = Date.now() / 1000) {
  const base = `/api/frigate/${e.instance}`;
  const end = Math.min(Number.isFinite(e.end_time) ? e.end_time : now, e.start_time + CLIP_MAX_S);
  return {
    thumb: `${base}/thumbnail/${e.id}`,
    snapshot: `${base}/snapshot/${e.id}`,
    clip: `${base}/recording/${e.camera}/start/${Math.floor(e.start_time - PAD_S)}/end/${Math.ceil(end + PAD_S)}`,
    preview: `${base}/notifications/${e.id}/event_preview.gif`,
  };
}
const SIGN_S = 3600;
const signedPaths = new Map();
/** A path signed by Home Assistant (auth/sign_path), good in an <img> without a header; kept while it is valid. */
export async function signedPath(hass, path, expires = SIGN_S) {
  const c = signedPaths.get(path);
  if (c && c.until > Date.now() + 60000) return c.url;
  const r = await hass.callWS({ type: "auth/sign_path", path, expires });
  signedPaths.set(path, { url: r.path, until: Date.now() + expires * 1000 });
  return r.path;
}
/** An <img> whose picture comes signed; nothing is asked unsigned, which the house would count as a failed login. */
function signedImg(hass, path, attrs = {}) {
  const img = h("img", { alt: "", ...attrs });
  signedPath(hass, path).then((u) => { img.src = u; }, () => {});
  return img;
}
// The animated preview is only behind the proxy: after the first refusal it is not asked for again in this visit.
let previewOff = false;

export const subLabel = (e) => (Array.isArray(e.sub_label) ? e.sub_label[0] : e.sub_label) || e.data?.recognized_license_plate || null;

export function openVisitors(ctx) {
  const hass = ctx.hass;
  let filter = "all";
  let events = [];
  const chips = h("div", { class: "hp-modes hp-pk-chips hp-vis-chips" });
  const FILTERS = [["all", "mdi:eye-outline", "vis_all"], ["person", "mdi:account", "vis_people"], ["car", "mdi:car", "vis_cars"], ["animal", "mdi:paw", "vis_animals"]];
  const chipEls = FILTERS.map(([k, ic, l]) => {
    const b = h("button", { class: "hp-chip" }, icon(ic), h("span", {}, t(l)));
    b.addEventListener("click", () => { filter = k; draw(); });
    chips.append(b);
    return [k, b];
  });
  const big = h("div", { class: "hp-vis-big", hidden: true });
  const grid = h("div", { class: "hp-vis-grid" }, h("div", { class: "hp-muted small" }, t("loading")));
  const sheet = openSheet(ctx, { title: t("vis_title"), subtitle: t("vis_sub"), cls: "appliance visitors" });
  sheet.body.append(chips, big, grid);

  const when = (ts) => {
    const d = new Date(ts * 1000);
    return new Date().toDateString() === d.toDateString() ? clock(hass, d) : `${formatDate(hass, d, { weekday: "short" })} ${clock(hass, d)}`;
  };
  const showBig = (e) => {
    const img = signedImg(hass, frigatePaths(e).snapshot);
    const close = h("button", { class: "hp-round ghost small", "aria-label": t("close") }, icon("mdi:close"));
    close.addEventListener("click", () => { big.hidden = true; big.replaceChildren(); });
    big.replaceChildren(img, h("div", { class: "cap" }, icon(LABEL_IC[e.label] || "mdi:eye"), h("b", {}, subLabel(e) || t(`vis_l_${e.label}`) || e.label), h("small", {}, `${e.camName} · ${when(e.start_time)}`)), close);
    big.hidden = false;
    big.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const draw = () => {
    chipEls.forEach(([k, b]) => b.classList.toggle("active", k === filter));
    const list = events.filter((e) => filter === "all" || (filter === "animal" ? ["dog", "cat"].includes(e.label) : e.label === filter));
    if (!list.length) {
      grid.replaceChildren(h("div", { class: "hp-qempty" }, t("vis_none")));
      return;
    }
    grid.replaceChildren(...list.map((e) => {
      const name = subLabel(e);
      const el = h("button", { class: `hp-vis-item ${e.label} ${name ? "known" : ""}` },
        signedImg(hass, frigatePaths(e).thumb, { loading: "lazy" }),
        h("span", { class: "tag" }, icon(LABEL_IC[e.label] || "mdi:eye")),
        h("div", { class: "cap" }, h("b", {}, name || t(`vis_l_${e.label}`)), h("small", {}, `${when(e.start_time)} · ${e.camName}`)));
      el.addEventListener("click", () => showBig(e));
      return el;
    }));
  };
  chipEls.forEach(([k, b]) => b.classList.toggle("active", k === filter));
  loadVisits(hass, { hours: 48 }).then((list) => { events = list; draw(); });
}

// Which cameras "Last movements" shows is a choice of each user, kept by Home Assistant with the user
// (frontend user data), so it follows them to every screen and does not change it for the others.
const MOTION_KEY = "hauspanel_motion_cams";
/** The cameras Frigate knows (entity ids). */
export const frigateCams = (hass) => Object.keys(hass.states).filter((id) => id.startsWith("camera.") && hass.states[id].attributes.client_id && hass.states[id].attributes.camera_name);
/** The user's own choice (entity ids), or null: the cameras of the Security page. */
export async function motionCamPref(hass) {
  try {
    const r = await hass.callWS({ type: "frontend/get_user_data", key: MOTION_KEY });
    return Array.isArray(r?.value) ? r.value : null;
  } catch { return null; }
}
const setMotionCamPref = (hass, value) => hass.callWS({ type: "frontend/set_user_data", key: MOTION_KEY, value });

/** Pick the cameras for "Last movements"; only for the signed-in user. onDone runs after a change. */
export async function openMotionCams(ctx, defaults, onDone = () => {}) {
  const hass = ctx.hass;
  const all = frigateCams(hass);
  const saved = await motionCamPref(hass);
  let chosen = new Set(saved ?? defaults.filter((id) => all.includes(id)));
  let changed = false;
  const sheet = openSheet(ctx, { title: t("sec_recent_cams"), subtitle: hass.user?.name || "", cls: "qsheet", onClose: () => { if (changed) onDone(); } });
  const save = () => { changed = true; setMotionCamPref(hass, [...chosen]).catch(() => {}); };
  const list = h("div", { class: "hp-qlist" });
  const draw = () => list.replaceChildren(...all.map((id) => {
    const sw = toggleSwitch(chosen.has(id), () => {
      if (chosen.has(id)) chosen.delete(id); else chosen.add(id);
      sw.update(chosen.has(id));
      row.classList.toggle("off", !chosen.has(id));
      save();
    });
    const st = hass.states[id];
    const row = h("div", { class: `hp-qrow ${chosen.has(id) ? "" : "off"}` }, h("span", { class: "hp-qrow-ic" }, icon("mdi:cctv")),
      h("div", { class: "hp-qrow-text" }, h("b", {}, st?.attributes.friendly_name || id)), sw);
    row.addEventListener("click", () => sw.click());
    return row;
  }));
  draw();
  const reset = h("button", { class: "hp-btn ghost" }, icon("mdi:restore"), h("span", {}, t("sec_recent_reset")));
  reset.addEventListener("click", () => {
    chosen = new Set(defaults.filter((id) => all.includes(id)));
    changed = true;
    hass.callWS({ type: "frontend/set_user_data", key: MOTION_KEY, value: null }).catch(() => {});
    draw();
  });
  sheet.body.append(h("p", { class: "hp-muted small" }, t("sec_recent_cams_hint")),
    all.length ? list : h("div", { class: "hp-qempty" }, t("sec_recent_no_cams")), h("div", { class: "hp-sheet-actions hp-app-foot" }, reset));
}

/**
 * The last few things the cameras saw (any label), as a small picture grid: the cameras the user picked,
 * else those on the Security page. A tap plays the clip big; the camera button picks the cameras.
 */
export function recentMotions(ctx, camIds, { limit = 6 } = {}) {
  const hass = ctx.hass;
  const big = h("div", { class: "hp-vis-big", hidden: true });
  const grid = h("div", { class: "hp-vis-grid hp-sec-recent" }, h("div", { class: "hp-muted small" }, t("loading")));
  const pick = h("button", { class: "hp-round ghost small hp-sec-recent-pick", "aria-label": t("sec_recent_cams"), title: t("sec_recent_cams") }, icon("mdi:cctv"));
  const head = h("div", { class: "hp-label hp-ov-label hp-sec-recent-head" }, h("span", {}, t("sec_recent")), pick);
  const box = h("div", { class: "hp-sec-recent-box" }, head, big, grid);
  const when = (ts) => {
    const d = new Date(ts * 1000);
    return new Date().toDateString() === d.toDateString() ? clock(hass, d) : `${formatDate(hass, d, { weekday: "short" })} ${clock(hass, d)}`;
  };
  const label = (e) => subLabel(e) || t(`vis_l_${e.label}`) || e.label;
  pick.addEventListener("click", () => openMotionCams(ctx, camIds, () => load()));
  // A clip from a camera's own recordings (A239): its thumbnail, played big from Home Assistant's media source on a tap.
  const clipItem = (c) => {
    const camName = hass.states[c.camera]?.attributes?.friendly_name || c.camera;
    const el = h("button", { class: "hp-vis-item clip own" },
      c.thumb ? h("img", { alt: "", loading: "lazy", src: c.thumb }) : h("span", { class: "hp-vis-noimg" }, icon("mdi:cctv")),
      h("span", { class: "tag" }, icon("mdi:filmstrip")),
      h("div", { class: "cap" }, h("b", {}, t("sec_clip")), h("small", {}, `${c.at ? when(c.at.getTime() / 1000) : c.title} · ${camName}`)));
    el.addEventListener("click", async () => {
      big._stop?.();
      const close = h("button", { class: "hp-round ghost small", "aria-label": t("close") }, icon("mdi:close"));
      close.addEventListener("click", (ev) => { ev.stopPropagation(); big.hidden = true; big.replaceChildren(); });
      const media = h("video", { muted: true, playsinline: true, controls: true, autoplay: true, ...(c.thumb ? { poster: c.thumb } : {}) });
      media.muted = true; media.playsInline = true; media.controls = true; media.setAttribute("playsinline", "");
      big.replaceChildren(media, h("div", { class: "cap" }, icon("mdi:filmstrip"), h("b", {}, t("sec_clip")), h("small", {}, `${camName} · ${c.at ? when(c.at.getTime() / 1000) : c.title}`)), close);
      big.hidden = false;
      big.scrollIntoView({ block: "nearest", behavior: "smooth" });
      try {
        const url = await clipUrl(ctx.hass, c.id);
        if (url && media.isConnected) { media.src = url; media.play?.().catch(() => {}); }
      } catch {
        if (media.isConnected) media.replaceWith(h("div", { class: "hp-qempty" }, t("sec_clip_failed")));
      }
    });
    return el;
  };
  const load = async () => {
    // Without Frigate and without clips picked in the settings there are no movements to show: the part stays away.
    const hasFrigate = frigateCams(hass).length > 0;
    const hasClips = clipSources(ctx.settings?.s).length > 0;
    if (!hasFrigate && !hasClips) { box.hidden = true; return; }
    pick.hidden = !hasFrigate;
    const own = hasFrigate ? await motionCamPref(hass) : null;
    const only = own ?? camIds;
    big.hidden = true;
    big.replaceChildren();
    const [list, clips] = await Promise.all([
      hasFrigate && only.length ? loadVisits(hass, { hours: 72, labels: null, limit, only }) : [],
      hasClips ? cameraClips(hass, ctx.settings.s, { limit }).catch(() => []) : [],
    ]);
    // Frigate and the clips together, by time (A239); Frigate's filters only ever applied to Frigate.
    const merged = [...list.map((e) => ({ ts: e.start_time, e })), ...clips.map((c) => ({ ts: c.at ? c.at.getTime() / 1000 : 0, c }))]
      .sort((a, b) => b.ts - a.ts).slice(0, limit);
    if (!merged.length) { grid.replaceChildren(h("div", { class: "hp-qempty" }, t(hasClips || only.length ? "sec_recent_none" : "sec_recent_no_pick"))); return; }
    grid.replaceChildren(...merged.map(({ e, c }) => (c ? clipItem(c) : frigateItem(e))));
  };
  const frigateItem = (e) => {
    {
      // Like Frigate: the short animated preview in the grid (the still picture until it has loaded or if there is none).
      const fp = frigatePaths(e);
      const img = signedImg(hass, fp.thumb, { loading: "lazy" });
      if (e.has_clip) {
        const gif = new Image();
        gif.onload = () => { img.src = gif.src; };
        gif.onerror = () => { previewOff = true; };
        if (!previewOff) gif.src = fp.preview;
      }
      const el = h("button", { class: `hp-vis-item ${e.label} ${subLabel(e) ? "known" : ""} ${e.has_clip ? "clip" : ""}` },
        img,
        h("span", { class: "tag" }, icon(LABEL_IC[e.label] || "mdi:motion-sensor")),
        h("div", { class: "cap" }, h("b", {}, label(e)), h("small", {}, `${when(e.start_time)} · ${e.camName}`)));
      el.addEventListener("click", () => {
        const close = h("button", { class: "hp-round ghost small", "aria-label": t("close") }, icon("mdi:close"));
        // The clip shown before is let go first.
        big._stop?.();
        let blobUrl = null;
        const stop = () => { if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = null; };
        big._stop = stop;
        close.addEventListener("click", (ev) => { ev.stopPropagation(); stop(); big.hidden = true; big.replaceChildren(); });
        // The clip plays big (muted, inline, with controls); without a clip the snapshot.
        // Home Assistant passes Frigate's clip on without a length and without byte ranges, which iPhones need
        // to play an MP4: so the short clip is loaded in full first and played from memory.
        let media;
        let wait = null;
        if (e.has_clip) {
          media = h("video", { muted: true, playsinline: true, controls: true, loop: true, preload: "auto" });
          signedPath(ctx.hass, fp.snapshot).then((u) => { media.poster = u; }, () => {});
          media.muted = true; media.playsInline = true; media.loop = true; media.controls = true; media.setAttribute("playsinline", "");
          wait = h("span", { class: "hp-vis-wait" }, icon("mdi:loading", "hp-keep-anim"));
          big.classList.add("loading");
          // The recording of the event's span, signed in (A263), loaded in full and played from memory as before.
          ctx.hass.fetchWithAuth(fp.clip).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => {
            if (!media.isConnected) return;
            stop();
            blobUrl = URL.createObjectURL(b.type ? b : new Blob([b], { type: "video/mp4" }));
            media.src = blobUrl;
            media.play?.().catch(() => {});
          }).catch(() => {
            // No clip yet (the event may still be running): the snapshot instead.
            if (media.isConnected) media.replaceWith(signedImg(ctx.hass, fp.snapshot));
          }).finally(() => { big.classList.remove("loading"); wait.remove(); });
        } else media = signedImg(ctx.hass, fp.snapshot);
        // Full screen: the iPhone only lets the video itself go full screen; elsewhere the whole picture with its caption.
        const full = h("button", { class: "hp-round ghost small full", "aria-label": t("fullscreen"), title: t("fullscreen") }, icon("mdi:fullscreen"));
        // A still picture on an iPhone can't go full screen at all: no button then.
        if (!e.has_clip && !big.requestFullscreen) full.hidden = true;
        full.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const m = big.querySelector("video, img");
          if (document.fullscreenElement) return document.exitFullscreen?.();
          if (m?.tagName === "VIDEO" && m.webkitEnterFullscreen && !big.requestFullscreen) return m.webkitEnterFullscreen();
          (big.requestFullscreen?.() || Promise.reject()).catch(() => m?.webkitEnterFullscreen?.());
        });
        big.replaceChildren(media, ...(wait ? [wait] : []),
          h("div", { class: "cap" }, icon(LABEL_IC[e.label] || "mdi:motion-sensor"), h("b", {}, label(e)), h("small", {}, `${e.camName} · ${when(e.start_time)}`)), full, close);
        big.hidden = false;
        big.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
      return el;
    }
  };
  load();
  return box;
}
