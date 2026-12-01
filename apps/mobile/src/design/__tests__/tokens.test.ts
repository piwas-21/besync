import { colorSchemes, contrastRatio, spacing, typography, lightColors, darkColors, minTouchTarget, screenGutter, type ColorRoles } from '..';

const schemes = [
  ['light', lightColors],
  ['dark', darkColors],
] as const;

describe('tokens', () => {
  it('light and dark define identical role keys', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort());
    expect(Object.keys(colorSchemes)).toEqual(['light', 'dark']);
  });

  it('spacing is on the 4pt grid', () => {
    Object.values(spacing).forEach((v) => expect(v % 4).toBe(0));
  });

  it('layout constants follow the spec', () => {
    expect(minTouchTarget).toBe(44);
    expect(screenGutter).toBe(20);
  });

  it('typography follows the spec sizes', () => {
    expect(typography.display).toMatchObject({ fontSize: 34, lineHeight: 40, fontWeight: '600' });
    expect(typography.prompt).toMatchObject({ fontSize: 24, lineHeight: 32, family: 'display' });
    expect(typography.body).toMatchObject({ fontSize: 16, lineHeight: 24, family: 'text' });
  });

  it('contrast utility matches known values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(() => contrastRatio('red', '#FFFFFF')).toThrow();
  });

  const pairs: [keyof ColorRoles, keyof ColorRoles][] = [
    ['text', 'bg'],
    ['textSecondary', 'bg'],
    ['text', 'surface'],
    ['textMuted', 'bg'],
    ['primary', 'bg'],
    ['onPrimary', 'primary'],
    ['onTrustSoft', 'trustSoft'],
    ['trust', 'trustSoft'],
    ['onWarnSoft', 'warnSoft'],
    ['onPrimarySoft', 'primarySoft'],
    ['onDanger', 'danger'],
    ['danger', 'dangerSoft'],
    ['vaultText', 'vault'],
    ['vaultMuted', 'vault'],
    ['onMedia', 'scrim'],
    ['onAccent', 'accent'],
  ];

  describe.each(schemes)('%s contrast', (_name, colors) => {
    it.each(pairs)('%s on %s is at least 4.5', (fg, bg) => {
      expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
    });
  });
});

