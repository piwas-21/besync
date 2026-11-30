import { claimActivePlayer, releaseActivePlayer } from '../activeVoicePlayer';

describe('activeVoicePlayer', () => {
  it('pauses the previous player when another one is claimed', () => {
    const a = { pause: jest.fn() };
    const b = { pause: jest.fn() };
    claimActivePlayer(a);
    claimActivePlayer(b);
    expect(a.pause).toHaveBeenCalledTimes(1);
    expect(b.pause).not.toHaveBeenCalled();
  });

  it('does not pause a player that claims again, nor one that was released', () => {
    const a = { pause: jest.fn() };
    const b = { pause: jest.fn() };
    claimActivePlayer(a);
    claimActivePlayer(a);
    releaseActivePlayer(a);
    claimActivePlayer(b);
    expect(a.pause).not.toHaveBeenCalled();
  });

  it('ignores a release from a player that is not the active one', () => {
    const a = { pause: jest.fn() };
    const b = { pause: jest.fn() };
    claimActivePlayer(a);
    releaseActivePlayer(b);
    claimActivePlayer(b);
    expect(a.pause).toHaveBeenCalledTimes(1);
  });
});
