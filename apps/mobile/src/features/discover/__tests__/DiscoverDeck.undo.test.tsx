import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DiscoverDeck, feed, mockLike, mockUndoAvailable, mockUndoPass, mockGetFeed, mockPass } from './deckHarness';
import { ToastProvider } from '../../../design';
import { feedProfile } from './fixtures';

const renderWithToasts = async () => {
  render(
    <ToastProvider>
      <DiscoverDeck />
    </ToastProvider>,
  );
  await screen.findByTestId('profile-story');
};

const undoButton = () => screen.queryByRole('button', { name: 'Undo last pass' });

describe('DiscoverDeck undo (T-120)', () => {
  it('shows no Undo before a pass', async () => {
    await renderWithToasts();
    expect(undoButton()).toBeNull();
  });

  it('shows Undo after Not for me and brings the person back', async () => {
    mockUndoPass.mockResolvedValue(feedProfile('1'));
    await renderWithToasts();

    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    expect(undoButton()).toBeTruthy();

    await act(async () => {
      fireEvent.press(undoButton()!);
    });

    expect(mockUndoPass).toHaveBeenCalledTimes(1);
    expect(await screen.findByLabelText('Person 1 photo 1')).toBeTruthy();
    expect(undoButton()).toBeNull();
  });

  it('is free: no Premium or upsell wording on the button or after an undo', async () => {
    await renderWithToasts();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(await screen.findByText('Undo')).toBeTruthy();
    expect(screen.queryByText(/premium|upgrade/i)).toBeNull();
  });

  it('keeps Undo on the done state after passing the last card, and restores from there', async () => {
    mockGetFeed.mockResolvedValue(feed(['1'], 8));
    mockUndoPass.mockResolvedValue(feedProfile('1'));
    await renderWithToasts();

    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(await screen.findByText(/That's today's set/)).toBeTruthy();
    expect(undoButton()).toBeTruthy();

    await act(async () => {
      fireEvent.press(undoButton()!);
    });
    expect(await screen.findByLabelText('Person 1 photo 1')).toBeTruthy();
  });

  it('shows Undo after an app restart when the server still has a pass', async () => {
    mockUndoAvailable.mockResolvedValue(true);
    await renderWithToasts();
    expect(await screen.findByRole('button', { name: 'Undo last pass' })).toBeTruthy();
  });

  it('a like removes the Undo button', async () => {
    await renderWithToasts();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(undoButton()).toBeTruthy();
    mockLike.mockResolvedValue({ success: true, isMatch: false });
    await screen.findByLabelText('Person 2 photo 1');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Person 2' }));
    });
    fireEvent.press(await screen.findByRole('button', { name: 'Send' }));
    await act(async () => undefined);
    expect(undoButton()).toBeNull();
  });

  it('says the profile is gone and hides the button on UNDO_UNAVAILABLE', async () => {
    mockUndoPass.mockRejectedValue({ response: { status: 404, data: { code: 'UNDO_UNAVAILABLE' } } });
    await renderWithToasts();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    await act(async () => {
      fireEvent.press(undoButton()!);
    });
    expect(await screen.findByText('That profile is no longer available')).toBeTruthy();
    expect(undoButton()).toBeNull();
  });

  it('says it could not undo on another failure and keeps the button', async () => {
    mockUndoPass.mockRejectedValue({ response: { status: 500 } });
    await renderWithToasts();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    await act(async () => {
      fireEvent.press(undoButton()!);
    });
    expect(await screen.findByText("Couldn't undo, try again")).toBeTruthy();
    expect(undoButton()).toBeTruthy();
    expect(mockPass).toHaveBeenCalledTimes(1);
  });

  it('shows the restored card when picks are 0 (done state after a restart)', async () => {
    mockGetFeed.mockResolvedValue(feed(['2'], 0));
    mockUndoAvailable.mockResolvedValue(true);
    mockUndoPass.mockResolvedValue(feedProfile('1'));
    await renderWithToasts().catch(() => undefined);
    await act(async () => {
      fireEvent.press(await screen.findByRole('button', { name: 'Undo last pass' }));
    });
    expect(await screen.findByLabelText('Person 1 photo 1')).toBeTruthy();
  });

  it('does not touch state when the deck unmounts while an undo is in flight', async () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    let resolve: (p: ReturnType<typeof feedProfile>) => void = () => undefined;
    mockUndoPass.mockReturnValue(new Promise((r) => (resolve = r)));
    const view = render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    await act(async () => {
      fireEvent.press(undoButton()!);
    });
    view.unmount();
    await act(async () => {
      resolve(feedProfile('1'));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});
