import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import SectionWrapper from '../components/SectionWrapper'
import SectionBadge from '../components/SectionBadge'
import styles from './FAQ.module.css'

export default function FAQ() {
  const { t } = useTranslation('landing')
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  const faqItems = [
    'launch',
    'adFree',
    'noAutoRenewal',
    'pausePremium',
    'platforms',
    'inclusive',
  ]

  const toggleItem = (index: number) => {
    setOpenIndex(openIndex === index ? null : index)
  }

  return (
    <SectionWrapper
      id="faq"
      variant="primary"
      showHeader={false}
    >
      <div className={styles.container}>
        {/* Header */}
        <header className={styles.header}>
          <SectionBadge number={t('faq.sectionNumber')} />
          <h2 className={styles.title}>{t('faq.title')}</h2>
          <p className={styles.subtitle}>{t('faq.subtitle')}</p>
        </header>

        {/* FAQ List */}
        <div className={styles.faqList}>
          {faqItems.map((item, index) => (
            <div key={item} className={styles.faqItem}>
              <button
                className={styles.question}
                onClick={() => toggleItem(index)}
                aria-expanded={openIndex === index}
              >
                <span className={styles.questionText}>
                  {t(`faq.items.${item}.question`)}
                </span>
                <span aria-hidden="true" className={`${styles.icon} ${openIndex === index ? styles.iconOpen : ''}`}>
                  +
                </span>
              </button>
              <div className={`${styles.answer} ${openIndex === index ? styles.answerOpen : ''}`}>
                <p className={styles.answerContent}>
                  {t(`faq.items.${item}.answer`)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </SectionWrapper>
  )
}
