import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import BlogPost from './BlogPost'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}))
vi.mock('../../content/blogPosts', () => ({
  getPostBySlug: () => ({
    title: 'Lists',
    category: 'product',
    date: '2026-01-01',
    readingTime: '1 min',
    author: 'BeSync',
    content: '- repeated\n- repeated\n- **bold**\n\nBetween\n\n1. first\n2. second',
  }),
}))

describe('BlogPost lists', () => {
  it('renders every item in order, including identical ones, without key warnings', () => {
    const error = vi.spyOn(console, 'error')

    render(
      <MemoryRouter initialEntries={['/blog/lists']}>
        <Routes>
          <Route path="/blog/:slug" element={<BlogPost />} />
        </Routes>
      </MemoryRouter>,
    )

    const lists = screen.getAllByRole('list')
    const texts = lists.map((list) =>
      within(list).getAllByRole('listitem').map((item) => item.textContent),
    )
    expect(texts).toEqual([['repeated', 'repeated', 'bold'], ['first', 'second']])
    expect(lists[0].querySelector('strong')).toHaveTextContent('bold')
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
