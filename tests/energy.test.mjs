// Biggest consumers (#50): "Not measured separately" takes each device off once, also when Home Assistant's
// energy settings list one as part of another (included_in_stat).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { notMeasured, gasSeries } = await import(LIB + "energy.js");

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("without included_in_stat every device is taken off, as before", () => {
  near(notMeasured(20, [{ id: "sensor.heat_pump", kwh: 8 }, { id: "sensor.oven", kwh: 3, parent: null }]), 9);
  near(notMeasured(5, []), 5);
});

test("a device that is part of another one in the list is not taken off a second time", () => {
  // The kitchen circuit (10 kWh) holds the oven (3 kWh) and the dishwasher (2 kWh); the heat pump stands alone.
  const devices = [
    { id: "sensor.kitchen_circuit", kwh: 10 },
    { id: "sensor.oven", kwh: 3, parent: "sensor.kitchen_circuit" },
    { id: "sensor.dishwasher", kwh: 2, parent: "sensor.kitchen_circuit" },
    { id: "sensor.heat_pump", kwh: 6 },
  ];
  near(notMeasured(20, devices), 4);
  // Nested twice: the oven's light under the oven counts with the circuit too.
  near(notMeasured(20, [...devices, { id: "sensor.oven_light", kwh: 0.5, parent: "sensor.oven" }]), 4);
});

test("a parent that is not in the list (no use in this stretch) leaves the child to be taken off", () => {
  near(notMeasured(10, [{ id: "sensor.oven", kwh: 3, parent: "sensor.kitchen_circuit" }]), 7);
  near(notMeasured(10, [{ id: "sensor.oven", kwh: 3, parent: "sensor.oven" }]), 7, "itself as parent is no parent");
});

// #67: the House tile adds up grid, solar and battery like the energy chip; the grid gets its own tile.
const { liveTiles } = await import(LIB + "energy.js");
const { livePower } = await import(LIB + "energyflow.js");

test("live row: with solar and a battery the house is the sum and the grid has its own tile", () => {
  const prefs = { energy_sources: [
    { type: "grid", stat_rate: "sensor.grid_w" },
    { type: "solar", stat_energy_from: "sensor.pv_kwh", stat_rate: "sensor.pv_w" },
    { type: "battery", stat_energy_from: "sensor.b_out", stat_rate: "sensor.b_w" },
  ] };
  const src = { meters: [{ name: "Grid", rate: "sensor.grid_w" }], solar: [prefs.energy_sources[1]] };
  assert.deepEqual(liveTiles(src, prefs).map((x) => x.kind), ["house", "grid", "solar", "battery"]);
  const hass = { states: {
    "sensor.grid_w": { state: "400", attributes: { unit_of_measurement: "W" } },
    "sensor.pv_w": { state: "2000", attributes: { unit_of_measurement: "W" } },
    // Charging: negative, taken off like in the chip.
    "sensor.b_w": { state: "-600", attributes: { unit_of_measurement: "W" } },
  } };
  assert.equal(livePower(hass, prefs, "sensor.grid_w").house, 1800);
});

test("live row: the grid alone shows only the house, with the grid's number", () => {
  const prefs = { energy_sources: [{ type: "grid", stat_rate: "sensor.grid_w" }] };
  const tiles = liveTiles({ meters: [{ name: "Grid", rate: "sensor.grid_w" }], solar: [] }, prefs);
  assert.deepEqual(tiles.map((x) => [x.kind, x.label, x.id]), [["grid", "house_now", "sensor.grid_w"]]);
  // A battery alone is enough for the split; a second meter stays its own tile.
  const withBatt = { energy_sources: [...prefs.energy_sources, { type: "battery", stat_rate: "sensor.b_w" }] };
  assert.deepEqual(liveTiles({ meters: [{ rate: "sensor.grid_w" }, { name: "Heat pump", rate: "sensor.hp_w" }], solar: [] }, withBatt).map((x) => x.kind), ["house", "grid", "meter", "battery"]);
  assert.deepEqual(liveTiles({ meters: [], solar: [] }, prefs), []);
});

test("energy costs from Home Assistant's cost statistics; without them the current price, as before (#67)", async () => {
  const { meterCost, avgPrice } = await import(LIB + "energy.js");
  // A dynamic tariff: HA counted 8.27 for 30 kWh, the price right now is 0.3146.
  assert.equal(meterCost(8.27, 30, 0.3146), 8.27);
  near(avgPrice(8.27, 30), 8.27 / 30);
  // No cost statistic: price now times kWh.
  near(meterCost(null, 30, 0.3), 9);
  assert.equal(meterCost(null, 30, null), null);
  assert.equal(meterCost(Number.NaN, 10, 0.2), 2);
  assert.equal(avgPrice(5, 0), null);
  assert.equal(avgPrice(null, 10), null);
});

test("biggest consumers: twelve first, all of them once opened", async () => {
  const { consumerRows, TOP_CONSUMERS } = await import(LIB + "energy.js");
  const list = Array.from({ length: 15 }, (_, i) => ({ id: `sensor.d${i}`, kwh: 15 - i }));
  assert.equal(TOP_CONSUMERS, 12);
  assert.deepEqual([consumerRows(list).shown.length, consumerRows(list).more], [12, 3]);
  assert.deepEqual([consumerRows(list, true).shown.length, consumerRows(list, true).more], [15, 0]);
  assert.deepEqual([consumerRows(list.slice(0, 5)).shown.length, consumerRows(list.slice(0, 5)).more], [5, 0]);
  assert.deepEqual(consumerRows(undefined), { shown: [], more: 0 });
});

// --- A148 (#96): the gas row under the chart ----------------------------------------------------
test("A148: gas meters of the same unit add up per time slot, others are left out (#96)", () => {
  const kwh = (u) => ({ unit: u });
  // One meter: the row is that meter.
  assert.deepEqual(gasSeries({ gas: [kwh("kWh")] }, { gas: [[1, 2, 3]] }), { unit: "kWh", values: [1, 2, 3] });
  // Two in kWh: added slot by slot, as the gas card adds them.
  assert.deepEqual(gasSeries({ gas: [kwh("kWh"), kwh("kWh")] }, { gas: [[1, 2, 3], [10, 0, 5]] }),
    { unit: "kWh", values: [11, 2, 8] });
  // A second meter in m³ must not be added to kWh; the first meter's unit decides.
  assert.deepEqual(gasSeries({ gas: [kwh("kWh"), kwh("m³")] }, { gas: [[1, 2, 3], [7, 7, 7]] }),
    { unit: "kWh", values: [1, 2, 3] });
  assert.deepEqual(gasSeries({ gas: [kwh("m³"), kwh("kWh")] }, { gas: [[1, 2], [9, 9]] }),
    { unit: "m³", values: [1, 2] });
  // Gaps and missing numbers count as nothing, not as NaN, so one hole does not blank the row.
  assert.deepEqual(gasSeries({ gas: [kwh("kWh"), kwh("kWh")] }, { gas: [[1, null, 3], [1, 1]] }),
    { unit: "kWh", values: [2, 1, 3] });
  // No gas source, no row at all.
  assert.equal(gasSeries({ gas: [] }, { gas: [] }), null);
  assert.equal(gasSeries({ gas: [kwh("kWh")] }, { gas: [] }), null);
  assert.equal(gasSeries({}, {}), null);
  assert.equal(gasSeries(null, null), null);
});

// Several grid meters (#135): a Shelly 3EM brings its three phases as three meters.
const { gridMeters, meterName, gridToday, mergeGrid } = await import(LIB + "energy.js");
const { t } = await import(LIB + "i18n.js");
const threePhase = {
  energy_sources: [{
    type: "grid",
    flow_from: [
      { stat_energy_from: "sensor.phase_a_energy", number_energy_price: 0.3 },
      { stat_energy_from: "sensor.phase_b_energy", number_energy_price: 0.3 },
      { stat_energy_from: "sensor.phase_c_energy" },
    ],
    flow_to: [{ stat_energy_to: "sensor.feed_in" }],
  }, { type: "solar", stat_energy_from: "sensor.pv" }],
};
const hass3 = { states: {
  "sensor.phase_a_energy": { state: "1", attributes: { friendly_name: "Shelly 3EM Phase A" } },
  "sensor.phase_b_energy": { state: "1", attributes: { friendly_name: "Shelly 3EM Phase B" } },
} };

test("every flow_from of every grid source is a meter, old and new format", () => {
  assert.deepEqual(gridMeters(threePhase).map((m) => m.from), ["sensor.phase_a_energy", "sensor.phase_b_energy", "sensor.phase_c_energy"]);
  assert.deepEqual(gridMeters({ energy_sources: [{ type: "grid", stat_energy_from: "sensor.old" }] }).map((m) => m.from), ["sensor.old"]);
  assert.deepEqual(gridMeters(null), []);
});

test("meters without a name take their sensor's name, one meter stays Grid", () => {
  const ms = gridMeters(threePhase);
  assert.deepEqual(ms.map((m, i) => meterName(hass3, m, i, true)), ["Shelly 3EM Phase A", "Shelly 3EM Phase B", t("meter_n", { n: 3 })]);
  assert.equal(meterName(hass3, ms[0], 0, false), t("grid"));
  assert.equal(meterName(hass3, { ...ms[0], source: { name: "Tibber" } }, 0, true), "Tibber");
});

test("today from the grid adds all meters, cost only from the priced ones", () => {
  const ms = gridMeters(threePhase);
  const price = (m) => m.priceNumber ?? null;
  const r = gridToday(ms, [1, 2, 4], price);
  assert.equal(r.kwh, 7);
  assert.ok(Math.abs(r.cost - 0.9) < 1e-9);
  assert.deepEqual(gridToday(ms, [null, null, null], price), { kwh: null, cost: null });
  assert.deepEqual(gridToday([ms[2]], [5], price), { kwh: 5, cost: null });
});

test("merged grid meters add their series and their money, one meter is left alone", () => {
  const meters = [{ name: "A", from: "a", to: "sensor.feed_in" }, { name: "B", from: "b", to: null }];
  const m = mergeGrid(meters, [[1, 2], [3, 4]], [1.5, null], [null, 0.5]);
  assert.deepEqual(m.imp, [4, 6]);
  assert.equal(m.cost, 1.5 + 3.5);
  assert.equal(m.meter.name, t("grid"));
  assert.equal(m.meter.to, "sensor.feed_in");
  assert.equal(mergeGrid(meters, [[1], [1]], [null, null], [null, null]).cost, null);
  assert.equal(mergeGrid([meters[0]], [[1]], [null], [null]), null);
});

// Solar forecast on the day chart (#100): HA's energy/solar_forecast answer onto the hours.
const { forecastBuckets, forecastEntries } = await import(LIB + "energy.js");
const hours = Array.from({ length: 24 }, (_, i) => new Date(2026, 11, 4, i));
const iso = (hh, mm = 0) => new Date(2026, 11, 4, hh, mm).toISOString();

test("the forecast lands in the hour it starts in, in kWh, entries add up", () => {
  const r = forecastBuckets({
    a: { wh_hours: { [iso(10)]: 800, [iso(11)]: 1200, [iso(10, 30)]: 100 } },
    b: { wh_hours: { [iso(11)]: 300 } },
  }, hours);
  assert.equal(r.length, 24);
  near(r[10], 0.9);
  near(r[11], 1.5);
  assert.equal(r[9], 0);
});

test("hours outside the day, other entries and nothing at all", () => {
  assert.equal(forecastBuckets({ a: { wh_hours: { [new Date(2026, 11, 5, 10).toISOString()]: 500 } } }, hours), null);
  assert.equal(forecastBuckets({}, hours), null);
  assert.equal(forecastBuckets(null, hours), null);
  const only = forecastBuckets({ a: { wh_hours: { [iso(12)]: 1000 } }, b: { wh_hours: { [iso(12)]: 500 } } }, hours, ["b"]);
  near(only[12], 0.5);
});

test("the forecast entries come from the solar sources", () => {
  assert.deepEqual(forecastEntries({ energy_sources: [
    { type: "solar", stat_energy_from: "sensor.pv", config_entry_solar_forecast: ["e1", "e2"] },
    { type: "solar", stat_energy_from: "sensor.pv2", config_entry_solar_forecast: ["e2"] },
    { type: "grid" },
  ] }), ["e1", "e2"]);
  assert.deepEqual(forecastEntries({ energy_sources: [{ type: "solar", stat_energy_from: "sensor.pv" }] }), []);
});

test("A269: a battery with a power sensor gets its own tile in the live row, charging or giving", async () => {
  const { batteryNow } = await import(LIB + "energy.js");
  const prefs = { energy_sources: [
    { type: "grid", stat_rate: "sensor.grid_w" },
    { type: "battery", stat_energy_from: "sensor.b_out", stat_rate: "sensor.b_w", stat_soc: "sensor.b_soc" },
  ] };
  const tiles = liveTiles({ meters: [{ name: "Grid", rate: "sensor.grid_w" }], solar: [] }, prefs);
  assert.deepEqual(tiles.map((x) => [x.kind, x.id]), [["house", undefined], ["grid", "sensor.grid_w"], ["battery", "sensor.b_w"]]);
  const w = (v, u = "W") => ({ state: String(v), attributes: { unit_of_measurement: u } });
  assert.deepEqual(batteryNow({ states: { "sensor.b_w": w(-600) } }, "sensor.b_w"), { dir: "ef_batt_charging", w: 600 });
  assert.deepEqual(batteryNow({ states: { "sensor.b_w": w(1.2, "kW") } }, "sensor.b_w"), { dir: "ef_batt_giving", w: 1200 });
  assert.equal(batteryNow({ states: { "sensor.b_w": w(0) } }, "sensor.b_w").dir, "ef_batt_idle");
  assert.equal(batteryNow({ states: {} }, "sensor.b_w"), null);
  // Without a power sensor: no tile.
  const noRate = { energy_sources: [prefs.energy_sources[0], { type: "battery", stat_energy_from: "sensor.b_out" }] };
  assert.ok(!liveTiles({ meters: [{ rate: "sensor.grid_w" }], solar: [] }, noRate).some((x) => x.kind === "battery"));
});
