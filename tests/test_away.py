"""Holiday mode and "forgotten on leaving" (away.py): run with Home Assistant's Python, like test_backend_rules.py."""

import asyncio
import os
import random
import sys
import unittest
from datetime import datetime, time, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "custom_components"))

from hauspanel import away  # noqa: E402


class States:
    def __init__(self, **states):
        self.s = {k.replace("__", "."): v for k, v in states.items()}

    def get(self, e):
        return SimpleNamespace(state=self.s[e], name=e) if e in self.s else None

    def is_state(self, e, v):
        return self.s.get(e) == v

    def async_all(self, domain):
        return [SimpleNamespace(state=v) for k, v in self.s.items() if k.startswith(domain + ".")]


def make(**states):
    hass = SimpleNamespace(states=States(**states), services=SimpleNamespace(async_call=AsyncMock(), has_service=lambda d, s: s != "gone"), created=[])
    with patch.object(away, "Store", lambda *a, **k: SimpleNamespace(async_save=AsyncMock(), async_load=AsyncMock())):
        a = away.Away(hass)
    a._send = lambda: None
    return hass, a


NOW = datetime(2026, 12, 25, 20, 0, tzinfo=timezone.utc)


class Window(unittest.TestCase):
    def test_window(self):
        d = lambda h, m=0: datetime(2026, 12, 25, h, m)
        self.assertTrue(away.in_window(d(20), time(17), time(23, 30)))
        self.assertFalse(away.in_window(d(23, 30), time(17), time(23, 30)))
        self.assertTrue(away.in_window(d(0, 10), time(17), time(0, 30)))
        self.assertFalse(away.in_window(d(12), time(17), time(0, 30)))


class Steps(unittest.TestCase):
    def test_never_dark_never_all(self):
        lamps = [f"light.{i}" for i in range(5)]
        for seed in range(50):
            rnd, lit = random.Random(seed), set()
            for _ in range(40):
                on, off = away.next_step(lamps, lit, set(lamps) - lit, rnd)
                self.assertTrue(set(off) <= lit and not set(on) & lit)
                lit = (lit | set(on)) - set(off)
                self.assertTrue(1 <= len(lit) <= 4)

    def test_nothing_usable(self):
        self.assertEqual(away.next_step(["light.a"], set(), set(), random.Random(1)), ([], []))


class Text(unittest.TestCase):
    def test_text(self):
        self.assertEqual(away.forgotten_text(["Fenster Bad"], ["Licht Küche", "Herd"]), "Offen: Fenster Bad. Noch an: Licht Küche, Herd.")
        self.assertEqual(away.forgotten_text([], []), "")


class Config(unittest.TestCase):
    def test_schema(self):
        c = {"vacation": {"on": True, "lamps": ["light.a"], "from": "sunset", "until": "23:30", "end": "2027-01-03", "only_empty": True}, "forgot": {"on": True, "entities": ["binary_sensor.w"], "minutes": 5, "notify": ["mobile_app_iphone_marco"]}}
        self.assertEqual(away.CONFIG(c)["vacation"]["until"], "23:30")
        c["vacation"]["lamps"] = ["lock.door"]
        with self.assertRaises(Exception):
            away.CONFIG(c)


class Run(unittest.TestCase):
    def go(self, coro):
        return asyncio.run(coro)

    def on(self, a, **kw):
        a.config["vacation"].update({"on": True, "lamps": ["light.a", "light.b"], "from": "17:00", "until": "23:30", **kw})

    def test_lights_and_ends(self):
        hass, a = make(person__m="not_home", light__a="off", light__b="on")
        self.on(a)
        self.go(a._simulate(NOW))
        # b was on already, by somebody else: only a is ours.
        self.assertEqual(a.lit, {"light.a"})
        hass.states.s["light.a"] = "on"
        self.go(a._simulate(NOW + timedelta(minutes=1)))
        self.assertEqual(hass.services.async_call.await_count, 1)
        self.go(a._simulate(NOW.replace(hour=23, minute=45)))
        self.assertEqual(hass.services.async_call.await_args.args, ("homeassistant", "turn_off", {"entity_id": ["light.a"]}))
        self.assertEqual(a.lit, set())

    def test_waits_while_somebody_is_home_or_unknown(self):
        for state in ("home", "unknown"):
            hass, a = make(person__m="not_home", person__s=state, light__a="off")
            self.on(a)
            self.go(a._simulate(NOW))
            hass.services.async_call.assert_not_awaited()

    def test_coming_home_keeps_the_lamps(self):
        hass, a = make(person__m="home", light__a="on")
        self.on(a)
        a.lit = {"light.a"}
        self.go(a._arrived())
        self.go(a._simulate(NOW))
        hass.services.async_call.assert_not_awaited()

    def test_last_day(self):
        hass, a = make(person__m="not_home", light__a="off")
        self.on(a, end="2026-12-24")
        self.go(a._simulate(NOW))
        self.assertFalse(a.config["vacation"]["on"])
        hass.services.async_call.assert_not_awaited()

    def test_forgotten(self):
        hass, a = make(binary_sensor__w="on", light__k="on", light__sim="on", switch__off="off")
        a.lit = {"light.sim"}
        a.config["forgot"].update({"on": True, "entities": ["binary_sensor.w", "light.k", "light.sim", "switch.off", "light.gone"], "notify": ["mobile_app_x", "gone"]})
        self.assertEqual(self.go(a.async_check()), "Offen: binary_sensor.w. Noch an: light.k.")
        self.assertEqual(hass.services.async_call.await_count, 1)
        a.config["forgot"]["entities"] = ["switch.off"]
        self.assertEqual(self.go(a.async_check()), "")
        self.assertEqual(hass.services.async_call.await_count, 1)

    def test_only_a_real_departure_starts_the_wait(self):
        hass, a = make(person__m="not_home", person__s="not_home")
        a.config["forgot"]["on"] = True
        ev = lambda o, n: SimpleNamespace(data={"old_state": SimpleNamespace(state=o) if o else None, "new_state": SimpleNamespace(state=n)})
        with patch.object(away, "async_call_later", return_value=lambda: None) as later:
            a._person_changed(ev("unavailable", "not_home"))
            a._person_changed(ev(None, "not_home"))
            later.assert_not_called()
            a._person_changed(ev("home", "not_home"))
            later.assert_called_once()
            self.assertEqual(later.call_args.args[1], 300)
            hass.states.s["person.s"] = "home"
            a._cancel_leave()
            a._person_changed(ev("home", "not_home"))
            later.assert_called_once()


if __name__ == "__main__":
    unittest.main()
