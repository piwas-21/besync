import { useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import SectionBadge from '../components/SectionBadge'
import styles from './Pricing.module.css'
import cardStyles from './PricingCards.module.css'
import contentStyles from './PricingCardContent.module.css'

export default function Pricing() {
  const { t } = useTranslation('landing')
  const gridRef = useRef<HTMLElement>(null)

  const packages = [
    { key: 'weekly', popular: false },
    { key: 'monthly', popular: false },
    { key: 'quarterly', popular: true },
    { key: 'sixMonth', popular: false },
    { key: 'yearly', popular: false },
  ]

  // Find Best Value card index
  const bestValueIndex = packages.findIndex(pkg => pkg.popular)

  // Scroll to Best Value card on mobile on initial render
  useEffect(() => {
    if (!gridRef.current) return
    
    // Only scroll on mobile (when carousel is active)
    const isMobile = window.innerWidth <= 768
    if (!isMobile) return
    
    // Wait for cards to render
    const timer = setTimeout(() => {
      if (!gridRef.current) return
      const cardWidth = 300 // Card width + gap
      const containerWidth = gridRef.current.offsetWidth
      const scrollPosition = (bestValueIndex * cardWidth) - (containerWidth / 2) + (cardWidth / 2)
      gridRef.current.scrollTo({ left: scrollPosition, behavior: 'auto' })
    }, 100)
    
    return () => clearTimeout(timer)
  }, [bestValueIndex])

  // Scroll carousel by one card width
  const scroll = (direction: 'left' | 'right') => {
    if (!gridRef.current) return
    const cardWidth = 300 // Approximate card width + gap
    const scrollAmount = direction === 'left' ? -cardWidth : cardWidth
    gridRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' })
  }

  return (
    <SectionWrapper
      id="pricing"
      variant="primary"
      showHeader={false}
    >
      <div className={styles.container}>
        {/* Header */}
        <header className={styles.header}>
          <SectionBadge number={t('pricing.sectionNumber')} />
          <h2 id="pricing-title" className={styles.title}>{t('pricing.title')}</h2>
          <p className={styles.subtitle}>{t('pricing.subtitle')}</p>
          <p className={styles.note}>{t('pricing.note')}</p>
        </header>

        {/* Carousel Container with Navigation */}
        <div className={styles.carouselContainer}>
          {/* Left Arrow */}
          <button 
            className={`${styles.carouselArrow} ${styles.arrowLeft}`}
            onClick={() => scroll('left')}
            aria-label={t('carousel.previous', { ns: 'common', defaultValue: 'Previous' })}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          {/* Pricing Cards Grid */}
          <section className={cardStyles.grid} ref={gridRef} aria-labelledby="pricing-title">
            {packages.map((pkg) => (
              <article 
                key={pkg.key} 
                className={`${cardStyles.card} ${pkg.popular ? cardStyles.cardPopular : ''}`}
              >
                <span className={cardStyles.badge}>
                  {t(`pricing.packages.${pkg.key}.badge`)}
                </span>
                <h3 className={contentStyles.cardName}>
                  {t(`pricing.packages.${pkg.key}.name`)}
                </h3>
                <div className={contentStyles.priceWrapper}>
                  <span className={contentStyles.currency}>€</span>
                  <span className={contentStyles.price}>
                    {t(`pricing.packages.${pkg.key}.price`)}
                  </span>
                  <span className={contentStyles.unit}>
                    {t(`pricing.packages.${pkg.key}.unit`)}
                  </span>
                </div>
                <ul className={contentStyles.featuresList}>
                  {(t(`pricing.packages.${pkg.key}.features`, { returnObjects: true }) as string[]).map((feature) => (
                    <li key={feature} className={contentStyles.featureItem}>
                      {feature}
                    </li>
                  ))}
                </ul>
                <a href="#cta" className={contentStyles.ctaButton}>
                  {t('buttons.getEarlyAccess', { ns: 'common' })}
                </a>
              </article>
            ))}
          </section>

          {/* Right Arrow */}
          <button 
            className={`${styles.carouselArrow} ${styles.arrowRight}`}
            onClick={() => scroll('right')}
            aria-label={t('carousel.next', { ns: 'common', defaultValue: 'Next' })}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      </div>
    </SectionWrapper>
  )
}

