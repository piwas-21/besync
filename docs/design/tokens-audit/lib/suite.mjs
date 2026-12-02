/**
 * Cross-theme gates (parity, source consistency, app coverage, ramp sanity) and palette normalisation.
 */
import { readFileSync, existsSync } from 'node:fs';
import { hexToOklch, parseOklch } from './color.mjs';
import { buildAll, MODES } from './build.mjs';
import { runPaletteGates } from './gates.mjs';
import { PARITY_MAX_DL, REQUIRED_ROLES } from './rules.mjs';

const rec = (gate, mode, subject, value, need, pass, palette = 'all themes') => ({
  gate, mode, subject, value, need, pass, advisory: false, palette,
});

/** themes.json theme -> { id, label, modes: { light: { roles, neutralHue } } } */
export function normaliseFinal(id, theme, source) {
  const modes = Object.fromEntries(MODES.map((mode) => [mode, {
    neutralHue: source.themes[id].neutral[mode].h,
    roles: Object.fromEntries(Object.entries(theme[mode].roles).map(([n, v]) => [n, {
      hex: v.hex, lch: parseOklch(v.oklch), alpha: v.alpha, source: v.source,
    }])),
  }]));
  return { id, label: theme.name, modes };
}

export function normaliseBaseline(b) {
  const modes = Object.fromEntries(Object.entries(b.modes).map(([mode, roles]) => [mode, {
    roles: Object.fromEntries(Object.entries(roles).map(([n, v]) => {
      const hex = typeof v === 'string' ? v : v.hex;
      return [n, { hex, lch: hexToOklch(hex), alpha: typeof v === 'string' ? undefined : v.alpha }];
    })),
  }]));
  return { id: b.id, label: b.label, modes };
}

function parity(palettes) {
  return MODES.flatMap((mode) => {
    const keySets = palettes.map((p) => Object.keys(p.modes[mode].roles).sort().join(','));
    const sameKeys = keySets.every((k) => k === keySets[0]);
    const out = [rec('parity', mode, 'identical role set in every theme', sameKeys ? 'yes' : 'no', 'yes', sameKeys)];
    for (const role of REQUIRED_ROLES) {
      const ls = palettes.map((p) => p.modes[mode].roles[role]?.lch.l).filter((l) => l !== undefined);
      if (ls.length !== palettes.length) continue;
      const dl = Math.max(...ls) - Math.min(...ls);
      out.push({ ...rec('parity', mode, `${role} L spread across themes`, dl, `≤ ${PARITY_MAX_DL}`, dl <= PARITY_MAX_DL + 1e-6),
        role, ls });
    }
    return out;
  });
}

function sourceConsistency(doc) {
  const rebuilt = buildAll(doc.source);
  const same = JSON.stringify(rebuilt) === JSON.stringify(doc.themes);
  return [rec('consistency', 'both', 'themes == build(source) (no hand edits, mapping applied identically)',
    same ? 'yes' : 'no — run `node audit.mjs --build`', 'yes', same)];
}

function appCoverage(doc, colorsTsPath) {
  const out = [];
  let appRoles = [];
  if (existsSync(colorsTsPath)) {
    const src = readFileSync(colorsTsPath, 'utf8');
    const block = /interface ColorRoles\s*\{([\s\S]*?)\n\}/.exec(src)?.[1] ?? '';
    appRoles = [...block.matchAll(/^\s+(\w+):\s*string;/gm)].map((m) => m[1]);
  }
  out.push(rec('app-coverage', 'both', `app roles read from colors.ts`, appRoles.length, '> 0', appRoles.length > 0));
  const map = doc.source.appRoleMap;
  const roles = doc.source.roleMap.light;
  const unmapped = appRoles.filter((r) => !map[r] || !roles[map[r]]);
  out.push(rec('app-coverage', 'both', 'every ColorRoles key maps to a DS 2.0 role',
    unmapped.length ? `unmapped: ${unmapped.join(', ')}` : `all ${appRoles.length} mapped`, 'all mapped', unmapped.length === 0));
  return out;
}

function rampSanity(doc) {
  return Object.entries(doc.themes).flatMap(([id, t]) => MODES.flatMap((mode) =>
    Object.entries(t[mode].ramps).map(([name, steps]) => {
      const ls = steps.map((s) => parseOklch(s.oklch).l);
      const dir = Math.sign(ls[ls.length - 1] - ls[0]);
      const mono = ls.every((l, i) => i === 0 || Math.sign(l - ls[i - 1]) === dir);
      const clipped = steps.filter((s) => s.clipped).map((s) => s.step);
      return rec('ramps', mode, `${name} ramp monotonic in L${clipped.length ? ` (chroma gamut-reduced at steps ${clipped.join(',')})` : ''}`,
        mono ? 'yes' : 'no', 'yes', mono, id);
    })));
}

export function runSuite(doc, { colorsTsPath, baselines }) {
  const finals = Object.entries(doc.themes).map(([id, t]) => normaliseFinal(id, t, doc.source));
  const scrimSpec = doc.source.mediaScrim;
  const finalRecords = [
    ...finals.flatMap((p) => runPaletteGates(p, { scrimSpec })),
    ...parity(finals),
    ...sourceConsistency(doc),
    ...appCoverage(doc, colorsTsPath),
    ...rampSanity(doc),
  ];
  const baselineRecords = baselines.map(normaliseBaseline).flatMap((p) => runPaletteGates(p, {}));
  return { finals, finalRecords, baselineRecords };
}
