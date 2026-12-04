import { connectionStatusText, unavailableReasonText } from '../threadStatusText';
import { blockedReasonText } from '../blockedReason';
import { t } from '../../../i18n';

describe('unavailableReasonText', () => {
  it('prefers the server reason, localized', () => {
    expect(unavailableReasonText('You are blocked', true)).toBe(blockedReasonText('You are blocked'));
  });

  it('says you blocked them when only the local block applies', () => {
    expect(unavailableReasonText(null, true)).toBe(t('chat.thread.youBlocked'));
    expect(unavailableReasonText(undefined, true)).toBe(t('chat.thread.youBlocked'));
  });

  it('is null when the thread is available', () => {
    expect(unavailableReasonText(null, false)).toBeNull();
    expect(unavailableReasonText('', false)).toBeNull();
  });
});

describe('connectionStatusText', () => {
  it('is null online and a line otherwise', () => {
    expect(connectionStatusText('online')).toBeNull();
    expect(connectionStatusText('connecting')).toBe(t('chat.thread.connecting'));
    expect(connectionStatusText('offline')).toBe(t('chat.thread.offline'));
  });
});
