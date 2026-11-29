/** Messages of the auth form schemas (utils/validation.ts), read lazily when a form is validated. */
export const validation = {
  'validation.email.required': 'Email is required',
  'validation.email.invalid': 'Please enter a valid email',
  'validation.password.required': 'Password is required',
  'validation.password.min': 'Password must be at least 8 characters',
  'validation.password.complexity': 'Password must contain uppercase, lowercase, and number',
  'validation.confirm.required': 'Please confirm your password',
  'validation.confirm.mismatch': 'Passwords do not match',
} as const;
