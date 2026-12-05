import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getDocs, updateDoc } from 'firebase/firestore'
import { getUnsubscribeUrl } from '../lib/email-templates/helpers'
import Unsubscribe from './Unsubscribe'

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ empty: false, docs: [{ id: 'entry' }] })),
  updateDoc: vi.fn(async () => undefined),
}))
vi.mock('../lib/firebase-config', () => ({ db: {} }))

function renderAt(search: string) {
  render(
    <MemoryRouter initialEntries={[`/unsubscribe${search}`]}>
      <Unsubscribe />
    </MemoryRouter>,
  )
}

describe('Unsubscribe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // The link in our emails and the page must derive the same token.
  it.each(['ada@example.com', 'zoë+news@exämple.org', 'x\u{1F600}@example.com'])(
    'accepts the emailed link for %s',
    async (email) => {
      renderAt(new URL(getUnsubscribeUrl(email)).search)

      expect(await screen.findByText('Successfully Unsubscribed')).toBeInTheDocument()
      expect(updateDoc).toHaveBeenCalledTimes(1)
    },
  )

  it('rejects a link with a wrong token without reading the database', async () => {
    renderAt('?email=ada%40example.com&token=wrong')

    expect(await screen.findByText('Invalid Link')).toBeInTheDocument()
    expect(getDocs).not.toHaveBeenCalled()
  })
})
