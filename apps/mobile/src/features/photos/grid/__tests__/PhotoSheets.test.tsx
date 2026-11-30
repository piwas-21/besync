import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { PhotoRecord } from '../../../../api/photos';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';
import { AddPhotoSheet } from '../AddPhotoSheet';
import { PhotoActionSheet } from '../PhotoActionSheet';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

const photo = (id: string): PhotoRecord => ({
  id,
  url: `https://cdn/${id}.jpg`,
  isPrimary: false,
  isLive: true,
  order: 0,
  createdAt: '2026-01-01T00:00:00Z',
});

const wrap = (node: React.ReactElement) => <ThemeProvider scheme="light">{node}</ThemeProvider>;

const original = Platform.OS;
beforeEach(() => {
  setLocaleForTests('en');
  // Android closes sheets without a Modal dismiss event, which is the path that runs in jest.
  Platform.OS = 'android';
});
afterEach(() => {
  Platform.OS = original;
  setLocaleForTests(null);
});

describe('PhotoActionSheet', () => {
  it('offers Replace, Make main and Remove for a photo that is not the main one', () => {
    render(wrap(<PhotoActionSheet target={{ photo: photo('b'), index: 1 }} onClose={jest.fn()} onAction={jest.fn()} />));
    expect(screen.getByText('Photo 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Replace' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Make main' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy();
  });

  it('hides Make main for the main photo', () => {
    render(wrap(<PhotoActionSheet target={{ photo: photo('a'), index: 0 }} onClose={jest.fn()} onAction={jest.fn()} />));
    expect(screen.queryByRole('button', { name: 'Make main' })).toBeNull();
  });

  it('closes first and runs the chosen action only after the sheet is gone', () => {
    const onClose = jest.fn();
    const onAction = jest.fn();
    const target = { photo: photo('b'), index: 1 };
    const { rerender } = render(wrap(<PhotoActionSheet target={target} onClose={onClose} onAction={onAction} />));
    fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAction).not.toHaveBeenCalled();
    rerender(wrap(<PhotoActionSheet target={null} onClose={onClose} onAction={onAction} />));
    expect(onAction).toHaveBeenCalledWith('remove', target.photo);
  });

  it('closing without choosing runs nothing', () => {
    const onAction = jest.fn();
    const target = { photo: photo('b'), index: 1 };
    const { rerender } = render(wrap(<PhotoActionSheet target={target} onClose={jest.fn()} onAction={onAction} />));
    rerender(wrap(<PhotoActionSheet target={null} onClose={jest.fn()} onAction={onAction} />));
    expect(onAction).not.toHaveBeenCalled();
  });
});

describe('AddPhotoSheet', () => {
  it('offers the camera and the library and starts the pick after the sheet closed', () => {
    const onClose = jest.fn();
    const onPick = jest.fn();
    const { rerender } = render(wrap(<AddPhotoSheet visible onClose={onClose} onPick={onPick} />));
    expect(screen.getByText('Add a photo')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Choose from library' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
    rerender(wrap(<AddPhotoSheet visible={false} onClose={onClose} onPick={onPick} />));
    expect(onPick).toHaveBeenCalledWith('library');
  });
});
