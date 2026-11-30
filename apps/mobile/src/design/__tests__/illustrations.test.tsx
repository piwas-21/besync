import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeContext } from '../ThemeContext';
import { createTheme } from '../theme';
import {
  GenericIllustration,
  NoChatsIllustration,
  NoLikesIllustration,
  OfflineIllustration,
  SupportEmptyIllustration,
  TodayDoneIllustration,
} from '../illustrations';
import { wavePath } from '../illustrations/wave';

const pieces = {
  NoChatsIllustration,
  NoLikesIllustration,
  TodayDoneIllustration,
  SupportEmptyIllustration,
  OfflineIllustration,
  GenericIllustration,
};

describe('illustrations', () => {
  describe.each(['light', 'dark'] as const)('%s theme', (scheme) => {
    it.each(Object.entries(pieces))('%s renders, decorative and sized', (_name, Piece) => {
      render(
        <ThemeContext.Provider value={createTheme(scheme, false)}>
          <Piece size={120} />
        </ThemeContext.Provider>,
      );
      const art = screen.getByTestId('illustration', { hidden: true });
      expect(art.props.accessible).toBe(false);
      expect(art.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(art.props.width).toBe(120);
      expect(art.props.height).toBe(120);
    });
  });

  it('draws with theme colours that differ between light and dark', () => {
    const strokes = (scheme: 'light' | 'dark') => {
      const { toJSON, unmount } = render(
        <ThemeContext.Provider value={createTheme(scheme, false)}>
          <GenericIllustration />
        </ThemeContext.Provider>,
      );
      const out = JSON.stringify(toJSON());
      unmount();
      return out;
    };
    expect(strokes('light')).not.toEqual(strokes('dark'));
  });

  it('wavePath starts at x0 and ends at x1', () => {
    const d = wavePath(10, 50, 20, 5, 1);
    expect(d.startsWith('M10.00')).toBe(true);
    expect(d.endsWith('L50.00 20.00')).toBe(true);
  });
});
