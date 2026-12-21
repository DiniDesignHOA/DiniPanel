// Rooms: which device lands in which room, floors, hiding and the room temperature.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIB, fakeHass } from "./fake.mjs";

const { buildModel, hideMatcher } = await import(LIB + "model.js");

const house = () => fakeHass({
  floors: { ground: { floor_id: "ground", name: "Ground floor", level: 0 }, upper: { floor_id: "upper", name: "Upper floor", level: 1 } },
  areas: {
    kitchen: { area_id: "kitchen", name: "Kitchen", floor_id: "ground" },
    bedroom: { area_id: "bedroom", name: "Bedroom", floor_id: "upper" },
    attic: { area_id: "attic", name: "Attic", floor_id: "upper" },
  },
  devices: {
    d_lamp: { id: "d_lamp", area_id: "kitchen", name: "Ceiling lamp" },
    d_shade: { id: "d_shade", area_id: "bedroom", name: "Shade" },
  },
  entities: {
    "light.ceiling": { entity_id: "light.ceiling", device_id: "d_lamp", platform: "hue" },
    "light.bed_lamp": { entity_id: "light.bed_lamp", area_id: "bedroom", device_id: "d_lamp", platform: "hue" },
    "cover.bedroom_shade": { entity_id: "cover.bedroom_shade", device_id: "d_shade", platform: "shelly" },
    "light.loose": { entity_id: "light.loose", platform: "hue" },
    "switch.diagnostic": { entity_id: "switch.diagnostic", device_id: "d_lamp", platform: "hue", entity_category: "config" },
    "switch.secret": { entity_id: "switch.secret", device_id: "d_lamp", platform: "hue", hidden: true },
    "sensor.kitchen_temp": { entity_id: "sensor.kitchen_temp", area_id: "kitchen", platform: "zha" },
    "scene.kitchen_evening": { entity_id: "scene.kitchen_evening", area_id: "kitchen", platform: "homeassistant" },
  },
  states: {
    "light.ceiling": "on",
    "light.bed_lamp": "off",
    "cover.bedroom_shade": { state: "open", attributes: { current_position: 40 } },
    "light.loose": "off",
    "switch.diagnostic": "off",
    "switch.secret": "off",
    "sensor.kitchen_temp": { state: "21.5", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "scene.kitchen_evening": "unknown",
  },
});

test("a device's area puts it in that room", () => {
  const m = buildModel(house(), {});
  assert.deepEqual(m.areaById.get("kitchen").tiles, ["light.ceiling"]);
  assert.equal(m.areaOf["light.ceiling"], "kitchen");
});

test("an entity's own area wins over its device's area", () => {
  const m = buildModel(house(), {});
  assert.equal(m.areaOf["light.bed_lamp"], "bedroom");
  assert.ok(m.areaById.get("bedroom").tiles.includes("light.bed_lamp"));
});

test("devices without an area land in Other", () => {
  const m = buildModel(house(), {});
  assert.equal(m.areaOf["light.loose"], "_other");
  assert.ok(m.unassigned.tiles.includes("light.loose"));
});

test("hidden and configuration entities stay out", () => {
  const m = buildModel(house(), {});
  assert.equal(m.areaOf["switch.diagnostic"], undefined, "entity_category config");
  assert.equal(m.areaOf["switch.secret"], undefined, "hidden in Home Assistant");
});

test("rooms are sorted by floor, then by name", () => {
  const m = buildModel(house(), {});
  assert.deepEqual(m.areas.map((a) => a.id), ["kitchen", "attic", "bedroom"]);
  assert.equal(m.areaById.get("bedroom").floor.name, "Upper floor");
});

test("scenes and the room temperature belong to their room", () => {
  const m = buildModel(house(), {});
  const k = m.areaById.get("kitchen");
  assert.deepEqual(k.scenes, ["scene.kitchen_evening"]);
  assert.equal(k.temperature, "sensor.kitchen_temp");
  assert.ok(!k.tiles.includes("sensor.kitchen_temp"), "a sensor is no tile");
});

test("Settings → Hiding: one by one, by type, by integration, by text", () => {
  const hass = house();
  const byEntity = buildModel(hass, { entities: ["light.ceiling"] });
  assert.equal(byEntity.areaOf["light.ceiling"], undefined);
  const byDomain = buildModel(hass, { domains: ["light"] });
  assert.equal(byDomain.lights.length, 0);
  assert.ok(byDomain.areaById.get("bedroom").tiles.includes("cover.bedroom_shade"));
  const byPlatform = buildModel(hass, { platforms: ["shelly"] });
  assert.equal(byPlatform.areaOf["cover.bedroom_shade"], undefined);
  const byText = buildModel(hass, { patterns: ["bed"] });
  assert.equal(byText.areaOf["light.bed_lamp"], undefined);
  assert.equal(byText.areaOf["light.ceiling"], "kitchen");
});

test("text rules: plain text is contained, * is a wildcard over the whole id or name", () => {
  const hass = fakeHass({ states: { "sensor.phone_battery": "80", "sensor.battery_room": "20", "light.desk": "on" } });
  const plain = hideMatcher(hass, { patterns: ["battery"] });
  assert.equal(plain("sensor.phone_battery"), "pattern");
  assert.equal(plain("sensor.battery_room"), "pattern");
  const wild = hideMatcher(hass, { patterns: ["*_battery"] });
  assert.equal(wild("sensor.phone_battery"), "pattern");
  assert.equal(wild("sensor.battery_room"), "", "*_battery needs battery at the end");
  assert.equal(wild("light.desk"), "");
  assert.equal(hideMatcher(hass, { patterns: ["  "] })("light.desk"), "", "an empty rule hides nothing");
});

test("Browser Mod (the browsers themselves) stays out of rooms and security", () => {
  const hass = fakeHass({
    areas: { office: { area_id: "office", name: "Office" } },
    entities: {
      "light.browser_mod_abc_screen": { area_id: "office", platform: "browser_mod" },
      "camera.browser_mod_abc": { area_id: "office", platform: "browser_mod" },
      "light.desk": { area_id: "office", platform: "hue" },
    },
    states: { "light.browser_mod_abc_screen": "unavailable", "camera.browser_mod_abc": "unavailable", "light.desk": "on" },
  });
  const m = buildModel(hass, {});
  assert.deepEqual(m.areaById.get("office").tiles, ["light.desk"]);
  assert.ok(!m.security.includes("camera.browser_mod_abc"));
});

test("a warning service (NINA) is no detector of the house, a real safety sensor is", () => {
  const hass = fakeHass({
    areas: { office: { area_id: "office", name: "Office" } },
    entities: {
      "binary_sensor.nina_warning_1": { entity_id: "binary_sensor.nina_warning_1", area_id: "office", platform: "nina" },
      "binary_sensor.cellar_safety": { entity_id: "binary_sensor.cellar_safety", area_id: "office", platform: "zha" },
    },
    states: {
      "binary_sensor.nina_warning_1": { state: "on", attributes: { device_class: "safety" } },
      "binary_sensor.cellar_safety": { state: "on", attributes: { device_class: "safety" } },
    },
  });
  const m = buildModel(hass, {});
  assert.ok(!m.security.includes("binary_sensor.nina_warning_1"), "a NINA warning raises no detector alarm");
  assert.ok(m.security.includes("binary_sensor.cellar_safety"), "a real safety sensor still counts");
  // It stays a sensor of its room, so it can be added by hand and works as a notice.
  assert.ok(m.areaById.get("office").sensors.includes("binary_sensor.nina_warning_1"));
  assert.equal(m.areaOf["binary_sensor.nina_warning_1"], "office");
});

test("presence: occupancy sensors count, a motion sensor in the same room is left out", async () => {
  const { roomPresence } = await import(LIB + "model.js");
  const area = (ids) => ({ all: ids });
  const hass = fakeHass({ states: {
    "binary_sensor.office_presence": { state: "on", last_changed: "2026-11-09T16:00:00Z", attributes: { device_class: "occupancy" } },
    "binary_sensor.office_motion": { state: "off", last_changed: "2026-11-09T16:10:00Z", attributes: { device_class: "motion" } },
    "binary_sensor.hall_motion": { state: "off", last_changed: "2026-11-09T15:00:00Z", attributes: { device_class: "motion" } },
    "binary_sensor.attic_presence": { state: "unavailable", attributes: { device_class: "presence" } },
    "binary_sensor.attic_motion": { state: "on", attributes: { device_class: "motion" } },
  } });
  const office = roomPresence(hass, area(["binary_sensor.office_presence", "binary_sensor.office_motion"]));
  assert.equal(office.on, true, "presence says someone is there, the dropped-off motion sensor doesn't count");
  assert.deepEqual(office.ids, ["binary_sensor.office_presence"]);
  assert.equal(roomPresence(hass, area(["binary_sensor.hall_motion"])).on, false, "motion only where there is no presence sensor");
  assert.equal(roomPresence(hass, area(["binary_sensor.attic_presence", "binary_sensor.attic_motion"])), null, "an unavailable presence sensor still rules out motion");
  assert.equal(roomPresence(hass, area([])), null, "no sensor, nothing to say");
});

test("A209: a room can say which sensors its badge listens to", async () => {
  const { roomPresence, presenceSources } = await import(LIB + "model.js");
  const hass = fakeHass({
    devices: { gate: { id: "gate" }, street: { id: "street" } },
    entities: {
      "camera.gate": { device_id: "gate" },
      "camera.street": { device_id: "street" },
      "binary_sensor.gate_person_occupancy": { device_id: "gate" },
      "binary_sensor.street_car_occupancy": { device_id: "street" },
      "sensor.gate_temperature": { device_id: "gate" },
    },
    states: {
      "binary_sensor.gate_person_occupancy": { state: "off", last_changed: "2026-12-08T15:00:00Z", attributes: { device_class: "occupancy" } },
      "binary_sensor.street_car_occupancy": { state: "on", last_changed: "2026-12-08T15:30:00Z", attributes: { device_class: "occupancy" } },
      "sensor.gate_temperature": { state: "4", attributes: {} },
    },
  });
  const all = ["binary_sensor.gate_person_occupancy", "binary_sensor.street_car_occupancy", "sensor.gate_temperature"];
  // Offered are the binary sensors that could mean presence, not everything in the room.
  assert.deepEqual(presenceSources(hass, { all }), ["binary_sensor.gate_person_occupancy", "binary_sensor.street_car_occupancy"]);
  // With everything counting, the car on the street switches the gate's room on.
  const area = { id: "drive", all };
  assert.equal(roomPresence(hass, area, undefined, undefined, undefined).on, true);
  // Told to leave the street camera out, the room stays quiet - and still has a sensor to listen to.
  const quiet = roomPresence(hass, area, undefined, undefined, new Set(["binary_sensor.street_car_occupancy"]));
  assert.equal(quiet.on, false);
  assert.deepEqual(quiet.ids, ["binary_sensor.gate_person_occupancy"]);
  // Leaving out every sensor means the room says nothing at all, rather than falling back to them.
  assert.equal(roomPresence(hass, area, undefined, undefined, new Set(all)), null);
});

test("A209: the room's own window carries both lists", () => {
  const pop = readFileSync(new URL("../custom_components/hauspanel/frontend/lib/roompop.js", import.meta.url), "utf8");
  // They sit in the window itself, not inside the power section - there they were out of reach.
  const head = pop.slice(pop.indexOf("function openRoomEdit"), pop.indexOf("const pick = () => roomPowerDialog"));
  assert.match(head, /const camIds = /);
  assert.match(head, /const presIds = presenceSources\(ctx\.hass, area\);/);
  assert.match(pop, /eyeList\(camBox, `room:\$\{areaId\}:cams`/);
  assert.match(pop, /eyeList\(presBox, `room:\$\{areaId\}:pres`/);
  // The list is one row per device (A210): a camera's six detections are one choice, not six.
  assert.match(pop, /const presRows = byDevice\(presIds, "mdi:account-eye-outline"\);/);
  assert.match(pop, /const key = ctx\.hass\.entities\?\.\[id\]\?\.device_id \|\| id;/);
  // The device's own name, because a room's window cuts the room's name off every entity name.
  assert.match(pop, /const name = dev\?\.name_by_user \|\| dev\?\.name \|\| entityName\(ctx\.hass, list\[0\]\);/);
  // Switching a camera off takes all of its sensors out at once.
  assert.match(pop, /for \(const id of r\.ids\) \{\n\s+if \(shown\) ctx\.settings\.hide\(container, id\);/);
  // And it is only worth showing where there is something to choose between.
  assert.match(pop, /presRows\.length > 1 \? \[h\("div", \{ class: "hp-label hp-ov-label" \}, t\("rp_motion"\)\)/);
});

test("A207: the badge says what the camera saw, and a person outranks a car", async () => {
  const { detectKind, roomPresence } = await import(LIB + "model.js");
  assert.equal(detectKind("binary_sensor.driveway_person_occupancy"), "person");
  assert.equal(detectKind("binary_sensor.driveway_car_occupancy"), "car");
  assert.equal(detectKind("binary_sensor.gate_dog_occupancy"), "animal");
  assert.equal(detectKind("binary_sensor.garden_cat_occupancy"), "animal");
  // "All" only says that something moved, so it names nothing.
  assert.equal(detectKind("binary_sensor.gate_all_occupancy"), null);
  assert.equal(detectKind("binary_sensor.hallway_presence"), null);

  const hass = fakeHass({
    devices: { cam1: { id: "cam1", name: "Driveway", area_id: "drive" }, pir1: { id: "pir1", name: "Hall sensor", area_id: "hall" } },
    entities: {
      "camera.driveway": { device_id: "cam1" },
      "binary_sensor.driveway_car_occupancy": { device_id: "cam1" },
      "binary_sensor.driveway_person_occupancy": { device_id: "cam1" },
      "binary_sensor.driveway_dog_occupancy": { device_id: "cam1" },
      "binary_sensor.driveway_all_occupancy": { device_id: "cam1" },
      "binary_sensor.hall_presence": { device_id: "pir1" },
    },
    states: {
      "binary_sensor.driveway_car_occupancy": { state: "on", last_changed: "2026-12-08T14:00:00Z", attributes: { device_class: "occupancy" } },
      "binary_sensor.driveway_person_occupancy": { state: "off", last_changed: "2026-12-08T13:00:00Z", attributes: { device_class: "occupancy" } },
      "binary_sensor.driveway_dog_occupancy": { state: "on", last_changed: "2026-12-08T14:00:00Z", attributes: { device_class: "occupancy" } },
      "binary_sensor.driveway_all_occupancy": { state: "on", last_changed: "2026-12-08T14:00:00Z", attributes: { device_class: "occupancy" } },
      "binary_sensor.hall_presence": { state: "on", last_changed: "2026-12-08T14:00:00Z", attributes: { device_class: "occupancy" } },
    },
  });
  const drive = ["binary_sensor.driveway_car_occupancy", "binary_sensor.driveway_person_occupancy",
    "binary_sensor.driveway_dog_occupancy", "binary_sensor.driveway_all_occupancy"];
  // A car and a dog in the picture, nobody at the door: the badge is a car, not a person.
  assert.equal(roomPresence(hass, { id: "drive", all: drive }).kind, "car");
  // Once someone is there too, the person wins - that is what the room wants to say.
  hass.states["binary_sensor.driveway_person_occupancy"].state = "on";
  assert.equal(roomPresence(hass, { id: "drive", all: drive }).kind, "person");
  // A presence sensor that is not a camera's means a person, as it always did.
  assert.equal(roomPresence(hass, { id: "hall", all: ["binary_sensor.hall_presence"] }).kind, "person");
  // Nothing on, nothing to say.
  hass.states["binary_sensor.hall_presence"].state = "off";
  assert.equal(roomPresence(hass, { id: "hall", all: ["binary_sensor.hall_presence"] }).kind, null);
});

test("A206: what a camera sees is not presence in the room that collects everything without an area", async () => {
  const { roomPresence } = await import(LIB + "model.js");
  const hass = fakeHass({
    devices: { cam1: { id: "cam1", name: "Driveway" }, pir1: { id: "pir1", name: "Hallway sensor" } },
    entities: {
      "camera.driveway": { device_id: "cam1" },
      "binary_sensor.driveway_car_occupancy": { device_id: "cam1" },
      "binary_sensor.driveway_person_occupancy": { device_id: "cam1" },
      "binary_sensor.hallway_presence": { device_id: "pir1" },
    },
    states: {
      "binary_sensor.driveway_car_occupancy": { state: "on", last_changed: "2026-12-08T13:00:00Z", attributes: { device_class: "occupancy" } },
      "binary_sensor.driveway_person_occupancy": { state: "on", last_changed: "2026-12-08T13:00:00Z", attributes: { device_class: "occupancy" } },
      "binary_sensor.hallway_presence": { state: "off", last_changed: "2026-12-08T12:00:00Z", attributes: { device_class: "occupancy" } },
    },
  });
  const cams = ["binary_sensor.driveway_car_occupancy", "binary_sensor.driveway_person_occupancy"];
  // The collecting room is no place: a camera that belongs nowhere says nothing about being in a room.
  assert.equal(roomPresence(hass, { id: "_other", all: cams }), null, "camera detections alone leave the collecting room silent");
  const mixed = roomPresence(hass, { id: "_other", all: [...cams, "binary_sensor.hallway_presence"] });
  assert.deepEqual(mixed.ids, ["binary_sensor.hallway_presence"], "a real sensor there still counts, the camera does not");
  assert.equal(mixed.on, false, "and it decides alone: the car outside does not switch the room on");
  // A camera that has a room is looking at that room, so there it counts as before.
  const room = roomPresence(hass, { id: "driveway", all: cams });
  assert.equal(room.on, true, "in a room of its own the camera keeps its say");
  assert.equal(room.ids.length, 2);
});

test("Music Assistant: a player without a room joins its twin's room and stands for it there", () => {
  const hass = fakeHass({
    areas: { office: { area_id: "office", name: "Office" } },
    devices: { ma1: { id: "ma1", name: "Desk Speaker" }, at1: { id: "at1", name: "Desk Speaker", area_id: "office" }, ma2: { id: "ma2", name: "Office TV" }, at2: { id: "at2", name: "Office TV", area_id: "office" } },
    entities: {
      "media_player.desk_speaker": { device_id: "ma1", platform: "music_assistant" },
      "media_player.desk_speaker_2": { device_id: "at1", platform: "apple_tv" },
      "media_player.office_tv_ma": { device_id: "ma2", platform: "music_assistant" },
      "media_player.apple_tv_office": { device_id: "at2", platform: "apple_tv" },
    },
    states: {
      "media_player.desk_speaker": { state: "playing", attributes: { friendly_name: "Desk Speaker" } },
      "media_player.desk_speaker_2": { state: "idle", attributes: { friendly_name: "Desk Speaker" } },
      "media_player.office_tv_ma": { state: "unavailable", attributes: { friendly_name: "Office TV" } },
      "media_player.apple_tv_office": { state: "off", attributes: { friendly_name: "Apple TV Office" } },
    },
  });
  const m = buildModel(hass, {});
  const office = m.areaById.get("office").tiles;
  assert.equal(m.areaOf["media_player.desk_speaker"], "office", "same name");
  assert.ok(office.includes("media_player.desk_speaker"));
  assert.ok(!office.includes("media_player.desk_speaker_2"), "the twin of the same name steps back");
  assert.equal(m.areaOf["media_player.office_tv_ma"], undefined, "unreachable: left out");
  assert.ok(office.includes("media_player.apple_tv_office"), "a twin with another name, and an unavailable MA player, keep the original");
  assert.ok(!m.unassigned.tiles.some((id) => id.includes("desk_speaker")), "nothing left under Other");
  assert.ok(m.media.includes("media_player.desk_speaker") && !m.media.includes("media_player.desk_speaker_2"), "the Media page lists each speaker once");
});

test("Music Assistant: a player with no twin and no room gets no tile and is not listed under media", () => {
  const hass = fakeHass({
    devices: { ma: { id: "ma", name: "Receiver" } },
    entities: { "media_player.receiver_ma": { device_id: "ma", platform: "music_assistant" } },
    states: { "media_player.receiver_ma": { state: "playing", attributes: { friendly_name: "Receiver" } } },
  });
  const m = buildModel(hass, {});
  assert.ok(!m.unassigned.tiles.includes("media_player.receiver_ma"));
  assert.ok(!m.media.includes("media_player.receiver_ma"), "the Media page shows what the rooms show");
});

test("an unreachable media player gets no tile, one that is just off does", () => {
  const hass = fakeHass({
    areas: { living: { area_id: "living", name: "Living" } },
    entities: { "media_player.tv": { area_id: "living" }, "media_player.speaker": { area_id: "living" } },
    states: { "media_player.tv": "off", "media_player.speaker": "unavailable" },
  });
  const m = buildModel(hass, {});
  assert.deepEqual(m.areaById.get("living").tiles, ["media_player.tv"]);
});

test("Music Assistant: the same device name also finds the twin's room", () => {
  const hass = fakeHass({
    areas: { office: { area_id: "office", name: "Office" } },
    devices: { ma: { id: "ma", name: "Office TV" }, at: { id: "at", name: "Office TV", area_id: "office" } },
    entities: { "media_player.office_tv_ma": { device_id: "ma", platform: "music_assistant" }, "media_player.apple_tv_office": { device_id: "at", platform: "apple_tv" } },
    states: { "media_player.office_tv_ma": { state: "idle", attributes: { friendly_name: "Living TV" } }, "media_player.apple_tv_office": { state: "off", attributes: { friendly_name: "Apple TV Office" } } },
  });
  const m = buildModel(hass, {});
  assert.equal(m.areaOf["media_player.office_tv_ma"], "office");
  assert.ok(m.areaById.get("office").tiles.includes("media_player.apple_tv_office"), "another name: the original stays too");
});

test("presence: a car's 'moving' sensor in the garage is no one in the room", async () => {
  const { roomPresence } = await import(LIB + "model.js");
  const hass = fakeHass({
    entities: { "binary_sensor.car_moving": { device_id: "car" }, "device_tracker.car": { device_id: "car" } },
    states: { "binary_sensor.car_moving": { state: "on", attributes: { device_class: "motion" } }, "device_tracker.car": "home" },
  });
  assert.equal(roomPresence(hass, { all: ["binary_sensor.car_moving"] }), null);
});

test("a room with only a thermometer still shows, an empty one doesn't", async () => {
  const { roomHasContent } = await import(LIB + "model.js");
  const hass = house();
  hass.areas.cellar = { area_id: "cellar", name: "Cellar" };
  hass.entities["sensor.cellar_temp"] = { entity_id: "sensor.cellar_temp", area_id: "cellar", platform: "zha" };
  hass.states["sensor.cellar_temp"] = { entity_id: "sensor.cellar_temp", state: "12.5", attributes: { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Cellar temperature" } };
  const m = buildModel(hass, {});
  assert.equal(roomHasContent(m.areaById.get("cellar")), true, "only a thermometer");
  assert.equal(roomHasContent(m.areaById.get("attic")), false, "nothing at all");
  assert.equal(roomHasContent(m.areaById.get("kitchen")), true);
});

test("a room with only a door contact shows too", async () => {
  const { roomHasContent } = await import(LIB + "model.js");
  const hass = house();
  hass.areas.shed = { area_id: "shed", name: "Shed" };
  hass.entities["binary_sensor.shed_door"] = { entity_id: "binary_sensor.shed_door", area_id: "shed", platform: "zha" };
  hass.states["binary_sensor.shed_door"] = { entity_id: "binary_sensor.shed_door", state: "off", attributes: { device_class: "door", friendly_name: "Shed door" } };
  hass.entities["sensor.shed_battery"] = { entity_id: "sensor.shed_battery", area_id: "garage_x", platform: "zha", entity_category: "diagnostic" };
  const m = buildModel(hass, {});
  assert.equal(roomHasContent(m.areaById.get("shed")), true);
});

test("the room's own name doesn't rule out its thermometer; a winter garden is indoors", () => {
  const hass = house();
  const add = (area, name, id, temp, fname) => {
    hass.areas[area] = { area_id: area, name };
    hass.entities[id] = { entity_id: id, area_id: area, platform: "zha" };
    hass.states[id] = { entity_id: id, state: temp, attributes: { device_class: "temperature", unit_of_measurement: "°C", friendly_name: fname } };
  };
  add("dachboden", "Dachboden", "sensor.dachboden_temperatur", "6.0", "Dachboden Temperatur");
  add("wintergarten", "Wintergarten", "sensor.wintergarten_temperatur", "18.2", "Wintergarten Temperatur");
  add("aussen", "Außen", "sensor.aussen_temperatur", "3.2", "Außen Temperatur");
  add("bad", "Bad", "sensor.bad_fussboden", "24", "Bad Fußboden");
  const m = buildModel(hass, {});
  assert.equal(m.areaById.get("dachboden").temperature, "sensor.dachboden_temperatur");
  assert.equal(m.areaById.get("wintergarten").temperature, "sensor.wintergarten_temperatur");
  assert.equal(m.areaById.get("aussen").temperature, "sensor.aussen_temperatur", "outside keeps its own sensor");
  assert.equal(m.areaById.get("bad").temperature, null, "a floor heating sensor is still no air");
});

// A relay or an energy meter also measures how warm it is itself. In a fuse box that is around 45°,
// which is plausible for an attic in summer, so only the registry tells them apart (#25).
const meterHouse = () => {
  const hass = house();
  const dev = (id, area, name) => (hass.devices[id] = { id, area_id: area, name });
  const ent = (id, device, extra = {}) => {
    hass.entities[id] = { entity_id: id, device_id: device, platform: "shelly" };
    hass.states[id] = { entity_id: id, state: extra.state ?? "45", attributes: { device_class: extra.dc || "temperature", unit_of_measurement: extra.unit || "°C" } };
  };
  hass.areas.cellar = { area_id: "cellar", name: "Cellar" };
  hass.areas.hall = { area_id: "hall", name: "Hall" };
  // Kitchen: a plug that measures power, next to the room's own thermometer.
  dev("d_plug", "kitchen", "Kitchen plug");
  ent("sensor.kitchen_plug_power", "d_plug", { dc: "power", state: "12", unit: "W" });
  ent("sensor.kitchen_plug_temp", "d_plug");
  // Cellar: nothing but the fuse box relay.
  dev("d_fuse", "cellar", "Fuse box relay");
  ent("sensor.fuse_power", "d_fuse", { dc: "power", state: "340", unit: "W" });
  ent("sensor.fuse_temp", "d_fuse");
  // Hall: the same relay, but a thermostat that knows better.
  dev("d_fuse2", "hall", "Hall relay");
  ent("sensor.hall_relay_power", "d_fuse2", { dc: "power", state: "80", unit: "W" });
  ent("sensor.hall_relay_temp", "d_fuse2");
  hass.entities["climate.hall"] = { entity_id: "climate.hall", area_id: "hall", platform: "tado" };
  hass.states["climate.hall"] = { entity_id: "climate.hall", state: "heat", attributes: { current_temperature: 21, temperature: 22 } };
  // Attic: a normal sensor on a device that measures nothing else.
  dev("d_zig", "attic", "Attic sensor");
  ent("sensor.attic_temp", "d_zig");
  ent("sensor.attic_battery", "d_zig", { dc: "battery", state: "80", unit: "%" });
  return hass;
};

test("a relay's own temperature is the room's only as a last resort (#25)", () => {
  const m = buildModel(meterHouse(), {});
  assert.equal(m.areaById.get("kitchen").temperature, "sensor.kitchen_temp", "the room's own sensor wins");
  assert.equal(m.areaById.get("cellar").temperature, "sensor.fuse_temp", "nothing else, so better than no temperature");
  assert.equal(m.areaById.get("hall").temperature, null, "a thermostat in the room knows better");
  assert.equal(m.areaById.get("attic").temperature, "sensor.attic_temp", "a device that measures no power is no meter");
});

test("the temperature picked in Home Assistant's area settings always wins", () => {
  const hass = meterHouse();
  hass.areas.hall.temperature_entity_id = "sensor.hall_relay_temp";
  hass.areas.kitchen.temperature_entity_id = "sensor.kitchen_plug_temp";
  const m = buildModel(hass, {});
  assert.equal(m.areaById.get("hall").temperature, "sensor.hall_relay_temp");
  assert.equal(m.areaById.get("kitchen").temperature, "sensor.kitchen_plug_temp");
});

// Which devices measure power is asked for every thermometer in the house, so it is worked out in one
// walk through the registry (A71). The answer must be the same as asking device by device.
test("the meter devices are found in one pass, and a known set is used as it is", async () => {
  const { meterDevices, isDeviceTemp } = await import(LIB + "model.js");
  const hass = meterHouse();
  const meters = meterDevices(hass);
  assert.deepEqual([...meters].sort(), ["d_fuse", "d_fuse2", "d_plug"]);
  assert.equal(meters.has("d_zig"), false, "a battery sensor is no meter");
  for (const id of ["sensor.fuse_temp", "sensor.kitchen_plug_temp", "sensor.hall_relay_temp"]) {
    assert.equal(isDeviceTemp(hass, id), true, id);
    assert.equal(isDeviceTemp(hass, id, meters), true, `${id} with the set`);
  }
  assert.equal(isDeviceTemp(hass, "sensor.attic_temp"), false);
  assert.equal(isDeviceTemp(hass, "sensor.attic_temp", meters), false);
  assert.equal(isDeviceTemp(hass, "sensor.kitchen_temp", meters), false, "an entity without a device");
});

test("devices that move around themselves are the ones with a device tracker", async () => {
  const { trackedDevices } = await import(LIB + "model.js");
  const hass = fakeHass({
    states: { "binary_sensor.car_moving": "off", "device_tracker.car": "home", "binary_sensor.hall_motion": "off" },
    entities: {
      "binary_sensor.car_moving": { device_id: "car" }, "device_tracker.car": { device_id: "car" },
      "binary_sensor.hall_motion": { device_id: "hall_pir" }, "device_tracker.loose": {},
    },
  });
  const tracked = trackedDevices(hass);
  assert.deepEqual([...tracked], ["car"]);
  assert.equal(tracked.has("hall_pir"), false);
});

test("a room's presence counts the same sensors with and without the known trackers", async () => {
  const { roomPresence, trackedDevices } = await import(LIB + "model.js");
  const hass = fakeHass({
    states: { "binary_sensor.car_moving": { state: "on", attributes: { device_class: "motion" } }, "device_tracker.car": "home",
      "binary_sensor.hall_motion": { state: "on", attributes: { device_class: "motion" } } },
    entities: {
      "binary_sensor.car_moving": { device_id: "car" }, "device_tracker.car": { device_id: "car" },
      "binary_sensor.hall_motion": { device_id: "hall_pir" },
    },
  });
  const area = { id: "hall", all: ["binary_sensor.car_moving", "binary_sensor.hall_motion"] };
  const own = roomPresence(hass, area);
  assert.deepEqual(own.ids, ["binary_sensor.hall_motion"], "the car's own motion is no one in the room");
  assert.deepEqual(roomPresence(hass, area, trackedDevices(hass)).ids, own.ids);
});

test("a room card falls back to the thermostat when it has no thermometer of its own", async () => {
  const { roomTempNum } = await import(LIB + "layouts.js");
  const hass = meterHouse();
  const m = buildModel(hass, {});
  assert.equal(roomTempNum(hass, m.areaById.get("kitchen")), 21.5, "its own sensor");
  assert.equal(roomTempNum(hass, m.areaById.get("hall")), 21, "no sensor, so the thermostat");
  assert.equal(roomTempNum(hass, m.areaById.get("bedroom")), null, "neither");
});

test("a light group stays out of the room, but is there to be added by hand (#13)", () => {
  const hass = house();
  hass.entities["light.kitchen_all"] = { entity_id: "light.kitchen_all", area_id: "kitchen", platform: "group" };
  hass.states["light.kitchen_all"] = { entity_id: "light.kitchen_all", state: "on", attributes: { friendly_name: "Kitchen lights", entity_id: ["light.ceiling"] } };
  const m = buildModel(hass, {});
  const kitchen = m.areaById.get("kitchen");
  assert.deepEqual(kitchen.groups, ["light.kitchen_all"]);
  assert.equal(kitchen.tiles.includes("light.kitchen_all"), false, "no tile of its own");
  assert.equal(kitchen.all.includes("light.kitchen_all"), false);
  assert.equal(m.all.includes("light.kitchen_all"), false);
  assert.equal(m.lights.includes("light.kitchen_all"), false, "the Light chip keeps the single lamps");
  assert.equal(m.areaOf["light.kitchen_all"], "kitchen", "it knows its room");
  assert.equal(kitchen.tiles.includes("light.ceiling"), true, "the lamp itself is still there");
});

test("a group without a registry entry waits under Other; an all-off script stays out for good", () => {
  const hass = house();
  // No unique_id, so no registry entry (a YAML group): its list of members makes it one.
  hass.states["cover.all_shades"] = { entity_id: "cover.all_shades", state: "open", attributes: { friendly_name: "All shades", entity_id: ["cover.bedroom_shade"] } };
  hass.entities["script.all_lights_off"] = { entity_id: "script.all_lights_off", area_id: "kitchen", platform: "script" };
  hass.states["script.all_lights_off"] = { entity_id: "script.all_lights_off", state: "off", attributes: { friendly_name: "Turn off all lights" } };
  const m = buildModel(hass, {});
  assert.deepEqual(m.unassigned.groups, ["cover.all_shades"]);
  assert.equal(m.unassigned.tiles.includes("cover.all_shades"), false);
  const kitchen = m.areaById.get("kitchen");
  assert.equal(kitchen.groups.includes("script.all_lights_off"), false, "an all-off script is no group to add");
  assert.equal(kitchen.tiles.includes("script.all_lights_off"), false);
});

test("a room that holds nothing but a group helper shows up with it", async () => {
  const { roomHasContent } = await import(LIB + "model.js");
  const group = (hass, areaId, members) => {
    hass.entities["light.attic_all"] = { entity_id: "light.attic_all", area_id: areaId, platform: "group" };
    hass.states["light.attic_all"] = { entity_id: "light.attic_all", state: "on", attributes: { friendly_name: "Attic lights", entity_id: members } };
    return buildModel(hass, {});
  };
  // Its lamps sit in another room and in none: nothing here stands for the group, so it is the tile.
  const m = group(house(), "attic", ["light.ceiling", "light.loose"]);
  const attic = m.areaById.get("attic");
  assert.deepEqual(attic.tiles, ["light.attic_all"]);
  assert.equal(roomHasContent(attic), true, "the room is worth showing now");
  // Still not among the real lights or devices: the Light chip, All off, Leaving home and the floor
  // buttons keep counting the real lamps, wherever they sit.
  assert.equal(m.lights.includes("light.attic_all"), false);
  assert.equal(m.all.includes("light.attic_all"), false);
  assert.equal(attic.all.includes("light.attic_all"), false);
  // It stays listed as a group, so the add dialog can still offer it once after someone hides it.
  assert.deepEqual(attic.groups, ["light.attic_all"]);

  // A lamp of the group that is hidden in this room counts as not shown, so the group comes along
  // (gionnidepp's case in #33: he helped himself by making those single lamps visible again).
  const withHidden = house();
  withHidden.entities["light.attic_lamp"] = { entity_id: "light.attic_lamp", area_id: "attic", platform: "hue", hidden: true };
  withHidden.states["light.attic_lamp"] = "on";
  const hid = group(withHidden, "attic", ["light.attic_lamp"]);
  assert.deepEqual(hid.areaById.get("attic").tiles, ["light.attic_all"]);
});

test("a group stays out while one of its own lamps is in the same room", async () => {
  const hass = house();
  hass.entities["light.kitchen_all"] = { entity_id: "light.kitchen_all", area_id: "kitchen", platform: "group" };
  hass.states["light.kitchen_all"] = { entity_id: "light.kitchen_all", state: "on", attributes: { friendly_name: "Kitchen lights", entity_id: ["light.ceiling"] } };
  const kitchen = buildModel(hass, {}).areaById.get("kitchen");
  assert.deepEqual(kitchen.groups, ["light.kitchen_all"], "it waits to be added by hand, as since 1.9.0");
  assert.equal(kitchen.tiles.includes("light.kitchen_all"), false);
  assert.equal(kitchen.tiles.includes("light.ceiling"), true);
});

test("a group counts as one device, but not next to its own members", async () => {
  const { dedupeGroups } = await import(LIB + "model.js");
  const hass = house();
  hass.entities["light.kitchen_all"] = { entity_id: "light.kitchen_all", area_id: "kitchen", platform: "group" };
  hass.states["light.kitchen_all"] = { entity_id: "light.kitchen_all", state: "on", attributes: { friendly_name: "Kitchen lights", entity_id: ["light.ceiling", "light.bed_lamp"] } };
  assert.deepEqual(dedupeGroups(hass, ["light.kitchen_all", "light.ceiling"]), ["light.ceiling"], "the lamp counts, the group does not");
  assert.deepEqual(dedupeGroups(hass, ["light.kitchen_all"]), ["light.kitchen_all"], "every member hidden: the group is the one device");
  assert.deepEqual(dedupeGroups(hass, ["light.ceiling", "light.loose"]), ["light.ceiling", "light.loose"], "plain lamps are never dropped");
  assert.deepEqual(dedupeGroups(hass, []), []);
});

test("people in the header: hidden in Home Assistant means hidden here", async () => {
  const { visiblePersons } = await import(LIB + "model.js");
  const hass = fakeHass({
    entities: {
      "person.alex": { platform: "person" },
      "person.tablet": { platform: "person", hidden: true },
    },
    states: { "person.alex": "home", "person.tablet": "not_home", "person.guest": "home", "light.ceiling": "on" },
  });
  // person.guest has no registry entry at all and stays, like a lamp from YAML would.
  assert.deepEqual(visiblePersons(hass), ["person.alex", "person.guest"], "the hidden one is gone, no lamp sneaks in");
});

test("people in the header: sorted, and a hidden one takes no slot", async () => {
  const { visiblePersons } = await import(LIB + "model.js");
  const names = ["a", "b", "c", "d", "e", "f"];
  const hass = fakeHass({
    entities: Object.fromEntries(names.map((n) => ["person." + n, { platform: "person" }])),
    states: Object.fromEntries(names.map((n) => ["person." + n, "home"])),
  });
  assert.deepEqual(visiblePersons(hass), ["person.a", "person.b", "person.c", "person.d", "person.e"], "sorted, five at most");
  hass.entities["person.b"].hidden = true;
  assert.deepEqual(visiblePersons(hass), ["person.a", "person.c", "person.d", "person.e", "person.f"], "the sixth moves up");
});

test("people in the header: nobody there is no people", async () => {
  const { visiblePersons } = await import(LIB + "model.js");
  assert.deepEqual(visiblePersons(fakeHass({ states: { "light.ceiling": "on" } })), []);
});

test("outdoor rooms: a winter garden stays indoors, a garden in winter does not", async () => {
  const { isOutdoorRoom } = await import(LIB + "model.js");
  const room = (name, floor) => isOutdoorRoom({ name, floor: floor ? { name: floor } : undefined });

  assert.equal(room("Garten"), true, "garden");
  assert.equal(room("Terrasse"), true, "terrace");
  assert.equal(room("Carport"), true, "carport");
  assert.equal(room("Wohnzimmer"), false, "living room");

  // Only the word "winter" right in front turns the garden into a room.
  assert.equal(room("Wintergarten"), false, "winter garden");
  assert.equal(room("Winter Garten"), false, "winter garden, written apart");
  assert.equal(room("Winter-Garden"), false, "winter garden, English and hyphenated");
  assert.equal(room("Garten im Winter"), true, "a garden that merely mentions winter");
  assert.equal(room("Wintergarten Terrasse"), true, "its terrace is outdoors all the same");

  // The floor counts as well.
  assert.equal(room("Sitzecke", "Garten"), true, "a corner on the garden floor");
  assert.equal(room("Sitzecke", "Wintergarten"), false, "a corner in the winter garden");
});

test("a room's folder in the favourites picker lists its groups and what was added by hand (#40)", async () => {
  const { favRoomDevices } = await import(LIB + "layouts.js");
  const { Settings } = await import(LIB + "store.js");
  const hass = house();
  hass.entities["light.kitchen_all"] = { entity_id: "light.kitchen_all", area_id: "kitchen", platform: "group" };
  hass.states["light.kitchen_all"] = { entity_id: "light.kitchen_all", state: "on", attributes: { friendly_name: "Kitchen lights", entity_id: ["light.ceiling"] } };
  const model = buildModel(hass, {});
  const settings = new Settings(() => {});
  const ctx = { hass, model, settings };
  const kitchen = model.areaById.get("kitchen");
  // The group's own lamp is in the room, so the group is no tile; the picker still offers it, once.
  const devs = favRoomDevices(ctx, kitchen);
  assert.equal(devs.includes("light.ceiling"), true);
  assert.equal(devs.filter((k) => k === "light.kitchen_all").length, 1, "the group is there, once");
  assert.equal(new Set(devs).size, devs.length, "nothing twice");
  // A device added to the room by hand comes along; the room's separators don't.
  settings.s.containers["room:kitchen"] = { order: [], hidden: [], added: ["light.loose", "light.kitchen_all"], seps: { "sep:1": "" } };
  const more = favRoomDevices(ctx, kitchen);
  assert.equal(more.includes("light.loose"), true, "added by hand");
  assert.equal(more.filter((k) => k === "light.kitchen_all").length, 1, "added by hand and a group: still once");
  assert.equal(more.some((k) => k.startsWith("sep:")), false);
  // Hidden in the room: out of the picker too, the group as well.
  settings.s.containers["room:kitchen"] = { order: [], hidden: ["light.ceiling", "light.kitchen_all"], added: [], seps: {} };
  assert.deepEqual(favRoomDevices(ctx, kitchen).filter((k) => k.startsWith("light.")), []);
});

test("Rooms tab follows the room order on Home until it has its own (A61)", async () => {
  const { byHomeOrder } = await import(LIB + "layouts.js");
  const { Settings } = await import(LIB + "store.js");
  const auto = ["hall", "kitchen", "living", "office", "garden"];
  const home = ["card:today", "room:living", "sep:1", "room:hall", "card:security", "room:kitchen", "room:gone"];
  // Home order taken; rooms without a place on Home go to the end in their own order.
  assert.deepEqual(byHomeOrder(auto, home), ["living", "hall", "kitchen", "office", "garden"]);
  // No Home order: unchanged.
  assert.deepEqual(byHomeOrder(auto, []), auto);
  assert.deepEqual(byHomeOrder(auto, undefined), auto);
  // Through arrange: an own Rooms order beats it.
  const settings = new Settings(() => {});
  settings.s.containers.home = { order: home, hidden: [], added: [], seps: {} };
  const sort = (ids) => byHomeOrder(ids, settings.cont("home").order);
  assert.deepEqual(settings.arrange("rooms", auto, undefined, sort).items, ["living", "hall", "kitchen", "office", "garden"]);
  settings.s.containers.rooms = { order: ["office", "kitchen"], hidden: ["garden"], added: [], seps: {} };
  assert.deepEqual(settings.arrange("rooms", auto, undefined, sort).items, ["office", "kitchen", "hall", "living"]);
});

// Room pictures (A90): the area's picture reaches the model, uploaded ones in a smaller size for the card.
test("the area's picture lands in the model, rooms without one have none", () => {
  const h = house();
  h.areas.kitchen.picture = "/api/image/serve/abc123/original";
  const m = buildModel(h, {});
  assert.equal(m.areaById.get("kitchen").picture, "/api/image/serve/abc123/original");
  assert.equal(m.areaById.get("bedroom").picture, null);
});

test("room card picture: an uploaded picture in 512 px, other addresses as they are", async () => {
  const { cardPicture } = await import(LIB + "model.js");
  assert.equal(cardPicture("/api/image/serve/abc123/original"), "/api/image/serve/abc123/512x512");
  assert.equal(cardPicture("/local/rooms/kitchen.jpg"), "/local/rooms/kitchen.jpg");
  assert.equal(cardPicture("/api/image/serve/abc123/256x256"), "/api/image/serve/abc123/256x256");
  assert.equal(cardPicture(null), null);
  assert.equal(cardPicture(""), null);
});

test("people in the header picked in HausPanel; empty means everyone, hidden ones stay out, five at most (#63)", async () => {
  const { visiblePersons } = await import(LIB + "model.js");
  const { HOUSE_KEYS } = await import(LIB + "store.js");
  const names = ["anna", "ben", "carl", "dora", "emil", "fritz", "tablet"];
  const states = Object.fromEntries(names.map((n) => [`person.${n}`, "home"]));
  const hass = { states, entities: { "person.tablet": { hidden: true } } };
  assert.deepEqual(visiblePersons(hass, 5, ["person.ben", "person.anna"]), ["person.anna", "person.ben"]);
  assert.deepEqual(visiblePersons(hass, 5, []), ["person.anna", "person.ben", "person.carl", "person.dora", "person.emil"]);
  assert.deepEqual(visiblePersons(hass, 5, null), visiblePersons(hass));
  // Picked, but hidden in Home Assistant: still out. A picked person that is gone does nothing.
  assert.deepEqual(visiblePersons(hass, 5, ["person.tablet", "person.fritz", "person.gone"]), ["person.fritz"]);
  // The five come after the choice.
  assert.deepEqual(visiblePersons(hass, 5, names.slice(1).map((n) => `person.${n}`)), ["person.ben", "person.carl", "person.dora", "person.emil", "person.fritz"]);
  assert.ok(HOUSE_KEYS.includes("headerPersons"));
});

test("rooms hidden in the room list stay out of the climate overview and chip (#88)", async () => {
  const { shownAreas } = await import(LIB + "model.js");
  const model = { areas: [{ id: "living" }, { id: "tech" }, { id: "garden" }] };
  assert.deepEqual(shownAreas(model, { containers: { rooms: { hidden: ["tech"] } } }).map((a) => a.id), ["living", "garden"]);
  assert.deepEqual(shownAreas(model, {}).map((a) => a.id), ["living", "tech", "garden"]);
  assert.deepEqual(shownAreas(undefined, {}), []);
});

test("hidden by label: on the entity or its device, everywhere or only from security (#72, #79)", async () => {
  const { hideMatcher, securityLabelHidden, buildModel } = await import(LIB + "model.js");
  const hass = fakeHass({
    areas: { hall: { area_id: "hall", name: "Hall" } },
    devices: { d1: { area_id: "hall", labels: ["inner"] } },
    states: {
      "binary_sensor.kitchen_door": { state: "on", attributes: { device_class: "door" } },
      "binary_sensor.bath_door": { state: "on", attributes: { device_class: "door" } },
      "binary_sensor.front_door": { state: "on", attributes: { device_class: "door" } },
    },
    entities: {
      "binary_sensor.kitchen_door": { area_id: "hall", labels: ["inner"] },
      "binary_sensor.bath_door": { device_id: "d1" },
      "binary_sensor.front_door": { area_id: "hall" },
    },
  });
  // No labels picked: nothing changes.
  assert.equal(hideMatcher(hass, {})("binary_sensor.kitchen_door"), "");
  assert.equal(securityLabelHidden(hass, {})("binary_sensor.kitchen_door"), false);
  // Only security: out of security, still in the room.
  const sec = { labels: { inner: "security" } };
  assert.equal(hideMatcher(hass, sec)("binary_sensor.kitchen_door"), "");
  const byLabel = securityLabelHidden(hass, sec);
  assert.deepEqual(["binary_sensor.kitchen_door", "binary_sensor.bath_door", "binary_sensor.front_door"].filter((id) => !byLabel(id)), ["binary_sensor.front_door"]);
  assert.ok(buildModel(hass, sec).all.includes("binary_sensor.kitchen_door"));
  // Everywhere: gone, also through the device's label.
  const all = { labels: { inner: "all" } };
  assert.equal(hideMatcher(hass, all)("binary_sensor.kitchen_door"), "label");
  assert.equal(hideMatcher(hass, all)("binary_sensor.bath_door"), "label");
  assert.equal(hideMatcher(hass, all)("binary_sensor.front_door"), "");
  assert.ok(!buildModel(hass, all).all.includes("binary_sensor.bath_door"));
});

test("rooms hidden in the room list stay off Home, Other included (#88)", async () => {
  const { homeRoomKeys, roomHidden } = await import(LIB + "model.js");
  const full = (id) => ({ id, tiles: ["light.x"] });
  const model = {
    areas: [full("living"), full("tech"), { id: "empty", tiles: [] }],
    unassigned: { tiles: ["light.y"] },
  };
  // Nothing hidden: every room with something in it, plus Other.
  assert.deepEqual(homeRoomKeys(model, {}), ["room:living", "room:tech", "room:_other"]);
  // A hidden room is gone from Home; the others stay.
  assert.deepEqual(homeRoomKeys(model, { containers: { rooms: { hidden: ["tech"] } } }), ["room:living", "room:_other"]);
  // Other hides by the same name, and hiding it leaves the rooms alone.
  assert.deepEqual(homeRoomKeys(model, { containers: { rooms: { hidden: ["_other"] } } }), ["room:living", "room:tech"]);
  assert.deepEqual(homeRoomKeys(model, { containers: { rooms: { hidden: ["living", "tech", "_other"] } } }), []);
  // An empty room was never on Home and still is not.
  assert.ok(!homeRoomKeys(model, {}).includes("room:empty"));
  // Nothing unassigned: no Other card, hidden or not.
  assert.deepEqual(homeRoomKeys({ areas: [full("living")], unassigned: { tiles: [] } }, {}), ["room:living"]);
  assert.deepEqual(homeRoomKeys(undefined, {}), []);
  assert.equal(roomHidden({ containers: { rooms: { hidden: ["tech"] } } }, "tech"), true);
  assert.equal(roomHidden({ containers: { rooms: { hidden: ["tech"] } } }, "living"), false);
  assert.equal(roomHidden(undefined, "tech"), false);
});

// --- A155 (#104): CO2 and PM2.5 belong to the room ----------------------------------------------
test("A155: a room picks up its CO2 and fine dust sensor, diagnostics aside (#104)", async () => {
  const { buildModel } = await import(LIB + "model.js");
  const { CO2_HIGH, PM25_HIGH } = await import(LIB + "notices.js");
  const sensor = (dc, v) => ({ state: String(v), attributes: { device_class: dc } });
  const hass = fakeHass({
    states: {
      "sensor.kitchen_co2": sensor("carbon_dioxide", 1500),
      "sensor.kitchen_pm25": sensor("pm25", 12),
      "sensor.kitchen_hum": sensor("humidity", 55),
      // A second one of the same kind does not replace the first.
      "sensor.kitchen_co2_two": sensor("carbon_dioxide", 900),
      // Diagnostics are about the device, not the room.
      "sensor.bath_co2": sensor("carbon_dioxide", 800),
      "sensor.bath_pm25": sensor("pm25", 30),
      "light.kitchen": "on",
      "light.bath": "off",
    },
    areas: { kitchen: { area_id: "kitchen", name: "Kitchen" }, bath: { area_id: "bath", name: "Bath" },
      hall: { area_id: "hall", name: "Hall" } },
    entities: {
      "sensor.kitchen_co2": { platform: "zha", area_id: "kitchen" },
      "sensor.kitchen_pm25": { platform: "zha", area_id: "kitchen" },
      "sensor.kitchen_hum": { platform: "zha", area_id: "kitchen" },
      "sensor.kitchen_co2_two": { platform: "zha", area_id: "kitchen" },
      "sensor.bath_co2": { platform: "zha", area_id: "bath", entity_category: "diagnostic" },
      "sensor.bath_pm25": { platform: "zha", area_id: "bath", entity_category: "diagnostic" },
      "light.kitchen": { platform: "zha", area_id: "kitchen" },
      "light.bath": { platform: "zha", area_id: "bath" },
    },
  });
  const m = buildModel(hass, {});
  const kitchen = m.areaById.get("kitchen");
  assert.equal(kitchen.co2, "sensor.kitchen_co2");
  assert.equal(kitchen.pm25, "sensor.kitchen_pm25");
  assert.equal(kitchen.humidity, "sensor.kitchen_hum", "humidity as before");
  const bath = m.areaById.get("bath");
  assert.equal(bath.co2, null, "a diagnostic sensor is not the room's air");
  assert.equal(bath.pm25, null);
  // A room without such a sensor keeps nothing, so the header shows no empty chip.
  const hall = m.areaById.get("hall");
  assert.equal(hall?.co2 ?? null, null);
  assert.equal(hall?.pm25 ?? null, null);
  // The limits the warning colour uses: the CO2 one is the limit the airing notice already had.
  assert.equal(CO2_HIGH, 1400);
  assert.equal(PM25_HIGH, 25);
});

// --- A167 (#110): the notice search may ask for hidden entities too -----------------------------
test("A167: hidden entities only on request, diagnostics never (#110)", async () => {
  const { candidateEntities } = await import(LIB + "model.js");
  const hass = fakeHass({
    states: {
      "sensor.nina_warning": { state: "off" },
      "sensor.plain": { state: "1" },
      "sensor.diag": { state: "1" },
      "sensor.diag_hidden": { state: "1" },
      "zone.home": { state: "0" },
    },
    entities: {
      "sensor.nina_warning": { hidden: true, platform: "nina" },
      "sensor.plain": { platform: "zha" },
      "sensor.diag": { platform: "zha", entity_category: "diagnostic" },
      "sensor.diag_hidden": { platform: "zha", entity_category: "diagnostic", hidden: true },
    },
  });
  // As before: hidden stays out, and so does anything diagnostic.
  const plain = candidateEntities(hass);
  assert.ok(plain.includes("sensor.plain"));
  assert.ok(!plain.includes("sensor.nina_warning"), "hidden in Home Assistant");
  assert.ok(!plain.includes("sensor.diag"));
  // On request the hidden ones come along — that is how a hidden NINA sensor can be picked as a notice.
  const withHidden = candidateEntities(hass, { hidden: true });
  assert.ok(withHidden.includes("sensor.nina_warning"));
  assert.ok(withHidden.includes("sensor.plain"));
  // Diagnostics stay out either way: they say something about a device, not about the house.
  assert.ok(!withHidden.includes("sensor.diag"));
  assert.ok(!withHidden.includes("sensor.diag_hidden"));
  // A kind nobody can add is in neither list.
  assert.ok(!plain.includes("zone.home") && !withHidden.includes("zone.home"));
  // And asking for hidden can only ever add to the list, never take away.
  for (const id of plain) assert.ok(withHidden.includes(id), id);
});

test("A223: valves behind a Better Thermostat are no thermostats of their own, but can be added by hand", async () => {
  const { buildModel, btValves } = await import(LIB + "model.js");
  const clim = (action, t) => ({ state: "heat", attributes: { hvac_action: action, temperature: t, current_temperature: 20 } });
  const hass = fakeHass({
    areas: { living: { area_id: "living", name: "Living" }, bed: { area_id: "bed", name: "Bed" } },
    devices: {
      btl: { id: "btl", area_id: "living", name: "BT Living", via_device_id: "trv1" }, trv1: { id: "trv1", area_id: "living", name: "Valve Living" },
      btb: { id: "btb", area_id: "bed", name: "BT Bed" }, trv2: { id: "trv2", area_id: "bed", name: "Valve Bed" },
      x: { id: "x", area_id: "bed", name: "Plain thermostat" },
    },
    entities: {
      "climate.bt_living": { device_id: "btl", platform: "better_thermostat" }, "climate.valve_living": { device_id: "trv1", platform: "zha" },
      "climate.bt_bed": { device_id: "btb", platform: "better_thermostat" }, "climate.valve_bed": { device_id: "trv2", platform: "zha" },
      "climate.plain": { device_id: "x", platform: "zha" },
    },
    states: {
      "climate.bt_living": clim("heating", 21), "climate.valve_living": clim("heating", 23),
      "climate.bt_bed": { ...clim("heating", 19), attributes: { ...clim("heating", 19).attributes, valve_method: '{"climate.valve_bed": "auto"}' } },
      "climate.valve_bed": clim("heating", 24), "climate.plain": clim("idle", 18),
    },
  });
  assert.deepEqual([...btValves(hass)].sort(), ["climate.valve_bed", "climate.valve_living"]);
  const m = buildModel(hass, {});
  const climates = m.all.filter((id) => id.startsWith("climate."));
  assert.deepEqual(climates.sort(), ["climate.bt_bed", "climate.bt_living", "climate.plain"]);
  assert.equal(climates.filter((id) => hass.states[id].attributes.hvac_action === "heating").length, 2, "two rooms heat: 2, not 4");
  assert.ok(m.areaById.get("living").extra.includes("climate.valve_living"), "offered under Add devices");
  // The same set-up with another platform: unchanged.
  for (const e of Object.values(hass.entities)) if (e.platform === "better_thermostat") e.platform = "generic_thermostat";
  assert.equal(btValves(hass).size, 0);
  assert.equal(buildModel(hass, {}).all.filter((id) => id.startsWith("climate.")).length, 5);
});

test("A224: the climate card and chip count alike: two rooms heat, none heats, two thermostats in one room, no room", async () => {
  const { climateSummary, shortRooms } = await import(LIB + "layouts.js");
  const clim = (action) => ({ state: "heat", attributes: { hvac_action: action, current_temperature: 21 } });
  const hass = fakeHass({
    areas: { living: { area_id: "living", name: "Living" }, bed: { area_id: "bed", name: "Bed" } },
    entities: { "climate.a": { area_id: "living" }, "climate.b": { area_id: "living" }, "climate.c": { area_id: "bed" }, "climate.d": {} },
    states: { "climate.a": clim("heating"), "climate.b": clim("heating"), "climate.c": clim("heating"), "climate.d": clim("idle") },
  });
  const model = buildModel(hass, {});
  const ctx = { model, settings: { s: {} } };
  const ids = ["climate.a", "climate.b", "climate.c", "climate.d"];
  let c = climateSummary(ctx, hass, ids);
  assert.equal(c.heating, 3, "as many as the chip, each thermostat");
  assert.deepEqual(c.rooms, ["Living", "Bed"], "each room once");
  hass.states["climate.d"].attributes.hvac_action = "heating";
  c = climateSummary(ctx, hass, ids);
  assert.deepEqual(c.rooms, ["Living", "Bed", "Other"], "a thermostat without a room");
  for (const id of ids) hass.states[id].attributes.hvac_action = "idle";
  c = climateSummary(ctx, hass, ids);
  assert.equal(c.heating, 0);
  assert.deepEqual(c.rooms, []);
  assert.equal(shortRooms(["Living", "Bed", "Kitchen", "Bath"]), "Living, Bed +2");
  assert.equal(shortRooms(["Living"]), "Living");
});

test("A229: a home in °F: room sensors, thermostats and the climate card's range pass the checks, a sauna still does not", async () => {
  const { climateSummary, roomTempNum } = await import(LIB + "layouts.js");
  const { toCelsius, climateCelsius, sensorCelsius } = await import(LIB + "util.js");
  const tF = (v) => ({ state: String(v), attributes: { device_class: "temperature", unit_of_measurement: "°F" } });
  const clim = (cur, action = "idle") => ({ state: "heat", attributes: { hvac_action: action, current_temperature: cur } });
  const hass = fakeHass({
    unit: "°F",
    areas: { living: { area_id: "living", name: "Living" }, bed: { area_id: "bed", name: "Bed" }, sauna: { area_id: "sauna", name: "Sauna" } },
    entities: { "sensor.living_temperature": { area_id: "living" }, "climate.bed": { area_id: "bed" }, "climate.sauna": { area_id: "sauna" } },
    states: { "sensor.living_temperature": tF(62), "climate.bed": clim(70, "heating"), "climate.sauna": clim(185) },
  });
  const model = buildModel(hass, {});
  const area = (id) => model.areas.find((a) => a.id === id);
  assert.equal(area("living").temperature, "sensor.living_temperature", "68 °F is a room, not a sauna");
  assert.equal(roomTempNum(hass, area("living")), 62);
  assert.equal(roomTempNum(hass, area("bed")), 70, "a thermostat at 70 °F stands for its room");
  assert.equal(roomTempNum(hass, area("sauna")), null, "185 °F is a sauna");
  const c = climateSummary({ model, settings: { s: {} } }, hass, ["climate.bed", "climate.sauna"]);
  assert.equal(c.range, "62–70°");
  // The same in °C is unchanged.
  assert.equal(toCelsius(21, "°C"), 21);
  assert.equal(Math.round(toCelsius(68, "°F")), 20);
  assert.equal(climateCelsius(fakeHass(), 21), 21);
  assert.equal(sensorCelsius(hass, "sensor.living_temperature").toFixed(1), "16.7");
  assert.equal(toCelsius("unknown", "°F"), null);
});

test("A248: On now shows the room first and the name below; a name that holds the room stays alone", async () => {
  const { onLabel } = await import(LIB + "layouts.js");
  assert.deepEqual(onLabel("Licht", "Küche"), { top: "Küche", sub: "Licht" });
  assert.deepEqual(onLabel("Küche Decke", "Küche"), { top: "Küche Decke", sub: "" });
  assert.deepEqual(onLabel("kitchen ceiling", "Kitchen"), { top: "kitchen ceiling", sub: "" });
  assert.deepEqual(onLabel("Lamp", null), { top: "Lamp", sub: "" });
});

test("A271: the climate chip and card leave outdoor rooms and the weather sensor out", async () => {
  const { climateSummary } = await import(LIB + "layouts.js");
  const temp = (v) => ({ state: String(v), attributes: { device_class: "temperature", unit_of_measurement: "°C" } });
  const hass = fakeHass({
    areas: { living: { area_id: "living", name: "Living" }, bed: { area_id: "bed", name: "Bed" }, garden: { area_id: "garden", name: "Garden" }, hall: { area_id: "hall", name: "Hall" } },
    entities: { "sensor.t_living": { area_id: "living" }, "sensor.t_bed": { area_id: "bed" }, "sensor.t_garden": { area_id: "garden" }, "sensor.t_hall": { area_id: "hall" } },
    states: { "sensor.t_living": temp(19), "sensor.t_bed": temp(22), "sensor.t_garden": temp(5), "sensor.t_hall": temp(2) },
  });
  const model = buildModel(hass, {});
  let c = climateSummary({ model, settings: { s: { weatherTemp: "sensor.t_hall" } } }, hass, []);
  assert.equal(c.range, "19–22°", "no garden, no weather sensor");
  c = climateSummary({ model, settings: { s: {} } }, hass, []);
  assert.equal(c.range, "2–22°", "an indoor sensor counts when it is not the weather's");
});

test("a Versatile Thermostat's helper sensors are not taken as the room temperature", () => {
  const T = { device_class: "temperature", unit_of_measurement: "°C" };
  const h = fakeHass({
    areas: { kid: { area_id: "kid", name: "Manuel" } },
    entities: {
      "sensor.heizung_kinderzimmer_regulated_temperature": { entity_id: "sensor.heizung_kinderzimmer_regulated_temperature", area_id: "kid", platform: "versatile_thermostat" },
      "sensor.heizung_kinderzimmer_ema_temperature": { entity_id: "sensor.heizung_kinderzimmer_ema_temperature", area_id: "kid", platform: "versatile_thermostat" },
      "sensor.klima_display_kizi_temperature": { entity_id: "sensor.klima_display_kizi_temperature", area_id: "kid", platform: "zha" },
    },
    states: {
      "sensor.heizung_kinderzimmer_regulated_temperature": { state: "23.5", attributes: { ...T, friendly_name: "Heizungssteuerung_Kinderzimmer Regulated temperature" } },
      "sensor.heizung_kinderzimmer_ema_temperature": { state: "20.4", attributes: { ...T, friendly_name: "Heizungssteuerung_Kinderzimmer EMA temperature" } },
      "sensor.klima_display_kizi_temperature": { state: "20.4", attributes: { ...T, friendly_name: "Klima_Display_KiZi Temperature" } },
    },
  });
  assert.equal(buildModel(h, {}).areaById.get("kid").temperature, "sensor.klima_display_kizi_temperature");
});

test("the sensors of a weather service are the outside, not the air of the room they sit in", () => {
  const T = { device_class: "temperature", unit_of_measurement: "°C" };
  const h = fakeHass({
    areas: { cr: { area_id: "cr", name: "ControlRoom" } },
    entities: {
      "weather.openweathermap": { entity_id: "weather.openweathermap", area_id: "cr", platform: "openweathermap" },
      "sensor.owm_temperature": { entity_id: "sensor.owm_temperature", area_id: "cr", platform: "openweathermap" },
      "sensor.owm_humidity": { entity_id: "sensor.owm_humidity", area_id: "cr", platform: "openweathermap" },
      "sensor.zentrale_temperature": { entity_id: "sensor.zentrale_temperature", area_id: "cr", platform: "zha" },
    },
    states: {
      "weather.openweathermap": { state: "clear-night", attributes: { temperature: 3.1, humidity: 85 } },
      "sensor.owm_temperature": { state: "3.1", attributes: { ...T, friendly_name: "OpenWeatherMap Temperature" } },
      "sensor.owm_humidity": { state: "85", attributes: { device_class: "humidity", unit_of_measurement: "%", friendly_name: "OpenWeatherMap Humidity" } },
      "sensor.zentrale_temperature": { state: "21.0", attributes: { ...T, friendly_name: "Zentrale Temperatur" } },
    },
  });
  const a = buildModel(h, {}).areaById.get("cr");
  assert.equal(a.temperature, "sensor.zentrale_temperature");
  assert.equal(a.humidity, null);
});

test("the brush cover of a vacuum is no door of the house", () => {
  const h = fakeHass({
    areas: { cr: { area_id: "cr", name: "ControlRoom" } },
    devices: { movi: { id: "movi", area_id: "cr" }, door: { id: "door", area_id: "cr" } },
    entities: {
      "vacuum.movi_z60": { device_id: "movi" },
      "binary_sensor.movi_z60_roller_cover_status": { device_id: "movi" },
      "binary_sensor.haustuer": { device_id: "door" },
    },
    states: {
      "vacuum.movi_z60": { state: "docked", attributes: {} },
      "binary_sensor.movi_z60_roller_cover_status": { state: "on", attributes: { device_class: "door" } },
      "binary_sensor.haustuer": { state: "off", attributes: { device_class: "door" } },
    },
  });
  const m = buildModel(h);
  assert.ok(m.security.includes("binary_sensor.haustuer"));
  assert.ok(!m.security.includes("binary_sensor.movi_z60_roller_cover_status"));
});
