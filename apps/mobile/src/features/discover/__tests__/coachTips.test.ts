import { pickActiveTip } from '../useCoachTips';

describe('pickActiveTip: at most one tip at a time, in order', () => {
  it('shows the likes-left tip first, even when the Sync Signal tip is also due', () => {
    expect(pickActiveTip({ likesDue: true, signalDue: true, signalReady: true })).toBe('likes');
    expect(pickActiveTip({ likesDue: true, signalDue: false, signalReady: false })).toBe('likes');
  });

  it('shows the Sync Signal tip once the likes one is done, and only when its text is complete', () => {
    expect(pickActiveTip({ likesDue: false, signalDue: true, signalReady: true })).toBe('signal');
    expect(pickActiveTip({ likesDue: false, signalDue: true, signalReady: false })).toBeNull();
  });

  it('shows nothing once both have been seen', () => {
    expect(pickActiveTip({ likesDue: false, signalDue: false, signalReady: true })).toBeNull();
  });
});
