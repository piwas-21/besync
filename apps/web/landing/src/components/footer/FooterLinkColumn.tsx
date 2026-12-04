import styles from '../Footer.module.css'

export interface FooterLink {
  label: string
  href: string
  isNew?: boolean
}

interface FooterLinkColumnProps {
  title: string
  links: readonly FooterLink[]
}

// Save scroll position before navigating to dedicated pages
const saveScrollPosition = () => {
  sessionStorage.setItem('besync-scroll-position', String(window.scrollY))
}

/** One titled column of footer links; a link marked isNew gets a "New" badge. */
export default function FooterLinkColumn({ title, links }: Readonly<FooterLinkColumnProps>) {
  return (
    <div className={styles.linkColumn}>
      <span className={styles.linkColumnTitle}>{title}</span>
      <nav className={styles.linkColumnList}>
        {links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className={styles.linkItem}
            onClick={saveScrollPosition}
          >
            {link.isNew ? (
              <span className={styles.linkItemBadge}>
                {link.label}
                <span className={styles.newBadge}>New</span>
              </span>
            ) : (
              link.label
            )}
          </a>
        ))}
      </nav>
    </div>
  )
}
