// The alarm system up front: a large card in the sidebar (under the calendar) with the modes as big buttons,
// and a full-screen overlay while the alarm counts down or goes off, with a code pad right on the wall.
import { h, icon, entityName, formatTime } from "./util.js";
import { statusItems } from "./securityview.js";
import { codePad } from "./overviews.js";
import { vacuumDevices } from "./model.js";

/** The modes the card offers, in order; the bit is the feature an alarm needs for it (0 = always). */
export const ALARM_MODES = [
  ["disarm", "disarmed", "mdi:shield-off-outline", "Unscharf", 0],
  ["arm_night", "armed_night", "mdi:shield-moon", "Nacht", 4],
  ["arm_away", "armed_away", "mdi:shield-lock", "Abwesend", 2],
];

const LABELS = {
  disarmed: "Unscharf", armed_home: "Zuhause", armed_away: "Abwesend", armed_night: "Nacht",
  armed_vacation: "Urlaub", armed_custom_bypass: "Scharf", arming: "Wird scharf …", pending: "Vorwarnung",
  triggered: "ALARM", disarming: "Wird entschärft …",
};

/** Seconds of entry delay, by the mode the alarm was in (HA doesn't tell); the countdown is an estimate. */
const DELAY = { armed_night: 30, armed_home: 30, armed_away: 120 };
export const entryDelay = (prev) => DELAY[prev] ?? 60;

/** The alarm panel this panel shows: the one in the security list, else the first one in HA. */
export function alarmIdOf(ctx, hass = ctx.hass) {
  return statusItems(ctx, hass).alarm[0] || Object.keys(hass?.states || {}).find((id) => id.startsWith("alarm_control_panel.")) || null;
}

export const alarmLabel = (state) => LABELS[state] || state || "–";

/** Does this call need a code? Disarming whenever the alarm has a code, arming only when it asks for one. */
export function needsCode(attrs, svc) {
  if (attrs?.code_format == null) return false;
  return svc === "disarm" ? true : attrs.code_arm_required !== false;
}

/** The door the card speaks of: an open one first, else the one that changed last. */
export function doorLine(ctx, hass = ctx.hass) {
  let doors = statusItems(ctx, hass).doors.filter((id) => id.startsWith("binary_sensor.") && hass.states[id]);
  // Without doors in the security list (no room yet), any door contact in HA.
  if (!doors.length) {
    const robots = vacuumDevices(hass);
    doors = Object.keys(hass.states).filter((id) => id.startsWith("binary_sensor.") && hass.states[id].attributes?.device_class === "door"
      && !robots.has(hass.entities?.[id]?.device_id));
  }
  if (!doors.length) return null;
  const isDoor = (id) => hass.states[id].attributes?.device_class === "door";
  const list = doors.filter(isDoor).length ? doors.filter(isDoor) : doors;
  const open = list.find((id) => hass.states[id].state === "on");
  const pick = open || [...list].sort((a, b) => new Date(hass.states[b].last_changed) - new Date(hass.states[a].last_changed))[0];
  const st = hass.states[pick];
  const name = entityName(hass, pick);
  const when = new Date(st.last_changed);
  const today = when.toDateString() === new Date().toDateString();
  const time = today ? formatTime(hass, when) : `${when.getDate()}.${when.getMonth() + 1}. ${formatTime(hass, when)}`;
  return st.state === "on" ? `${name} offen seit ${time}` : `${name} zu · zuletzt ${time}`;
}

/** Arm or disarm, with the code pad when the alarm wants a code. */
function setMode(ctx, alarmId, svc, label) {
  const st = ctx.hass.states[alarmId];
  if (!st) return;
  const run = (code, pad) => ctx.hass.callService("alarm_control_panel", `alarm_${svc}`, { entity_id: alarmId, ...(code ? { code } : {}) })
    .then(() => pad?.close())
    .catch(() => {
      ctx.toast?.("Falscher Code");
      pad?.el.classList.add("shake");
      setTimeout(() => pad?.el.classList.remove("shake"), 500);
    });
  if (needsCode(st.attributes, svc)) codePad(ctx, { title: label, onCode: run });
  else run();
}

/** The sidebar card: the state in colour, a line about the front door, three big mode buttons. */
export function alarmWidget(ctx) {
  const ic = icon("mdi:shield-off-outline");
  const big = h("b");
  const sub = h("small");
  const head = h("div", { class: "hp-side-alarm-head" }, h("div", { class: "hp-side-alarm-ic" }, ic), h("div", { class: "txt" }, big, sub));
  const btns = h("div", { class: "hp-side-alarm-modes" });
  const el = h("div", { class: "hp-side-alarm" }, head, btns);
  let built = "";
  el.sideRefresh = () => {
    const hass = ctx.hass;
    const id = alarmIdOf(ctx, hass);
    const st = id ? hass.states[id] : null;
    el.hidden = !st;
    if (!st) return;
    const modes = ALARM_MODES.filter(([, , , , bit]) => bit === 0 || (st.attributes.supported_features || 0) & bit);
    const key = `${id}|${modes.map((m) => m[0]).join()}`;
    if (key !== built) {
      built = key;
      btns.replaceChildren(...modes.map(([svc, state, mic, label]) => {
        const b = h("button", { class: "hp-side-alarm-mode" }, icon(mic), h("span", {}, label));
        b.dataset.state = state;
        b.addEventListener("click", () => {
          if (ctx.editing || ctx.hass.states[id]?.state === state) return;
          setMode(ctx, id, svc, label);
        });
        return b;
      }));
    }
    const s = st.state;
    el.dataset.state = s;
    const label = alarmLabel(s);
    if (big.textContent !== label) big.textContent = label;
    const line = doorLine(ctx, hass) || "";
    if (sub.textContent !== line) sub.textContent = line;
    ic.icon = s === "triggered" || s === "pending" ? "mdi:shield-alert" : s === "disarmed" ? "mdi:shield-off-outline"
      : s === "armed_night" ? "mdi:shield-moon" : "mdi:shield-lock";
    for (const b of btns.children) b.classList.toggle("active", b.dataset.state === s);
  };
  el.update = el.sideRefresh;
  el.sideRefresh();
  return el;
}

/**
 * The full-screen overlay: shows while the alarm counts down (pending) or goes off (triggered), with a big
 * countdown and a code pad (or one big button when the alarm has no code). Disarming hides it again.
 */
export function alarmOverlay(ctx) {
  const ic = icon("mdi:shield-alert");
  const title = h("div", { class: "hp-alarm-ov-title" });
  const sub = h("div", { class: "hp-alarm-ov-sub" });
  const count = h("div", { class: "hp-alarm-ov-count" });
  const msg = h("div", { class: "hp-alarm-ov-msg" });
  const dots = h("div", { class: "hp-ov-dots hp-alarm-ov-dots" });
  const keys = h("div", { class: "hp-ov-keys hp-alarm-ov-keys" });
  const plain = h("button", { class: "hp-alarm-ov-plain" }, icon("mdi:shield-off-outline"), h("span", {}, "Ich bin's – Alarm aus"));
  const pad = h("div", { class: "hp-alarm-ov-pad" }, dots, keys);
  const box = h("div", { class: "hp-alarm-ov-box" }, h("div", { class: "hp-alarm-ov-ic" }, ic), title, sub, count, pad, plain, msg);
  const el = h("div", { class: "hp-alarm-ov", hidden: true, role: "alertdialog", "aria-modal": "true" }, box);
  let code = "";
  let alarmId = null;
  let timer = null;
  const paint = () => dots.replaceChildren(...Array.from({ length: Math.max(4, code.length) }, (_, i) => h("i", { class: i < code.length ? "on" : "" })));
  const fail = () => {
    msg.textContent = "Falscher Code";
    box.classList.add("shake");
    setTimeout(() => box.classList.remove("shake"), 500);
  };
  const disarm = (c) => {
    if (!alarmId) return;
    msg.textContent = "";
    ctx.hass.callService("alarm_control_panel", "alarm_disarm", { entity_id: alarmId, ...(c ? { code: c } : {}) }).catch(fail);
  };
  for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"]) {
    const b = h("button", { class: `hp-ov-key ${k === "ok" ? "ok" : k === "del" ? "del" : ""}` }, k === "del" ? icon("mdi:backspace-outline") : k === "ok" ? icon("mdi:check") : k);
    b.addEventListener("click", () => {
      if (k === "del") code = code.slice(0, -1);
      else if (k === "ok") {
        if (!code) return;
        const c = code;
        code = "";
        paint();
        disarm(c);
        return;
      } else if (code.length < 10) code += k;
      msg.textContent = "";
      paint();
    });
    keys.append(b);
  }
  plain.addEventListener("click", () => disarm());
  paint();

  const tick = () => {
    const st = alarmId ? ctx.hass?.states?.[alarmId] : null;
    if (!st || st.state !== "pending") { count.textContent = ""; return; }
    const left = Math.max(0, Math.ceil(entryDelay(st.attributes.previous_state) - (Date.now() - new Date(st.last_changed)) / 1000));
    count.textContent = String(left);
  };
  el.update = (hass) => {
    alarmId = alarmIdOf(ctx, hass);
    const st = alarmId ? hass.states[alarmId] : null;
    const s = st?.state;
    const show = s === "pending" || s === "triggered";
    if (!show) {
      if (!el.hidden) { el.hidden = true; code = ""; paint(); msg.textContent = ""; }
      clearInterval(timer);
      timer = null;
      return;
    }
    el.hidden = false;
    el.dataset.state = s;
    title.textContent = s === "triggered" ? "ALARM" : "Vorwarnung";
    const door = doorLine(ctx, hass);
    sub.textContent = s === "triggered"
      ? "Code eingeben, um den Alarm zu beenden"
      : `${door ? `${door} – ` : ""}Code eingeben, sonst geht der Alarm los`;
    const withCode = st.attributes.code_format != null;
    pad.hidden = !withCode;
    plain.hidden = withCode;
    tick();
    if (!timer && s === "pending") timer = setInterval(tick, 500);
    if (s !== "pending") { clearInterval(timer); timer = null; }
  };
  return el;
}
