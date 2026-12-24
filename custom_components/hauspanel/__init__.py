"""HausPanel: a dashboard that builds itself from areas, devices and entities."""

from __future__ import annotations

import copy
import gzip
import hashlib
import inspect
import json
import os
import re
import shutil
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv, entity_registry as er
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

from . import away, timers
from .config_flow import ADMIN_ONLY
from .const import (
    DOMAIN,
    PANEL_URL,
    PHONE_PANEL_PATH,
    PHONE_PANEL_URL,
    SECURITY_PANEL_URL,
    SIGNAL_SETTINGS_UPDATED,
    STATIC_URL,
    STORAGE_KEY,
    STORAGE_VERSION,
    VERSION,
)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
FRONTEND_DIR = Path(__file__).parent / "frontend"
# HAUSPANEL_DEV=1 serves the frontend without caching, for working on it.
DEV = bool(os.environ.get("HAUSPANEL_DEV"))
# Newer Home Assistant lets a panel draw under the notch and home indicator itself; older versions don't know the option.
SAFE_AREA = (
    {"handle_safe_area": True}
    if "handle_safe_area" in inspect.signature(panel_custom.async_register_panel).parameters
    else {}
)


PANELS = (PANEL_URL, PHONE_PANEL_URL, SECURITY_PANEL_URL)


class SettingsStore:
    """Dashboard settings (arrangement, pages, look) of one panel, kept in .storage.

    Without a user they are shared by everyone; with a user they are that person's own copy.
    """

    def __init__(self, hass: HomeAssistant, panel: str, user_id: str | None = None) -> None:
        self.hass = hass
        self.panel = panel
        self.user_id = user_id
        # HausPanel keeps its original file; MobilePanel and SecurityPanel get their own.
        key = STORAGE_KEY if panel == PANEL_URL else f"{STORAGE_KEY}.{panel}"
        if user_id:
            key = f"{key}.user_{user_id}"
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, key)
        self.data: dict[str, Any] = {}
        self.revision = 0

    async def async_load(self, start_from: dict[str, Any] | None = None) -> None:
        data = await self._store.async_load()
        if data is None and start_from:
            # A new panel starts as a copy of HausPanel and goes its own way from there.
            data = copy.deepcopy(start_from)
            await self._store.async_save(data)
        self.data = data or {}

    async def async_save(self, data: dict[str, Any]) -> None:
        self.data = data
        self.revision += 1
        await self._store.async_save(data)
        async_dispatcher_send(self.hass, SIGNAL_SETTINGS_UPDATED, self.panel, self.user_id, self.revision)

    async def async_remove(self) -> None:
        await self._store.async_remove()


class RulesStore:
    """The rules for everyone that hold on every dashboard at once, kept in their own file in .storage.

    `rules` is the default for everybody who is not an admin, `users` the own rules of single people (user id →
    {exclude, off}), which replace the default for them. A file from before per-person rules has no `users`.
    """

    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, f"{DOMAIN}.rules")
        self.rules: Any = None
        self.users: dict[str, Any] = {}

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self.rules = data.get("rules")
        self.users = tidy_users(data.get("users"))

    async def async_save(self, rules: Any, users: dict[str, Any] | None = None) -> None:
        self.rules = rules
        if users is not None:
            self.users = users
        await self._store.async_save({"rules": rules, "users": self.users})


class PanelSettings:
    """The shared settings of every panel, plus each user's own copies (loaded when first asked for)."""

    def __init__(self, shared: dict[str, SettingsStore], rules: RulesStore | None = None) -> None:
        self.shared = shared
        self.personal: dict[tuple[str, str], SettingsStore | None] = {}
        # Rules for everyone on all dashboards together (the per-dashboard ones live in each panel's shared settings).
        self.rules = rules

    async def async_personal(self, hass: HomeAssistant, panel: str, user_id: str) -> SettingsStore | None:
        key = (panel, user_id)
        if key not in self.personal:
            store = SettingsStore(hass, panel, user_id)
            data = await store._store.async_load()
            if data is None:
                self.personal[key] = None
            else:
                store.data = data
                self.personal[key] = store
        return self.personal[key]

    async def async_for(self, hass: HomeAssistant, panel: str, user_id: str) -> SettingsStore:
        """The settings this user sees on this panel: their own copy if they have one, else the shared ones."""
        return await self.async_personal(hass, panel, user_id) or self.shared[panel]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the websocket API once."""
    websocket_api.async_register_command(hass, ws_settings_get)
    websocket_api.async_register_command(hass, ws_settings_save)
    websocket_api.async_register_command(hass, ws_settings_personal)
    websocket_api.async_register_command(hass, ws_settings_subscribe)
    websocket_api.async_register_command(hass, ws_version)
    websocket_api.async_register_command(hass, ws_registers)
    timers.register(hass)
    away.register(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Load settings and add the sidebar panel."""
    main = SettingsStore(hass, PANEL_URL)
    await main.async_load()
    stores = {PANEL_URL: main}
    for panel in PANELS[1:]:
        stores[panel] = SettingsStore(hass, panel)
        await stores[panel].async_load(start_from=main.data)
    rules = RulesStore(hass)
    await rules.async_load()
    hass.data[DOMAIN] = PanelSettings(stores, rules)
    # "Off in 30 minutes": runs here in Home Assistant, so it also fires with the tablet off.
    await timers.async_start(hass)
    # Holiday mode and the push for what was forgotten on leaving.
    await away.async_start(hass)

    # Home Assistant serves the panel's files itself, so loading a dashboard never looks at the disk on the event loop.
    # Once per start: the build id stays in the path until the next restart, and reloading the entry adds no second route.
    build = hass.data.get(f"{DOMAIN}_static")
    if not build:
        await hass.async_add_executor_job(_pack_bundle)
        build = await hass.async_add_executor_job(_build_id)
        await hass.http.async_register_static_paths(
            [StaticPathConfig(f"{STATIC_URL}/{build}", str(FRONTEND_DIR), cache_headers=not DEV)]
        )
        hass.data[f"{DOMAIN}_static"] = build

    module_url = f"{STATIC_URL}/{build}/{_entry_file()}"
    # Options: panels that only administrators see (Settings → Devices & services → HausPanel → Configure).
    admin = {panel: bool(entry.options.get(key, False)) for panel, key in ADMIN_ONLY.items()}
    entry.async_on_unload(entry.add_update_listener(_options_changed))
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="hauspanel-panel",
        frontend_url_path=PANEL_URL,
        module_url=module_url,
        sidebar_title="HausPanel",
        sidebar_icon="mdi:view-dashboard-variant",
        require_admin=admin[PANEL_URL],
        **SAFE_AREA,
        config={"version": VERSION},
    )
    # The same dashboard, always in the iPhone layout (tab bar at the bottom, Back button). It is
    # reached at /mobilepanel; "panel" tells the page which settings are its own, which is still the
    # old name (#113).
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="hauspanel-panel",
        frontend_url_path=PHONE_PANEL_PATH,
        module_url=module_url,
        sidebar_title="MobilePanel",
        sidebar_icon="mdi:cellphone",
        require_admin=admin[PHONE_PANEL_URL],
        **SAFE_AREA,
        config={"version": VERSION, "phone": True, "panel": PHONE_PANEL_URL},
    )
    # The old address keeps working and forwards to the new one. Without a sidebar title or icon it
    # gets no entry of its own in Home Assistant's sidebar (frontend.async_register_built_in_panel
    # has no switch for that; both default to None, and the frontend lists only panels with a title, except the default dashboard,
    # which it always lists; opening the old address therefore moves that default to the new one, see defaultpanel.js).
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="hauspanel-panel",
        frontend_url_path=PHONE_PANEL_URL,
        module_url=module_url,
        require_admin=admin[PHONE_PANEL_URL],
        **SAFE_AREA,
        config={"version": VERSION, "phone": True, "panel": PHONE_PANEL_URL, "moved_to": PHONE_PANEL_PATH},
    )
    # The same dashboard as a security screen: pages of live cameras, then locks and doors.
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="hauspanel-panel",
        frontend_url_path=SECURITY_PANEL_URL,
        module_url=module_url,
        sidebar_title="SecurityPanel",
        sidebar_icon="mdi:cctv",
        require_admin=admin[SECURITY_PANEL_URL],
        **SAFE_AREA,
        config={"version": VERSION, "layout": "security"},
    )
    return True


async def _options_changed(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Register the panels again with the new admin-only choices."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the panel."""
    frontend.async_remove_panel(hass, PANEL_URL)
    frontend.async_remove_panel(hass, PHONE_PANEL_PATH)
    frontend.async_remove_panel(hass, PHONE_PANEL_URL)
    frontend.async_remove_panel(hass, SECURITY_PANEL_URL)
    hass.data.pop(DOMAIN, None)
    timers.stop(hass)
    away.stop(hass)
    return True


def _pack_bundle() -> None:
    """Keep bundle.js.gz in step with bundle.js, every start.

    Home Assistant hands a ready-made .gz to anyone who accepts gzip, without looking inside, and
    that saves about three quarters of the bytes on a link that compresses nothing itself - a VPN,
    say. The danger is a .gz left over from an older bundle: it would serve yesterday's code to
    everyone, and whoever changed the bundle would not see it, because their own browser has the
    fresh one. So it is nobody's job to remember - the file is written here whenever it is older
    than the bundle beside it. A read-only install simply serves the unpacked file.
    """
    js = FRONTEND_DIR / "bundle.js"
    if not js.is_file():
        return
    gz = FRONTEND_DIR / "bundle.js.gz"
    try:
        if gz.is_file() and gz.stat().st_mtime_ns >= js.stat().st_mtime_ns:
            return
        tmp = FRONTEND_DIR / "bundle.js.gz.new"
        with open(js, "rb") as src, gzip.open(tmp, "wb", compresslevel=9) as out:
            shutil.copyfileobj(src, out)
        os.replace(tmp, gz)
    except OSError:
        pass


def _entry_file() -> str:
    """The file the browser asks for: one bundle where a release built one, the sources otherwise.

    Unbundled the browser fetches 87 files and waits for each one; over a slow link that is most of
    the time it takes the panel to show. The bundle is the same code in one file, built at release
    (scripts/bundle.sh). A checkout without one serves the sources, so editing a file and reloading
    still works as it always did.
    """
    return "bundle.js" if (FRONTEND_DIR / "bundle.js").is_file() else "hauspanel.js"


def _build_id() -> str:
    """Version plus a hash of the files, so browsers and the service worker fetch new code after an update."""
    if DEV:
        return "dev"
    digest = hashlib.sha1(VERSION.encode())
    for file in sorted(FRONTEND_DIR.rglob("*.js")):
        stat = file.stat()
        digest.update(f"{file.name}{stat.st_mtime_ns}{stat.st_size}".encode())
    return f"{VERSION}-{digest.hexdigest()[:8]}"


def _installed_version() -> str | None:
    """The version on disk: newer than VERSION after an update that waits for a restart."""
    try:
        return json.loads((Path(__file__).parent / "manifest.json").read_text(encoding="utf-8")).get("version")
    except (OSError, ValueError):
        return None


@websocket_api.websocket_command({vol.Required("type"): "hauspanel/version"})
@websocket_api.async_response
async def ws_version(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """The version Home Assistant runs and the one installed, so the panel can say when a restart or reload is due."""
    installed = await hass.async_add_executor_job(_installed_version)
    connection.send_result(msg["id"], {"running": VERSION, "installed": installed or VERSION})


# Integrations whose entities are only told apart by the register number at the end of their unique_id.
REGISTER_PLATFORMS = ("nibe_heatpump",)
_REGISTER = re.compile(r"-(\d+)$")


def register_numbers(entries) -> dict[str, int]:
    """{entity_id: register} for the entities of REGISTER_PLATFORMS whose unique_id ends in -<number>."""
    out: dict[str, int] = {}
    for entry in entries:
        if entry.platform not in REGISTER_PLATFORMS:
            continue
        match = _REGISTER.search(entry.unique_id or "")
        if match:
            out[entry.entity_id] = int(match.group(1))
    return out


@websocket_api.websocket_command({vol.Required("type"): "hauspanel/registers"})
@callback
def ws_registers(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Register numbers of heat pump entities (Nibe), which the frontend can't see in its entity list."""
    connection.send_result(msg["id"], register_numbers(er.async_get(hass).entities.values()))


def _settings(hass: HomeAssistant) -> PanelSettings | None:
    return hass.data.get(DOMAIN)


# "Rules for everyone": devices and features an admin keeps from users who are not admins. `adminRules` hold on one
# panel and always live in its shared settings; `adminRulesAll` hold on every panel and live in their own store
# (`hauspanel.rules`). Neither is ever kept in a personal copy (nor `adminRulesAll` in any panel's settings), and
# only admins may change them. Every screen gets both with its settings.
RULES_KEY = "adminRules"
RULES_ALL_KEY = "adminRulesAll"
# Own rules of single people for all panels (A97): only admins get the whole map, to edit it. Everybody else gets
# their own set as `adminRulesAll` in place of the default, and never sees anyone else's.
RULES_USERS_KEY = "adminRulesUsers"
# "Lock changes" (Settings → System, #91): like the rules, it always comes from the panel's shared settings, so it
# also holds for someone with their own copy, a copy never keeps it, and only admins can change it.
LOCK_KEYS = ("editLock", "editPin")
NOT_KEPT = (RULES_KEY, RULES_ALL_KEY, RULES_USERS_KEY, *LOCK_KEYS)


def tidy_users(users: Any) -> dict[str, Any]:
    """The map of own rules as it is kept: a user whose value is null (or not a set of rules) has none."""
    if not isinstance(users, dict):
        return {}
    return {str(uid): copy.deepcopy(r) for uid, r in users.items() if isinstance(r, dict)}


def with_rules(
    data: dict[str, Any], shared: dict[str, Any], rules_all: Any = None, rules_users: dict[str, Any] | None = None
) -> dict[str, Any]:
    """`data` (shared or a personal copy) with the panel's rules from `shared` and the rules for all panels.

    `rules_users` (the own rules of single people) goes out only to admins; pass None for everybody else.
    """
    out = {k: v for k, v in data.items() if k not in NOT_KEPT}
    if shared.get(RULES_KEY) is not None:
        out[RULES_KEY] = copy.deepcopy(shared[RULES_KEY])
    for key in LOCK_KEYS:
        if shared.get(key) is not None:
            out[key] = copy.deepcopy(shared[key])
    if rules_all is not None:
        out[RULES_ALL_KEY] = copy.deepcopy(rules_all)
    if rules_users is not None:
        out[RULES_USERS_KEY] = copy.deepcopy(rules_users)
    return out


def split_rules(
    sent: dict[str, Any], shared: dict[str, Any], is_admin: bool, key: str = RULES_KEY
) -> tuple[dict[str, Any], Any]:
    """What a save keeps: the settings without the rules (`key`), and the rules as they are to be stored.

    An admin's rules are taken as sent (null removes them); everybody else's are ignored and the stored ones stay.
    Left out, they stay too, also for an admin: a screen still running an older frontend that does not know the key
    must not wipe them with its next save.
    """
    data = {k: v for k, v in sent.items() if k != key}
    rules = sent.get(key) if is_admin and key in sent else shared.get(key)
    return data, copy.deepcopy(rules)


def split_locks(sent: dict[str, Any], shared: dict[str, Any], is_admin: bool) -> tuple[dict[str, Any], dict[str, Any]]:
    """The settings without the lock, and the lock as it is to be stored: an admin's as sent, else the stored one."""
    data = {k: v for k, v in sent.items() if k not in LOCK_KEYS}
    locks = {key: copy.deepcopy(sent.get(key) if is_admin and key in sent else shared.get(key)) for key in LOCK_KEYS}
    return data, locks


def _put_locks(data: dict[str, Any], locks: dict[str, Any]) -> dict[str, Any]:
    out = {k: v for k, v in data.items() if k not in LOCK_KEYS}
    out.update({k: v for k, v in locks.items() if v is not None})
    return out


def _rules_all(ps: PanelSettings) -> Any:
    return ps.rules.rules if ps.rules is not None else None


def rules_for(ps: PanelSettings, user: Any) -> tuple[Any, dict[str, Any] | None]:
    """What one person gets for all panels: (`adminRulesAll`, `adminRulesUsers`).

    An admin gets the default and the whole map (to edit them); anybody else their own rules if they have any, else
    the default, and no map.
    """
    if ps.rules is None:
        return None, None
    if user.is_admin:
        return ps.rules.rules, ps.rules.users
    own = ps.rules.users.get(user.id)
    return (own if own is not None else ps.rules.rules), None


def _with_rules_for(ps: PanelSettings, panel: str, store: Any, user: Any) -> dict[str, Any]:
    return with_rules(store.data, ps.shared[panel].data, *rules_for(ps, user))


def _rules_all_changed(hass: HomeAssistant, ps: PanelSettings) -> None:
    """The rules for all panels changed: every open screen of every panel gets its settings again."""
    for panel in PANELS:
        async_dispatcher_send(hass, SIGNAL_SETTINGS_UPDATED, panel, None, ps.shared[panel].revision if panel in ps.shared else 0)


def _put_rules(data: dict[str, Any], rules: Any) -> dict[str, Any]:
    # The rules for all panels never stay in a panel's file (an older version kept them there like any other key).
    out = {k: v for k, v in data.items() if k not in (RULES_ALL_KEY, RULES_USERS_KEY)}
    if rules is None:
        out.pop(RULES_KEY, None)
    else:
        out[RULES_KEY] = rules
    return out


PANEL_FIELD = vol.Optional("panel", default=PANEL_URL)


@websocket_api.websocket_command({vol.Required("type"): "hauspanel/settings/get", PANEL_FIELD: vol.In(PANELS)})
@websocket_api.async_response
async def ws_settings_get(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    ps = _settings(hass)
    if ps is None:
        connection.send_error(msg["id"], "not_loaded", "HausPanel is not set up")
        return
    store = await ps.async_for(hass, msg["panel"], connection.user.id)
    settings = _with_rules_for(ps, msg["panel"], store, connection.user)
    connection.send_result(msg["id"], {"settings": settings, "revision": store.revision, "personal": store.user_id is not None})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "hauspanel/settings/save",
        vol.Required("settings"): dict,
        PANEL_FIELD: vol.In(PANELS),
    }
)
@websocket_api.async_response
async def ws_settings_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    ps = _settings(hass)
    if ps is None:
        connection.send_error(msg["id"], "not_loaded", "HausPanel is not set up")
        return
    panel = msg["panel"]
    shared = ps.shared[panel]
    store = await ps.async_for(hass, panel, connection.user.id)
    data, rules = split_rules(msg["settings"], shared.data, connection.user.is_admin)
    # The rules for all panels: only an admin's save changes them, and they go to their own store.
    data, rules_all = split_rules(data, {RULES_ALL_KEY: _rules_all(ps)}, connection.user.is_admin, RULES_ALL_KEY)
    # The own rules of single people: the same, an admin's map replaces the stored one (null for a user removes theirs).
    users_now = ps.rules.users if ps.rules is not None else {}
    data, users = split_rules(data, {RULES_USERS_KEY: users_now}, connection.user.is_admin, RULES_USERS_KEY)
    users = tidy_users(users)
    if ps.rules is not None and (rules_all != ps.rules.rules or users != ps.rules.users):
        await ps.rules.async_save(rules_all, users)
        _rules_all_changed(hass, ps)
    data, locks = split_locks(data, shared.data, connection.user.is_admin)
    if store is shared:
        await store.async_save(_put_locks(_put_rules(data, rules), locks))
    else:
        # A personal copy never keeps the rules or the lock; an admin who changed them changes the shared ones.
        if rules != shared.data.get(RULES_KEY) or any(locks[k] != shared.data.get(k) for k in LOCK_KEYS):
            await shared.async_save(_put_locks(_put_rules(shared.data, rules), locks))
        await store.async_save(data)
    connection.send_result(msg["id"], {"revision": store.revision})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "hauspanel/settings/personal",
        vol.Required("enabled"): bool,
        PANEL_FIELD: vol.In(PANELS),
    }
)
@websocket_api.async_response
async def ws_settings_personal(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Switch the user's own settings for this panel on (starting from the shared ones) or off (back to shared)."""
    ps = _settings(hass)
    if ps is None:
        connection.send_error(msg["id"], "not_loaded", "HausPanel is not set up")
        return
    panel, user_id = msg["panel"], connection.user.id
    own = await ps.async_personal(hass, panel, user_id)
    if msg["enabled"] and own is None:
        own = SettingsStore(hass, panel, user_id)
        ps.personal[(panel, user_id)] = own
        await own.async_save({k: v for k, v in copy.deepcopy(ps.shared[panel].data).items() if k not in NOT_KEPT})
    elif not msg["enabled"] and own is not None:
        ps.personal[(panel, user_id)] = None
        await own.async_remove()
    store = await ps.async_for(hass, panel, user_id)
    connection.send_result(msg["id"], {"settings": _with_rules_for(ps, panel, store, connection.user), "personal": store.user_id is not None})


@websocket_api.websocket_command({vol.Required("type"): "hauspanel/settings/subscribe", PANEL_FIELD: vol.In(PANELS)})
@callback
def ws_settings_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Tell open dashboards when another screen saved new settings."""

    panel = msg["panel"]
    user_id = connection.user.id

    @callback
    def forward(changed: str, owner: str | None, revision: int) -> None:
        ps = _settings(hass)
        if changed != panel or ps is None:
            return
        own = ps.personal.get((panel, user_id))
        # Someone else's own copy: not for this screen. Shared settings while this user has their own: only
        # their rules count here, so the own copy goes out again with them.
        if owner is not None and owner != user_id:
            return
        store = own if own is not None else ps.shared[panel]
        connection.send_message(
            websocket_api.event_message(
                msg["id"],
                {"settings": _with_rules_for(ps, panel, store, connection.user), "revision": revision},
            )
        )

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_SETTINGS_UPDATED, forward
    )
    connection.send_result(msg["id"])
