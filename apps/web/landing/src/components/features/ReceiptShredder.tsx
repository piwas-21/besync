import styles from './ReceiptShredder.module.css'

export default function ReceiptShredder() {
  return (
    <div className={styles.container}>
      <div className={styles.receipt}>
        <div className={styles.line}></div>
        <div className={styles.line}></div>
        <div className={styles.line}></div>
        <div className={styles.totalRow}>
           <span>TOTAL</span>
           <span>$0.00</span>
        </div>
        <div className={styles.stamp}>CHARGE<br/>BLOCKED</div>
      </div>
      <div className={styles.shredderLines}></div>
    </div>
  )
}
