import {
  formatClock,
  permissionAnswerStep,
  permissionStep,
  shouldAutoStop,
  voiceFailureCopy,
  voiceOutcome,
} from '../voiceRecorderState';

describe('voiceOutcome', () => {
  it('discards anything under 1 second', () => {
    expect(voiceOutcome(0)).toEqual({ kind: 'tooShort' });
    expect(voiceOutcome(999)).toEqual({ kind: 'tooShort' });
    expect(voiceOutcome(Number.NaN)).toEqual({ kind: 'tooShort' });
  });

  it('keeps 1 s and rounds to whole seconds', () => {
    expect(voiceOutcome(1000)).toEqual({ kind: 'send', durationSec: 1 });
    expect(voiceOutcome(1499)).toEqual({ kind: 'send', durationSec: 1 });
    expect(voiceOutcome(3500)).toEqual({ kind: 'send', durationSec: 4 });
  });

  it('never reports more than 60 s', () => {
    expect(voiceOutcome(60_000)).toEqual({ kind: 'send', durationSec: 60 });
    expect(voiceOutcome(75_000)).toEqual({ kind: 'send', durationSec: 60 });
  });
});

describe('shouldAutoStop', () => {
  it('stops at 60 seconds, not before', () => {
    expect(shouldAutoStop(59_999)).toBe(false);
    expect(shouldAutoStop(60_000)).toBe(true);
  });
});

describe('formatClock', () => {
  it('shows m:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(7_900)).toBe('0:07');
    expect(formatClock(60_000)).toBe('1:00');
    expect(formatClock(-5)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
  });
});

describe('permission steps', () => {
  it('records when granted, explains first when it can still ask, else points to settings', () => {
    expect(permissionStep({ granted: true, canAskAgain: true })).toBe('record');
    expect(permissionStep({ granted: false, canAskAgain: true })).toBe('prePermission');
    expect(permissionStep({ granted: false, canAskAgain: false })).toBe('denied');
    expect(permissionAnswerStep({ granted: true, canAskAgain: true })).toBe('record');
    expect(permissionAnswerStep({ granted: false, canAskAgain: true })).toBe('denied');
  });
});

describe('voiceFailureCopy', () => {
  it('has a record line and a neutral send line', () => {
    expect(voiceFailureCopy('record')).toBe("Couldn't record. Try again.");
    expect(voiceFailureCopy('upload')).toBe("Couldn't send the voice message. Try again.");
    expect(voiceFailureCopy('send')).toBe("Couldn't send the voice message. Try again.");
  });
});
