// HausPanel: a dashboard for Home Assistant that builds itself.
import { moveDefaultPanel } from "./lib/defaultpanel.js";
import { isLight, litVars, LIGHT_BACKGROUNDS, backgroundOf } from "./lib/look.js";
import { weatherLayer, fxKind, fxOn } from "./lib/weatherfx.js";
import { isLinkKey, linkOf, linkList, openLink, embedPath, embedFrame } from "./lib/links.js";
import { h, icon, formatTime, formatDate, fireHass, debounce, formatNumber, memoBox, typingIn, movedPath, domainOf } from "./lib/util.js";
import { setHueGroups, buildModel, registrySignature, isOn, roomHasContent, visiblePersons, countedLights, securityLabelHidden, dedupeSensorGroups } from "./lib/model.js";
import { Settings } from "./lib/store.js";
import { renderHome, renderRooms, renderPage, groupsBox, specialTiles, byHomeOrder } from "./lib/layouts.js";
import { SIDE_DEFAULTS, sideShownOn, sideFolded } from "./lib/sidepanel.js";
import { sortable } from "./lib/drag.js";
import { confirmDialog, promptDialog, detailsDialog, addDialog, hiddenDialog, toast } from "./lib/dialogs.js";
import { Agenda, openCalendar, openReminders, todayCard, plannerCalendar } from "./lib/agenda.js";
import { Weather, openWeather } from "./lib/weather.js";
import { WEATHER_ICONS, linkedCover } from "./lib/domains.js";
import { openPlayer, playerView } from "./lib/media.js";
import { openCamera } from "./lib/camera.js";
import { doorbellWatcher } from "./lib/doorbell.js";
import { openShades } from "./lib/shades.js";
import { classicPopups, openShadesOverview, openSecurityOverview } from "./lib/overviews.js";
import { openPrinter, printerForEntity } from "./lib/printer.js";
import { openVacuum, vacuumFor } from "./lib/vacuum.js";
import { openThermostat } from "./lib/climate.js";
import { openGarden, isIrrigationValve } from "./lib/garden.js";
import { openPool, poolOf } from "./lib/pool.js";
import { openCar, carOf } from "./lib/car.js";
import { openPerson } from "./lib/person.js";
import { openDoor, bellFor } from "./lib/door.js";
import { openHeatPump, heatPumpOf, loadRegisters } from "./lib/heatpump.js";
import { openGate, isGate } from "./lib/gate.js";
import { openWallbox, wallboxOf } from "./lib/wallbox.js";
import { openGoodNight } from "./lib/goodnight.js";
import { openRoomPopup } from "./lib/roompop.js";
import { openBaby, isBabyCam } from "./lib/baby.js";
import { loadPlugLinks } from "./lib/usage.js";
import { securityView, cameraView, cameraEditor, openSecuritySheet, setSecAllowSource, openSecurity } from "./lib/securityview.js";
import { colsFor, fitToScreen, railSide } from "./lib/fit.js";
import { loadEnergyPrefs, hasEnergy, energyView, withEnergyPicks } from "./lib/energy.js";
import { startUpdateCheck, codeVersion } from "./lib/update.js";
import { screensaver } from "./lib/screensaver.js";
import { nightView } from "./lib/nightview.js";
import { TimerClient } from "./lib/timers.js";
import { renderPhone, isPhoneScreen, pickLayout, bindEdgeSwipe, roomsBand } from "./lib/phone.js";
import { renderSecurityPanel, securityBar, securityStatePill, securityPages, bindPageSwipe } from "./lib/securitypanel.js";
import { openSettings, CARD_COLORS, ACCENTS, BACKGROUNDS, agendaShown } from "./lib/settings.js";
import { guarded, showChangeButtons } from "./lib/editlock.js";
import { setLanguage, t, setLangBase } from "./lib/i18n.js";
import { maybeWelcome } from "./lib/welcome.js";
import { maybeXmasIntro } from "./lib/christmas.js";
import { loadPrefs } from "./lib/userprefs.js";
import { STYLES, loadFont } from "./lib/styles.js";
import { lightSheetCss, LIGHT_SHEET_VARS } from "./lib/lightsheet.js";
import { ruledHass, ruleOff, adminRules } from "./lib/rules.js";
import { watchRestart, LIVE } from "./lib/restart.js";

import { vacuumPage, vacuumIds } from "./lib/vacuumpage.js";
import { climateView } from "./lib/climateview.js";
import { miniPlayer } from "./lib/miniplayer.js";
import { alarmOverlay } from "./lib/alarm.js";
import { musicPage } from "./lib/musicpage.js";
import { controlPage, hasControl } from "./lib/controlpage.js";
import { AwayClient } from "./lib/away.js";

const BUILT_IN_TABS = {
  home: { icon: "mdi:home-outline", label: "tab_home" },
  rooms: { icon: "mdi:view-grid-outline", label: "tab_rooms" },
  media: { icon: "mdi:play-box-outline", label: "tab_media" },
  security: { icon: "mdi:shield-outline", label: "tab_security" },
  energy: { icon: "mdi:lightning-bolt-outline", label: "tab_energy" },
  vacuum: { icon: "mdi:robot-vacuum", label: "vacuum_tab" },
  planner: { icon: "mdi:calendar-month-outline", label: "tab_planner" },
  music: { icon: "mdi:spotify", label: "tab_music" },
  light: { icon: "mdi:lightbulb-outline", label: "cat_light" },
  climate: { icon: "mdi:thermostat", label: "climate" },
  cover: { icon: "mdi:blinds", label: "shades" },
  camera: { icon: "mdi:cctv", label: "cameras" },
  control: { icon: "mdi:server-network", name: "ControlRoom" },
};
// Pages for one kind of device across the whole house, room by room (bottom bar: Light, Climate, Shades, Cameras).
// Built-in pages that take own cards (DiniPanel), kept in the container "tab:<page>".
const CARD_TABS = new Set(["light", "climate", "cover", "music", "media", "security", "camera", "energy", "planner", "control"]);
const KIND_TABS = { light: "light", climate: "climate", cover: "cover" };

const PERSON_COLORS = ["#f3b37a", "#f4d27a", "#c9c6d6", "#9fd3c7", "#f2a7b5", "#b9c8f0"];

// The language files are loaded on demand. Bundled or not, this file's own address says
// where they are, so the one dynamic import in the panel always points at something.
setLangBase(new URL("./lib/lang/", import.meta.url).href);

// The row each screen can give up to the band the side status bar reserves (iPhone Duo).
// Security is not in here: its state is built in the head itself, because the page leaves it out.
const BAND_ROW = { energy: ".hp-en-bar-top", rooms: ".hp-ph-views" };

class HausPanelElement extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.live = [];
    this.clocks = [];
    this.sheets = new Set();
    this.editing = false;
    this.tab = "home";
    this.roomSel = null;
    this.phoneRoom = null; // iPhone layout: the room opened on top of the current tab
    this.secPage = 0; // Security layout: the page on screen
    this._secIdle = 0;
    this._narrow = false;
    this._sig = null;
    this._agendaBtns = [];
    // House-wide answers that every part of a screen asks for, kept for this one update (see memo).
    this._memo = memoBox();
    this.version = "";
    this.settings = new Settings((reason) => this._settingsChanged(reason));
    setSecAllowSource(() => this.settings.s.secAllow);
    this._rerenderSoon = debounce(() => this.rerender(), 30);
  }

  // ---- properties set by Home Assistant ----
  get hass() {
    return this._hass;
  }

  /**
   * Home Assistant hands over a new hass on every single state change. In a home with thousands of
   * entities, many of them changing all the time, that is dozens of times a second, and working
   * through every tile and popup each time keeps the browser so busy that taps and the history in a
   * popup have to wait (#47). So the states are taken over right away and the work is done once per
   * frame. A hidden tab gets no frames, hence the timer as a fallback.
   */
  set hass(hass) {
    const first = !this._hass;
    this._rawHass = hass;
    this._hass = this._ruled(hass);
    if (first && this._moveDefault) this._fixDefaultPanel();
    if (first) return this._start();
    if (!this._ready || this._hassSoon) return;
    const run = () => {
      cancelAnimationFrame(this._hassFrame);
      clearTimeout(this._hassTimer);
      this._hassSoon = false;
      this._onHass();
    };
    this._hassSoon = true;
    this._hassFrame = requestAnimationFrame(run);
    this._hassTimer = setTimeout(run, 250);
  }

  /** What this person may see and use here: without the devices and features an admin keeps from non-admins. */
  _ruled(hass) {
    return ruledHass(hass, this.settings.s, (this._ruleCache ||= {}), () => this.toast(t("rules_by_admin")));
  }

  set narrow(v) {
    if (v === this._narrow) return;
    this._narrow = v;
    if (this._ready) this._rerenderSoon();
  }

  get narrow() {
    return (this._rootEl?.clientWidth || window.innerWidth) < 640;
  }

  set panel(p) {
    // The version of the loaded code, not of the config: they differ when this page outlived an update.
    this.version = codeVersion(import.meta.url, p?.config?.version || "");
    // Which settings are this panel's own. The MobilePanel moved to /mobilepanel but keeps its old
    // name inside, so the config says which one it is (#113).
    this._panelId = p?.config?.panel || p?.url_path || "hauspanel";
    this._urlPath = p?.url_path || null;
    // Opened under the old address: forward to the new one, keeping the rest of the path and the query.
    const movedTo = p?.config?.moved_to;
    if (movedTo && p?.url_path) {
      // The old address as the default dashboard: move the default too, once HA is there (#113).
      this._moveDefault = { from: p.url_path, to: movedTo };
      if (this._hass) this._fixDefaultPanel();
      const next = movedPath(`${location.pathname}${location.search}${location.hash}`, p.url_path, movedTo);
      if (next) {
        history.replaceState(null, "", next);
        window.dispatchEvent(new CustomEvent("location-changed"));
      }
    }
    // The MobilePanel and SecurityPanel entries in the sidebar always show their own layout.
    this._forceLayout = p?.config?.layout || (p?.config?.phone ? "phone" : null);
  }

  _fixDefaultPanel() {
    const m = this._moveDefault;
    if (!m || this._movedDefault) return;
    this._movedDefault = true;
    moveDefaultPanel(this._hass, m.from, m.to);
  }

  /** The layout drawn now: the panel's or the device's choice, or the iPhone layout on phones. */
  get layout() {
    return pickLayout({ forced: this._forceLayout, dev: this.settings.device, phoneScreen: isPhoneScreen() });
  }

  /** Lite mode: no glass, no glow and no endless animations on this screen ("auto" follows the speed test). */
  get lite() {
    const v = this.settings.device.lite || "auto";
    return v === "on" || (v === "auto" && !!this._slow);
  }

  get isPhone() {
    return this.layout === "phone";
  }

  set route(r) {
    this._route = r;
  }

  get root() {
    return this._rootEl;
  }

  // ---- lifecycle ----
  async _start() {
    // Home Assistant sets hass and panel in the same go; wait a tick so the panel is known.
    await Promise.resolve();
    await setLanguage(this._hass.language);
    loadFont(new URL("./fonts/outfit-latin.woff2", import.meta.url).href);
    // Light popups (A256): the light twin of the stylesheet, written once from the stylesheet itself.
    const style = h("style", {}, STYLES + LIGHT_SHEET_VARS + lightSheetCss(STYLES));
    this._bgBase = h("div", { class: "hp-bg-base" });
    this._bgGlow = h("div", { class: "hp-bg-glow" });
    this._wfx = weatherLayer();
    this._header = h("header", { class: "hp-header" });
    this._main = h("main", { class: "hp-main" });
    this._dock = h("nav", { class: "hp-dock" });
    this._mini = miniPlayer(this);
    this._alarmOv = alarmOverlay(this);
    this._fab = h("button", { class: "hp-fab" });
    this._fab.addEventListener("click", () => this.toggleEdit());
    this.layer = h("div", { class: "hp-layer" });
    this._rootEl = h("div", { class: "hp-root" }, this._bgBase, this._bgGlow, this._wfx, this._header, this._main, this._dock, this._mini, this._fab, this.layer, this._alarmOv);
    this._rootEl.append(h("div", { class: "hp-loading" }, icon("mdi:view-dashboard-variant"), t("loading")));
    this.shadowRoot.append(style, this._rootEl);
    // Safe-area insets, measured through the --hp-sa-* variables (A198), so the side status bar of an iPhone Duo is known.
    this._saProbe = h("div", { class: "hp-sa-probe", "aria-hidden": "true" });
    this.shadowRoot.append(this._saProbe);
    this._rail();
    bindEdgeSwipe(this._main, () => this.isPhone && !!this.phoneRoom && !this.editing, () => this.back());
    bindPageSwipe(this._main, () => this.layout === "security" && !this.editing && !this.sheets.size, (d) => this.goSecurityPage(this.secPage + d));

    // The person's own choices (motion in the room popup …) load with the panel's settings.
    const [, , prefs] = await Promise.all([this.settings.load(this._hass, this._panelId || "hauspanel"), loadEnergyPrefs(this), loadPrefs(this._hass)]);
    this.prefs = prefs;
    this._rulesSig = JSON.stringify(adminRules(this.settings.s));
    this._hass = this._ruled(this._rawHass);
    this.model = this._buildModel();
    this._sig = registrySignature(this._hass);
    this.agenda = new Agenda(this, () => this._agendaChanged());
    this.weather = new Weather(this, () => this._weatherChanged());
    // "Off in 30 min": Home Assistant keeps the timers; tiles and popups show them.
    this.timers = new TimerClient(this, () => this._timersChanged());
    this.timers.start();
    // Holiday mode and what was forgotten on leaving: also run by Home Assistant.
    this.away = new AwayClient(this, () => this._timersChanged());
    this.away.start();
    this._ready = true;
    // After a restart of Home Assistant, bring this dashboard back once it is registered again (A166).
    watchRestart(this._hass.connection, this._urlPath);
    this._applyDevice(true);
    this.rerender();
    this.agenda.refresh();
    this.weather.start();
    // The very first time this user opens HausPanel (not on a camera-only screen): three short steps.
    if (this.layout !== "security") setTimeout(() => maybeWelcome(this), 800);
    // New in the Christmas weeks: a window that shows and explains Christmas, once per user, after the welcome.
    if (this.layout !== "security") setTimeout(() => maybeXmasIntro(this), 2500);

    // Slow tablet? A second of frames after start tells; Settings → This screen can also force it.
    measureSpeed().then((slow) => { this._slow = slow; if (slow && this.lite) this.rerender(); });
    this._saver = screensaver(this, this._rootEl);
    this._night = nightView(this, this._rootEl);
    this._clockTimer = setInterval(() => this._second(), 1000);
    this._updateTimer = startUpdateCheck(this, this._rootEl);
    const activity = () => this._activity();
    for (const ev of ["pointerdown", "keydown", "wheel"]) this.shadowRoot.addEventListener(ev, activity, { capture: true });
    this._resize = debounce(() => {
      // A keyboard sliding in makes the window smaller. Redrawing then would replace the card
      // and the field in it, which drops the focus and takes the keyboard down again (#85).
      // Fitting is enough for now; the redraw is caught up once the field is done with.
      if (typingIn(this.shadowRoot)) { this._redrawPending = true; this._fit(); return; }
      this._redrawPending = false;
      this.rerender();
    }, 150);
    window.addEventListener("resize", this._resize);
    window.addEventListener("resize", () => this._rail());
    // Leaving the field: catch up on the redraw that was skipped, once the keyboard is gone.
    this.shadowRoot.addEventListener("focusout", () => {
      if (!this._redrawPending) return;
      setTimeout(() => {
        if (!this._redrawPending || typingIn(this.shadowRoot)) return;
        this._redrawPending = false;
        this.rerender();
      }, 300);
    }, { capture: true });
    document.fonts?.ready.then(() => this._fit());
    // The panel can change size without a window resize (Home Assistant's sidebar or toolbar, the app's bars):
    // fit again then, or the energy page and the fitted grids keep the height of the first look.
    if (window.ResizeObserver) {
      let size = "";
      new ResizeObserver(() => {
        const r = this._main.getBoundingClientRect();
        const now = `${Math.round(r.width)}x${Math.round(r.height)}`;
        if (now === size) return;
        this._rail();
        const first = !size;
        size = now;
        if (!first) this._fit();
      }).observe(this._main);
    }
  }

  /**
   * Reads the safe-area insets and marks the panel when the status bar runs down a side (iPhone Duo, A198):
   * class rail-right or rail-left on the host, which the stylesheet uses. Without it nothing changes.
   */
  _rail() {
    if (!this._saProbe) return null;
    const cs = getComputedStyle(this._saProbe);
    const px = (v) => Math.round(parseFloat(v) || 0);
    this.insets = { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
    const side = railSide(this.insets, window.innerWidth, window.innerHeight);
    this.classList.toggle("rail-right", side === "right");
    this.classList.toggle("rail-left", side === "left");
    this.railSide = side;
    return side;
  }

  connectedCallback() {
    LIVE.add(this);
    if (this._ready && !this._clockTimer) this._clockTimer = setInterval(() => this._second(), 1000);
  }

  disconnectedCallback() {
    LIVE.delete(this);
    clearInterval(this._clockTimer);
    this._clockTimer = null;
    if (this.settings.device.hideSidebar) fireHass(this, "hass-dock-sidebar", { dock: this._prevDock || "docked" });
  }

  _onHass() {
    this._alarmOv?.update(this._hass);
    loadPlugLinks(this._hass, () => this._rerenderSoon());
    loadRegisters(this._hass, () => this._rerenderSoon());
    const sig = registrySignature(this._hass);
    if (sig.some((x, i) => x !== this._sig[i])) {
      this._sig = sig;
      this.model = this._buildModel();
      if (!this._main.querySelector(".sorting")) this._rerenderSoon();
      return;
    }
    for (const el of this.live) el.update(this._hass);
    this._mini?.update(this._hass);
    for (const s of this.sheets) s.update(this._hass);
    (this._doorbell ||= doorbellWatcher(this))(this._hass);
    this.agenda.watch(this._hass);
    this._updateGlow();
    this._updatePersons();
    this._weatherPill?.update();
    this._updateWeatherFx();
    if (this.settings.device.theme === "auto" && this._hass?.themes?.darkMode !== this._lastDark) {
      this._lastDark = this._hass?.themes?.darkMode;
      this._applyLook();
    }
  }

  /** Rain, snow or a storm behind the dashboard, when switched on under Look (#92). */
  _updateWeatherFx() {
    const on = fxOn(this.settings.s.look, this.lite) && this.layout !== "security";
    this._wfx.set(on ? fxKind(this.weather?.current()?.condition) : null);
  }

  _buildModel() {
    this._hideSig = JSON.stringify(this.settings.s.hide || {}) + (this.settings.s.hueGroups ? "|hue" : "");
    setHueGroups(this.settings.s.hueGroups);
    return buildModel(this._hass, this.settings.s.hide);
  }

  _settingsChanged(reason) {
    if (!this._ready) return;
    if (reason === "device") this._applyDevice(false);
    const rules = JSON.stringify(adminRules(this.settings.s));
    if (rules !== this._rulesSig) {
      this._rulesSig = rules;
      this._hass = this._ruled(this._rawHass);
      this._sig = registrySignature(this._hass);
      this.model = this._buildModel();
    } else if (JSON.stringify(this.settings.s.hide || {}) + (this.settings.s.hueGroups ? "|hue" : "") !== this._hideSig) this.model = this._buildModel();
    this._rerenderSoon();
  }

  _applyDevice(first) {
    const want = this.settings.device.hideSidebar;
    if (first && !want) return;
    if (want) {
      if (first) this._prevDock = localStorage.getItem("dockedSidebar")?.replace(/"/g, "") || "docked";
      fireHass(this, "hass-dock-sidebar", { dock: "always_hidden" });
    } else if (this._sidebarHidden) {
      fireHass(this, "hass-dock-sidebar", { dock: this._prevDock && this._prevDock !== "always_hidden" ? this._prevDock : "docked" });
    }
    this._sidebarHidden = want;
  }

  _agendaChanged() {
    this._updateAgendaBtns();
    for (const p of this.live) p.sideRefresh?.();
    this._today?.update();
    for (const s of this.sheets) s.update(this._hass);
  }

  _timersChanged() {
    if (!this._hass) return;
    for (const el of this.live) el.update(this._hass);
    for (const s of this.sheets) s.update(this._hass);
  }

  _weatherChanged() {
    this._weatherPill?.update();
    for (const p of this.live) p.sideRefresh?.();
    for (const s of this.sheets) s.update(this._hass);
  }

  /** The energy settings of Home Assistant with this house's own sensor picks (Settings → Energy). */
  get energyPrefs() {
    const raw = this.energyPrefsRaw;
    const pick = this.settings?.s?.energyPick;
    const key = JSON.stringify(pick || null);
    if (this._epRaw !== raw || this._epKey !== key) {
      this._epRaw = raw;
      this._epKey = key;
      this._ep = withEnergyPicks(raw, pick);
    }
    return this._ep;
  }

  // ---- helpers the parts call (this element is their "ctx") ----
  hideItem(container, key) {
    this.settings.hide(container, key);
  }

  specialTiles() {
    return specialTiles(this);
  }

  openAdd(container, autoItems, domains) {
    addDialog(this, { container, autoItems, domains, onPick: (id) => this.settings.add(container, id, autoItems) });
  }

  openHidden(container, hidden, label, after) {
    hiddenDialog(this, container, hidden, label, after);
  }

  prompt(title, value) {
    return promptDialog(this, title, value);
  }

  confirm(opts) {
    confirmDialog(this, opts);
  }

  openDetails(entityId) {
    // A 3D printer's light or sensor opens the printer.
    const printer = printerForEntity(this._hass, entityId);
    if (printer) return openPrinter(this, printer);
    // Cars, pool, robot vacuums, thermostats, sprinklers and the doorbell have their own popups.
    const hs = this._hass;
    const car = carOf(hs, entityId);
    if (car) return openCar(this, car);
    const pool = poolOf(hs, entityId);
    if (pool) return openPool(this, pool);
    const wb = wallboxOf(hs, entityId);
    if (wb) return openWallbox(this, wb);
    const hp = heatPumpOf(hs, entityId);
    if (hp) return openHeatPump(this, hp);
    const gate = linkedCover(hs, entityId) || entityId;
    if (isGate(hs, gate)) return openGate(this, gate);
    const vac = vacuumFor(hs, entityId);
    if (vac) return openVacuum(this, vac);
    if (entityId.startsWith("climate.") && hs.states[entityId]) return openThermostat(this, entityId);
    if (isIrrigationValve(hs, entityId)) return openGarden(this);
    const bell = entityId.startsWith("event.") ? bellFor(this, entityId) : null;
    if (bell) return openDoor(this, bell);
    // A gate or garage sensor opens its gate's open/close popup.
    detailsDialog(this, linkedCover(this._hass, entityId) || entityId);
  }

  openDetailsPlain(entityId) {
    detailsDialog(this, entityId, { plain: true });
  }

  openPlayer(entityId) {
    openPlayer(this, entityId);
  }

  openCamera(entityId) {
    if (isBabyCam(this, entityId)) return openBaby(this, entityId);
    const bell = bellFor(this, entityId);
    if (bell) return openDoor(this, bell);
    openCamera(this, entityId);
  }

  openCameraPlain(entityId) {
    openCamera(this, entityId);
  }

  openGoodNight(sceneId) {
    openGoodNight(this, sceneId);
  }

  openShadesClassic(opts) {
    openShades(this, opts);
  }

  /** The security popup behind the "Everything secure" banner (classic one if chosen in Settings). */
  openSecurityPopup() {
    if (classicPopups(this)) openSecuritySheet(this);
    else openSecurityOverview(this, () => openSecuritySheet(this));
  }

  openShades(opts) {
    if (classicPopups(this)) return openShades(this, opts);
    openShadesOverview(this, opts, () => openShades(this, opts));
  }

  /** Edit on (after the lock, if any) or off (always allowed). */
  toggleEdit() {
    if (this.editing) {
      this.editing = false;
      // A room opened from the Rooms overview to arrange it: back to the overview (A252).
      if (this._arranging) { this.roomPage = null; this._arranging = false; }
      this.rerender();
      return;
    }
    guarded(this, () => { this.editing = true; this.rerender(); });
  }

  openSettings() {
    guarded(this, () => openSettings(this));
  }

  toast(text) {
    toast(this, text);
  }

  /** A tab from the bar or the sidebar list: a link opens its target, everything else switches. */
  openTab(key) {
    if (this.editing) return;
    if (isLinkKey(key) && !embedPath(this.settings.s, key)) { openLink(linkOf(this.settings.s, key)); return; }
    this.tab = key;
    this.phoneRoom = null;
    this.rerender();
  }

  goTab(tab) {
    if (this.editing) return;
    this.tab = tab;
    this.phoneRoom = null;
    this.roomPage = null;
    this.rerender();
  }

  /** A tap on a room: the room popup by default, the room page when switched off in the settings. */
  tapRoom(areaId) {
    if (this.settings.s.roomPopup !== false && areaId !== "_other") openRoomPopup(this, areaId);
    else this.openRoom(areaId);
  }

  holdRoom(areaId) {
    if (this.settings.s.roomPopup !== false || areaId === "_other") this.openRoom(areaId);
    else openRoomPopup(this, areaId);
  }

  /** In edit mode, a tap on a room in the Rooms overview opens its page to arrange it (A252, #179). */
  arrangeRoom(areaId) {
    if (!this.editing) return;
    this.roomSel = areaId;
    this.roomPage = areaId;
    this._arranging = true;
    this.rerender();
  }

  /** The full page of a room (in the Rooms tab, or on the phone on top of the current tab). */
  openRoom(areaId) {
    if (this.editing) return;
    this.roomSel = areaId;
    this.roomPage = areaId;
    // iPhone: the room opens on top of the current tab (Home or Rooms) and Back returns there.
    if (this.isPhone) this.phoneRoom = areaId;
    else this.tab = "rooms";
    this.rerender();
  }

  /** Security layout: show page i (-1 = the last, the status page). */
  goSecurityPage(i) {
    if (this.editing) return;
    const n = securityPages(this).length;
    const next = i < 0 ? n - 1 : Math.max(0, Math.min(n - 1, i));
    if (next === this.secPage) return;
    this.secPage = next;
    this.rerender();
  }

  /** iPhone: one screen back. */
  back() {
    if (!this.phoneRoom) return;
    this.phoneRoom = null;
    this.rerender();
  }

  todayCard() {
    this._today = todayCard(this);
    return this._today;
  }

  /**
   * Rooms in the order chosen in edit mode; rooms with nothing to switch or read are left out.
   * Until the Rooms tab has an order of its own, it follows the room cards on Home.
   */
  roomList() {
    const m = this.model;
    const has = (a) => (a === m.unassigned ? a.tiles.length : roomHasContent(a)) || this.settings.cont(`room:${a.id}`).added?.length;
    const auto = m.areas.filter(has).map((a) => a.id);
    const { items } = this.settings.arrange("rooms", auto, undefined, (ids) => byHomeOrder(ids, this.settings.cont("home").order));
    const out = items.map((id) => m.areaById.get(id)).filter(Boolean);
    if (has(m.unassigned) && !this.settings.cont("rooms").hidden?.includes("_other")) out.push({ ...m.unassigned, name: t("other") });
    return out;
  }

  allScenes() {
    return [...this.model.areas.flatMap((a) => a.scenes), ...this.model.unassigned.scenes];
  }

  /** Calendar and reminders buttons with their counters; each can be switched off on its own (#170). */
  agendaButtons() {
    const row = h("div", { class: "hp-head-row" });
    const hdr = this.settings.s.header;
    if (!agendaShown(hdr, "calendar") && !agendaShown(hdr, "reminders")) return row;
    if (agendaShown(hdr, "calendar") && this.agenda.calendars().length) {
      const b = h("button", { class: "hp-icon-btn", "aria-label": t("calendar"), onclick: () => openCalendar(this) }, icon("mdi:calendar-blank-outline"), h("span", { class: "hp-badge" }));
      b.dataset.kind = "cal";
      row.append(b);
    }
    if (agendaShown(hdr, "reminders") && this.agenda.todoLists().length) {
      const b = h("button", { class: "hp-icon-btn", "aria-label": t("reminders"), onclick: () => openReminders(this) }, icon("mdi:format-list-checks"), h("span", { class: "hp-badge" }));
      b.dataset.kind = "rem";
      row.append(b);
    }
    this._agendaBtns.push(row);
    this._updateAgendaBtns();
    return row;
  }

  _updateAgendaBtns() {
    const ev = this.agenda?.todayEvents().length || 0;
    const items = this.agenda?.items.length || 0;
    const over = this.agenda?.overdue().length || 0;
    for (const row of this._agendaBtns) {
      for (const b of row.children) {
        const badge = b.querySelector(".hp-badge");
        if (b.dataset.kind === "cal") badge.textContent = ev ? String(ev) : "";
        if (b.dataset.kind === "rem") {
          badge.textContent = items ? String(items) : "";
          badge.classList.toggle("red", over > 0);
        }
      }
    }
  }

  tabLabel(key) {
    if (BUILT_IN_TABS[key]) return BUILT_IN_TABS[key].name || t(BUILT_IN_TABS[key].label);
    if (isLinkKey(key)) return linkOf(this.settings.s, key)?.name || t("link");
    const p = this.settings.s.pages.find((x) => `page:${x.id}` === key);
    return p?.title || key;
  }

  tabIcon(key) {
    if (BUILT_IN_TABS[key]) return BUILT_IN_TABS[key].icon;
    if (isLinkKey(key)) return linkOf(this.settings.s, key)?.icon || "mdi:link-variant";
    return this.settings.s.pages.find((x) => `page:${x.id}` === key)?.icon || "mdi:star-outline";
  }

  // ---- pages ----
  _tabs() {
    const m = this.model;
    const avail = ["home"];
    if (this.roomList().length) avail.push("rooms");
    if (m.media.length) avail.push("media");
    if (m.security.length) avail.push("security");
    if (hasEnergy(this) && !ruleOff(this, "energy")) avail.push("energy");
    if (vacuumIds(this._hass).length) avail.push("vacuum");
    if (this.agenda.calendars().length || this.agenda.todoLists().length) avail.push("planner");
    if (m.spotify.length) avail.push("music");
    // The Shades page only for real shades (a garage door or a gate is not one); Light and Climate for anything.
    const SHADES = new Set(["shutter", "blind", "curtain", "shade", "awning", "damper"]);
    for (const [tab, domain] of Object.entries(KIND_TABS)) {
      const ok = (id) => domainOf(id) === domain && (tab !== "cover" || SHADES.has(this._hass.states[id]?.attributes?.device_class));
      if (m.all.some(ok)) avail.push(tab);
    }
    if (m.security.some((id) => domainOf(id) === "camera")) avail.push("camera");
    if (hasControl(this._hass)) avail.push("control");
    for (const p of this.settings.s.pages) avail.push(`page:${p.id}`);
    // Links picked as a tab (Settings → Navigation) open their target instead of a page.
    for (const l of linkList(this.settings.s)) if (l.tab) avail.push(l.key);
    return this.settings.arrange("dock", avail);
  }

  _roomGroups(kind, pick, opts = {}) {
    const groups = this.roomList().map((a) => ({
      container: `${kind}:${a.id}`,
      sortKey: a.id === "_other" ? null : a.id,
      sortContainer: "rooms",
      title: a.name,
      icon: a.icon,
      area: a,
      areaName: a.name,
      items: pick(a),
      ...opts,
    }));
    // Rooms with nothing for this page still show up when something was added by hand.
    // Rooms where everything is hidden drop out (in edit mode they stay, so things can come back).
    return groups.filter((g) => this.editing
      ? g.items.length || this.settings.cont(g.container).added?.length
      : this.settings.arrange(g.container, g.items).items.length);
  }

  /** The page of the open tab, with the own cards put on it (all built-in pages that have none of their own). */
  _page() {
    const page = this._pageBody();
    if (!page || !CARD_TABS.has(this.tab)) return page;
    const container = `tab:${this.tab}`;
    if (this.editing || this.settings.cont(container).added?.length) {
      page.cards = { tab: this.tab, top: !!this.settings.s.tabCardsTop?.[this.tab], group: { container, title: "Eigene Karten", items: [], emptyText: " " } };
    }
    return page;
  }

  _pageBody() {
    const m = this.model;
    const tab = this.tab;
    if (tab === "media") {
      // The same players the rooms show (model.media): no twin a Music Assistant player stands for, no copies.
      const shown = new Set(m.media);
      let groups = this._roomGroups("media", (a) => a.all.filter((id) => shown.has(id)), { addDomains: ["media_player"] });
      if (!this.editing) {
        // One grid instead of a heading per room (most rooms have one speaker): playing first, then on, then off.
        const rank = (id) => {
          const s = this._hass.states[id]?.state;
          return s === "playing" ? 0 : s === "paused" ? 1 : s === "unavailable" || s === "unknown" || s === undefined ? 4 : s === "off" || s === "standby" ? 3 : 2;
        };
        const ids = [...new Set(groups.flatMap((g) => this.settings.arrange(g.container, g.items).items.filter((k) => !k.startsWith("sep:"))))];
        const order = new Map(ids.map((id, i) => [id, i]));
        ids.sort((a, b) => rank(a) - rank(b) || order.get(a) - order.get(b));
        groups = ids.length ? [{ container: "media:all", title: t("players"), items: ids, sort: null }] : [];
      }
      const top = h("div", { class: "hp-top" });
      const active = this._activePlayer();
      if (active) {
        const view = playerView(this, active, { compact: true });
        this.live.push(view);
        const pick = h("div", { class: "hp-player-pick" }, m.media.map((id) => {
          const b = h("button", { class: `hp-chip ${id === active ? "active" : ""}` }, this._hass.states[id]?.attributes.friendly_name || id);
          b.addEventListener("click", () => {
            this._player = id;
            this.rerender();
          });
          return b;
        }));
        const big = h("button", { class: "hp-round ghost", "aria-label": t("open_player"), onclick: () => this.openPlayer(active) }, icon("mdi:arrow-expand"));
        top.append(h("div", { class: "hp-card hp-player-card" }, view, big), pick);
      }
      return { groups, top, title: t("tab_media"), label: t("now_playing") };
    }
    if (tab === "energy" && !ruleOff(this, "energy")) {
      return { groups: [], top: energyView(this), title: t("tab_energy"), label: t("energy") };
    }
    if (KIND_TABS[tab]) {
      const domain = KIND_TABS[tab];
      const groups = this._roomGroups(`kind-${tab}`, (a) => a.all.filter((id) => domainOf(id) === domain), { addDomains: [domain] });
      // The climate page opens with the rooms and their 24 h curves; the thermostats stay below.
      return { groups, top: tab === "climate" && !this.editing ? climateView(this) : null, title: this.tabLabel(tab), label: "" };
    }
    if (tab === "music") {
      return { groups: [], top: musicPage(this), title: t("tab_music"), label: "" };
    }
    if (tab === "control") {
      return { groups: [], top: controlPage(this), title: this.tabLabel(tab), label: "" };
    }
    if (tab === "planner") {
      const lists = this.agenda.todoLists().map((id) => `todo:${id}`);
      return { groups: lists.length ? [{ container: "planner", title: t("reminders"), items: lists, emptyText: " " }] : [], top: plannerCalendar(this), title: t("tab_planner"), label: "" };
    }
    if (tab === "camera") {
      return { groups: [], top: this.editing ? cameraEditor(this) : cameraView(this), title: this.tabLabel(tab), label: "" };
    }
    if (tab === "vacuum") {
      return { groups: [], top: vacuumPage(this, groupsBox(this, [{ container: "vacuum", title: "", items: [], emptyText: " " }], "grid", {})), title: t("vacuum_tab"), label: "" };
    }
    if (tab === "security" && !this.editing) {
      // Overview: status row and live cameras. Edit mode shows the rooms, to hide or add things.
      const side = { ...SIDE_DEFAULTS, ...(this.settings.s.side || {}) };
      // Next to the side status bar the head is 164 px tall whatever is in it, and on this screen
      // that was a bar of 40 and nothing else. The state moves up there, so the cameras start a
      // whole row higher; the view then leaves its own copy out (securityView, `status`).
      const status = !(this.layout === "sidebar" && !this.narrow && side.status) && !(this.railSide && this.layout === "phone");
      // The summary on top: always, only while something is open, or never (A240, #163); off leaves the open pills.
      const summary = this.settings.s.secSummary === "off" ? false : this._securitySummary();
      return { groups: [], top: securityView(this, summary, { status }), title: t("tab_security"), label: t("security") };
    }
    if (tab === "security") {
      // Cameras have their own order across rooms; the rest is arranged per room.
      const groups = this._roomGroups("security", (a) => a.all.filter((id) => m.security.includes(id) && !id.startsWith("camera.")), { addDomains: ["lock", "alarm_control_panel", "binary_sensor", "cover"] });
      return { groups, top: h("div", { class: "hp-sec-edit" }, this._securitySummary(), cameraEditor(this)), title: t("tab_security"), label: t("security") };
    }
    const embed = embedPath(this.settings.s, tab);
    if (embed) {
      return { groups: [], embed: embedFrame(embed, this.tabLabel(tab)), title: this.tabLabel(tab) };
    }
    if (tab.startsWith("page:")) {
      const p = this.settings.s.pages.find((x) => `page:${x.id}` === tab);
      if (p) {
        return { groups: [{ container: tab, title: p.title, items: [], emptyText: t("empty_page") }], top: null, title: p.title, label: t("own_page") };
      }
    }
    return null;
  }

  _activePlayer() {
    const m = this.model;
    const st = (id) => this._hass.states[id];
    if (this._player && st(this._player)) return this._player;
    return m.media.find((id) => st(id)?.state === "playing") || m.spotify[0] || m.media.find((id) => isOn(st(id))) || m.media[0];
  }

  /** Security entities that are not hidden on the security page. */
  securityItems() {
    const m = this.model;
    // A label hidden "only from security" (or everywhere) keeps it out here too (#79).
    const byLabel = securityLabelHidden(this._hass, this.settings.s.hide);
    const list = m.security.filter((id) => !byLabel(id) && !(this.settings.cont(`security:${m.areaOf[id] || "_other"}`).hidden || []).includes(id));
    // A group of door or window sensors stands for its contacts only while they are not there themselves (A214).
    return dedupeSensorGroups(this._hass, list);
  }

  _securitySummary() {
    const box = h("div", { class: "hp-card hp-sec-summary" });
    box.update = (hass) => {
      const { unlocked, open, tilted } = openSecurity(this, hass);
      const ok = !unlocked.length && !open.length;
      // A tilted window is counted on its own, next to the windows standing wide open (#95).
      const wide = open.length - (tilted?.length || 0);
      const sig = `${unlocked}|${open}`;
      if (box.dataset.sig === sig) return;
      box.dataset.sig = sig;
      box.classList.toggle("ok", ok);
      box.style.display = this.settings.s.secSummary === "open" && ok && !this.editing ? "none" : "";
      box.replaceChildren(icon(ok ? "mdi:shield-check" : "mdi:shield-alert-outline", "hp-sec-icon"),
        h("div", {}, h("b", {}, ok ? t("everything_secure") : t("needs_attention")),
          h("small", {}, [unlocked.length ? t("unlocked_n", { n: unlocked.length }) : t("all_locked"),
            wide ? t("open_n", { n: wide }) : tilted?.length ? null : t("all_closed"),
            tilted?.length ? t("n_tilted", { n: tilted.length }) : null].filter(Boolean).join(" · "))));
    };
    box.update(this._hass);
    this.live.push(box);
    return box;
  }

  // ---- drawing ----
  rerender() {
    if (!this._ready) return;
    // Re-attaching an iframe reloads it, so an open dashboard stays as it is while nothing around it changed.
    const embedSig = embedPath(this.settings.s, this.tab) && !this.editing
      ? JSON.stringify([this.tab, this.layout, this.narrow, this.phoneRoom, this.settings.s, this.settings.device]) : null;
    if (embedSig && embedSig === this._embedSig && this._main.querySelector(".hp-embed")) return;
    this._embedSig = embedSig;
    // A new screen asks everything anew: settings may have changed, not only states (see memo).
    this._memo.states = null;
    const scroller = this._main.querySelector(".hp-side-main, .hp-layout");
    const scroll = scroller?.scrollTop ?? 0;
    this.live = [];
    this.clocks = [];
    this._agendaBtns = [];
    this._today = null;
    this._applyLook();
    const layout = this.layout;
    const tabs = this._tabs();
    if (!tabs.items.includes(this.tab) && this.tab !== "rooms") this.tab = tabs.items[0] || "home";
    this._rootEl.className = `hp-root layout-${layout} tab-${this.tab.split(":")[0]} ${this.editing ? "editing" : ""} ${this.narrow ? "narrow" : ""} ${this._rootEl.classList.contains("light-bg") ? "light-bg" : ""} ${this.lite ? "lite" : ""}`;
    this._rootEl.querySelector(".hp-loading")?.remove();

    if (layout !== "phone") this.phoneRoom = null;
    if (this.phoneRoom && !this.roomList().some((a) => a.id === this.phoneRoom)) this.phoneRoom = null;
    if (layout === "phone") this._renderPhoneHeader();
    else if (layout === "security") this._renderSecurityHeader();
    else this._renderHeader();
    let view;
    if (layout === "security") view = renderSecurityPanel(this);
    else if (layout === "phone") view = renderPhone(this) || renderHome(this, "grid");
    else if (this.tab === "home") view = renderHome(this, layout);
    else if (this.tab === "rooms") view = renderRooms(this, layout);
    else {
      const page = this._page();
      if (page) view = renderPage(this, layout, page);
      else {
        this.tab = "home";
        view = renderHome(this, layout);
      }
    }
    this._main.replaceChildren(view);
    // Panel layout with its sidebar showing (A236): the sidebar runs the full height, the header floats beside it.
    const sidePanel = this.layout === "sidebar" ? this._main.querySelector(".hp-layout-sidebar > .hp-side-panel") : null;
    this._rootEl?.classList.toggle("side-full", !!sidePanel);
    if (sidePanel) {
      requestAnimationFrame(() => {
        if (!sidePanel.isConnected) return;
        const sb = sidePanel.getBoundingClientRect();
        const rb = this._rootEl.getBoundingClientRect();
        this._rootEl.style.setProperty("--hp-side-right", `${Math.round(sb.right - rb.left)}px`);
        this._rootEl.style.setProperty("--hp-head-h", `${Math.round(this._header.getBoundingClientRect().height)}px`);
      });
    }
    // Next to the side status bar the head is 164 px tall whatever stands in it, and the bar is 40.
    // A screen with a slim row of its own gives it up to the band, and its content starts that much
    // higher. The security screen does the same with its state, built in the head itself.
    if (layout === "phone" && this.railSide && !this.editing && !this._header.querySelector(".hp-ph-band")) {
      // Rooms builds its own (floors and what is lit); the setting "views" falls through to the
      // switcher the page already has, which is hidden outside edit mode until the band shows it.
      const row = (this.tab === "rooms" && roomsBand(this, view))
        || (BAND_ROW[this.tab] && view.querySelector(BAND_ROW[this.tab]));
      if (row) this._header.append(h("div", { class: "hp-ph-band" }, row));
    }
    if (layout === "security" && !this.editing) { this._dock.hidden = false; this._dock.replaceChildren(securityBar(this, (i) => this.goSecurityPage(i))); }
    else this._renderDock(tabs);
    this._fab.replaceChildren(icon(this.editing ? "mdi:check" : "mdi:pencil-outline"), h("span", {}, this.editing ? t("done") : t("edit")));
    this._fab.classList.toggle("locked", !this.editing && !showChangeButtons(this));
    const newScroller = this._main.querySelector(".hp-side-main, .hp-layout");
    const where = `${this.tab}|${this.phoneRoom || ""}|${this.secPage}`;
    if (newScroller && this._lastWhere === where) newScroller.scrollTop = scroll;
    this._lastWhere = where;
    this._updateGlow();
    this._updatePersons();
    this._updateWeatherFx();
    this._fit();
  }

  /** Wall tablets: Home and rooms on one screen, without scrolling. */
  _fit() {
    cancelAnimationFrame(this._fitFrame);
    if (this.isPhone || this.layout === "security" || this.tab === "vacuum" || this.tab === "planner" || this.tab === "music" || this.tab === "control" || this._main.querySelector(".hp-owncard") || this._main.querySelector(".hp-embed")) return; // phones scroll; the security layout sizes itself
    this._fitFrame = requestAnimationFrame(() => fitToScreen(this._main, { editing: this.editing, size: this.settings.device.tileSize, height: this.settings.device.tileHeight, cols: colsFor(this.settings.device, "home"), colsRoom: colsFor(this.settings.device, "room"),
      colsRooms: colsFor(this.settings.device, "rooms"), roomRows: this.isPhone ? 0 : this.settings.device.roomRows || 0 }));
  }

  _applyLook() {
    const look = this.settings.s.look;
    const r = this._rootEl.style;
    // Light or dark for this screen (A140); the glow edge or a fill for cards that are on (A139).
    const light = isLight(this.settings.device.theme, this._hass?.themes?.darkMode);
    const glow = look.litStyle === "glow";
    this._rootEl.dataset.theme = light ? "light" : "dark";
    this._rootEl.dataset.lit = glow ? "glow" : "fill";
    for (const [k, v] of Object.entries(litVars({ cardColor: look.cardColor, light, glow, cardColors: CARD_COLORS }))) r.setProperty(k, v);
    r.setProperty("--hp-accent", ACCENTS[look.accent] || ACCENTS.sea);
    r.setProperty("--hp-radius", { square: "10px", soft: "18px", round: "26px" }[look.corners] || "18px");
    const bg = BACKGROUNDS[look.background] || BACKGROUNDS.slate;
    // A picture of your own, with a shade over it, or the chosen gradient (#105). The glow of the
    // lights stays either way, and night view, screensaver and popups keep their own looks.
    this._bgBase.style.background = backgroundOf(look, { light, dark: bg.base,
      bright: LIGHT_BACKGROUNDS[look.background] || LIGHT_BACKGROUNDS.slate });
    this._bgGlow.style.background = light ? "none" : bg.glow;
    // The veil behind a popup and the popup itself follow the background (#103). In light mode the
    // popups stay dark for now (A140), but the veil follows all the same.
    r.setProperty("--hp-veil", bg.veil || BACKGROUNDS.plum.veil);
    r.setProperty("--hp-veil-soft", bg.veilSoft || BACKGROUNDS.plum.veilSoft);
    r.setProperty("--hp-sheet", bg.sheet || BACKGROUNDS.plum.sheet);
    // The tab bars and the edit button follow the background too (A204); light mode keeps its own look.
    r.setProperty("--hp-bar", bg.bar || BACKGROUNDS.plum.bar);
    r.setProperty("--hp-bar-solid", bg.barSolid || BACKGROUNDS.plum.barSolid);
    r.setProperty("--hp-bar-shadow", bg.barShadow || BACKGROUNDS.plum.barShadow);
    r.setProperty("--hp-bar-dock", bg.dock || BACKGROUNDS.slate.dock);
    this._rootEl.dataset.frame = look.frame === false ? "0" : "1";
    this._rootEl.dataset.glass = look.glass === false ? "0" : "1";
    this._rootEl.dataset.bg = look.background || "";
  }

  /** The background glows the more lights are on (when that option is on). */
  _updateGlow() {
    const look = this.settings.s.look;
    if (look.followLights === false) {
      this._bgGlow.style.opacity = "1";
      return;
    }
    const lights = countedLights(this.settings.s, this.model.lights.filter((id) => this.model.areaOf[id]));
    const on = lights.filter((id) => isOn(this._hass.states[id])).length;
    const f = lights.length ? on / lights.length : 0;
    this._bgGlow.style.opacity = String(0.15 + 0.85 * Math.min(1, f * 1.5));
  }

  /**
   * The button that opens Home Assistant's sidebar, when it is hidden (narrow screen, or hidden in
   * Settings → This screen); null otherwise.
   */
  menuButton(cls = "") {
    if (!(this.narrow || this.settings.device.hideSidebar)) return null;
    // With changes locked to admins, everybody else can't open Home Assistant's sidebar to switch dashboards (#91).
    if (!showChangeButtons(this)) return null;
    return h("button", { class: `hp-icon-btn ${cls}`, "aria-label": t("menu"), onclick: () => fireHass(this, "hass-toggle-menu", { open: true }) }, icon("mdi:menu"));
  }

  _renderHeader() {
    const s = this.settings.s;
    const hdr = this._header;
    hdr.replaceChildren();
    const menu = this.menuButton();
    this._clock = h("div", { class: "hp-clock" });
    // The clock can be switched off for small screens (A250, #177); it keeps ticking for the date.
    if (s.header.clock === false) this._clock.style.display = "none";
    this._date = s.header.date ? h("div", { class: "hp-date" }) : null;
    const left = h("div", { class: "hp-head-left" },
      this._date,
      h("div", { class: "hp-head-row" }, menu, this._clock),
      this.editing ? h("div", { class: "hp-edit-hint" }, t("edit_hint")) : null);
    this._weatherPill = s.header.weather ? this._weatherEl() : null;
    this._persons = s.header.persons !== false ? h("div", { class: "hp-persons" }) : null;
    const gear = h("button", { class: "hp-icon-btn settings", "aria-label": t("settings"), onclick: () => this.openSettings() }, icon("mdi:cog-outline"));
    // Edit sits up here in the Sidebar layout (its panel is the navigation, so there is no bar at the bottom).
    const edit = h("button", { class: `hp-icon-btn hp-head-edit ${this.editing ? "on" : ""}`, "aria-label": this.editing ? t("done") : t("edit"),
      onclick: () => this.toggleEdit() }, icon(this.editing ? "mdi:check" : "mdi:pencil-outline"));
    const may = showChangeButtons(this);
    // The Focus home hides the left side: there the menu button sits in front of the gear.
    const menuRight = this.layout === "focus" ? this.menuButton("hp-menu-alt") : null;
    // Panel layout (A236, #158, #159): the page's title sits in the header, next to the sidebar that runs the full height.
    const title = this.layout === "sidebar" ? h("div", { class: "hp-head-title" }, this.tabLabel(this.tab)) : null;
    hdr.append(...(title ? [title] : []), left, h("div", { class: "hp-head-right" }, this._weatherPill, this.agendaButtons(), this._persons, may ? edit : null, menuRight, may ? gear : null));
    this._tick(true);
  }

  /** Security tablet: one slim row with clock, the security state, weather, people and settings. */
  _renderSecurityHeader() {
    const s = this.settings.s;
    const hdr = this._header;
    hdr.replaceChildren();
    const menu = this.menuButton();
    this._clock = h("div", { class: "hp-clock" });
    // The clock can be switched off for small screens (A250, #177); it keeps ticking for the date.
    if (s.header.clock === false) this._clock.style.display = "none";
    this._date = s.header.date ? h("div", { class: "hp-date" }) : null;
    this._weatherPill = s.header.weather ? this._weatherEl() : null;
    this._persons = s.header.persons !== false ? h("div", { class: "hp-persons" }) : null;
    const gear = h("button", { class: "hp-icon-btn settings", "aria-label": t("settings"), onclick: () => this.openSettings() }, icon("mdi:cog-outline"));
    hdr.append(h("div", { class: "hp-sec-head" }, menu, this._clock, this._date, securityStatePill(this),
      this.editing ? h("div", { class: "hp-edit-hint" }, t("edit_hint")) : null),
      h("div", { class: "hp-head-right" }, this._weatherPill, this._persons, showChangeButtons(this) ? gear : null));
    this._tick(true);
  }

  /** iPhone top bar: back (or menu), weather, edit and settings; below it the title of the screen. */
  _renderPhoneHeader() {
    const s = this.settings.s;
    const hdr = this._header;
    hdr.replaceChildren();
    const room = this.phoneRoom && this.roomList().find((a) => a.id === this.phoneRoom);
    const left = room
      ? h("button", { class: "hp-ph-back", "aria-label": t("back"), onclick: () => this.back() }, icon("mdi:chevron-left"), h("span", {}, this.tabLabel(this.tab)))
      : showChangeButtons(this) ? h("button", { class: "hp-icon-btn", "aria-label": t("menu"), onclick: () => fireHass(this, "hass-toggle-menu", { open: true }) }, icon("mdi:menu")) : h("span", {});
    this._weatherPill = s.header.weather ? this._weatherEl() : null;
    const edit = h("button", { class: `hp-icon-btn hp-ph-edit ${this.editing ? "on" : ""}`, "aria-label": this.editing ? t("done") : t("edit"),
      onclick: () => this.toggleEdit() }, icon(this.editing ? "mdi:check" : "mdi:pencil-outline"));
    const gear = h("button", { class: "hp-icon-btn settings", "aria-label": t("settings"), onclick: () => this.openSettings() }, icon("mdi:cog-outline"));
    // Calendar and reminders like on the tablet (A267, #170), behind the same switches.
    const bar = h("div", { class: "hp-ph-bar" }, left, h("div", { class: "hp-ph-right" }, this._weatherPill, this.agendaButtons(), ...(showChangeButtons(this) ? [edit, gear] : [])));

    this._clock = h("div", { class: "hp-clock" });
    // The clock can be switched off for small screens (A250, #177); it keeps ticking for the date.
    if (s.header.clock === false) this._clock.style.display = "none";
    this._date = h("div", { class: "hp-date" });
    this._persons = s.header.persons !== false ? h("div", { class: "hp-persons" }) : null;
    let title;
    if (room) title = h("div", { class: "hp-ph-title" }, h("h1", {}, room.name || t("other")));
    else if (this.tab === "home") {
      title = h("div", { class: "hp-ph-title" }, h("div", { class: "hp-ph-home" }, s.header.date ? this._date : null, this._clock), this._persons);
    } else {
      // The name of the screen goes into the bar itself. A line of its own for a single word cost
      // nearly sixty pixels before anything of the screen showed - on a folding phone, which is
      // wide but short, the head of the security screen ate a third of the display.
      bar.insertBefore(h("h1", { class: "hp-ph-h1" }, this.tabLabel(this.tab)), bar.lastChild);
      title = null;
    }
    // The band the side status bar reserves: on the security screen the state fills it instead of
    // standing below it, where it pushed the cameras down by its own height plus the air around it.
    if (!room && this.tab === "security" && this.railSide && !this.editing) {
      const sum = this._securitySummary();
      if (sum && this.openSecurityPopup) {
        sum.setAttribute("role", "button");
        sum.classList.add("tappable");
        sum.addEventListener("click", () => this.openSecurityPopup());
      }
      if (sum) title = h("div", { class: "hp-ph-band" }, sum);
    }
    hdr.append(bar, ...(title ? [title] : []));
    if (this.editing) hdr.append(h("div", { class: "hp-edit-hint" }, t("edit_hint")));
    this._tick(true);
  }

  _weatherEl() {
    const ic = icon("mdi:weather-partly-cloudy");
    const temp = h("b", {});
    const label = h("small", {});
    const el = h("button", { class: "hp-pill", "aria-label": t("weather"), onclick: () => openWeather(this) }, ic, temp, label);
    el.update = () => {
      const c = this.weather?.current();
      el.hidden = !c;
      if (!c) return;
      ic.icon = WEATHER_ICONS[c.condition] || "mdi:weather-partly-cloudy";
      temp.textContent = c.temperature != null ? `${formatNumber(this._hass, c.temperature, 0)}°` : "";
      label.textContent = c.label || "";
    };
    el.update();
    return el;
  }

  /** Avatars of the people at home, with a dot for home or away. */
  _updatePersons() {
    if (!this._persons) return;
    const ids = visiblePersons(this._hass, 5, this.settings?.s?.headerPersons);
    const sig = ids.map((id) => `${id}${this._hass.states[id].state}${this._hass.states[id].attributes.entity_picture || ""}`).join("|");
    if (this._persons.dataset.sig === sig) return;
    this._persons.dataset.sig = sig;
    this._persons.replaceChildren(...ids.map((id, i) => {
      const st = this._hass.states[id];
      const name = st.attributes.friendly_name || id;
      const pic = st.attributes.entity_picture;
      const el = h("button", { class: `hp-person ${st.state === "home" ? "home" : ""}`, title: name, "aria-label": name,
        style: pic ? { backgroundImage: `url("${pic}")` } : { background: PERSON_COLORS[i % PERSON_COLORS.length] } }, pic ? "" : name.charAt(0).toUpperCase(), h("i"));
      // The person popup (#63): where they are and what their phone reports.
      el.addEventListener("click", () => openPerson(this, id, PERSON_COLORS[i % PERSON_COLORS.length]));
      return el;
    }));
  }

  _renderDock(tabs) {
    this._mini?.update(this._hass);
    const dock = this._dock;
    dock.replaceChildren();
    // Tabs in the Panel layout's sidebar (#93): no bar at the bottom, unless editing or the sidebar is hidden here.
    const side = { ...SIDE_DEFAULTS, ...(this.settings.s.side || {}) };
    // Folded away (#117), the sidebar carries no tabs either, so the bar at the bottom takes them back.
    const inSide = side.tabs && this.layout === "sidebar" && !this.narrow && !this.editing
      && sideShownOn(side, this.tab) && !sideFolded(this.settings.device);
    // Only one tab left (Home): no bar at the bottom outside edit mode, the edit button floats on its own (A250, #177).
    const single = !this.editing && tabs.items.length <= 1;
    dock.hidden = !!inSide || single;
    // No bar at the bottom: the sidebar and the page reach down to the bottom edge (#137).
    this._rootEl?.classList.toggle("no-dock", !!inSide || single);
    if (inSide || single) return;
    const box = h("div", { class: "hp-dock-tabs", dataset: { container: "dock" } });
    for (const key of tabs.items) {
      const b = h("button", { class: `hp-tab ${this.tab === key ? "active" : ""}`, dataset: { key } }, icon(this.tabIcon(key)), h("span", {}, this.tabLabel(key)));
      b.addEventListener("click", () => {
        if (this.editing) return;
        if (isLinkKey(key)) { openLink(linkOf(this.settings.s, key)); return; }
        // Tapping a tab (also the current one) goes back to its first screen.
        this.tab = key;
        this.phoneRoom = null;
        this.rerender();
      });
      if (key !== "home") {
        const minus = h("span", { class: "hp-edit-minus", role: "button", "aria-label": t("hide") }, icon("mdi:minus"));
        minus.addEventListener("pointerdown", (e) => e.stopPropagation());
        minus.addEventListener("click", (e) => {
          e.stopPropagation();
          this.settings.hide("dock", key);
        });
        b.append(minus);
      }
      box.append(b);
    }
    sortable(box, { onDrop: (keys) => this.settings.setOrder("dock", keys), axis: "x" });
    dock.append(box);
    if (this.editing && tabs.hidden.length) {
      dock.append(h("button", { class: "hp-chip small", onclick: () => this.openHidden("dock", tabs.hidden, t("navigation")) }, icon("mdi:eye-off-outline"), String(tabs.hidden.length)));
    }
  }

  // ---- clock ----
  _tick(force) {
    if (!this._hass || !this._clock) return;
    const now = new Date();
    const min = now.getMinutes();
    if (force || min !== this._lastMin) {
      this._lastMin = min;
      this._clock.textContent = formatTime(this._hass, now);
      if (this._date) this._date.textContent = formatDate(this._hass, now, { weekday: "long", month: "long", day: "2-digit" });
      for (const c of this.clocks) c.update(this._hass);
      if (!force && min === 0) this.agenda.refresh();
    }
    // Security tablet: back to the first camera page after two minutes without a touch.
    if (this.layout === "security" && this.secPage && this._secIdle++ >= 120 && !this.sheets.size && !this.editing) {
      this.secPage = 0;
      this.rerender();
    }
  }

  /** Every second: the clock, and the screensaver counting the time without a touch. */
  _second() {
    this._tick();
    this._night?.tick();
    this._saver?.tick();
  }

  _activity() {
    this._secIdle = 0;
    this._night?.activity();
    this._saver?.activity();
  }

}

if (!customElements.get("hauspanel-panel")) customElements.define("hauspanel-panel", HausPanelElement);

/**
 * A rough speed test: frame times for about a second while the panel settles. Few cores or little memory,
 * or under ~35 frames a second, counts as slow.
 */
function measureSpeed() {
  if ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) || (navigator.deviceMemory && navigator.deviceMemory <= 1)) return Promise.resolve(true);
  return new Promise((resolve) => {
    const times = [];
    let last = 0;
    const step = (now) => {
      if (last) times.push(now - last);
      last = now;
      if (times.length < 60) requestAnimationFrame(step);
      else {
        times.sort((a, b) => a - b);
        resolve(times[Math.floor(times.length / 2)] > 28);
      }
    };
    // Wait for the first drawing to finish, then measure.
    setTimeout(() => requestAnimationFrame(step), 1500);
    // A hidden tab gets no frames: then it is not slow, just not looked at.
    setTimeout(() => resolve(false), 6000);
  });
}
