import {
  closedState,
  reduceSensitive,
  type SensitiveAction,
  type SensitiveRequest,
  type SensitiveState,
} from '../sensitiveConsent';

/** Runs actions in order; returns the final state and every request produced on the way. */
function run(actions: SensitiveAction[], start: SensitiveState = closedState('religion')) {
  const requests: SensitiveRequest[] = [];
  let state = start;
  for (const action of actions) {
    const next = reduceSensitive(state, action);
    state = next.state;
    if (next.request) requests.push(next.request);
  }
  return { state, requests };
}

const open = (value: string | null = null, visible = false): SensitiveAction => ({
  type: 'open',
  current: { value, visible },
});

describe('sensitive consent flow', () => {
  it('produces no request until the explicit agree action', () => {
    const { state, requests } = run([
      open(),
      { type: 'pick', value: 'AGNOSTIC' },
      { type: 'setVisible', visible: true },
      { type: 'continue' },
    ]);
    expect(requests).toEqual([]);
    expect(state).toMatchObject({ step: 'consent', value: 'AGNOSTIC', visible: true });
  });

  it('agree on the consent step produces one PUT with the chosen value and visibility', () => {
    const { requests, state } = run([
      open(),
      { type: 'pick', value: 'BUDDHIST' },
      { type: 'setVisible', visible: true },
      { type: 'continue' },
      { type: 'agree' },
    ]);
    expect(requests).toEqual([{ kind: 'put', field: 'religion', value: 'BUDDHIST', visible: true }]);
    expect(state.step).toBe('closed');
  });

  it('starts hidden: visibility is off unless the person turns it on', () => {
    const { requests } = run([open(), { type: 'pick', value: 'LEFT' }, { type: 'continue' }, { type: 'agree' }], closedState('politics'));
    expect(requests).toEqual([{ kind: 'put', field: 'politics', value: 'LEFT', visible: false }]);
  });

  it('agree outside the consent step does nothing (no skipping the step)', () => {
    expect(run([{ type: 'agree' }]).requests).toEqual([]);
    expect(run([open(), { type: 'pick', value: 'OTHER' }, { type: 'agree' }]).requests).toEqual([]);
    expect(run([open(), { type: 'agree' }]).requests).toEqual([]);
  });

  it('cannot continue without a value (plain skip sends nothing)', () => {
    const { state, requests } = run([open(), { type: 'continue' }, { type: 'agree' }]);
    expect(state.step).toBe('edit');
    expect(requests).toEqual([]);
  });

  it.each(['edit', 'consent'] as const)('cancel from %s sends nothing and resets', (stop) => {
    const actions: SensitiveAction[] = [open(), { type: 'pick', value: 'MUSLIM' }];
    if (stop === 'consent') actions.push({ type: 'continue' });
    const { state, requests } = run([...actions, { type: 'cancel' }, { type: 'agree' }]);
    expect(requests).toEqual([]);
    expect(state).toEqual(closedState('religion'));
  });

  it('back from consent returns to edit without a request', () => {
    const { state, requests } = run([open(), { type: 'pick', value: 'HINDU' }, { type: 'continue' }, { type: 'back' }]);
    expect(state.step).toBe('edit');
    expect(requests).toEqual([]);
  });

  it('"Prefer not to say" still needs consent, is stored and is never visible', () => {
    const noAgree = run([open(), { type: 'pick', value: 'PREFER_NOT_TO_SAY' }, { type: 'continue' }]);
    expect(noAgree.requests).toEqual([]);
    const { requests } = run([
      open(),
      { type: 'setVisible', visible: true },
      { type: 'pick', value: 'PREFER_NOT_TO_SAY' },
      { type: 'setVisible', visible: true },
      { type: 'continue' },
      { type: 'agree' },
    ]);
    expect(requests).toEqual([{ kind: 'put', field: 'religion', value: 'PREFER_NOT_TO_SAY', visible: false }]);
  });

  it('switching to "Prefer not to say" drops a visibility that was on', () => {
    const { state } = run([open('CHRISTIAN', true), { type: 'pick', value: 'PREFER_NOT_TO_SAY' }]);
    expect(state.visible).toBe(false);
  });

  it('changing visibility only (same value) goes through the consent step again', () => {
    const edit = run([open('ATHEIST', false), { type: 'setVisible', visible: true }]);
    expect(edit.requests).toEqual([]);
    const { requests } = run([open('ATHEIST', false), { type: 'setVisible', visible: true }, { type: 'continue' }, { type: 'agree' }]);
    expect(requests).toEqual([{ kind: 'put', field: 'religion', value: 'ATHEIST', visible: true }]);
  });

  it('remove needs the confirm step, then produces one DELETE', () => {
    const ask = run([{ type: 'askRemove' }]);
    expect(ask.state.step).toBe('removeConfirm');
    expect(ask.requests).toEqual([]);
    expect(run([{ type: 'confirmRemove' }]).requests).toEqual([]);
    const { requests, state } = run([{ type: 'askRemove' }, { type: 'confirmRemove' }]);
    expect(requests).toEqual([{ kind: 'delete', field: 'religion' }]);
    expect(state.step).toBe('closed');
  });

  it('cancelling the remove confirm sends nothing', () => {
    expect(run([{ type: 'askRemove' }, { type: 'cancel' }, { type: 'confirmRemove' }]).requests).toEqual([]);
  });

  it('ignores pick, setVisible, back and askRemove outside their own step, returning the same state', () => {
    const closed = closedState('religion');
    const outOfStep: SensitiveAction[] = [
      { type: 'pick', value: 'OTHER' },
      { type: 'setVisible', visible: true },
      { type: 'back' },
      { type: 'continue' },
    ];
    for (const action of outOfStep) {
      const next = reduceSensitive(closed, action);
      expect(next).toEqual({ state: closed, request: null });
      expect(next.state).toBe(closed);
    }
    const consent = run([open('HINDU'), { type: 'continue' }]).state;
    expect(consent.step).toBe('consent');
    expect(reduceSensitive(consent, { type: 'pick', value: 'OTHER' }).state).toBe(consent);
    expect(reduceSensitive(consent, { type: 'askRemove' }).state).toBe(consent);
    expect(reduceSensitive(consent, { type: 'confirmRemove' }).state).toBe(consent);
  });

  it('opens on the stored value, keeping its visibility only when it can be shown', () => {
    expect(run([open('CHRISTIAN', true)]).state).toEqual({ step: 'edit', field: 'religion', value: 'CHRISTIAN', visible: true });
    expect(run([open('PREFER_NOT_TO_SAY', true)]).state.visible).toBe(false);
    expect(run([open(null, true)]).state.visible).toBe(false);
  });

  it('never mutates the previous state', () => {
    const start = Object.freeze(closedState('religion'));
    expect(() => run([open(), { type: 'pick', value: 'JEWISH' }], start)).not.toThrow();
  });
});
