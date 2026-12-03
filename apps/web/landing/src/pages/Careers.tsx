import styles from './Careers.module.css'
import valueStyles from './CareersValues.module.css'
import positionStyles from './CareersPositions.module.css'
import contactStyles from './CareersContact.module.css'

export default function Careers() {
  const values = [
    {
      icon: '🚀',
      title: 'Mission-Driven',
      desc: 'We\'re not building another dating app. We\'re challenging a $9.9B industry that profits from loneliness.'
    },
    {
      icon: '🌍',
      title: 'Remote-First',
      desc: 'Work from anywhere in the world. We believe great talent isn\'t confined to one location.'
    },
    {
      icon: '🧠',
      title: 'AI-Augmented',
      desc: 'We use AI as a force multiplier. Our small team achieves big things with intelligent tooling.'
    },
    {
      icon: '💎',
      title: 'Quality Obsessed',
      desc: 'We\'d rather ship one polished feature than ten mediocre ones. Excellence is non-negotiable.'
    },
  ]

  const departments = [
    { icon: '💻', name: 'Engineering' },
    { icon: '🎨', name: 'Design' },
    { icon: '📊', name: 'Product' },
    { icon: '📣', name: 'Marketing' },
    { icon: '🤝', name: 'Operations' },
    { icon: '🛡️', name: 'Trust & Safety' },
  ]

  const perks = [
    { icon: '🏠', title: 'Remote Work' },
    { icon: '📚', title: 'Learning Budget' },
    { icon: '🎯', title: 'Equity Options' },
    { icon: '🌴', title: 'Flexible PTO' },
  ]

  return (
    <div className={styles.page}>
      {/* Hero Section */}
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <span className={styles.heroTagline}>Careers</span>
          <h1 className={styles.heroTitle}>
            Build the Future of<br />Human Connection
          </h1>
          <p className={styles.heroSubtitle}>
            Join a team that's proving technology can enhance humanity rather than exploit it. 
            We're building something different — and we need exceptional people to do it.
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className={styles.main}>
        {/* Working at BeSync */}
        <section className={valueStyles.valuesSection}>
          <h2 className={styles.sectionTitle}>Working at BeSync</h2>
          <div className={valueStyles.valuesGrid}>
            {values.map((value, index) => (
              <div key={index} className={valueStyles.valueCard}>
                <span className={valueStyles.valueIcon}>{value.icon}</span>
                <div className={valueStyles.valueContent}>
                  <h3>{value.title}</h3>
                  <p>{value.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Open Positions */}
        <section className={positionStyles.positionsSection}>
          <h2 className={styles.sectionTitle}>Open Positions</h2>
          <div className={positionStyles.comingSoonCard}>
            <span className={positionStyles.comingSoonIcon}>🚧</span>
            <h3 className={positionStyles.comingSoonTitle}>Positions Coming Soon</h3>
            <p className={positionStyles.comingSoonText}>
              We're preparing to publish our first job openings. We're looking for passionate 
              individuals who believe in our mission to transform online dating through 
              ethical technology.
            </p>
            <span className={positionStyles.comingSoonBadge}>
              ✨ Launching Q2 2026
            </span>

            {/* Department Preview */}
            <div className={positionStyles.departmentsGrid}>
              {departments.map((dept, index) => (
                <div key={index} className={positionStyles.departmentCard}>
                  <span className={positionStyles.departmentIcon}>{dept.icon}</span>
                  <span className={positionStyles.departmentName}>{dept.name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Contact Section */}
        <section className={contactStyles.contactSection}>
          <h2 className={contactStyles.contactTitle}>Interested in Joining?</h2>
          <p className={contactStyles.contactText}>
            We're always looking for exceptional talent. If you're passionate about building 
            technology that respects human dignity, we'd love to hear from you. Send us your 
            CV and a note about why BeSync resonates with you.
          </p>
          <a href="mailto:admin@besync.app" className={contactStyles.contactEmail}>
            📧 admin@besync.app
          </a>
        </section>

        {/* Perks */}
        <section className={valueStyles.perksSection}>
          <h2 className={styles.sectionTitle}>What We Offer</h2>
          <div className={valueStyles.perksGrid}>
            {perks.map((perk, index) => (
              <div key={index} className={valueStyles.perkCard}>
                <span className={valueStyles.perkIcon}>{perk.icon}</span>
                <span className={valueStyles.perkTitle}>{perk.title}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Location */}
        <section className={contactStyles.locationSection}>
          <span className={contactStyles.locationFlag}>🇳🇱</span>
          <h3 className={contactStyles.locationTitle}>Remote-First • HQ in Amsterdam</h3>
          <p className={contactStyles.locationText}>
            Work from anywhere while being part of a team based in the Netherlands.
            GDPR compliant • EU employment options available
          </p>
        </section>
      </main>
    </div>
  )
}
