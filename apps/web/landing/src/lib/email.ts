// Shape check only: local@domain with a dot inside the domain, no spaces or
// extra "@". The first dot after the domain's first character is the separator,
// so the pattern cannot backtrack super-linearly.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@][^\s@.]*\.[^\s@]+$/

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email)
}
