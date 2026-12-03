import styles from './Features.module.css'
import coreStyles from './FeaturesCore.module.css'
import teasedStyles from './FeaturesTeased.module.css'

/**
 * Features Page — BeSync Feature Showcase
 * 
 * Strategic Tease Approach: Reveal WHAT and WHY, never HOW
 * Following the Pre-Launch SEO Strategy for IP protection
 */
export default function Features() {
  // Core differentiators - SAFE to publicize (competitive advantage from business model, not tech)
  const coreFeatures = [
    {
      icon: '🔐',
      title: 'Opt-In Auto-Renewal',
      tagline: 'Your choice, always',
      description: 'Auto-renewal is OFF by default. No surprise charges, no subscription traps. When your subscription ends, it ends. You decide if and when to renew.',
      highlight: 'No Hidden Fees',
    },
    {
      icon: '🚫',
      title: 'Zero Ads — Ever',
      tagline: 'Your attention belongs to your connections',
      description: 'No banner ads. No video ads. No sponsored profiles. No data selling. Your dating experience is yours alone, not a marketplace for advertisers.',
      highlight: 'Ad-Free Forever',
    },
    {
      icon: '⏸️',
      title: 'Flex Premium',
      tagline: 'Pause your subscription anytime',
      description: 'Life happens. Taking a break from dating? Pause your premium subscription and your unused days wait for you. No penalty, no pressure.',
      highlight: 'Premium That Waits',
    },
  ]

  // Teased features - reveal WHAT, hide HOW
  const teasedFeatures = [
    {
      icon: '✈️',
      title: 'TripSync',
      tagline: 'Meet travelers before you arrive',
      description: 'Planning a trip? Connect with locals and fellow travelers before you land. Dating meets travel, thoughtfully designed.',
      comingSoon: true,
    },
    {
      icon: '🛡️',
      title: 'Trust Verified',
      tagline: 'Know who you\'re really talking to',
      description: 'Multi-layer verification system that builds confidence without compromising privacy. Real people, real intentions.',
      comingSoon: true,
    },
    {
      icon: '🎮',
      title: 'Ice Breakers',
      tagline: 'Break the ice with fun activities',
      description: 'Move beyond "Hey" with interactive conversation starters designed to reveal personality, not just photos.',
      comingSoon: true,
    },
    {
      icon: '🎯',
      title: 'Mode Selection',
      tagline: 'Match by intention',
      description: 'Dating? Networking? Something more? Choose your mode and connect with people who share your current intentions.',
      comingSoon: true,
    },
  ]

  // Philosophy points
  const philosophy = [
    {
      title: 'Depth Over Speed',
      description: 'Fast consumption breeds shallow relationships. We advocate for deliberate slowness and earned interaction.',
    },
    {
      title: 'Biology Over Algorithms',
      description: 'Love is pheromones, voice tones, and shared silences. Our technology creates space for this biological reality.',
    },
    {
      title: 'Honor Over Gamification',
      description: 'We refuse to hack dopamine receptors to keep you glued to screens. Our goal is face time, not screen time.',
    },
  ]

  return (
    <div className={styles.page}>
      {/* Hero Section */}
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <span className={styles.heroBadge}>Features</span>
          <h1 className={styles.heroTitle}>
            Dating, <span className={styles.gradient}>Redesigned</span>
          </h1>
          <p className={styles.heroSubtitle}>
            Every feature built with one question: "Does this help people genuinely connect?"
            If the answer is no, it doesn't exist in BeSync.
          </p>
        </div>
      </header>

      <main className={styles.main}>
        {/* Core Features - The Three Promises */}
        <section className={coreStyles.coreSection}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Our Three Promises</h2>
            <p className={styles.sectionSubtitle}>
              Not features — commitments. These define who we are.
            </p>
          </div>
          
          <div className={coreStyles.coreGrid}>
            {coreFeatures.map((feature, index) => (
              <article key={index} className={coreStyles.coreCard}>
                <div className={coreStyles.coreHighlight}>{feature.highlight}</div>
                <span className={coreStyles.coreIcon}>{feature.icon}</span>
                <h3 className={coreStyles.coreTitle}>{feature.title}</h3>
                <p className={coreStyles.coreTagline}>{feature.tagline}</p>
                <p className={coreStyles.coreDescription}>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Teased Features */}
        <section className={teasedStyles.teasedSection}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>What's Coming</h2>
            <p className={styles.sectionSubtitle}>
              Innovation in progress. These features are being crafted with care.
            </p>
          </div>
          
          <div className={teasedStyles.teasedGrid}>
            {teasedFeatures.map((feature, index) => (
              <article key={index} className={teasedStyles.teasedCard}>
                {feature.comingSoon && (
                  <span className={teasedStyles.comingSoonBadge}>Coming Soon</span>
                )}
                <span className={teasedStyles.teasedIcon}>{feature.icon}</span>
                <h3 className={teasedStyles.teasedTitle}>{feature.title}</h3>
                <p className={teasedStyles.teasedTagline}>{feature.tagline}</p>
                <p className={teasedStyles.teasedDescription}>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Philosophy Section */}
        <section className={teasedStyles.philosophySection}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Our Philosophy</h2>
            <p className={styles.sectionSubtitle}>
              The principles that guide every decision we make.
            </p>
          </div>
          
          <div className={teasedStyles.philosophyGrid}>
            {philosophy.map((item, index) => (
              <div key={index} className={teasedStyles.philosophyItem}>
                <h3 className={teasedStyles.philosophyTitle}>{item.title}</h3>
                <p className={teasedStyles.philosophyDescription}>{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA Section */}
        <section className={styles.ctaSection}>
          <h2 className={styles.ctaTitle}>Ready to Experience Something Different?</h2>
          <p className={styles.ctaSubtitle}>
            Join thousands who are waiting for dating done right.
          </p>
          <a href="/#waitlist" className="btn btn-primary btn-lg">
            Join the Waitlist
          </a>
        </section>
      </main>
    </div>
  )
}
