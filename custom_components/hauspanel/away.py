"""Holiday mode and "forgotten on leaving" (DiniPanel).

Holiday mode switches chosen lamps on and off at random in the evening, so the home looks lived in. "Forgotten on
leaving" sends a push when everybody has left and a window is open or something is still on.

Both run in Home Assistant, not in the browser, so they work with the tablet off. They survive a restart.
"""

from __future__ import annotations

import copy
import logging
import random
from collections.abc import Callable
from datetime import date, datetime, time, timedelta
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components import websocket_api
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import Unauthorized
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.helpers.sun import get_astral_event_date
from homeassistant.util import dt as dt_util

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

STORAGE_KEY = f"{DOMAIN}.away"
SIGNAL = f"{DOMAIN}_away_changed"
DATA = f"{DOMAIN}_away"
LAMP_DOMAINS = ("light", "switch", "input_boolean")
GONE = ("unavailable", "unknown")
# Minutes between two changes, picked at random.
STEP = (8, 35)

DEFAULTS: dict[str, Any] = {
    "vacation": {"on": False, "lamps": [], "from": "sunset", "until": "23:30", "end": None, "only_empty": True},
    "forgot": {"on": False, "entities": [], "minutes": 5, "notify": []},
}


def _time_or_sunset(value: Any) -> str:
    if value == "sunset":
        return value
    return _hhmm(value)


def _hhmm(value: Any) -> str:
    return cv.time(value).strftime("%H:%M")


def _lamp(value: Any) -> str:
    entity_id = cv.entity_id(value)
    if entity_id.split(".")[0] not in LAMP_DOMAINS:
        raise vol.Invalid(f"{entity_id} is no lamp or plug")
    return entity_id


def _day(value: Any) -> str | None:
    return None if value in (None, "") else cv.date(value).isoformat()


CONFIG = vol.Schema(
    {
        vol.Required("vacation"): {
            vol.Required("on"): bool,
            vol.Required("lamps"): [_lamp],
            vol.Required("from"): _time_or_sunset,
            vol.Required("until"): _hhmm,
            vol.Required("end"): _day,
            vol.Required("only_empty"): bool,
        },
        vol.Required("forgot"): {
            vol.Required("on"): bool,
            vol.Required("entities"): [cv.entity_id],
            vol.Required("minutes"): vol.All(int, vol.Range(min=1, max=120)),
            vol.Required("notify"): [cv.slug],
        },
    }
)


def in_window(now: datetime, start: time, until: time) -> bool:
    """Is it between `start` and `until`? An end after midnight belongs to the evening before."""
    t = now.time()
    return start <= t < until if start <= until else t >= start or t < until


def next_step(lamps: list[str], lit: set[str], usable: set[str], rnd: random.Random) -> tuple[list[str], list[str]]:
    """What to switch now: (on, off). Never everything at once, and at least one lamp stays on."""
    dark = [x for x in lamps if x not in lit and x in usable]
    on: list[str] = []
    off: list[str] = []
    if not lit:
        return ([rnd.choice(dark)] if dark else []), off
    most = max(1, (len(lamps) + 1) // 2)
    if dark and (len(lit) < most and rnd.random() < 0.6 or len(lit) == 1):
        on.append(rnd.choice(dark))
    if len(lit) >= most or (len(lit) + len(on) > 1 and rnd.random() < 0.5):
        off.append(rnd.choice(sorted(lit)))
    # One lamp only: it goes off for a while now and then.
    if not dark and len(lamps) == 1 and rnd.random() < 0.35:
        return [], list(lit)
    if len(lit) + len(on) - len(off) < 1:
        off = []
    return on, off


def forgotten_text(open_names: list[str], on_names: list[str]) -> str:
    """The push: what is open, then what is on."""
    parts = []
    if open_names:
        parts.append(f"Offen: {', '.join(open_names)}")
    if on_names:
        parts.append(f"Noch an: {', '.join(on_names)}")
    return ". ".join(parts) + "." if parts else ""


class Away:
    """Both jobs, their settings and what they are doing right now."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, 1, STORAGE_KEY)
        self.config: dict[str, Any] = copy.deepcopy(DEFAULTS)
        # Lamps this mode switched on, and nobody else.
        self.lit: set[str] = set()
        self._next: datetime | None = None
        self._rnd = random.Random()
        self._unsubs: list[Callable[[], None]] = []
        self._unsub_persons: Callable[[], None] | None = None
        self._persons: tuple[str, ...] = ()
        self._leave: Callable[[], None] | None = None

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        for part, values in self.config.items():
            values.update({k: v for k, v in (data.get("config", {}).get(part) or {}).items() if k in values})
        self.lit = set(data.get("lit") or [])
        self._watch_persons()
        self._unsubs.append(async_track_time_interval(self.hass, self._minute, timedelta(minutes=1)))

    def unload(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        if self._unsub_persons:
            self._unsub_persons()
            self._unsub_persons = None
        self._cancel_leave()

    def as_dict(self) -> dict[str, Any]:
        return {
            "config": self.config,
            "lit": sorted(self.lit),
            "running": self._running(dt_util.now()),
            "nobody": self.nobody_home(),
        }

    async def async_set(self, config: dict[str, Any]) -> None:
        self.config = config
        self._next = None
        await self._save()
        await self._simulate(dt_util.now())
        self._send()

    # ---- who is here ----
    def nobody_home(self) -> bool:
        """Everybody is known to be away. Without persons, or with one of unknown place, this is not certain."""
        states = [s.state for s in self.hass.states.async_all("person")]
        return bool(states) and all(s != "home" and s not in GONE for s in states)

    def _watch_persons(self) -> None:
        persons = tuple(sorted(self.hass.states.async_entity_ids("person")))
        if persons == self._persons:
            return
        self._persons = persons
        if self._unsub_persons:
            self._unsub_persons()
            self._unsub_persons = None
        if persons:
            self._unsub_persons = async_track_state_change_event(self.hass, list(persons), self._person_changed)

    @callback
    def _person_changed(self, event: Event) -> None:
        old, new = event.data.get("old_state"), event.data.get("new_state")
        if new is None or (old is not None and old.state == new.state):
            return
        if new.state == "home":
            self._cancel_leave()
            self.hass.async_create_task(self._arrived())
            return
        # Only a real departure counts, not a phone that shows up again after a restart.
        if old is None or old.state != "home" or not self.nobody_home() or not self.config["forgot"]["on"]:
            return
        self._cancel_leave()

        @callback
        def due(_now: datetime) -> None:
            self._leave = None
            if self.nobody_home() and self.config["forgot"]["on"]:
                self.hass.async_create_task(self.async_check())

        self._leave = async_call_later(self.hass, self.config["forgot"]["minutes"] * 60, due)

    def _cancel_leave(self) -> None:
        if self._leave:
            self._leave()
            self._leave = None

    async def _arrived(self) -> None:
        """Somebody is home: the lamps stay as they are and are theirs again."""
        if self.config["vacation"]["only_empty"] and self.lit:
            self.lit.clear()
            self._next = None
            await self._save()
        self._send()

    # ---- forgotten on leaving ----
    def forgotten(self) -> tuple[list[str], list[str]]:
        """Names of what is open and what is on, from the chosen devices."""
        opened, on = [], []
        for entity_id in self.config["forgot"]["entities"]:
            st = self.hass.states.get(entity_id)
            # Lamps the holiday mode lights itself are not forgotten.
            if st is None or entity_id in self.lit:
                continue
            domain = entity_id.split(".")[0]
            if domain in ("binary_sensor", "cover", "lock"):
                if st.state in ("on", "open", "opening", "unlocked"):
                    opened.append(st.name)
            elif domain == "media_player":
                if st.state in ("on", "playing", "paused"):
                    on.append(st.name)
            elif st.state == "on":
                on.append(st.name)
        return opened, on

    async def async_check(self, test: bool = False) -> str:
        """Send the push if something was forgotten; as a test in any case. Returns the text."""
        text = forgotten_text(*self.forgotten())
        if not text and not test:
            return ""
        message = text or "Nichts vergessen: alles zu und aus."
        for service in self.config["forgot"]["notify"]:
            if not self.hass.services.has_service("notify", service):
                _LOGGER.warning("DiniPanel: notify.%s does not exist", service)
                continue
            await self.hass.services.async_call(
                "notify", service, {"title": "Beim Gehen vergessen" if text else "DiniPanel Test", "message": message}, blocking=False
            )
        return message

    # ---- holiday mode ----
    def _start(self, now: datetime) -> time:
        start = self.config["vacation"]["from"]
        if start != "sunset":
            return time.fromisoformat(start)
        sunset = get_astral_event_date(self.hass, "sunset", now.date())
        return dt_util.as_local(sunset).time() if sunset else time(18, 0)

    def _until(self, now: datetime) -> time:
        """The end, up to 20 minutes earlier, another one each day."""
        until = datetime.combine(now.date(), time.fromisoformat(self.config["vacation"]["until"]))
        return (until - timedelta(minutes=random.Random(now.date().toordinal()).randint(0, 20))).time()

    def _running(self, now: datetime) -> bool:
        v = self.config["vacation"]
        return bool(v["on"] and v["lamps"] and in_window(now, self._start(now), self._until(now)) and (not v["only_empty"] or self.nobody_home()))

    @callback
    def _minute(self, now: datetime) -> None:
        self._watch_persons()
        self.hass.async_create_task(self._simulate(dt_util.as_local(now)))

    async def _simulate(self, now: datetime) -> None:
        v = self.config["vacation"]
        if v["on"] and v["end"] and now.date() > date.fromisoformat(v["end"]):
            v["on"] = False
            await self._save()
            self._send()
        if not self._running(now):
            await self._end()
            return
        # Switched off by hand or gone: no longer ours.
        self.lit = {x for x in self.lit if self.hass.states.is_state(x, "on")}
        if self._next and now < self._next:
            return
        self._next = now + timedelta(minutes=self._rnd.randint(*STEP))
        usable = {x for x in v["lamps"] if self.hass.states.is_state(x, "off")}
        on, off = next_step(v["lamps"], self.lit, usable, self._rnd)
        await self._switch(on, True)
        await self._switch(off, False)
        self.lit = (self.lit | set(on)) - set(off)
        if on or off:
            await self._save()
            self._send()

    async def _end(self) -> None:
        """Time is up or the mode is off: only the lamps switched on here go off."""
        self._next = None
        if not self.lit:
            return
        lit, self.lit = self.lit, set()
        await self._switch([x for x in lit if self.hass.states.is_state(x, "on")], False)
        await self._save()
        self._send()

    async def _switch(self, ids: list[str], on: bool) -> None:
        if ids:
            await self.hass.services.async_call("homeassistant", "turn_on" if on else "turn_off", {"entity_id": ids}, blocking=False)

    async def _save(self) -> None:
        await self._store.async_save({"config": self.config, "lit": sorted(self.lit)})

    @callback
    def _send(self) -> None:
        async_dispatcher_send(self.hass, SIGNAL)


def _away(hass: HomeAssistant) -> Away | None:
    return hass.data.get(DATA)


@websocket_api.websocket_command({vol.Required("type"): "hauspanel/away/set", vol.Required("config"): CONFIG})
@websocket_api.async_response
async def ws_away_set(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    away = _away(hass)
    if away is None:
        connection.send_error(msg["id"], "not_loaded", "DiniPanel is not set up")
        return
    for entity_id in msg["config"]["vacation"]["lamps"]:
        if not connection.user.permissions.check_entity(entity_id, POLICY_CONTROL):
            raise Unauthorized(entity_id=entity_id, permission=POLICY_CONTROL)
    await away.async_set(msg["config"])
    connection.send_result(msg["id"], away.as_dict())


@websocket_api.websocket_command({vol.Required("type"): "hauspanel/away/test"})
@websocket_api.async_response
async def ws_away_test(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    away = _away(hass)
    if away is None:
        connection.send_error(msg["id"], "not_loaded", "DiniPanel is not set up")
        return
    connection.send_result(msg["id"], {"message": await away.async_check(test=True)})


@websocket_api.websocket_command({vol.Required("type"): "hauspanel/away/subscribe"})
@callback
def ws_away_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """The settings and what is going on, now and after every change."""

    @callback
    def send() -> None:
        away = _away(hass)
        if away:
            connection.send_message(websocket_api.event_message(msg["id"], away.as_dict()))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, SIGNAL, send)
    connection.send_result(msg["id"])
    send()


def register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_away_set)
    websocket_api.async_register_command(hass, ws_away_test)
    websocket_api.async_register_command(hass, ws_away_subscribe)


async def async_start(hass: HomeAssistant) -> None:
    away = Away(hass)
    await away.async_load()
    hass.data[DATA] = away


def stop(hass: HomeAssistant) -> None:
    away = hass.data.pop(DATA, None)
    if away:
        away.unload()
