// DiniPanel: a small "now playing" strip above the bottom bar while Spotify plays, on every page except Music.
import { h, icon } from "./util.js";

/** What the strip shows, or null when it stays away. */
export function miniInfo(state, tab, editing) {
  if (editing || tab === "music" || !state) return null;
  if (state.state !== "playing" && state.state !== "paused") return null;
  const a = state.attributes || {};
  return { title: a.media_title || "Spotify", sub: [a.media_artist, a.source].filter(Boolean).join(" · "), playing: state.state === "playing" };
}

export function miniPlayer(panel) {
  const title = h("div", { class: "hp-mini-title" });
  const sub = h("small", {});
  const info = h("div", { class: "hp-mini-info" }, title, sub);
  info.addEventListener("click", () => panel.goTab("music"));
  const btn = (ic, svc) => {
    const b = h("button", { class: "hp-round", "aria-label": svc }, icon(ic));
    b.addEventListener("click", (e) => { e.stopPropagation(); panel._hass.callService("media_player", svc, { entity_id: panel.model.spotify[0] }); });
    return b;
  };
  const play = btn("mdi:pause", "media_play_pause");
  const el = h("div", { class: "hp-mini", hidden: true }, icon("mdi:spotify"), info, btn("mdi:skip-previous", "media_previous_track"), play, btn("mdi:skip-next", "media_next_track"));
  let sig = "";
  el.update = (hass) => {
    const id = panel.model?.spotify?.[0];
    const i = id && panel.layout !== "security" ? miniInfo(hass.states[id], panel.tab, panel.editing) : null;
    const next = JSON.stringify(i);
    if (next === sig) return;
    sig = next;
    el.hidden = !i;
    panel._rootEl?.classList.toggle("has-mini", !!i);
    if (!i) return;
    title.textContent = i.title;
    sub.textContent = i.sub;
    play.replaceChildren(icon(i.playing ? "mdi:pause" : "mdi:play"));
  };
  return el;
}
