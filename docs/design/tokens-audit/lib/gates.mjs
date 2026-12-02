/**
 * Gates for one palette (one theme, both modes). Every check returns records:
 * { gate, mode, subject, value, need, pass, advisory }
 * Advisory records are reported but never fail the run.
 */
import {
  apcaLc, composite, contrast, deltaEOK, hueDistance, oklchInGamut, VISIONS,
} from './color.mjs';
import * as R from './rules.mjs';

const fmt = (n, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : String(n));
const rec = (gate, mode, subject, value, need, pass, advisory = false) => ({
  gate, mode, subject, value, need, pass, advisory,
});

function hasAll(roles, names) {
  return names.every((n) => roles[n]);
}

export function completeness(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) => {
    const missing = R.REQUIRED_ROLES.filter((r) => !roles[r]);
    return [rec('completeness', mode, `${R.REQUIRED_ROLES.length} required roles`,
      missing.length ? `missing ${missing.length}: ${missing.join(', ')}` : 'all present', 'all present',
      missing.length === 0)];
  });
}

function pairRecords(p, pairs, gate, min) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) =>
    pairs.filter((pr) => hasAll(roles, [pr.fg, pr.bg])).map((pr) => {
      const ratio = contrast(roles[pr.fg].hex, roles[pr.bg].hex);
      const lc = apcaLc(roles[pr.fg].hex, roles[pr.bg].hex);
      return { ...rec(gate, mode, `${pr.fg} on ${pr.bg}`, ratio, min, ratio >= min), lc, use: pr.use,
        fg: pr.fg, bg: pr.bg };
    }));
}

export const textContrast = (p) => pairRecords(p, R.TEXT_PAIRS, 'wcag-text', 4.5);
export const nonTextContrast = (p) => pairRecords(p, R.NON_TEXT_PAIRS, 'wcag-non-text', 3);

export function apca(p) {
  const body = Object.entries(p.modes).flatMap(([mode, { roles }]) =>
    R.APCA_BODY.filter((pr) => hasAll(roles, [pr.fg, pr.bg])).map((pr) => {
      const lc = Math.abs(apcaLc(roles[pr.fg].hex, roles[pr.bg].hex));
      return rec('apca-body', mode, `${pr.fg} on ${pr.bg}`, lc, R.APCA_BODY_MIN, lc >= R.APCA_BODY_MIN);
    }));
  const other = Object.entries(p.modes).flatMap(([mode, { roles }]) =>
    R.TEXT_PAIRS.filter((pr) => pr.fg !== 'ink' && hasAll(roles, [pr.fg, pr.bg])).map((pr) => {
      const lc = Math.abs(apcaLc(roles[pr.fg].hex, roles[pr.bg].hex));
      return rec('apca-advisory', mode, `${pr.fg} on ${pr.bg}`, lc, R.APCA_OTHER_MIN, lc >= R.APCA_OTHER_MIN, true);
    }));
  return [...body, ...other];
}

export function softContrast(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) => {
    const out = [];
    if (hasAll(roles, ['ink', 'ground'])) {
      const r = contrast(roles.ink.hex, roles.ground.hex);
      const [lo, hi] = R.BODY_CONTRAST_RANGE;
      out.push(rec('soft-contrast', mode, 'ink on ground within soft band', r, `${lo}–${hi}`, r >= lo && r <= hi));
    }
    const pure = Object.entries(roles)
      .filter(([n, v]) => n !== 'onMedia' && ['#FFFFFF', '#000000'].includes(v.hex.toUpperCase()))
      .map(([n]) => n);
    out.push(rec('soft-contrast', mode, 'no pure #FFFFFF / #000000 (photo text exempt)',
      pure.length ? pure.join(', ') : 'none', 'none', pure.length === 0));
    return out;
  });
}

export function cvd(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) =>
    R.CVD_PAIRS.filter((pr) => hasAll(roles, [pr.a, pr.b])).map((pr) => {
      const per = Object.fromEntries(VISIONS.map((v) => [v, deltaEOK(roles[pr.a].hex, roles[pr.b].hex, v)]));
      const [worstVision, worst] = Object.entries(per).sort((x, y) => x[1] - y[1])[0];
      return { ...rec('cvd', mode, `${pr.a} vs ${pr.b}`, worst, R.CVD_MIN, worst >= R.CVD_MIN, !pr.gate),
        per, worstVision, why: pr.why };
    }));
}

function classOf(role) {
  return Object.entries(R.CHROMA_CLASSES).find(([, cls]) => cls.roles.includes(role))?.[0];
}

export function chromaBudget(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) =>
    Object.entries(roles).filter(([n]) => n !== 'onMedia' && classOf(n)).map(([n, v]) => {
      const cls = classOf(n);
      const max = R.CHROMA_CLASSES[cls].max;
      return rec('chroma-budget', mode, `${n} (${cls})`, v.lch.c, `≤ ${max}`, v.lch.c <= max + 1e-4);
    }));
}

export function neutralTemperature(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) => {
    if (!roles.ground) return [];
    const ref = p.modes[mode].neutralHue ?? roles.ground.lch.h;
    return R.CHROMA_CLASSES.surface.roles
      .filter((n) => roles[n] && roles[n].lch.c >= R.NEUTRAL_HUE_MIN_CHROMA)
      .map((n) => {
        const d = hueDistance(roles[n].lch.h, ref);
        return rec('temperature', mode, `${n} hue vs neutral hue ${fmt(ref, 0)}°`, d,
          `≤ ${R.NEUTRAL_HUE_TOLERANCE}°`, d <= R.NEUTRAL_HUE_TOLERANCE);
      });
  });
}

export function groundAndElevation(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) => {
    const out = [];
    const band = R.GROUND_BANDS[mode];
    if (roles.ground) {
      const { l, c } = roles.ground.lch;
      out.push(rec('ground', mode, 'ground lightness', l, `${band.l[0]}–${band.l[1]}`, l >= band.l[0] && l <= band.l[1]));
      out.push(rec('ground', mode, 'ground chroma', c, `≤ ${band.cMax}`, c <= band.cMax + 1e-4));
    }
    if (mode === 'dark' && hasAll(roles, ['ground', 'surface', 'raised'])) {
      const [lo, hi] = R.DARK_ELEVATION_STEP;
      const s = roles.surface.lch.l - roles.ground.lch.l;
      const r = roles.raised.lch.l - roles.surface.lch.l;
      out.push(rec('ground', mode, 'surface − ground (elevation by lightness)', s, `${lo}–${hi}`, s >= lo - 1e-3 && s <= hi + 1e-3));
      out.push(rec('ground', mode, 'raised − surface', r, `${lo}–${hi}`, r >= lo - 1e-3 && r <= hi + 1e-3));
    }
    if (mode === 'light' && hasAll(roles, ['ground', 'surface'])) {
      const d = roles.surface.lch.l - roles.ground.lch.l;
      out.push(rec('ground', mode, 'surface lifts off ground (surface L > ground L)', d, '> 0', d > 0));
    }
    return out;
  });
}

export function darkShift(p) {
  const { light, dark } = p.modes;
  if (!light || !dark) return [];
  return R.DARK_SHIFT_ROLES.filter((n) => light.roles[n] && dark.roles[n]).flatMap((n) => {
    const a = light.roles[n].lch;
    const b = dark.roles[n].lch;
    const ratio = a.c > 1e-4 ? b.c / a.c : 0;
    return [
      rec('dark-shift', 'dark', `${n} lighter in dark (ΔL)`, b.l - a.l, '> 0', b.l > a.l),
      rec('dark-shift', 'dark', `${n} chroma dark/light`, ratio, `≤ ${R.DARK_CHROMA_MAX_RATIO}`, ratio <= R.DARK_CHROMA_MAX_RATIO + 1e-3),
    ];
  });
}

export function vibration(p) {
  const dark = p.modes.dark;
  if (!dark) return [];
  return Object.entries(dark.roles).filter(([n]) => n !== 'onMedia').map(([n, v]) => {
    const max = classOf(n) === 'signal' ? R.DARK_VIBRATION_MAX.signal : R.DARK_VIBRATION_MAX.default;
    return rec('vibration', 'dark', `${n} chroma on dark`, v.lch.c, `≤ ${max}`, v.lch.c <= max + 1e-4);
  });
}

export function redReserved(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) =>
    Object.entries(roles).filter(([n]) => classOf(n) !== 'signal' && n !== 'onMedia').map(([n, v]) => {
      const redLike = hueDistance(v.lch.h, 27) <= 15 && v.lch.c > 0.12;
      return rec('red-reserved', mode, `${n} is not a saturated red`,
        `h ${fmt(v.lch.h, 0)} C ${fmt(v.lch.c, 3)}`, 'not (h 12–42 and C > 0.12)', !redLike);
    }));
}

export function gamut(p) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) =>
    Object.entries(roles).map(([n, v]) => {
      const ok = oklchInGamut(v.lch);
      return rec('gamut', mode, `${n} in sRGB`, ok ? 'yes' : 'no', 'yes', ok);
    }));
}

export function mediaScrim(p, scrimSpec) {
  return Object.entries(p.modes).flatMap(([mode, { roles }]) => {
    if (!hasAll(roles, ['onMedia', 'scrim'])) return [];
    const zone = scrimSpec ? scrimSpec.stops.filter((s) => s.position >= scrimSpec.textZoneStart) : [];
    const minAlpha = Math.min(...zone.map((s) => s.alpha));
    let need = 0;
    while (need < 1 && contrast(roles.onMedia.hex, composite(roles.scrim.hex, need, '#FFFFFF')) < 4.5) need += 0.01;
    const out = [rec('media-scrim', mode, 'minimum scrim alpha over a white pixel for 4.5:1', need, '—', true, true)];
    if (scrimSpec) {
      const worst = composite(roles.scrim.hex, minAlpha, '#FFFFFF');
      const r = contrast(roles.onMedia.hex, worst);
      out.push({ ...rec('media-scrim', mode, `onMedia over white photo pixel, text zone alpha ${minAlpha}`, r, 4.5, r >= 4.5),
        lc: apcaLc(roles.onMedia.hex, worst) });
    } else {
      out.push(rec('media-scrim', mode, 'gradient stops for text on photos specified', 'no', 'yes', false));
    }
    return out;
  });
}

export function runPaletteGates(p, opts = {}) {
  const checks = [
    completeness(p), textContrast(p), nonTextContrast(p), apca(p), softContrast(p), cvd(p),
    chromaBudget(p), neutralTemperature(p), groundAndElevation(p), darkShift(p), vibration(p),
    redReserved(p), gamut(p), mediaScrim(p, opts.scrimSpec),
  ];
  return checks.flat().map((r) => ({ ...r, palette: p.id }));
}
