/** User-facing messages of the api and auth layer (report limit, uploads, social sign-in and deletion errors). */
export const errors = {
  'errors.report.limit': "You've sent a lot of reports recently. Please try again later.",
  'errors.upload.failed': 'Upload failed ({status})',
  'errors.image.unsupported': 'Unsupported image type. Please choose a JPEG, PNG, WebP or HEIC photo.',

  'errors.generic': 'Something went wrong. Please try again.',
  'errors.connection': "We couldn't reach BeSync. Check your connection and try again.",
  'errors.social.tokenReused': 'This sign-in was already used. Please sign in again.',
  'errors.social.nonceInvalid': 'Sign-in expired or did not match. Please try again.',
  'errors.social.nonceRequired': 'Please update the app to continue.',
  'errors.social.incomplete': '{provider} sign-in did not complete. Please try again.',
  'errors.social.emailNotVerified': 'Your {provider} email address is not verified. Verify it with {provider} and try again.',
  'errors.social.emailNotShared': '{provider} did not share an email address. Allow email access for BeSync and try again.',
  'errors.social.notVerified': '{provider} sign-in could not be verified. Please try again.',
  'errors.social.accountExists': 'An account with this email already exists. Sign in with your password.',
  'errors.social.unavailable': 'Sign in with {provider} is not available right now.',
  'errors.social.emailNeeded': 'We need your email address to create your account. Allow email access in your {provider} settings and try again.',
  'errors.social.inactive': 'This account is not active. Contact support if you think this is a mistake.',
  'errors.social.tooMany': 'Too many attempts. Please wait a few minutes and try again.',
  'errors.deletion.incomplete': '{provider} confirmation did not complete. Please try again.',
  'errors.deletion.tooMany': 'Too many attempts. Please wait a while and try again.',
} as const;
