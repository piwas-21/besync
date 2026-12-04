import { useTranslation } from 'react-i18next'
import FooterBrand from './footer/FooterBrand'
import FooterLinkColumn from './footer/FooterLinkColumn'
import FooterBottomBar from './footer/FooterBottomBar'
import styles from './Footer.module.css'

export default function Footer() {
  const { t } = useTranslation(['landing', 'common'])

  const productLinks = [
    { label: t('footer.links.features', 'Features'), href: '/features' },
    { label: t('footer.links.blog', 'Blog'), href: '/blog' },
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
          <FooterBrand />
          <FooterLinkColumn title={t('footer.columns.product', 'Product')} links={productLinks} />
          <FooterLinkColumn title={t('footer.columns.company', 'Company')} links={companyLinks} />
          <FooterLinkColumn title={t('footer.columns.legal', 'Legal')} links={legalLinks} />
        </div>

        {/* Bottom Bar - Made in NL | Copyright | Language */}
        <FooterBottomBar />
      </div>
    </footer>
  )
}
