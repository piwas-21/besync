import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { BabyCarriageIcon } from 'phosphor-react-native/src/icons/BabyCarriage';
import { BabyIcon } from 'phosphor-react-native/src/icons/Baby';
import { BankIcon } from 'phosphor-react-native/src/icons/Bank';
import { BarbellIcon } from 'phosphor-react-native/src/icons/Barbell';
import { BriefcaseIcon } from 'phosphor-react-native/src/icons/Briefcase';
import { CigaretteIcon } from 'phosphor-react-native/src/icons/Cigarette';
import { GraduationCapIcon } from 'phosphor-react-native/src/icons/GraduationCap';
import { HandHeartIcon } from 'phosphor-react-native/src/icons/HandHeart';
import { HandsPrayingIcon } from 'phosphor-react-native/src/icons/HandsPraying';
import { HeartIcon } from 'phosphor-react-native/src/icons/Heart';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { MoonStarsIcon } from 'phosphor-react-native/src/icons/MoonStars';
import { RulerIcon } from 'phosphor-react-native/src/icons/Ruler';
import { SealCheckIcon } from 'phosphor-react-native/src/icons/SealCheck';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { SparkleIcon } from 'phosphor-react-native/src/icons/Sparkle';
import { TranslateIcon } from 'phosphor-react-native/src/icons/Translate';
import { WineIcon } from 'phosphor-react-native/src/icons/Wine';
import { CannabisIcon } from '../CannabisIcon';
import { Icon, ThemeProvider } from '..';
import { ICONS, type IconName } from '../icons';
import { filterIcon } from '../../features/discover/filters/filterFields';

const WEIGHTS = ['regular', 'fill', 'duotone'] as const;
const NAMES = Object.keys(ICONS) as IconName[];

describe('Icon', () => {
  it.each(NAMES)('renders "%s" in every weight', (name) => {
    for (const weight of WEIGHTS) {
      const view = render(
        <ThemeProvider>
          <Icon name={name} weight={weight} size={24} label={`${name}-${weight}`} />
        </ThemeProvider>,
      );
      expect(screen.getByLabelText(`${name}-${weight}`)).toBeTruthy();
      view.unmount();
    }
  });

  it('is decorative without a label and spoken with one', () => {
    render(
      <ThemeProvider>
        <Icon name="heart" />
        <Icon name="flag" label="Flagged" />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText('Flagged')).toBeTruthy();
    expect(screen.queryAllByLabelText(/heart/)).toHaveLength(0);
  });
});

describe('action icons', () => {
  it('a Sync Signal is a sparkle, like the one on the gold button', () => {
    expect(ICONS.syncSignal).toBe(ICONS.values);
  });
});

describe('attribute icons mean what they say', () => {
  const literal: ReadonlyArray<[IconName, unknown]> = [
    ['height', RulerIcon],
    ['drinking', WineIcon],
    ['smoking', CigaretteIcon],
    ['cannabis', CannabisIcon],
    ['kids', BabyIcon],
    ['familyPlans', BabyCarriageIcon],
    ['religion', HandsPrayingIcon],
    ['politics', BankIcon],
    ['education', GraduationCapIcon],
    ['exercise', BarbellIcon],
    ['starSign', MoonStarsIcon],
    ['languages', TranslateIcon],
    ['location', MapPinIcon],
    ['intention', HeartIcon],
    ['verified', SealCheckIcon],
    ['safety', ShieldCheckIcon],
    ['work', BriefcaseIcon],
    ['values', SparkleIcon],
    ['causes', HandHeartIcon],
  ];

  it.each(literal)('%s maps to its intended glyph', (name, glyph) => {
    expect(ICONS[name]).toBe(glyph);
  });

  it('the filter fields use the attribute keys, not look-alike metaphors', () => {
    expect(filterIcon('height')).toBe('height');
    expect(filterIcon('drinking')).toBe('drinking');
    expect(filterIcon('smoking')).toBe('smoking');
    expect(filterIcon('kids')).toBe('kids');
    expect(filterIcon('familyPlans')).toBe('familyPlans');
    expect(filterIcon('starSign')).toBe('starSign');
    expect(filterIcon('education')).toBe('education');
    expect(filterIcon('exercise')).toBe('exercise');
    expect(filterIcon('languages')).toBe('languages');
    expect(filterIcon('intentions')).toBe('intention');
  });
});
