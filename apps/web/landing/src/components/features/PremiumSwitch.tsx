import { useState } from 'react'
import styles from './PremiumSwitch.module.css'

export default function PremiumSwitch() {
  const [active, setActive] = useState(true)

  return (
    <div className={styles.container} onClick={() => setActive(!active)}>
      <div className={`${styles.switch} ${active ? styles.active : ''}`}>
        <div className={styles.knob}>
          {active ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
               <line x1="12" y1="5" x2="12" y2="19"></line>
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
            </svg>
          )}
        </div>
      </div>
      <div className={styles.label}>{active ? 'ACTIVE' : 'PAUSED'}</div>
    </div>
  )
}
