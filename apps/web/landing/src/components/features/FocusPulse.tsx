import styles from './FocusPulse.module.css'

export default function FocusPulse() {
  return (
    <div className={styles.container}>
      <div className={styles.pulseRing}></div>
      <div className={styles.pulseRing} style={{ animationDelay: '1s' }}></div>
      <div className={styles.pulseRing} style={{ animationDelay: '2s' }}></div>
      <div className={styles.core}>
        <div className={styles.heartbeat}></div>
      </div>
      <div className={styles.scannerLine}></div>
      <div className={styles.status}>SYNCING RHYTHM...</div>
    </div>
  )
}
