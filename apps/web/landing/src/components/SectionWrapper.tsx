import type { ReactNode } from 'react'
import SectionBadge from './SectionBadge'
import styles from './SectionWrapper.module.css'

/**
 * SectionWrapper - Global section template component
 * 
 * Provides consistent styling across all landing page sections:
 * - Automatic background alternation (primary/secondary)
 * - Consistent padding, container, and header styles
 * - Section numbering via SectionBadge
 * - Responsive design built-in
 * 
 * @example
 * <SectionWrapper variant="primary" id="safety" number="04" title="Why BeSync is Safer">
 *   <SafetyPillarsGrid />
 * </SectionWrapper>
 */

export type SectionVariant = 'primary' | 'secondary'

export interface SectionWrapperProps {
  children: ReactNode
  id: string                           // Anchor ID for navigation
  variant: SectionVariant              // Background: primary=ocean-deep, secondary=ocean-mid
  number?: string                      // Section badge number (e.g., "04")
  title?: string                       // Section title
  subtitle?: string                    // Section subtitle
  className?: string                   // Additional custom styles for content
  headerClassName?: string             // Additional styles for header
  showHeader?: boolean                 // Whether to show header (default: true if title provided)
}

export default function SectionWrapper({
  children,
  id,
  variant,
  number,
  title,
  subtitle,
  className = '',
  headerClassName = '',
  showHeader = true
}: Readonly<SectionWrapperProps>) {
  const sectionClasses = [
    styles.section,
    variant === 'primary' ? styles.primary : styles.secondary,
  ].join(' ')

  const hasHeader = showHeader && (title || number)

  return (
    <section className={sectionClasses} id={id}>
      <div className={styles.container}>
        {hasHeader && (
          <header className={`${styles.header} ${headerClassName}`}>
            {number && <SectionBadge number={number} />}
            {title && <h2 className={styles.title}>{title}</h2>}
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </header>
        )}
        <div className={className}>
          {children}
        </div>
      </div>
    </section>
  )
}

/**
 * Section order reference (for variant assignment):
 * 
 * Position | Section           | Variant   | Number
 * ---------|-------------------|-----------|--------
 * 1        | Manifesto         | secondary | 01
 * 2        | Features          | primary   | 02
 * 3        | Comparison        | secondary | 03
 * 4        | WhyBeSyncIsSafer  | primary   | 04
 * 5        | Experience        | secondary | 05
 * 6        | Pricing           | primary   | 06
 * 7        | Trust             | secondary | 07
 * 8        | FAQ               | primary   | 08
 */
