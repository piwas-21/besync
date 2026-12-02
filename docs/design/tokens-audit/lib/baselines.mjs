/**
 * Baselines audited with the same gates as the final set (they never affect the exit code):
 * - today's app palette (apps/mobile/src/design/tokens/palette.ts + colors.ts, 2026-12-02), mapped to DS 2.0 role names;
 * - the proposal in docs/design/design-system-2.0.md §3 (Directions A, B, C).
 * Roles the source does not define are left out (the completeness gate reports them). Roles marked
 * ASSUMED are the most plausible reading of the source and are listed in the report.
 */

const todayLight = {
  ground: '#F7F5F1', surface: '#FFFFFF', surfaceMuted: '#F7F5F1',
  line: '#E6E2DA', lineStrong: '#CFC9BE', control: '#8A8377', controlKnob: '#FFFFFF', controlKnobOn: '#FFFFFF',
  ink: '#15172A', inkSoft: '#4A4D63', inkMuted: '#6B6E82', inverse: '#15172A', onInverse: '#F7F5F1',
  primary: '#C2412D', primaryPressed: '#9E3323', onPrimary: '#FFFFFF', primarySoft: '#FBE9E4',
  onPrimarySoft: '#9E3323', link: '#C2412D',
  accent: '#B07F0A', onAccent: '#15172A',
  trust: '#1E6B5E', trustSoft: '#E2F1EC', onTrustSoft: '#1E6B5E',
  successSoft: '#E2F1EC', onSuccessSoft: '#1E6B5E',
  warnSoft: '#FFF6E5', onWarnSoft: '#5A4310',
  danger: '#B3261E', dangerSoft: '#FDECEA', onDanger: '#FFFFFF', dangerText: '#B3261E', onDangerSoft: '#B3261E',
  overlay: { hex: '#15172A', alpha: 0.5 }, shadow: '#15172A', scrim: '#0B0C16', onMedia: '#FFFFFF',
};

const todayDark = {
  ground: '#121320', surface: '#1C1D2C', surfaceMuted: '#252740',
  line: '#2E3048', lineStrong: '#464963', control: '#767A93', controlKnob: '#FFFFFF', controlKnobOn: '#FFFFFF',
  ink: '#F3F1EC', inkSoft: '#B9BACB', inkMuted: '#A0A2B6', inverse: '#F3F1EC', onInverse: '#121320',
  primary: '#E8735E', primaryPressed: '#F08C79', onPrimary: '#15172A', primarySoft: '#3A1F1C',
  onPrimarySoft: '#F6BFB3', link: '#E8735E',
  accent: '#E3B341', onAccent: '#15172A',
  trust: '#6FCDB8', trustSoft: '#12332D', onTrustSoft: '#6FCDB8',
  successSoft: '#12332D', onSuccessSoft: '#6FCDB8',
  warnSoft: '#3A2E12', onWarnSoft: '#F2D9A0',
  danger: '#F2877E', dangerSoft: '#3A1B19', onDanger: '#1A0B0A', dangerText: '#F2877E', onDangerSoft: '#F2877E',
  overlay: { hex: '#000000', alpha: 0.65 }, shadow: '#15172A', scrim: '#0B0C16', onMedia: '#FFFFFF',
};

/** design-system-2.0.md §3 tables, verbatim. */
const PROPOSAL_TABLES = {
  A: {
    light: ['#FAF6F1', '#FFFDFA', '#E3DDD5', '#27201B', '#544B45', '#756D67', '#A9573D', '#FAE2D8', '#C69D63', '#397059', '#B6322D'],
    dark: ['#14110E', '#201B17', '#352F2B', '#EBE7E2', '#C2BDB7', '#97918A', '#DA8F72', '#3F271E', '#D9B982', '#84BCA3', '#EB827B'],
  },
  B: {
    light: ['#F8F6EE', '#FEFDFA', '#DDDFD7', '#172425', '#425050', '#657271', '#297163', '#D8EEE5', '#DEA279', '#297163', '#B6322D'],
    dark: ['#0C1313', '#151E1E', '#283333', '#E9E8E2', '#BFBEB5', '#929389', '#7ABAA8', '#19342E', '#E5B28A', '#7ABAA8', '#EB827B'],
  },
  C: {
    light: ['#FAF5F8', '#FFFDFE', '#E3DBE0', '#261F28', '#524A54', '#736B75', '#7E4566', '#F5E2EC', '#E2A989', '#397059', '#B6322D'],
    dark: ['#141015', '#1F1A20', '#342E35', '#ECE6E9', '#C3BBC0', '#988F95', '#D097B6', '#3C2632', '#E2B293', '#84BCA3', '#EB827B'],
  },
};
const TABLE_ROLES = ['ground', 'surface', 'line', 'ink', 'inkSoft', 'inkMuted', 'primary', 'primarySoft', 'accent', 'trust', 'danger'];

/** Roles the spec implies but does not list. */
export const PROPOSAL_ASSUMPTIONS = [
  'onPrimary, onDanger: surface in light, ground in dark (matches the spec\'s "text on primary" ratios within 0.05)',
  'onAccent: ink in light, ground in dark',
  'link and onPrimarySoft: primary; dangerText: danger; inverse/onInverse: ink/ground',
];

function proposalRoles(table) {
  const r = Object.fromEntries(TABLE_ROLES.map((n, i) => [n, table[i]]));
  return r;
}

function withAssumed(r, mode) {
  const on = mode === 'light' ? r.surface : r.ground;
  return {
    ...r,
    onPrimary: on, onDanger: on, onAccent: mode === 'light' ? r.ink : r.ground,
    link: r.primary, onPrimarySoft: r.primary, dangerText: r.danger,
    inverse: r.ink, onInverse: r.ground,
  };
}

export const BASELINES = [
  { id: 'today', label: "Today's app (palette.ts)", modes: { light: todayLight, dark: todayDark } },
  ...Object.entries(PROPOSAL_TABLES).map(([k, t]) => ({
    id: `proposal-${k}`,
    label: `Proposal ${k} (DS 2.0 §3)`,
    modes: {
      light: withAssumed(proposalRoles(t.light), 'light'),
      dark: withAssumed(proposalRoles(t.dark), 'dark'),
    },
  })),
];
