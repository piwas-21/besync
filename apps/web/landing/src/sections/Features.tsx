import { useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import SectionBadge from '../components/SectionBadge'
import ParticleMesh from '../components/features/ParticleMesh'
import DopamineGraph from '../components/features/DopamineGraph'
import VaultLock from '../components/features/VaultLock'
import PremiumSwitch from '../components/features/PremiumSwitch'
import ReceiptShredder from '../components/features/ReceiptShredder'
import FocusPulse from '../components/features/FocusPulse'
import styles from './Features.module.css'

// Focus Pulse card index (0-based)
const FOCUS_PULSE_INDEX = 2

export default function Features() {
  const { t } = useTranslation('landing')
  const gridRef = useRef<HTMLElement>(null)

  // Mouse move effect for card gloss
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!gridRef.current) return
      const cards = gridRef.current.getElementsByClassName(styles.card) as HTMLCollectionOf<HTMLElement>
      
      for (const card of cards) {
        const rect = card.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        card.style.setProperty('--mouse-x', `${x}px`)
        card.style.setProperty('--mouse-y', `${y}px`)
      }
    }

    window.addEventListener('mousemove', handleMouseMove)
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [])

  // Auto-scroll to Focus Pulse card on mobile (same as Pricing Best Value)
  useEffect(() => {
    if (!gridRef.current) return
    
    // Only scroll on mobile (when carousel is active)
    const isMobile = window.innerWidth <= 600
    if (!isMobile) return
    
    // Wait for cards to render
    const timer = setTimeout(() => {
      if (!gridRef.current) return
      const cardWidth = 320 // Card width + gap
      const containerWidth = gridRef.current.offsetWidth
      const scrollPosition = (FOCUS_PULSE_INDEX * cardWidth) - (containerWidth / 2) + (cardWidth / 2)
      gridRef.current.scrollTo({ left: scrollPosition, behavior: 'auto' })
    }, 100)
    
    return () => clearTimeout(timer)
  }, [])

  // Scroll carousel by one card width
  const scroll = (direction: 'left' | 'right') => {
    if (!gridRef.current) return
    const cardWidth = 320 // Approximate card width + gap
    const scrollAmount = direction === 'left' ? -cardWidth : cardWidth
    gridRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' })
  }

  return (
    <SectionWrapper
      id="features"
      variant="primary"
      showHeader={false}
      className={styles.sectionContent}
    >
      {/* Background Kinetic Mesh */}
      <ParticleMesh />

      <div className={styles.container}>
        {/* Custom Header with Gradient Title */}
        <header className={styles.header}>
          <SectionBadge number={t('features.sectionNumber')} />
          <h2 id="features-title" className={styles.title}>{t('features.title')}</h2>
          <p className={styles.subtitle}>{t('features.subtitle')}</p>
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

          {/* Neural Dashboard Grid */}
          <section className={styles.grid} ref={gridRef} aria-labelledby="features-title">
            
            {/* 1. HERO: Anti-Dopamine (Live Graph) */}
            <article className={`${styles.card} ${styles.cardLarge}`}>
              <div className={styles.visualContainer}>
                <DopamineGraph />
              </div>
              <h3 className={styles.cardTitle}>{t('features.items.antiDopamine.title')}</h3>
              <p className={styles.cardDescription}>{t('features.items.antiDopamine.description')}</p>
            </article>

            {/* 2. No Auto-Renewal (Receipt Shredder) */}
            <article className={`${styles.card} ${styles.cardMedium}`}>
              <div className={styles.visualContainer}>
                <ReceiptShredder />
              </div>
              <h3 className={styles.cardTitle}>{t('features.items.noAutoRenewal.title')}</h3>
              <p className={styles.cardDescription}>{t('features.items.noAutoRenewal.description')}</p>
            </article>

            {/* 3. The Focus Pulse (Radar) - Highlighted card */}
            <article className={`${styles.card} ${styles.cardMedium} ${styles.cardFeatured}`}>
              <div className={styles.visualContainer}>
                <FocusPulse />
              </div>
              <h3 className={styles.cardTitle}>{t('features.items.focusPulse.title')}</h3>
              <p className={styles.cardDescription}>{t('features.items.focusPulse.description')}</p>
            </article>

            {/* 4. Flex Premium (Interactive Switch) */}
            <article className={`${styles.card} ${styles.cardMedium}`}>
              <div className={styles.visualContainer}>
                <PremiumSwitch label={t('features.items.flexPremium.title')} />
              </div>
              <h3 className={styles.cardTitle}>{t('features.items.flexPremium.title')}</h3>
              <p className={styles.cardDescription}>{t('features.items.flexPremium.description')}</p>
            </article>

            {/* 5. The Vault (Rotating Lock) */}
            <article className={`${styles.card} ${styles.cardMedium}`}>
               <div className={styles.visualContainer}>
                <VaultLock />
              </div>
              <h3 className={styles.cardTitle}>{t('features.items.privacyVault.title')}</h3>
              <p className={styles.cardDescription}>{t('features.items.privacyVault.description')}</p>
            </article>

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
