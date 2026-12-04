import styles from './VaultLock.module.css'

export default function VaultLock() {
  return (
    <div className={styles.container}>
      <div className={styles.lockRingOuter}></div>
      <div className={styles.lockRingInner}></div>
      <div className={styles.shield}>
         <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" className={styles.pulsePath} />
         </svg>
      </div>
      <div className={styles.statusText}>AES-256 ACTIVE</div>
    </div>
  )
}
