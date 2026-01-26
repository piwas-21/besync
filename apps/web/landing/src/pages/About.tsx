import styles from './About.module.css'

export default function About() {
  const values = [
    {
      icon: '🌊',
      title: 'Depth Over Speed',
      desc: 'Fast consumption breeds shallow relationships. We advocate for deliberate slowness and earned interaction.'
    },
    {
      icon: '🧬',
      title: 'Biology Over Algorithms',
      desc: 'Love is pheromones, voice tones, and shared silences. Our technology creates space for this biological reality.'
    },
    {
      icon: '🎖️',
      title: 'Honor Over Gamification',
      desc: 'We refuse to hack dopamine receptors to keep you glued to screens. Our goal is face time, not screen time.'
    },
  ]

  const promises = [
    {
      icon: '🔐',
      title: 'Opt-In Auto-Renewal',
      desc: 'Auto-renewal is OFF by default. No surprise charges, ever. You choose when to renew.'
    },
    {
      icon: '🚫',
      title: 'No Ads — Ever',
      desc: 'No banner ads. No video ads. No sponsored profiles. Your attention belongs to your potential connection.'
    },
    {
      icon: '⏸️',
      title: 'Flex Premium',
      desc: 'Pause your subscription anytime. Use your premium days when convenient. We adapt to your life.'
    },
  ]

  const stats = [
    { value: '2026', label: 'Launch Year' },
    { value: '🇳🇱', label: 'HQ Location' },
    { value: '16', label: 'Core Innovations' },
    { value: '∞', label: 'Commitment to Trust' },
  ]

  return (
    <div className={styles.page}>
      {/* Hero Section */}
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <span className={styles.heroTagline}>Our Story</span>
          <h1 className={styles.heroTitle}>
            Dating, Reimagined.
          </h1>
          <p className={styles.heroSubtitle}>
            In the last 20 years, technology solved accessibility but murdered intimacy. 
            The "Swipe Culture" transformed humans into disposable products. 
            We're here to change that.
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className={styles.main}>
        {/* Story Section */}
        <section className={styles.storySection}>
          <h2 className={styles.sectionTitle}>The Problem We're Solving</h2>
          <div className={styles.storyContent}>
            <div className={styles.storyText}>
              <p>
                Modern dating apps have turned relationship-seeking into a game with no winners. 
                Endless swiping creates decision fatigue. Gamification hijacks dopamine receptors. 
                Anonymity enables cruelty without consequence.
              </p>
              <p>
                The result? A generation that is more connected than ever, yet lonelier than ever. 
                People want to <em>connect</em>, but the market only taught them to <em>consume</em>.
              </p>
              <p>
                We are not a "Dating App." We are a <strong>Social Synchronization Protocol</strong> — 
                a quiet, safe room where souls can finally hear each other through the digital noise.
              </p>
            </div>
            <blockquote className={styles.storyQuote}>
              "Don't just match. Be Sync."
            </blockquote>
          </div>
        </section>

        {/* Values Grid */}
        <section className={styles.valuesSection}>
          <h2 className={styles.sectionTitle}>Our Principles</h2>
          <div className={styles.valuesGrid}>
            {values.map((value, index) => (
              <div key={index} className={styles.valueCard}>
                <span className={styles.valueIcon}>{value.icon}</span>
                <h3 className={styles.valueTitle}>{value.title}</h3>
                <p className={styles.valueDesc}>{value.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Promises Section */}
        <section className={styles.promisesSection}>
          <h2 className={styles.sectionTitle}>Our Three Promises</h2>
          <div className={styles.promisesList}>
            {promises.map((promise, index) => (
              <div key={index} className={styles.promiseItem}>
                <span className={styles.promiseIcon}>{promise.icon}</span>
                <div className={styles.promiseContent}>
                  <h3>{promise.title}</h3>
                  <p>{promise.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Stats Section */}
        <section className={styles.statsSection}>
          {stats.map((stat, index) => (
            <div key={index} className={styles.statCard}>
              <span className={styles.statValue}>{stat.value}</span>
              <span className={styles.statLabel}>{stat.label}</span>
            </div>
          ))}
        </section>

        {/* Team Section */}
        <section className={styles.teamSection}>
          <h2 className={styles.sectionTitle}>We're Building Something Different</h2>
          <p className={styles.teamNote}>
            BeSync is not just a software project. It's an <strong>Anthropological Intervention</strong>. 
            We're challenging a $9.9 billion industry that profits from loneliness, proving that 
            technology can be a force for genuine human connection.
          </p>
          <a href="/careers" className={styles.teamCta}>
            Join Our Mission →
          </a>
        </section>

        {/* Location Section */}
        <section className={styles.locationSection}>
          <span className={styles.locationFlag}>🇳🇱</span>
          <h3 className={styles.locationTitle}>Amsterdam, Netherlands</h3>
          <p className={styles.locationText}>
            Remote-first team • GDPR compliant • EU data residency
          </p>
        </section>
      </main>
    </div>
  )
}
