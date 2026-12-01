import React from 'react';
import { render, screen } from '@testing-library/react-native';

jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});

import { OpeningContextCard } from '../OpeningContextCard';
import { ThemeProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

const renderCard = (context: React.ComponentProps<typeof OpeningContextCard>['context'], locale: 'en' | 'nl' = 'en') => {
  setLocaleForTests(locale);
  return render(
    <ThemeProvider scheme="light">
      <OpeningContextCard context={context} me="me" otherName="Sam" />
    </ThemeProvider>,
  );
};

describe('OpeningContextCard', () => {
  it('labels a signal context as a Sync Signal with the item and the message', () => {
    renderCard({
      fromUserId: 'sam',
      note: 'Great answer',
      target: { type: 'prompt', id: 'p' },
      item: { type: 'prompt', question: 'Sundays', answer: 'Canal walks' },
      source: 'signal',
    });
    expect(screen.getByText('Sam sent you a Sync Signal')).toBeTruthy();
    // the title already says Sync Signal: no repeated caption above the quote
    expect(screen.queryByText("Sam's Sync Signal")).toBeNull();
    expect(screen.getByText('“Great answer”')).toBeTruthy();
    expect(screen.getByText('Canal walks')).toBeTruthy();
  });

  it('labels it in Dutch', () => {
    renderCard({ fromUserId: 'sam', note: 'Hoi', target: null, source: 'signal' }, 'nl');
    expect(screen.getByText('Sam stuurde je een Sync Signal')).toBeTruthy();
    expect(screen.queryByText('Sync Signal van Sam')).toBeNull();
  });

  it('keeps the like wording for a like', () => {
    renderCard({ fromUserId: 'sam', note: 'Nice', target: { type: 'photo', id: 'x' } });
    expect(screen.getByText('Sam liked your photo')).toBeTruthy();
    expect(screen.getByText("Sam's note")).toBeTruthy();
  });
});
