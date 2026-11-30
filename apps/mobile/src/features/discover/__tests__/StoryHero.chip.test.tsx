import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { StoryHero } from '../StoryHero';
import type { StoryProfile } from '../storyModel';

const profile: StoryProfile = {
  id: 'p1',
  displayName: 'Sam',
  age: 30,
  gender: null,
  bio: null,
  datingMode: null,
  badges: [],
  photos: [{ id: 'ph1', url: 'https://img/1.jpg' }],
  prompts: [],
  details: {},
  distanceKm: null,
};

describe('StoryHero shared chip', () => {
  it('should_render_one_chip_with_the_plain_accessible_label', () => {
    render(
      <StoryHero
        profile={profile}
        height={400}
        sharedChip={{ emoji: '🥾', label: 'Hiking', accessibilityLabel: 'You both like Hiking' }}
      />,
    );
    expect(screen.getAllByTestId('shared-chip')).toHaveLength(1);
    expect(screen.getByLabelText('You both like Hiking')).toBeTruthy();
    expect(screen.getByText('Hiking')).toBeTruthy();
  });

  it('should_render_no_chip_without_a_shared_item', () => {
    render(<StoryHero profile={profile} height={400} sharedChip={null} />);
    expect(screen.queryByTestId('shared-chip')).toBeNull();
  });

  it('should_render_no_chip_when_the_prop_is_absent', () => {
    render(<StoryHero profile={profile} height={400} />);
    expect(screen.queryByTestId('shared-chip')).toBeNull();
  });
});
