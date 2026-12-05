import { describe, it, expect } from 'vitest'
import { isValidEmail } from './email'

const ALPHABET = ['a', '.', '@', ' ']
const MAX_LENGTH = 8

function allStrings(length: number): string[] {
  if (length === 0) return ['']
  return allStrings(length - 1).flatMap((prefix) => ALPHABET.map((char) => prefix + char))
}

// The rule the pattern stands for, written without a regular expression.
function expected(value: string): boolean {
  const parts = value.split('@')
  if (value.includes(' ') || parts.length !== 2) return false
  const [local, domain] = parts
  return local.length > 0 && domain.slice(1, -1).includes('.')
}

describe('isValidEmail', () => {
  it.each(['user@example.com', 'a.b+c@sub.domain.org', 'a@..b', 'a@b..'])('accepts %s', (value) => {
    expect(isValidEmail(value)).toBe(true)
  })

  it.each(['', 'user', 'user@domain', 'user@.com', 'user@domain.', 'a b@c.de', 'a@@b.co'])(
    'rejects "%s"',
    (value) => {
      expect(isValidEmail(value)).toBe(false)
    }
  )

  it('matches the rule on every short string', () => {
    const mismatches = Array.from({ length: MAX_LENGTH + 1 }, (_, length) => allStrings(length))
      .flat()
      .filter((value) => isValidEmail(value) !== expected(value))

    expect(mismatches).toEqual([])
  })
})
