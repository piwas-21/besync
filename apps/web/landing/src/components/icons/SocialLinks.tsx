import type { ReactNode } from 'react'

// BeSync social profiles, shared by the Footer and the mobile Navbar drawer.

interface SocialLink {
  name: string
  url: string
  renderIcon: (className: string) => ReactNode
}

const SOCIAL_LINKS: readonly SocialLink[] = [
  {
    name: 'Instagram',
    url: 'https://instagram.com/BeSyncdating',
    renderIcon: (className) => (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1.5" />
      </svg>
    ),
  },
  {
    name: 'X',
    url: 'https://twitter.com/BeSyncdating',
    renderIcon: (className) => (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    name: 'TikTok',
    url: 'https://tiktok.com/@BeSyncdating',
    renderIcon: (className) => (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
      </svg>
    ),
  },
  {
    name: 'LinkedIn',
    url: 'https://linkedin.com/company/BeSyncdating',
    renderIcon: (className) => (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </svg>
    ),
  },
]

interface SocialLinkListProps {
  linkClassName: string
  iconClassName: string
}

/** The social profile links, opened in a new tab. */
export function SocialLinkList({ linkClassName, iconClassName }: Readonly<SocialLinkListProps>) {
  return (
    <>
      {SOCIAL_LINKS.map((link) => (
        <a
          key={link.name}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.name}
          className={linkClassName}
        >
          {link.renderIcon(iconClassName)}
        </a>
      ))}
    </>
  )
}
