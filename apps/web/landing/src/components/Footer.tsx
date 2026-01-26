import { useState, useEffect, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { addToWaitlist } from '../lib/waitlist'
import styles from './Footer.module.css'

// Helper to save scroll position before navigating to legal pages
const saveScrollPosition = () => {
  sessionStorage.setItem('besync-scroll-position', String(window.scrollY))
}

export default function Footer() {
  const { t } = useTranslation('landing')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [email, setEmail] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Sync theme with document
  useEffect(() => {
    const updateTheme = () => {
      const currentTheme = document.documentElement.getAttribute('data-theme') as 'dark' | 'light'
      setTheme(currentTheme || 'dark')
    }
    updateTheme()
    
    const observer = new MutationObserver(updateTheme)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (isSubmitting || !email) return

    setIsSubmitting(true)
    setError(null)
    
    const result = await addToWaitlist(email, 'footer')
    
    if (result.success) {
      setSubscribed(true)
      setEmail('')
    } else {
      setError(result.error || t('footer.newsletter.error', 'Something went wrong. Please try again.'))
    }
    setIsSubmitting(false)
  }

  const socialLinks = [
    { name: 'Instagram', url: 'https://instagram.com/BeSyncdating', label: 'IG' },
    { name: 'X (Twitter)', url: 'https://twitter.com/BeSyncdating', label: 'X' },
    { name: 'LinkedIn', url: 'https://linkedin.com/company/BeSyncdating', label: 'LI' },
  ]

  const productLinks = [
    { label: t('footer.links.features', 'Features'), href: '/#features' },
    { label: t('footer.links.pricing', 'Pricing'), href: '/#pricing' },
    { label: t('footer.links.waitlist', 'Waitlist'), href: '/#cta', isNew: true },
  ]

  const companyLinks = [
    { label: t('footer.links.about', 'About'), href: '/about' },
    { label: t('footer.links.contact', 'Contact'), href: '/contact' },
    { label: t('footer.links.careers', 'Careers'), href: '/careers' },
  ]

  const legalLinks = [
    { label: t('footer.links.privacy', 'Privacy'), href: '/privacy' },
    { label: t('footer.links.terms', 'Terms'), href: '/terms' },
    { label: t('footer.links.cookies', 'Cookies'), href: '/cookies' },
  ]

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        {/* Main Grid */}
        <div className={styles.mainGrid}>
          {/* Brand Column */}
          <div className={styles.brandColumn}>
            <span className={styles.logo}>
              <img 
                src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'} 
                alt="BeSync" 
                className={styles.logoIcon} 
              />
              <span>BeSync</span>
            </span>
            <p className={styles.tagline}>
              {t('footer.tagline', 'Dating, reimagined. Where authentic connections meet intelligent matching.')}
            </p>
            
            {/* Newsletter */}
            <div className={styles.newsletter}>
              <span className={styles.newsletterLabel}>
                {t('footer.newsletter.label', 'Stay Updated')}
              </span>
              {subscribed ? (
                <p style={{ color: 'var(--bio-cyan)', fontSize: '0.9rem' }}>
                  ✓ {t('footer.newsletter.success', 'Thanks for subscribing!')}
                </p>
              ) : (
                <>
                  <form className={styles.newsletterForm} onSubmit={handleNewsletterSubmit}>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('footer.newsletter.placeholder', 'Enter your email')}
                      className={styles.newsletterInput}
                      required
                      disabled={isSubmitting}
                    />
                    <button 
                      type="submit" 
                      className={styles.newsletterButton}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? '...' : t('footer.newsletter.button', 'Subscribe')}
                    </button>
                  </form>
                  {error && (
                    <p style={{ color: 'var(--electric-violet)', fontSize: '0.8rem', marginTop: '0.5rem' }}>
                      {error}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Social Links */}
            <div className={styles.socialRow}>
              {socialLinks.map((link) => (
                <a
                  key={link.name}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.name}
                  className={styles.socialLink}
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          {/* Product Links */}
          <div className={styles.linkColumn}>
            <span className={styles.linkColumnTitle}>
              {t('footer.columns.product', 'Product')}
            </span>
            <nav className={styles.linkColumnList}>
              {productLinks.map((link) => (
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

          {/* Company Links */}
          <div className={styles.linkColumn}>
            <span className={styles.linkColumnTitle}>
              {t('footer.columns.company', 'Company')}
            </span>
            <nav className={styles.linkColumnList}>
              {companyLinks.map((link) => (
                <a 
                  key={link.href} 
                  href={link.href} 
                  className={styles.linkItem}
                  onClick={saveScrollPosition}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>

          {/* Legal Links */}
          <div className={styles.linkColumn}>
            <span className={styles.linkColumnTitle}>
              {t('footer.columns.legal', 'Legal')}
            </span>
            <nav className={styles.linkColumnList}>
              {legalLinks.map((link) => (
                <a 
                  key={link.href} 
                  href={link.href} 
                  className={styles.linkItem}
                  onClick={saveScrollPosition}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className={styles.bottomBar}>
          <p className={styles.copyright}>
            {t('footer.copyright', { year: new Date().getFullYear() })}
          </p>
          
          <span className={styles.trustBadge}>
            {t('footer.madeIn', 'Made in Netherlands')}
          </span>

          <div className={styles.bottomLinks}>
            <a href="/privacy" className={styles.bottomLink} onClick={saveScrollPosition}>
              {t('footer.links.privacy', 'Privacy')}
            </a>
            <a href="/terms" className={styles.bottomLink} onClick={saveScrollPosition}>
              {t('footer.links.terms', 'Terms')}
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
