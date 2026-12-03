import { useState, type KeyboardEvent } from 'react'
import styles from './PremiumSwitch.module.css'

interface PremiumSwitchProps {
  /** Accessible name of the switch, e.g. the feature card title. */
  label: string
}

export default function PremiumSwitch({ label }: Readonly<PremiumSwitchProps>) {
  const [active, setActive] = useState(true)
  const toggle = () => setActive((current) => !current)
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    toggle()
  }

  return (
    <div
      className={styles.container}
      role="switch"
      aria-checked={active}
      aria-label={label}
      tabIndex={0}
      onClick={toggle}
      onKeyDown={onKeyDown}
    >
      <div className={`${styles.switch} ${active ? styles.active : ''}`}>
        <div className={styles.knob}>
          {active ? (
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
               <line x1="12" y1="5" x2="12" y2="19"></line>
            </svg>
          ) : (
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
            </svg>
          )}
        </div>
      </div>
      <div className={styles.label} aria-hidden="true">{active ? 'ACTIVE' : 'PAUSED'}</div>
    </div>
  )
}
