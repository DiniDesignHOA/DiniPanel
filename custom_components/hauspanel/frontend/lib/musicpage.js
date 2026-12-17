// DiniPanel: the Music page. Spotify playlists (through Home Assistant's Spotify integration), and one tap picks where they play:
// one of the Spotify Connect devices, for example the Alexa group "Überall".
import { h, icon } from "./util.js";

const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/** The media player that stands for a Spotify Connect device (same name), or null. */
export function playerForSource(hass, name) {
  const n = norm(name);
  return Object.keys(hass.states).find((id) => id.startsWith("media_player.") && !hass.entities?.[id]?.platform?.startsWith("spotify") && norm(hass.states[id].attributes.friendly_name) === n) || null;
}

/** Targets: the devices Spotify can play on, the group "Überall" first when there is one. */
export function targetList(spotifyState) {
  const list = Array.isArray(spotifyState?.attributes?.source_list) ? [...spotifyState.attributes.source_list] : [];
  const i = list.findIndex((s) => /^(überall|everywhere)$/i.test(s));
  if (i > 0) list.unshift(...list.splice(i, 1));
  return list;
}

export function musicPage(ctx) {
  const sp = ctx.model.spotify[0];
  const root = h("div", { class: "hp-music" });
  if (!sp) {
    root.append(h("div", { class: "hp-card hp-music-empty" }, "Spotify ist noch nicht in Home Assistant eingerichtet."));
    return root;
  }
  const hass0 = () => ctx.hass;
  // The chosen target belongs to this screen: kept in the browser, so choosing does not redraw the page.
  const KEY = "dinipanel.musicTarget";
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const targets = h("div", { class: "hp-music-targets" });
  const vol = h("input", { type: "range", min: "0", max: "100", class: "hp-music-vol", "aria-label": "Lautstärke" });
  const volBox = h("div", { class: "hp-music-volbox" }, icon("mdi:volume-medium"), vol);
  const now = h("div", { class: "hp-music-now" });
  const browse = h("div", { class: "hp-music-browse" });
  const head = h("div", { class: "hp-card hp-music-top" }, h("div", { class: "hp-label" }, "Wo soll es spielen?"), targets, volBox, now);
  const pinsBox = h("div", { class: "hp-card hp-music-pins" });
  root.append(head, pinsBox, h("div", { class: "hp-card hp-music-lib" }, h("div", { class: "hp-label" }, "Deine Musik"), browse));

  let target = null;
  const current = (hass) => {
    const st = hass.states[sp];
    const list = targetList(st);
    if (target && list.includes(target)) return target;
    const s = saved();
    return (s && list.includes(s) ? s : st?.attributes?.source && list.includes(st.attributes.source) ? st.attributes.source : list[0]) || null;
  };
  const targetPlayer = () => (target ? playerForSource(hass0(), target) : null);

  vol.addEventListener("change", () => {
    const p = targetPlayer();
    if (p) hass0().callService("media_player", "volume_set", { entity_id: p, volume_level: Number(vol.value) / 100 });
  });

  // Home Assistant's Spotify offers browsing and play_media only while Spotify has a session. Choosing a source wakes it up.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function wake() {
    const t = target || current(hass0());
    if (!t) return;
    await hass0().callService("media_player", "select_source", { entity_id: sp, source: t });
    for (let i = 0; i < 8; i++) { await sleep(700); if (hass0().states[sp]?.state !== "idle") break; }
    await sleep(500);
  }

  async function play(c) {
    if (!target) target = current(hass0());
    if (!target) return ctx.toast("Bitte erst ein Ziel wählen.");
    try {
      await wake();
      await hass0().callService("media_player", "play_media", { entity_id: sp, media_content_id: c.media_content_id, media_content_type: c.media_content_type });
      ctx.toast(`${c.title} spielt auf ${target}`);
    } catch (e) {
      ctx.toast(`Abspielen nicht möglich: ${e.message || e}`);
    }
  }

  // Favourites: playlists or albums starred in the library, one tap to play.
  const pins = () => ctx.settings.s.musicPins || [];
  const isPinned = (c) => pins().some((x) => x.id === c.media_content_id);
  function drawPins() {
    const list = pins();
    pinsBox.hidden = !list.length;
    pinsBox.replaceChildren(h("div", { class: "hp-label" }, "Favoriten"), h("div", { class: "hp-browse-grid" }, ...list.map((x) => {
      const item = h("button", { class: "hp-browse-item" },
        h("div", { class: "hp-browse-thumb", style: x.thumbnail ? { backgroundImage: `url("${x.thumbnail}")` } : {} }, x.thumbnail ? null : icon("mdi:music")),
        h("span", {}, x.title));
      item.addEventListener("click", () => play({ title: x.title, media_content_id: x.id, media_content_type: x.type }));
      return item;
    })));
  }
  function togglePin(c) {
    ctx.settings.update((x) => {
      const l = [...(x.musicPins || [])];
      const i = l.findIndex((y) => y.id === c.media_content_id);
      if (i >= 0) l.splice(i, 1); else l.push({ id: c.media_content_id, type: c.media_content_type, title: c.title, thumbnail: c.thumbnail || "" });
      x.musicPins = l;
    });
    drawPins();
  }

  async function load(node, back, woke) {
    browse.replaceChildren(h("div", { class: "hp-muted" }, woke ? "Weckt Spotify auf …" : "Lädt …"));
    try {
      const res = await hass0().callWS({ type: "media_player/browse_media", entity_id: sp, ...(node ? { media_content_id: node.media_content_id, media_content_type: node.media_content_type } : {}) });
      const grid = h("div", { class: "hp-browse-grid" });
      for (const c of (res.children || []).slice(0, 60)) {
        const item = h("button", { class: "hp-browse-item" },
          h("div", { class: "hp-browse-thumb", style: c.thumbnail ? { backgroundImage: `url("${c.thumbnail}")` } : {} }, c.thumbnail ? null : icon(c.can_expand ? "mdi:folder-music-outline" : "mdi:music")),
          h("span", {}, c.title));
        item.addEventListener("click", () => (c.can_play && !c.can_expand ? play(c) : c.can_expand ? load(c, () => load(node, back)) : null));
        if (c.can_play && c.can_expand) {
          const b = h("div", { class: "hp-browse-play", role: "button", "aria-label": "Abspielen" }, icon("mdi:play"));
          b.addEventListener("click", (e) => { e.stopPropagation(); play(c); });
          item.append(b);
        }
        if (c.can_play) {
          const star = h("div", { class: `hp-browse-pin ${isPinned(c) ? "on" : ""}`, role: "button", "aria-label": "Favorit" }, icon(isPinned(c) ? "mdi:star" : "mdi:star-outline"));
          star.addEventListener("click", (e) => { e.stopPropagation(); togglePin(c); star.classList.toggle("on", isPinned(c)); star.replaceChildren(icon(isPinned(c) ? "mdi:star" : "mdi:star-outline")); });
          item.append(star);
        }
        grid.append(item);
      }
      browse.replaceChildren(...[
        node ? h("button", { class: "hp-chip small", onclick: back ? back : () => load() }, icon("mdi:arrow-left"), "Zurück") : null,
        node ? h("div", { class: "hp-group-label" }, res.title) : null, grid].filter(Boolean));
    } catch (e) {
      if (!woke) {
        try { await wake(); return load(node, back, true); } catch { /* shown below */ }
      }
      browse.replaceChildren(
        h("div", { class: "hp-muted" }, `Deine Musik lässt sich nicht laden: ${e.message || e}`),
        h("div", { class: "hp-muted" }, "Spotify lässt Home Assistant nur durchsuchen, wenn es gerade aktiv ist. Starte einmal kurz Musik in der Spotify-App (am besten auf dem gewählten Echo) und tippe dann auf „Nochmal versuchen“. Außerdem braucht die Integration Spotify Premium."),
        h("button", { class: "hp-chip small", onclick: () => load(node, back) }, icon("mdi:refresh"), "Nochmal versuchen"));
    }
  }

  let sig = "";
  root.update = (hass) => {
    const st = hass.states[sp];
    target = current(hass);
    const p = target ? playerForSource(hass, target) : null;
    const ps = p && hass.states[p];
    const next = JSON.stringify([targetList(st), target, st?.state, st?.attributes?.media_title, ps?.attributes?.volume_level]);
    if (next === sig) return;
    sig = next;
    targets.replaceChildren(...targetList(st).map((s) => {
      const b = h("button", { class: `hp-chip ${s === target ? "active" : ""}` }, icon(/^(überall|everywhere)$/i.test(s) ? "mdi:speaker-multiple" : "mdi:speaker"), s);
      b.addEventListener("click", () => { target = s; try { localStorage.setItem(KEY, s); } catch { /* private mode */ } sig = ""; root.update(hass0()); });
      return b;
    }));
    volBox.hidden = !ps;
    if (ps && document.activeElement !== vol) vol.value = String(Math.round((ps.attributes.volume_level || 0) * 100));
    const a = st?.attributes || {};
    const playing = st?.state === "playing" || st?.state === "paused";
    now.replaceChildren(...(playing ? [
      h("div", { class: "hp-music-title" }, a.media_title || "–", h("small", {}, [a.media_artist, a.source].filter(Boolean).join(" · "))),
      h("div", { class: "hp-music-ctl" },
        ...[["mdi:skip-previous", "media_previous_track"], [st.state === "playing" ? "mdi:pause" : "mdi:play", "media_play_pause"], ["mdi:skip-next", "media_next_track"]].map(([ic, svc]) => {
          const b = h("button", { class: "hp-round", "aria-label": svc }, icon(ic));
          b.addEventListener("click", () => hass.callService("media_player", svc, { entity_id: sp }));
          return b;
        })),
    ] : [h("small", { class: "hp-muted" }, "Gerade läuft nichts.")]));
  };
  root.update(ctx.hass);
  drawPins();
  load();
  ctx.live.push(root);
  return root;
}
