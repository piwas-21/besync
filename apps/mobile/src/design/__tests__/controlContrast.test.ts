import { contrastRatio, darkColors, lightColors, type ColorRoles } from '..';
import { switchColors } from '../components/Switch';

const schemes = [
  ['light', lightColors],
  ['dark', darkColors],
] as const;

/** Non-text contrast (WCAG 1.4.11): the part of a control that shows its state needs 3:1. */
describe.each(schemes)('control tokens in %s', (_name, colors: Readonly<ColorRoles>) => {
  it.each(['surface', 'bg', 'surfaceMuted'] as const)('the off track holds 3:1 on %s', (surface) => {
    // surfaceMuted is only the dark raised surface; in light it equals the ground
    expect(contrastRatio(colors.controlOff, colors[surface])).toBeGreaterThanOrEqual(3);
  });

  it('the on track (terracotta) holds 3:1 on the surface and the ground', () => {
    expect(contrastRatio(colors.primary, colors.surface)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.primary, colors.bg)).toBeGreaterThanOrEqual(3);
  });

  it('the white knob stands out from the off track at 3:1 (on, the track against its surface carries the state)', () => {
    const knob = switchColors(colors, 'default', false).knob;
    expect(contrastRatio(knob, colors.controlOff)).toBeGreaterThanOrEqual(3);
  });

  it('white text on a selected chip or segment reaches 4.5:1', () => {
    expect(contrastRatio(colors.onPrimary, colors.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('the Vault off track holds 3:1 on the Vault surface and its knob stands out', () => {
    expect(contrastRatio(colors.vaultControlOff, colors.vaultSurface)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.vaultText, colors.vaultControlOff)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.seal, colors.vaultSurface)).toBeGreaterThanOrEqual(3);
  });
});

describe('switchColors', () => {
  it('uses the control token off and terracotta on', () => {
    expect(switchColors(lightColors, 'default', false)).toMatchObject({ off: lightColors.controlOff, on: lightColors.primary });
  });

  it('a disabled switch is the same flat neutral on and off, never terracotta', () => {
    for (const colors of [lightColors, darkColors]) {
      const disabled = switchColors(colors, 'default', true);
      expect(disabled.on).toBe(disabled.off);
      expect(disabled.on).not.toBe(colors.primary);
      expect(switchColors(colors, 'vault', true).on).not.toBe(colors.seal);
    }
  });
});
