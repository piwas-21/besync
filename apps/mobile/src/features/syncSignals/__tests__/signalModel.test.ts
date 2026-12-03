import type { ReceivedSyncSignal } from '../../../api/syncSignal';
import { t } from '../../../i18n';
import { dayLabel, signalContext, subtitleKey } from '../signalModel';

const signal = (extra: Partial<ReceivedSyncSignal> = {}) =>
  ({ id: 's1', fromUserId: 'u1', message: 'Hello there', createdAt: '2026-12-01T10:00:00.000Z', ...extra }) as ReceivedSyncSignal;

describe('signalModel', () => {
  it('names what the signal was sent on', () => {
    expect(subtitleKey(signal())).toBe('syncSignals.onProfile');
    expect(subtitleKey(signal({ item: { type: 'photo' } } as Partial<ReceivedSyncSignal>))).toBe('syncSignals.onPhoto');
    expect(subtitleKey(signal({ item: { type: 'prompt' } } as Partial<ReceivedSyncSignal>))).toBe('syncSignals.onAnswer');
  });

  it('says today and yesterday, else a short date', () => {
    const now = new Date(2026, 11, 3, 12, 0);
    expect(dayLabel(new Date(2026, 11, 3, 8, 0).toISOString(), now)).toBe(t('syncSignals.today'));
    expect(dayLabel(new Date(2026, 11, 2, 23, 0).toISOString(), now)).toBe(t('syncSignals.yesterday'));
    expect(dayLabel(new Date(2026, 10, 20, 9, 0).toISOString(), now)).not.toBe(t('syncSignals.yesterday'));
  });

  it('builds the opening context of the match from the signal', () => {
    expect(signalContext(signal({ targetType: 'photo', targetId: 'ph1' } as Partial<ReceivedSyncSignal>))).toEqual({
      fromUserId: 'u1',
      note: 'Hello there',
      target: { type: 'photo', id: 'ph1' },
      item: undefined,
      source: 'signal',
    });
    expect(signalContext(signal()).target).toBeNull();
  });
});
