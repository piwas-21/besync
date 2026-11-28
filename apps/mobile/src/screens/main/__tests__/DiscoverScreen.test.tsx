import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockList = jest.fn();

jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    // Runs on mount like a focused screen.
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});
jest.mock('../../../api/photos', () => ({ photosApi: { list: (...a: unknown[]) => mockList(...a) } }));
jest.mock('../../../features/discover/DiscoverDeck', () => ({
  DiscoverDeck: () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text>deck</Text>;
  },
}));

import { DiscoverScreen } from '../DiscoverScreen';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('DiscoverScreen photo gate', () => {
  it('opens the deck once the user has a photo', async () => {
    mockList.mockResolvedValue([{ id: 'p' }]);
    render(<DiscoverScreen />);
    expect(await screen.findByText('deck')).toBeTruthy();
  });

  it('asks for a photo first and goes to edit profile', async () => {
    mockList.mockResolvedValue([]);
    render(<DiscoverScreen />);
    expect(await screen.findByText('Add a photo to start discovering')).toBeTruthy();
    expect(screen.queryByText('deck')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Add a photo' }));
    expect(mockNavigate).toHaveBeenCalledWith('EditProfile', { mode: 'edit' });
  });

  it('asks to create a profile when there is none yet (404)', async () => {
    mockList.mockRejectedValue({ response: { status: 404 } });
    render(<DiscoverScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Create profile' }));
    expect(mockNavigate).toHaveBeenCalledWith('EditProfile', { mode: 'create' });
  });

  it('fails closed with a retry on any other error, and opens after a good retry', async () => {
    mockList.mockRejectedValueOnce({ response: { status: 500 } });
    render(<DiscoverScreen />);
    expect(await screen.findByText("Couldn't load Discover")).toBeTruthy();
    expect(screen.queryByText('deck')).toBeNull();

    mockList.mockResolvedValue([{ id: 'p' }]);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('deck')).toBeTruthy();
  });
});
