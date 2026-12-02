import {
  DefiniteSendFailure,
  pendingKey,
  sendFailure,
  verifyFailureResult,
} from './phone-messagebird';

const sdkError = (extra: Record<string, unknown>) => Object.assign(new Error('sdk'), extra);

describe('phone-messagebird helpers', () => {
  it('pendingKey namespaces the verification id', () => {
    expect(pendingKey('abc')).toBe('phone:otp:abc');
  });

  describe('sendFailure', () => {
    it('is definite when the provider returned error details', () => {
      expect(sendFailure(sdkError({ errors: [{ code: 2 }] }))).toBeInstanceOf(DefiniteSendFailure);
    });

    it('is definite on HTTP 503', () => {
      expect(sendFailure(sdkError({ statusCode: 503 }))).toBeInstanceOf(DefiniteSendFailure);
    });

    it('is ambiguous otherwise (timeouts, resets)', () => {
      const error = sendFailure(sdkError({ errors: [] }));
      expect(error).not.toBeInstanceOf(DefiniteSendFailure);
      expect(error.message).toBe('Failed to send verification code');
    });
  });

  describe('verifyFailureResult', () => {
    it('maps code 10 to an invalid code', () => {
      expect(verifyFailureResult(sdkError({ errors: [{ code: 10 }] }))).toEqual({
        success: false,
        status: 'failed',
        error: 'Invalid verification code',
      });
    });

    it('maps code 20 to expired', () => {
      expect(verifyFailureResult(sdkError({ errors: [{ code: 20 }] }))).toEqual({
        success: false,
        status: 'expired',
        error: 'Verification code expired',
      });
    });

    it('passes the description of any other error through', () => {
      expect(
        verifyFailureResult(sdkError({ errors: [{ code: 99, description: 'nope' }] })).error
      ).toBe('nope');
      expect(verifyFailureResult(sdkError({})).error).toBe('Unknown error');
    });
  });
});
