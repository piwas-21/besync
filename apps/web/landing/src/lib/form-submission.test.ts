import { describe, it, expect, vi, beforeEach } from 'vitest'
import { addDoc, getDocs } from 'firebase/firestore'
import { submitContactForm } from './contact-form'
import { addToWaitlist } from './waitlist'

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ empty: true })),
  addDoc: vi.fn(async () => ({ id: 'doc' })),
  serverTimestamp: vi.fn(),
  getCountFromServer: vi.fn(),
}))
vi.mock('./firebase-config', () => ({ db: {} }))
vi.mock('./waitlist-email-trigger', () => ({ triggerWaitlistEmail: vi.fn() }))
vi.mock('./already-registered-trigger', () => ({ triggerAlreadyRegisteredEmail: vi.fn() }))
vi.mock('./contact-email-trigger', () => ({ triggerContactNotification: vi.fn() }))

const contact = { name: 'Ada', subject: 'general' as const, message: 'A message long enough.' }

describe('email validation on submission', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects a waitlist signup with a malformed email before touching the database', async () => {
    const result = await addToWaitlist('user@domain', 'hero')

    expect(result).toEqual({ success: false, error: 'Invalid email address' })
    expect(getDocs).not.toHaveBeenCalled()
    expect(addDoc).not.toHaveBeenCalled()
  })

  it('stores a waitlist signup with a well-formed email', async () => {
    const result = await addToWaitlist('User@Example.com', 'hero')

    expect(result).toEqual({ success: true })
    expect(addDoc).toHaveBeenCalledTimes(1)
  })

  it('rejects a contact message with a malformed email', async () => {
    const result = await submitContactForm({ ...contact, email: 'user@.com' })

    expect(result).toEqual({ success: false, error: 'Please enter a valid email address' })
    expect(addDoc).not.toHaveBeenCalled()
  })

  it('stores a contact message with a well-formed email', async () => {
    const result = await submitContactForm({ ...contact, email: 'ada@example.com' })

    expect(result).toEqual({ success: true })
    expect(addDoc).toHaveBeenCalledTimes(1)
  })
})
