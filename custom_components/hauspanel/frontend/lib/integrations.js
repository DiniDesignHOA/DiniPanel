// Integrations HausPanel reads on purpose (#78), for "Worth a look" in the settings: which of them are not set up
// yet, what they bring, and where to get them. Set up is read from hass.config.components (no admin needed), never
// from names. When HausPanel learns to read a new integration, add it here too (rule in CLAUDE.md, "Entwicklung").

/** [domain, name, area, HACS repository or null for Home Assistant's own]. What it brings is intg_<domain> in every language. */
export const KNOWN_INTEGRATIONS = [
  ["tankerkoenig", "Tankerkönig", "energy", null],
  ["evcc_intg", "evcc", "energy", "marq24/ha-evcc"],
  ["wattpilot", "Fronius Wattpilot", "energy", "mk-maddin/wattpilot-HA"],
  ["nibe_heatpump", "Nibe Heat Pump", "energy", null],
  ["frigate", "Frigate", "security", "blakeblackshear/frigate-hass-integration"],
  ["reolink", "Reolink", "security", null],
  ["dwd_weather_warnings", "DWD Weather Warnings", "security", null],
  ["nina", "NINA", "security", null],
  ["music_assistant", "Music Assistant", "media", null],
  ["immich", "Immich", "media", null],
  ["waste_collection_schedule", "Waste Collection Schedule", "household", "mampfes/hacs_waste_collection_schedule"],
  ["homeconnect_ws", "Home Connect Direct", "household", "Asmir1975/homeconnect_direct"],
  ["octoprint", "OctoPrint", "household", null],
  ["volkswagen_connect", "Volkswagen Connect", "car", "rafaelhutter/ha-volkswagen-connect"],
  ["stellantis_vehicles", "Stellantis Vehicles", "car", "andreadegiovine/homeassistant-stellantis-vehicles"],
  ["kia_uvo", "Kia Uvo / Hyundai Bluelink", "car", "Hyundai-Kia-Connect/kia_uvo"],
  ["toyota", "Toyota EU community integration", "car", "pytoyoda/ha_toyota"],
  ["skoda", "Škoda", "car", null],
];

export const INTG_AREAS = ["energy", "security", "media", "household", "car"];

/** The ones not set up and not put aside: [{ domain, name, area, repo }], in the order above. */
export function missingIntegrations(components, hidden = []) {
  const have = new Set(components || []);
  const skip = new Set(hidden || []);
  return KNOWN_INTEGRATIONS.filter(([d]) => !have.has(d) && !skip.has(d)).map(([domain, name, area, repo]) => ({ domain, name, area, repo }));
}

/**
 * The integrations put aside with the eye that are still not installed, so they can be brought back
 * (#78). One that has been set up since is simply gone from both lists — there is nothing to bring
 * back about an integration that is already there.
 */
export function asideIntegrations(components, hidden = []) {
  const have = new Set(components || []);
  const skip = new Set(hidden || []);
  return KNOWN_INTEGRATIONS.filter(([d]) => !have.has(d) && skip.has(d)).map(([domain, name, area, repo]) => ({ domain, name, area, repo }));
}

/** Where to get one: Home Assistant's add dialog (admins only) or the HACS repository on GitHub. */
export function integrationLink(it, isAdmin) {
  if (it.repo) return `https://github.com/${it.repo}`;
  return isAdmin ? `/config/integrations/dashboard/add?domain=${encodeURIComponent(it.domain)}` : null;
}
