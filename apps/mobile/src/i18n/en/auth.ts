/** Login, Register, Forgot password and the social sign-in buttons (T-081). */
export const auth = {
  'auth.back': 'Back',
  'auth.or': 'or',

  'auth.field.email': 'Email',
  'auth.field.emailPlaceholder': 'you@example.com',
  'auth.field.password': 'Password',
  'auth.field.confirmPassword': 'Confirm password',

  'auth.login.title': 'Welcome back',
  'auth.login.subtitle': 'Sign in to pick up where you left off.',
  'auth.login.passwordPlaceholder': 'Your password',
  'auth.login.forgot': 'Forgot password?',
  'auth.login.submit': 'Sign in',
  'auth.login.registerPrompt': "Don't have an account?",
  'auth.login.registerLink': 'Sign up',
  'auth.login.failed': 'Login failed. Please try again.',

  'auth.register.title': 'Create your account',
  'auth.register.subtitle': 'Start with your email and a password.',
  'auth.register.passwordPlaceholder': 'At least 8 characters',
  'auth.register.confirmPlaceholder': 'Type it once more',
  'auth.register.submit': 'Create account',
  'auth.register.loginPrompt': 'Already have an account?',
  'auth.register.loginLink': 'Sign in',
  'auth.register.failed': 'Registration failed. Please try again.',

  'auth.forgot.title': 'Reset your password',
  'auth.forgot.subtitle': "Enter your email and we'll send you instructions to reset your password.",
  'auth.forgot.submit': 'Send reset link',
  'auth.forgot.back': 'Back to sign in',
  'auth.forgot.failed': 'Failed to send reset email. Please try again.',
  'auth.forgot.sent.title': 'Check your email',
  'auth.forgot.sent.body': "We've sent password reset instructions to your email address.",

  'auth.social.continueGoogle': 'Continue with Google',
  'auth.social.confirmGoogle': 'Confirm with Google',
} as const;
