import { useEffect } from 'react'
import styles from './Toast.module.css'

interface ToastProps {
  message: string
  type: 'success' | 'error'
  isVisible: boolean
  onClose: () => void
}

/**
 * Toast Component - Notification popup for user feedback
 * 
 * Displays success or error messages with auto-dismiss functionality.
 * Follows BeSync "Trust-Grade" design with subtle animations.
 */
export default function Toast({ message, type, isVisible, onClose }: Readonly<ToastProps>) {
  // Auto-dismiss after 4 seconds
  useEffect(() => {
    if (isVisible) {
      const timer = setTimeout(onClose, 4000)
      return () => clearTimeout(timer)
    }
  }, [isVisible, onClose])

  if (!isVisible) return null

  return (
    <div className={`${styles.toast} ${styles[type]} ${isVisible ? styles.visible : ''}`}>
      <span className={styles.icon}>
        {type === 'success' ? '🎉' : '⚠️'}
      </span>
      <span className={styles.message}>{message}</span>
      <button 
        className={styles.closeButton} 
        onClick={onClose}
        aria-label="Close notification"
      >
        ×
      </button>
    </div>
  )
}
