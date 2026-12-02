/**
 * Colour math, dependency-free.
 * - OKLab / OKLCH <-> linear sRGB (Ottosson 2020), sRGB transfer (IEC 61966-2-1)
 * - Display P3 gamut test (for headroom reporting only)
 * - WCAG 2.x relative luminance and contrast ratio
 * - APCA-W3 0.1.9 (constants 0.0.98G-4g) lightness contrast Lc
 * - Delta E OK (Euclidean distance in OKLab)
 * - Machado, Oliveira & Fernandes 2009 CVD simulation, severity 1.0, in linear RGB
 * - Alpha compositing in gamma-encoded sRGB (what React Native and browsers do)
 */

const DEG = Math.PI / 180;

export function oklchToOklab({ l, c, h }) {
  return { L: l, a: c * Math.cos(h * DEG), b: c * Math.sin(h * DEG) };
}

export function oklabToOklch({ L, a, b }) {
  const c = Math.hypot(a, b);
  let h = Math.atan2(b, a) / DEG;
  if (h < 0) h += 360;
  return { l: L, c, h: c < 1e-5 ? 0 : h };
}

export function oklabToLinearSrgb({ L, a, b }) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function linearSrgbToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

const encode = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const decode = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function inGamut(lin, eps = 1e-5) {
  return lin.every((v) => v >= -eps && v <= 1 + eps);
}

/** Linear sRGB -> linear Display P3 (via XYZ D65). */
function linearSrgbToLinearP3([r, g, b]) {
  return [
    0.8224621209 * r + 0.1775378791 * g,
    0.0331941989 * r + 0.9668058011 * g,
    0.0170826307 * r + 0.0723974407 * g + 0.9105199286 * b,
  ];
}

export function oklchInGamut(oklch, gamut = 'srgb') {
  const lin = oklabToLinearSrgb(oklchToOklab(oklch));
  return inGamut(gamut === 'p3' ? linearSrgbToLinearP3(lin) : lin);
}

/** Largest chroma at (l, h) that still fits the gamut (binary search). */
export function maxChroma(l, h, gamut = 'srgb') {
  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (oklchInGamut({ l, c: mid, h }, gamut)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** CSS Color 4 style gamut mapping by chroma reduction at constant L and h. */
export function gamutMap(oklch) {
  if (oklchInGamut(oklch)) return { ...oklch, clipped: false };
  return { ...oklch, c: maxChroma(oklch.l, oklch.h), clipped: true };
}

export function linearToHex(lin) {
  return (
    '#' +
    lin
      .map((v) => Math.round(clamp01(encode(clamp01(v))) * 255))
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function hexToRgb8(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Expected #RRGGBB, got ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const hexToLinear = (hex) => hexToRgb8(hex).map((v) => decode(v / 255));
export const hexToOklab = (hex) => linearSrgbToOklab(hexToLinear(hex));
export const hexToOklch = (hex) => oklabToOklch(hexToOklab(hex));
export const oklchToHex = (oklch) => linearToHex(oklabToLinearSrgb(oklchToOklab(oklch)));

export function formatOklch({ l, c, h }) {
  return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;
}

export function parseOklch(str) {
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(str);
  if (!m) throw new Error(`Bad oklch string: ${str}`);
  return { l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) };
}

/* ---------- WCAG 2.x ---------- */

export function wcagLuminance(hex) {
  const [r, g, b] = hexToLinear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const la = wcagLuminance(a);
  const lb = wcagLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/* ---------- APCA-W3 0.1.9 ---------- */

function apcaY(hex) {
  const [r, g, b] = hexToRgb8(hex).map((v) => (v / 255) ** 2.4);
  return 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
}

/** APCA Lc (signed: positive = dark text on light, negative = light text on dark). */
export function apcaLc(textHex, bgHex) {
  const blkThrs = 0.022;
  const blkClmp = 1.414;
  const soft = (y) => (y > blkThrs ? y : y + (blkThrs - y) ** blkClmp);
  const txt = soft(apcaY(textHex));
  const bg = soft(apcaY(bgHex));
  if (Math.abs(bg - txt) < 0.0005) return 0;
  if (bg > txt) {
    const sapc = (bg ** 0.56 - txt ** 0.57) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }
  const sapc = (bg ** 0.65 - txt ** 0.62) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

/* ---------- CVD simulation (Machado et al. 2009, severity 1.0) ---------- */

const MACHADO = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

export const VISIONS = ['normal', 'protanopia', 'deuteranopia', 'tritanopia'];

export function simulateLinear(lin, vision) {
  if (vision === 'normal') return lin;
  const m = MACHADO[vision];
  return m.map((row) => clamp01(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]));
}

/** Delta E OK between two hex colours as seen with the given vision. */
export function deltaEOK(hexA, hexB, vision = 'normal') {
  const a = linearSrgbToOklab(simulateLinear(hexToLinear(hexA), vision));
  const b = linearSrgbToOklab(simulateLinear(hexToLinear(hexB), vision));
  return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b);
}

/* ---------- compositing ---------- */

/** Source-over in gamma-encoded sRGB, quantised to 8 bits. */
export function composite(fgHex, alpha, bgHex) {
  const fg = hexToRgb8(fgHex);
  const bg = hexToRgb8(bgHex);
  const out = fg.map((f, i) => Math.round(f * alpha + bg[i] * (1 - alpha)));
  return '#' + out.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
