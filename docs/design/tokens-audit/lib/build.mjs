/**
 * Builds every theme from `source` in themes.json:
 * 1. one 12-step OKLCH ramp per hue (lightness table per ramp kind and mode, chroma = peak x shape),
 *    gamut-mapped into sRGB by chroma reduction;
 * 2. semantic roles mapped onto ramp steps through ONE role map shared by every theme
 *    (that shared map is what guarantees theme parity).
 */
import { formatOklch, gamutMap, oklchInGamut, oklchToHex } from './color.mjs';

export const MODES = ['light', 'dark'];

/** Which ramps a theme has, where its hue/chroma come from, and which lightness table it uses. */
function rampDefs(source, theme, mode) {
  const shared = source.shared;
  return {
    neutral: { kind: 'neutral', h: theme.neutral[mode].h, c: theme.neutral[mode].c },
    primary: { kind: 'brand', ...theme.primary },
    accent: { kind: 'bright', ...theme.accent },
    trust: { kind: 'trust', ...shared.trust },
    success: { kind: 'brand', ...shared.success },
    warning: { kind: 'warning', ...shared.warning },
    danger: { kind: 'danger', ...shared.danger },
  };
}

function buildRamp(source, def, mode) {
  const lTable = source.lightness[def.kind][mode];
  const shape = def.kind === 'neutral' ? source.neutralChromaShape[mode] : source.chromaShape[mode];
  const darkFactor = def.darkFactor ?? source.darkChromaFactor;
  const peak = def.kind === 'neutral' ? def.c : def.c * (mode === 'dark' ? darkFactor : 1);
  return lTable.map((l, i) => {
    const mapped = gamutMap({ l, c: peak * shape[i], h: def.h });
    const oklch = { l: mapped.l, c: fitRounded(mapped), h: def.h };
    return { step: i + 1, oklch: formatOklch(oklch), hex: oklchToHex(oklch), clipped: mapped.clipped };
  });
}

/** Round chroma to the 3 decimals we publish, stepping down until the rounded value is still in sRGB. */
function fitRounded({ l, c, h }) {
  let rounded = Math.round(c * 1000) / 1000;
  while (rounded > 0 && !oklchInGamut({ l, c: rounded, h })) rounded = Math.round((rounded - 0.001) * 1000) / 1000;
  return rounded;
}

function resolveFixed(fixed, neutralHue) {
  const h = fixed.h === 'neutral' ? neutralHue : fixed.h;
  const oklch = { l: fixed.l, c: fixed.c, h };
  return { oklch: formatOklch(oklch), hex: fixed.hex ?? oklchToHex(oklch) };
}

function resolveRole(spec, ramps, neutralHue) {
  const base = spec.fixed
    ? { ...resolveFixed(spec.fixed, neutralHue), source: 'fixed' }
    : (() => {
        const entry = ramps[spec.ramp][spec.step - 1];
        return { oklch: entry.oklch, hex: entry.hex, source: `${spec.ramp}.${spec.step}` };
      })();
  return spec.alpha === undefined ? base : { ...base, alpha: spec.alpha };
}

export function buildTheme(source, themeId) {
  const theme = source.themes[themeId];
  const out = { name: theme.name, tier: theme.tier, default: Boolean(theme.default) };
  for (const mode of MODES) {
    const defs = rampDefs(source, theme, mode);
    const ramps = Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, buildRamp(source, d, mode)]));
    const roleMap = source.roleMap[mode];
    const roles = Object.fromEntries(
      Object.entries(roleMap).map(([role, spec]) => [role, resolveRole(spec, ramps, theme.neutral[mode].h)]),
    );
    out[mode] = { roles, ramps };
  }
  return out;
}

export function buildAll(source) {
  return Object.fromEntries(Object.keys(source.themes).map((id) => [id, buildTheme(source, id)]));
}
