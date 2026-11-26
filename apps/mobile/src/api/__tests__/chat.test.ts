jest.mock('../client', () => ({ __esModule: true, default: {} }));

import { getOtherParticipant } from '../chat';

const conv = (participants: unknown) => ({ id: 'c1', participants }) as never;

describe('getOtherParticipant', () => {
  it('handles string participants', () => {
    expect(getOtherParticipant(conv(['me', 'them']), 'me')).toEqual({
      id: 'them',
      name: 'Your match',
      photoUrl: null,
    });
  });
  it('handles object participants', () => {
    const out = getOtherParticipant(
      conv([{ id: 'me', name: 'Me' }, { id: 'them', name: '  Ann ', photoUrl: 'http://p' }]),
      'me',
    );
    expect(out).toEqual({ id: 'them', name: 'Ann', photoUrl: 'http://p' });
  });
  it('handles mixed participants', () => {
    expect(getOtherParticipant(conv(['me', { id: 'them', name: 'Bo' }]), 'me').id).toBe('them');
  });
  it.each([undefined, ''])('returns id null when current user id is %p', (id) => {
    expect(getOtherParticipant(conv(['a', 'b']), id as never)).toEqual({
      id: null,
      name: 'Your match',
      photoUrl: null,
    });
  });
  it('never throws on missing/odd participants', () => {
    expect(getOtherParticipant(conv(undefined), 'me').id).toBeNull();
    expect(getOtherParticipant(conv([]), 'me').id).toBeNull();
    expect(getOtherParticipant(conv(['me']), 'me').id).toBeNull();
    expect(() => getOtherParticipant(conv([null, { id: 'x' }]), 'me')).not.toThrow();
  });
  it('falls back to default name when blank', () => {
    expect(getOtherParticipant(conv([{ id: 'x', name: '   ' }]), 'me').name).toBe('Your match');
  });
});
