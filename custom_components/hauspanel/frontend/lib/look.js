// The look (A138 to A140, mockup notes/mockups/hell-66.html): dark card colours, the glow edge for cards that are
// on, and the light mode. Only CSS variables change; the panel sets them in _applyLook().

/** Dark card colours (A139): tones that stand apart from every background, with light text on them. */
export const DARK_CARDS = {
  petrol: "#2f5d58", ink: "#33467a", bronze: "#6a4a22", moss: "#3f5a2c", wine: "#6a2f3f", steel: "#47566e", copper: "#6e3f2c", charcoal: "#4a4a50",
};

/** The light counterpart of each background (A140, section 6 of the mockup). */
export const LIGHT_BACKGROUNDS = {
  slate: "linear-gradient(160deg, #eef2f7, #dce4ee)",
  plum: "radial-gradient(120% 90% at 30% 20%, #fbf4f8 0%, #f2e7ee 45%, #e7d9e2 100%)",
  dusk: "radial-gradient(120% 90% at 30% 20%, #f4f3fc, #e0def1)",
  ocean: "radial-gradient(120% 90% at 30% 20%, #eef7fb, #d9e8f0)",
  ember: "radial-gradient(120% 90% at 30% 20%, #fcf2ef, #eedcd6)",
  forest: "radial-gradient(120% 90% at 30% 20%, #f2f7f1, #dde8dd)",
  aurora: "radial-gradient(120% 90% at 30% 20%, #eef8f5, #dde4ef)",
  graphite: "radial-gradient(120% 90% at 30% 20%, #f6f5f4, #e5e3e1)",
  glass: "radial-gradient(110% 90% at 70% 0%, #e4f0ff, #c4dbf8)",
};

export const THEMES = ["dark", "light", "auto"];

/**
 * Light or dark for this screen (device setting theme): "light", "dark" (default) or "auto", which follows
 * Home Assistant's own light or dark mode (hass.themes.darkMode).
 */
export function isLight(theme, haDark) {
  if (theme === "light") return true;
  if (theme === "auto") return haDark === false;
  return false;
}

const DARK_TEXT = "#2b2125";
const LIGHT_TEXT = "#f7efe9";

/**
 * The colours of cards that are on, as CSS variables:
 * - light mode with "fill": a tint of the highlight colour (variant A), dark text;
 * - "glow": the card stays glass, the edge and a glow carry the highlight colour (set in CSS);
 * - a dark card colour: that colour with light text;
 * - otherwise the light card colour as today.
 */
export function litVars({ cardColor, light = false, glow = false, cardColors = {} }) {
  const darkSoft = { "--hp-lit-soft0": "rgba(43,33,37,.08)", "--hp-lit-soft": "rgba(43,33,37,.1)", "--hp-lit-soft2": "rgba(43,33,37,.16)", "--hp-lit-knob": "rgba(43,33,37,.55)", "--hp-lit-main": DARK_TEXT, "--hp-lit-main-text": "#f7f1ea" };
  const lightSoft = { "--hp-lit-soft0": "rgba(255,255,255,.1)", "--hp-lit-soft": "rgba(255,255,255,.12)", "--hp-lit-soft2": "rgba(255,255,255,.22)", "--hp-lit-knob": "rgba(247,239,233,.65)", "--hp-lit-main": LIGHT_TEXT, "--hp-lit-main-text": DARK_TEXT };
  if (glow) {
    return light
      ? { "--hp-lit": "var(--hp-glass)", "--hp-lit-text": "var(--hp-text)", "--hp-lit-sub": "var(--hp-sub)", ...darkSoft }
      : { "--hp-lit": "var(--hp-glass)", "--hp-lit-text": "var(--hp-text)", "--hp-lit-sub": "var(--hp-sub)", ...lightSoft };
  }
  if (light) return { "--hp-lit": "color-mix(in srgb, var(--hp-accent) 26%, #ffffff)", "--hp-lit-text": "#1e2833", "--hp-lit-sub": "rgba(30,40,51,.6)", ...darkSoft };
  if (DARK_CARDS[cardColor]) return { "--hp-lit": DARK_CARDS[cardColor], "--hp-lit-text": LIGHT_TEXT, "--hp-lit-sub": "rgba(247,239,233,.66)", ...lightSoft };
  return { "--hp-lit": cardColors[cardColor] || cardColors.snow || "#ffffff", "--hp-lit-text": "#1e2833", "--hp-lit-sub": "rgba(30,40,51,.58)", ...darkSoft };
}

/**
 * Where Home Assistant serves an uploaded picture (#105). It serves it without a login, which is what
 * a wall tablet needs, and in only three sizes: 256x256, 512x512 and the original. Both square sizes
 * are far too small and the wrong shape for a background, so the original is the only one that fits
 * (homeassistant/components/image_upload, VALID_SIZES = {256, 512}, read at 2025.6.0). That is why the
 * settings ask for a small picture: the phone gets exactly what was uploaded.
 *
 * An id that is not one of Home Assistant's 32 hex characters gives null, so a stray setting can never
 * turn into a request to somewhere else.
 */
export const bgImageUrl = (id) => (/^[0-9a-f]{32}$/i.test(String(id || "")) ? `/api/image/serve/${id}/original` : null);

/**
 * The background of the panel: a picture of your own with a shade over it, or the gradient that was
 * chosen. The shade darkens under the dark look and lightens under the light one, so white text stays
 * readable on a bright photo and dark text on a dark one.
 */
export function backgroundOf(look, { light = false, dark = "", bright = "" } = {}) {
  const url = bgImageUrl(look?.bgImage);
  if (!url) return light ? bright : dark;
  const shade = light ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.45)";
  return `linear-gradient(${shade}, ${shade}), url("${url}") center / cover no-repeat`;
}
