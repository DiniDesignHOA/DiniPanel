// Light popups (A256, #181): in light mode the popups and the settings turn light too, without touching a single
// rule of the dark design. The stylesheet was written for a dark sheet, with many fixed colours in it (white at some
// opacity for glass, lines and tracks, a warm white for text). At load, this module reads the stylesheet and writes
// a light twin of every rule that carries such a colour, scoped to a sheet in light mode: white glass becomes the
// dark ink of light mode at a little less opacity, the warm white text becomes that ink. Rules for pictures stay
// as they are (camera, player cover, the washing machine's drum, the printer's view, the weather sky …), and so do
// the special popups that keep their dark design until they get their own light look (A257): a sheet with the class
// keep-dark (set in openSheet). Dark mode is never touched: every new rule needs data-theme="light".

/** The sheets that stay dark in light mode for now (A256), as the class their openSheet call gives them. */
export const KEEP_DARK = ["weather", "energyflow", "solar", "heatpump", "wallbox", "car", "pool", "vacuum", "xmas", "xmas-intro", "baby", "player", "camera"];

/** Rules that draw on pictures or graphics keep their colours: their first class starts like one of these. */
const PICTURE = /^\.(hp-(cam|vis-|player-art|rc-|browse-thumb|wx-|pool|sol-|app-(glass|bubble|tumble)|pr-(media|badge)|ov-sun|photo|saver|nv|camfull|wfx|bg-|roomcard|ph-room|dots|dot\b|cat\b|cat-|sumcard|onpill|root))|\.has-art\b/;

const INK = "43,33,37";
const round = (x) => Math.round(x * 1000) / 1000;
/** White glass of opacity a on a dark sheet, as ink on a light one: a little lighter, never invisible. */
export const inkAlpha = (a) => round(Math.max(0.03, Math.min(0.5, a * 0.6)));
/** From this opacity on white is a white button or knob, not glass: it stays white. */
const SOLID = 0.6;

/** One declaration block in light mode; null when nothing in it changes. */
export function lightBody(body) {
  let out = body
    .replace(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([\d.]+)\s*\)/g, (m, a) => (Number(a) >= SOLID ? m : `rgba(${INK},${inkAlpha(Number(a))})`))
    .replace(/rgba\(\s*247\s*,\s*239\s*,\s*233\s*,\s*([\d.]+)\s*\)/g, (_, a) => `rgba(${INK},${a})`)
    .replace(/#f7efe9\b/gi, "#2b2125")
    // The settings window has a cool tone of its own (#eef2f6 on #223042).
    .replace(/rgba\(\s*238\s*,\s*242\s*,\s*246\s*,\s*([\d.]+)\s*\)/g, (_, a) => `rgba(${INK},${a})`)
    .replace(/(color\s*:\s*)#eef2f6\b/gi, "$1#2b2125")
    .replace(/linear-gradient\(180deg,\s*#223042,\s*#19222f\)/gi, "linear-gradient(180deg, #fcf9fa, #f5eef2)")
    .replace(/rgba\(\s*8\s*,\s*12\s*,\s*18\s*,\s*([\d.]+)\s*\)/g, (_, a) => `rgba(70,50,62,${round(Number(a) * 0.5)})`)
    // Deep black shadows under a sheet are soft on a light ground; black over a picture stays.
    .replace(/(box-shadow\s*:[^;]*?)rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*([\d.]+)\s*\)/g, (_, pre, a) => `${pre}rgba(70,50,62,${round(Number(a) * 0.5)})`)
    .replace(/(background(?:-color)?\s*:\s*)#1e1a1f\b/gi, "$1#fcf9fa")
    .replace(/rgba\(\s*20\s*,\s*10\s*,\s*18\s*,\s*([\d.]+)\s*\)/g, (_, a) => `rgba(70,50,62,${round(Number(a) * 0.5)})`);
  if (out === body) return null;
  // Only the declarations that changed, so nothing else of the rule is repeated.
  const before = body.split(";").map((d) => d.trim());
  const after = out.split(";").map((d) => d.trim());
  const changed = after.filter((d, i) => d && d !== before[i]);
  return changed.length ? changed.join("; ") : null;
}

/** A selector of the stylesheet, scoped to a light sheet: each part inside it, or the sheet itself. */
// The scope sits in :where(), so a twin weighs exactly what its rule weighs: written after the stylesheet it wins over
// that rule, and a more specific rule (a switch that is on, a chip that is active) still wins over it.
export function lightSelector(sel) {
  const scope = ':where(.hp-root[data-theme="light"] .hp-layer)';
  const sheet = ':where(.hp-root[data-theme="light"] .hp-layer .hp-sheet:not(.keep-dark))';
  return sel.split(",").map((part) => part.trim()).filter(Boolean).map((p) => {
    if (/^\.hp-sheet(?![\w-])/.test(p)) return `${scope} ${p.replace(/^\.hp-sheet/, ".hp-sheet:where(:not(.keep-dark))")}`;
    if (/^\.hp-(backdrop|toast)(?![\w-])/.test(p)) return `${scope} ${p}`;
    if (/^\.hp-layer(?![\w-])/.test(p)) return `:where(.hp-root[data-theme="light"]) ${p}`;
    return `${sheet} ${p}`;
  }).join(", ");
}

/** The light twin of a whole stylesheet (top-level rules; media queries are taken over with their rules). */
export function lightSheetCss(css) {
  const out = [];
  const walk = (text, wrap) => {
    const re = /([^{}]+)\{([^{}]*)\}|(@(?:media|container|supports)[^{]+)\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g;
    let m;
    while ((m = re.exec(text))) {
      if (m[3]) { walk(m[4], m[3].trim()); continue; }
      const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
      if (!sel || sel.startsWith("@") || sel.includes(":host") || sel.includes("data-theme") || sel.includes("@keyframes")) continue;
      if (/^(from|to|\d+%)/.test(sel)) continue;
      const parts = sel.split(",").map((s) => s.trim()).filter((s) => !PICTURE.test(s));
      if (!parts.length) continue;
      const body = lightBody(m[2]);
      if (!body) continue;
      const rule = `${lightSelector(parts.join(", "))} { ${body}; }`;
      out.push(wrap ? `${wrap} { ${rule} }` : rule);
    }
  };
  walk(css.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ""), null);
  return out.join("\n");
}

/** The variables of a light sheet, and the dark ones back for the sheets that keep their dark design. */
export const LIGHT_SHEET_VARS = `
.hp-root[data-theme="light"] .hp-layer {
  --hp-text: #2b2125; --hp-sub: rgba(43,33,37,.6); --hp-faint: rgba(43,33,37,.42);
  --hp-glass: rgba(43,33,37,.035); --hp-glass-2: rgba(43,33,37,.07); --hp-border: rgba(43,33,37,.08);
  --hp-active: #2b2125; --hp-active-text: #fbf6f3; --hp-sheet: #fcf9fa; --hp-veil: rgba(70,50,62,.28); color: var(--hp-text); }
.hp-root[data-theme="light"] .hp-layer .hp-sheet:not(.keep-dark) { box-shadow: 0 30px 80px rgba(70,50,62,.28); }
.hp-root[data-theme="light"] .hp-layer .hp-sheet.keep-dark {
  --hp-text: #f7efe9; --hp-sub: rgba(247,239,233,.62); --hp-faint: rgba(247,239,233,.42);
  --hp-glass: rgba(255,255,255,.075); --hp-glass-2: rgba(255,255,255,.13); --hp-border: rgba(255,255,255,.13);
  --hp-active: #f7f1ea; --hp-active-text: #2b2125; --hp-sheet: #1e1a1f; color: var(--hp-text); }
`;
