/**
 * The audit rules: which roles must exist, which pairs must contrast, which must stay apart for
 * colour-blind users, and the chroma budget per role class. Thresholds come from
 * docs/design/research/calm-design-evidence-2026-12-02.md and WCAG 2.2.
 */

export const NEUTRAL_BGS = ['ground', 'surface', 'surfaceMuted', 'raised'];
export const SOFT_BGS = ['primarySoft', 'accentSoft', 'dangerSoft', 'trustSoft', 'successSoft', 'warnSoft'];

export const REQUIRED_ROLES = [
  // elevation and neutrals
  'ground', 'surface', 'raised', 'surfaceMuted', 'neutralHover', 'neutralPressed',
  'line', 'lineStrong', 'control', 'controlStrong', 'controlKnob', 'controlKnobOn',
  'ink', 'inkSoft', 'inkMuted', 'inkDisabled', 'inverse', 'onInverse', 'overlay', 'shadow',
  // brand
  'primary', 'primaryHover', 'primaryPressed', 'onPrimary',
  'primarySoft', 'primarySoftHover', 'primarySoftPressed', 'onPrimarySoft', 'link', 'focusRing',
  'accent', 'accentPressed', 'onAccent', 'accentSoft', 'onAccentSoft', 'accentGlow',
  'premiumBadge', 'onPremiumBadge',
  // status
  'trust', 'onTrust', 'trustSoft', 'onTrustSoft',
  'info', 'onInfo', 'infoSoft', 'onInfoSoft',
  'success', 'onSuccess', 'successSoft', 'onSuccessSoft',
  'warning', 'onWarning', 'warnSoft', 'onWarnSoft',
  'danger', 'dangerPressed', 'onDanger', 'dangerSoft', 'onDangerSoft', 'dangerText',
  // media
  'onMedia', 'scrim',
];

const cross = (fgs, bgs, use) => fgs.flatMap((fg) => bgs.map((bg) => ({ fg, bg, use })));

/** Text pairs: WCAG 1.4.3, >= 4.5:1. */
export const TEXT_PAIRS = [
  ...cross(['ink', 'inkSoft'], [...NEUTRAL_BGS, 'neutralHover', 'neutralPressed', ...SOFT_BGS], 'text'),
  ...cross(['inkMuted'], NEUTRAL_BGS, 'muted text'),
  ...cross(['link'], [...NEUTRAL_BGS, 'primarySoft'], 'link'),
  ...cross(['primary'], NEUTRAL_BGS, 'primary used as text (quiet button, today\'s app)'),
  ...cross(['onPrimary'], ['primary', 'primaryHover', 'primaryPressed'], 'button label / selected chip'),
  ...cross(['onPrimarySoft'], ['primarySoft', 'primarySoftHover', 'primarySoftPressed'], 'quiet button pressed'),
  ...cross(['onAccent'], ['accent', 'accentPressed'], 'Sync Signal icon'),
  ...cross(['onAccentSoft'], ['accentSoft'], 'sync moment text'),
  ...cross(['onPremiumBadge'], ['premiumBadge'], 'premium lock badge'),
  ...cross(['onDanger'], ['danger', 'dangerPressed'], 'destructive button'),
  ...cross(['dangerText'], [...NEUTRAL_BGS, 'dangerSoft'], 'error text'),
  ...cross(['onDangerSoft'], ['dangerSoft'], 'error banner'),
  ...cross(['onTrust'], ['trust'], 'verified solid'),
  ...cross(['onTrustSoft'], ['trustSoft', ...NEUTRAL_BGS], 'verified badge / trust text'),
  ...cross(['onInfo'], ['info'], 'info solid'),
  ...cross(['onInfoSoft'], ['infoSoft'], 'info banner'),
  ...cross(['onSuccess'], ['success'], 'success solid'),
  ...cross(['onSuccessSoft'], ['successSoft'], 'success toast'),
  ...cross(['onWarning'], ['warning'], 'warning solid'),
  ...cross(['onWarnSoft'], ['warnSoft'], 'warning banner'),
  ...cross(['onInverse'], ['inverse'], 'toast'),
];

/** Non-text UI: WCAG 1.4.11, >= 3:1 against adjacent colours. */
export const NON_TEXT_PAIRS = [
  ...cross(['control', 'controlStrong'], NEUTRAL_BGS, 'input / chip outline / switch off track'),
  ...cross(['focusRing'], NEUTRAL_BGS, 'focus ring (2 px, 2 px offset)'),
  ...cross(['primary'], NEUTRAL_BGS, 'selected chip, switch on track, like button'),
  ...cross(['accent'], ['ground', 'surface', 'raised'], 'Sync Signal button fill'),
  ...cross(['danger', 'trust', 'success', 'warning', 'info'], NEUTRAL_BGS, 'status icon'),
  { fg: 'controlKnob', bg: 'control', use: 'switch knob on off track' },
  { fg: 'controlKnobOn', bg: 'primary', use: 'switch knob on on track' },
];

/** APCA second check. Body text is a gate (evidence: Lc >= 75); the rest is advisory. */
export const APCA_BODY = cross(['ink'], NEUTRAL_BGS, 'body text');
export const APCA_BODY_MIN = 75;
export const APCA_OTHER_MIN = 60;

export const BODY_CONTRAST_RANGE = [13, 16];

/** Pairs that must stay apart for every vision type (Delta E OK). */
export const CVD_MIN = 0.08;
export const CVD_PAIRS = [
  { a: 'primary', b: 'danger', why: 'brand action vs destructive', gate: true },
  { a: 'primary', b: 'accent', why: 'Like vs Sync Signal', gate: true },
  { a: 'primary', b: 'surface', why: 'Like vs Pass; selected vs unselected chip', gate: true },
  { a: 'trust', b: 'primary', why: 'verified vs brand', gate: true },
  { a: 'success', b: 'danger', why: 'success vs error', gate: true },
  { a: 'warning', b: 'danger', why: 'warning vs error', gate: true },
  { a: 'primarySoft', b: 'dangerSoft', why: 'brand tint vs error banner', gate: false },
  { a: 'success', b: 'primary', why: 'success vs brand', gate: false },
  { a: 'accent', b: 'warning', why: 'sync moment vs warning', gate: false },
];

/** Chroma budget per role class (calm-design evidence §1.1). */
export const CHROMA_CLASSES = {
  surface: {
    max: 0.02,
    roles: ['ground', 'surface', 'raised', 'surfaceMuted', 'neutralHover', 'neutralPressed', 'line', 'lineStrong',
      'control', 'controlStrong', 'controlKnob', 'controlKnobOn', 'ink', 'inkSoft', 'inkMuted', 'inkDisabled',
      'inverse', 'onInverse', 'overlay', 'shadow', 'scrim', 'onPrimary', 'onDanger', 'onTrust',
      'onInfo', 'onSuccess'],
  },
  soft: {
    max: 0.05,
    roles: ['primarySoft', 'primarySoftHover', 'primarySoftPressed', 'accentSoft', 'premiumBadge', 'trustSoft',
      'infoSoft', 'successSoft', 'warnSoft', 'dangerSoft'],
  },
  accent: {
    max: 0.12,
    roles: ['primary', 'primaryHover', 'primaryPressed', 'onPrimarySoft', 'link', 'focusRing', 'accent', 'onAccent', 'onWarning',
      'accentPressed', 'accentGlow', 'onAccentSoft', 'onPremiumBadge', 'trust', 'onTrustSoft', 'info',
      'onInfoSoft', 'success', 'onSuccessSoft', 'warning', 'onWarnSoft'],
  },
  signal: { max: 0.19, roles: ['danger', 'dangerPressed', 'dangerText', 'onDangerSoft'] },
};

/** Roles that must get lighter and lower-chroma in dark mode (evidence §2.2). */
export const DARK_SHIFT_ROLES = ['primary', 'accent', 'trust', 'success', 'warning', 'danger', 'link'];
export const DARK_CHROMA_MAX_RATIO = 0.82;
export const DARK_VIBRATION_MAX = { default: 0.12, signal: 0.14 };

export const GROUND_BANDS = {
  light: { l: [0.97, 0.99], cMax: 0.02 },
  dark: { l: [0.17, 0.21], cMax: 0.012 },
};
export const DARK_ELEVATION_STEP = [0.03, 0.05];
export const NEUTRAL_HUE_TOLERANCE = 30;
export const NEUTRAL_HUE_MIN_CHROMA = 0.006;
export const PARITY_MAX_DL = 0.02;
