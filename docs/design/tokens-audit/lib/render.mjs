/**
 * Markdown tables for the generated block of report.md. Everything in that block is computed;
 * nothing in it is typed by hand.
 */
import { apcaLc, contrast, maxChroma } from './color.mjs';
import { MODES } from './build.mjs';
import { CHROMA_CLASSES, DARK_SHIFT_ROLES, REQUIRED_ROLES } from './rules.mjs';

const f2 = (n) => n.toFixed(2);
const f3 = (n) => n.toFixed(3);
const mark = (pass) => (pass ? '' : ' ✗');
const row = (cells) => `| ${cells.join(' | ')} |`;
const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');

function columns(finals) {
  return finals.flatMap((p) => MODES.map((mode) => ({ p, mode, label: `${p.label} ${mode}` })));
}

function gateSummary(result) {
  const groups = [['Final set (3 themes)', result.finalRecords]];
  const ids = [...new Set(result.baselineRecords.map((r) => r.palette))];
  for (const id of ids) groups.push([id, result.baselineRecords.filter((r) => r.palette === id)]);
  const gates = [...new Set([...result.finalRecords, ...result.baselineRecords].map((r) => r.gate))];
  const rows = gates.map((g) => [g, ...groups.map(([, recs]) => {
    const rs = recs.filter((r) => r.gate === g);
    if (!rs.length) return '—';
    const fails = rs.filter((r) => !r.pass && !r.advisory).length;
    const adv = rs.filter((r) => !r.pass && r.advisory).length;
    return `${fails ? `**${fails} fail**` : 'pass'} / ${rs.length}${adv ? ` (${adv} adv.)` : ''}`;
  })]);
  return table(['Gate', ...groups.map(([n]) => n)], rows);
}

function baselineDefects(result) {
  const ids = [...new Set(result.baselineRecords.map((r) => r.palette))];
  return ids.map((id) => {
    const fails = result.baselineRecords.filter((r) => r.palette === id && !r.pass && !r.advisory);
    const lines = fails.map((r) => {
      const v = typeof r.value === 'number' ? f3(r.value) : r.value;
      const extra = r.worstVision ? ` (worst: ${r.worstVision})` : '';
      return `- ${r.mode} · ${r.gate} · ${r.subject}: ${v}${extra} — need ${r.need}`;
    });
    return `#### ${id}: ${fails.length} gate failures\n\n${lines.join('\n')}`;
  }).join('\n\n');
}

function roleTable(doc, finals, roles) {
  const cols = columns(finals);
  const map = doc.source.roleMap;
  const rows = roles.map((r) => {
    const src = MODES.map((m) => {
      const s = map[m][r];
      return s.fixed ? 'fixed' : `${s.ramp}.${s.step}`;
    });
    const step = src[0] === src[1] ? src[0] : `${src[0]} / ${src[1]}`;
    return [`\`${r}\``, step, ...cols.map(({ p, mode }) => {
      const v = p.modes[mode].roles[r];
      return `\`${v.hex}\`${v.alpha !== undefined ? ` @${v.alpha}` : ''}`;
    })];
  });
  return table(['Role', 'Ramp step (light / dark)', ...cols.map((c) => c.label)], rows);
}

function pairMatrix(result, finals, gate) {
  const cols = columns(finals);
  const recs = result.finalRecords.filter((r) => r.gate === gate);
  const subjects = [...new Set(recs.map((r) => r.subject))];
  const rows = subjects.map((s) => {
    const any = recs.find((r) => r.subject === s);
    return [s, any.use ?? '', ...cols.map(({ p, mode }) => {
      const r = recs.find((x) => x.subject === s && x.palette === p.id && x.mode === mode);
      return r ? `${f2(r.value)} · ${Math.round(Math.abs(r.lc))}${mark(r.pass)}` : '—';
    })];
  });
  return table(['Pair', 'Use', ...cols.map((c) => c.label)], rows);
}

function cvdMatrix(result, finals) {
  const cols = columns(finals);
  const recs = result.finalRecords.filter((r) => r.gate === 'cvd');
  const subjects = [...new Set(recs.map((r) => r.subject))];
  const rows = subjects.map((s) => {
    const any = recs.find((r) => r.subject === s);
    return [s, any.why, any.advisory ? 'advisory' : 'gate', ...cols.map(({ p, mode }) => {
      const r = recs.find((x) => x.subject === s && x.palette === p.id && x.mode === mode);
      return `${f3(r.value)} ${r.worstVision.slice(0, 4)}${mark(r.pass)}`;
    })];
  });
  return table(['Pair', 'Why', 'Type', ...cols.map((c) => c.label)], rows);
}

function parityTables(result, finals) {
  const recs = result.finalRecords.filter((r) => r.gate === 'parity' && r.role);
  const out = MODES.map((mode) => {
    const rs = recs.filter((r) => r.mode === mode);
    const max = Math.max(...rs.map((r) => r.value));
    const worst = rs.filter((r) => r.value > 1e-9).map((r) => `${r.role} ${f3(r.value)}`);
    return `- **${mode}**: ${rs.length} roles compared across ${finals.length} themes; max ΔL = ${f3(max)}${worst.length ? ` (${worst.join(', ')})` : ' (every role has identical L in every theme)'}.`;
  });
  const pairRecs = result.finalRecords.filter((r) => r.gate === 'wcag-text' || r.gate === 'wcag-non-text');
  const keys = [...new Set(pairRecs.map((r) => `${r.gate}|${r.mode}|${r.subject}`))];
  const spreads = keys.map((k) => {
    const [gate, mode, subject] = k.split('|');
    const vs = pairRecs.filter((r) => r.gate === gate && r.mode === mode && r.subject === subject).map((r) => r.value);
    return { gate, mode, subject, min: Math.min(...vs), max: Math.max(...vs) };
  }).sort((a, b) => (b.max - b.min) / b.min - (a.max - a.min) / a.min).slice(0, 10);
  const spreadTable = table(['Pair', 'Mode', 'Min across themes', 'Max across themes', 'Spread'],
    spreads.map((s) => [`${s.subject} (${s.gate === 'wcag-text' ? 'text' : 'non-text'})`, s.mode, f2(s.min), f2(s.max), `${(((s.max - s.min) / s.min) * 100).toFixed(1)}%`]));
  return `${out.join('\n')}\n\nLargest cross-theme contrast spreads (every value still passes):\n\n${spreadTable}`;
}

function perceptual(doc, finals) {
  const classRows = finals.flatMap((p) => MODES.map((mode) => {
    const roles = p.modes[mode].roles;
    const cells = Object.entries(CHROMA_CLASSES).map(([cls, def]) => {
      const cs = def.roles.filter((r) => roles[r]).map((r) => roles[r].lch.c);
      return `${f3(Math.max(...cs))} (≤ ${def.max})`;
    });
    return [`${p.label} ${mode}`, ...cells];
  }));
  const classTable = table(['Theme', ...Object.keys(CHROMA_CLASSES).map((c) => `max C ${c}`)], classRows);
  const shiftRows = finals.flatMap((p) => DARK_SHIFT_ROLES.map((r) => {
    const a = p.modes.light.roles[r].lch;
    const b = p.modes.dark.roles[r].lch;
    return [p.label, r, `${f3(a.l)} → ${f3(b.l)}`, `${f3(a.c)} → ${f3(b.c)} (×${f2(b.c / a.c)})`];
  }));
  const shiftTable = table(['Theme', 'Role', 'L light → dark', 'C light → dark'], shiftRows);
  const elevRows = finals.map((p) => {
    const d = p.modes.dark.roles;
    const l = p.modes.light.roles;
    return [p.label, `${f3(l.ground.lch.l)} / C ${f3(l.ground.lch.c)} / h ${l.ground.lch.h.toFixed(0)}`,
      `${f3(d.ground.lch.l)} / C ${f3(d.ground.lch.c)} / h ${d.ground.lch.h.toFixed(0)}`,
      `${f3(d.ground.lch.l)} → ${f3(d.surface.lch.l)} → ${f3(d.raised.lch.l)}`];
  });
  const elevTable = table(['Theme', 'Light ground L / C / h', 'Dark ground L / C / h', 'Dark ground → surface → raised'], elevRows);
  return `Chroma budget per role class:\n\n${classTable}\n\nDark mode shift (lighter, lower chroma):\n\n${shiftTable}\n\nGrounds and dark elevation:\n\n${elevTable}`;
}

function scrimSection(doc, result, finals) {
  const recs = result.finalRecords.filter((r) => r.gate === 'media-scrim');
  const stops = doc.source.mediaScrim.stops.map((s) => `${s.position * 100}% → α ${s.alpha}`).join(', ');
  const rows = finals.flatMap((p) => MODES.map((mode) => {
    const need = recs.find((r) => r.palette === p.id && r.mode === mode && r.advisory);
    const got = recs.find((r) => r.palette === p.id && r.mode === mode && !r.advisory);
    return [`${p.label} ${mode}`, `\`${p.modes[mode].roles.scrim.hex}\``, f2(need.value), `${f2(got.value)} · Lc ${Math.round(Math.abs(got.lc))}${mark(got.pass)}`];
  }));
  return `Gradient (bottom-up, from \`scrim\`): ${stops}. Text sits only at ≥ ${doc.source.mediaScrim.textZoneStart * 100}% (the bottom 35%).\n\n${table(['Theme', 'scrim', 'Min α for 4.5:1 over a #FFFFFF pixel', 'onMedia over white pixel at text-zone α'], rows)}`;
}

function gamutSection(finals) {
  const roles = ['primary', 'accent', 'trust', 'success', 'warning', 'danger'];
  const rows = finals.flatMap((p) => MODES.flatMap((mode) => roles.map((r) => {
    const { l, c, h } = p.modes[mode].roles[r].lch;
    return [`${p.label} ${mode}`, r, f3(c), f3(maxChroma(l, h)), f3(maxChroma(l, h, 'p3'))];
  })));
  return table(['Theme', 'Role', 'C used', 'sRGB max C at this L/h', 'Display P3 max C'], rows);
}

function apcaAdvisories(result) {
  const recs = result.finalRecords.filter((r) => r.gate === 'apca-advisory' && !r.pass);
  const keys = [...new Set(recs.map((r) => `${r.mode}|${r.subject}`))];
  const rows = keys.map((k) => {
    const [mode, subject] = k.split('|');
    const vs = recs.filter((r) => r.mode === mode && r.subject === subject).map((r) => r.value);
    return [subject, mode, `${Math.round(Math.min(...vs))}–${Math.round(Math.max(...vs))}`];
  });
  return rows.length ? table(['Pair', 'Mode', '|Lc| across themes'], rows) : 'None.';
}

function spotChecks() {
  const checks = [
    ['White on today\'s gold accent', '#FFFFFF', '#B07F0A'],
    ['Today\'s ink on today\'s gold (what the Signal button uses)', '#15172A', '#B07F0A'],
    ['White on today\'s terracotta primary', '#FFFFFF', '#C2412D'],
    ['White knob on today\'s dark primary (switch on)', '#FFFFFF', '#E8735E'],
    ['Notification / ErrorBoundary indigo #6366F1 with white', '#FFFFFF', '#6366F1'],
  ];
  return table(['Spot check', 'fg', 'bg', 'WCAG', '|Lc|'], checks.map(([n, fg, bg]) =>
    [n, `\`${fg}\``, `\`${bg}\``, f2(contrast(fg, bg)), String(Math.round(Math.abs(apcaLc(fg, bg))))]));
}

export function renderReportBlock(doc, result, exitCode) {
  const finals = result.finals;
  const keyRoles = ['ground', 'surface', 'ink', 'primary', 'onPrimary', 'accent', 'onAccent', 'danger'];
  const fails = result.finalRecords.filter((r) => !r.pass && !r.advisory).length;
  return [
    `_Generated by \`node audit.mjs --report\` from themes.json. Do not edit by hand._`,
    `**Run result: ${result.finalRecords.length} checks on the final set, ${fails} gate failures, exit code ${exitCode}.**`,
    '### G1. Gate summary', gateSummary(result),
    '### G2. Baseline spot checks', spotChecks(),
    '### G3. Baseline defects (every failing gate check)', baselineDefects(result),
    '### G4. Final key colours', roleTable(doc, finals, keyRoles),
    '### G5. Final text contrast (WCAG ratio · APCA |Lc|; ✗ = fail)', pairMatrix(result, finals, 'wcag-text'),
    '### G6. Final non-text contrast (WCAG ratio · APCA |Lc|, need 3:1)', pairMatrix(result, finals, 'wcag-non-text'),
    '### G7. APCA advisories (below Lc 60; WCAG passes, see report §4.3)', apcaAdvisories(result),
    '### G8. Colour-vision deficiency (min ΔE-OK over normal, protan, deutan, tritan; need ≥ 0.08)', cvdMatrix(result, finals),
    '### G9. Theme parity', parityTables(result, finals),
    '### G10. Perceptual consistency', perceptual(doc, finals),
    '### G11. Photo scrim', scrimSection(doc, result, finals),
    '### G12. Gamut and P3 headroom (all roles are in sRGB; P3 is not used on purpose)', gamutSection(finals),
    `### G13. Every role, every theme (${REQUIRED_ROLES.length} roles)`, roleTable(doc, finals, REQUIRED_ROLES),
  ].join('\n\n');
}

