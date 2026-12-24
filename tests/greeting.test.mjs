import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";
const { hello, list, sentences, eventText, namesHome } = await import(LIB + "greeting.js");

test("greets by the hour, with everybody at home", () => {
  assert.equal(hello(8, ["Marco"]), "Guten Morgen, Marco.");
  assert.equal(hello(20, ["Marco", "Susi"]), "Guten Abend, Marco und Susi.");
  assert.equal(hello(2, []), "Guten Abend.");
  assert.equal(list(["A", "B", "C"]), "A, B und C");
});
test("names: own ones first, else the first name; who is away is not greeted", () => {
  const hass = { states: { "person.a": { state: "home", attributes: { friendly_name: "MarcosHOA" } }, "person.b": { state: "home", attributes: { friendly_name: "Susi Muster" } }, "person.c": { state: "not_home", attributes: {} } } };
  assert.deepEqual(namesHome(hass, ["person.a", "person.b", "person.c"], { "person.a": "Marco" }), ["Marco", "Susi"]);
});
test("appointments with and without a name", () => {
  assert.equal(eventText({ owner: "Manuel", time: "08:00", summary: "Zahnarzt" }, "morgen"), "Manuel hat morgen um 08:00 Uhr Zahnarzt.");
  assert.equal(eventText({ summary: "Wandertag" }, "morgen"), "Morgen: Wandertag.");
});
test("the day in sentences", () => {
  const s = sentences({ evening: true, watched: true, windows: ["Wohnzimmer", "Büro"], lights: 1, calendars: 1, tomorrow: [{ owner: "Manuel", summary: "Schule", time: "08:00" }], waste: ["Bio", "Papier"], wasteDay: "Morgen", robot: "cleaning", weather: { temp: 5.7, condition: "rainy" } });
  assert.deepEqual(s, ["Zwei Fenster sind offen: Wohnzimmer und Büro.", "Ein Licht ist an.", "Manuel hat morgen um 08:00 Uhr Schule.", "Morgen wird Müll abgeholt: Bio und Papier.", "Der Saugroboter putzt gerade.", "Draußen sind es 6 Grad und es regnet."]);
});
test("one window, nothing planned, parts switched off, many appointments", () => {
  assert.deepEqual(sentences({ windows: ["Bad"], calendars: 1, evening: true }), ["Ein Fenster ist offen: Bad.", "Morgen steht nichts im Kalender."]);
  assert.deepEqual(sentences({ watched: true, lights: 3 }, ["lights"]), ["Alle Fenster und Türen sind zu."]);
  const ev = [1, 2, 3, 4, 5].map((n) => ({ summary: `T${n}` }));
  assert.equal(sentences({ calendars: 1, today: ev }).at(-1), "Dazu kommen zwei weitere Termine.");
  assert.equal(sentences({ weather: null }).length, 0);
});
