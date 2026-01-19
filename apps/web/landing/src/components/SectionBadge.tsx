import styles from './SectionBadge.module.css'

interface SectionBadgeProps {
  number: string
}

export default function SectionBadge({ number }: SectionBadgeProps) {
  return (
    <span className={styles.badge}>
      {number}
    </span>
  )
}
