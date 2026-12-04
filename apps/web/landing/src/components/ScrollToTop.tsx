import { useState, useEffect } from 'react'
import styles from './ScrollToTop.module.css'

interface ScrollToTopProps {
  hideWhenDrawerOpen?: boolean
}

/**
 * ScrollToTop - Floating button to scroll back to top
 * 
 * Industry best practices:
 * - Appears after scrolling down 300px
 * - Smooth scroll animation
 * - Accessible (keyboard, screen readers)
 * - Glassmorphism bi-modal theming
 * - Hides when mobile drawer is open (prevents overlap)
 */
export default function ScrollToTop({ hideWhenDrawerOpen = false }: Readonly<ScrollToTopProps>) {
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const toggleVisibility = () => {
      // Show button after scrolling 300px
      setIsVisible(window.scrollY > 300)
    }

    window.addEventListener('scroll', toggleVisibility, { passive: true })
    
    // Check initial position
    toggleVisibility()

    return () => window.removeEventListener('scroll', toggleVisibility)
  }, [])

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      scrollToTop()
    }
  }

  // Hide button if mobile drawer is open
  const shouldHide = hideWhenDrawerOpen || !isVisible

  return (
    <button
      className={`${styles.button} ${!shouldHide ? styles.visible : ''}`}
      onClick={scrollToTop}
      onKeyDown={handleKeyDown}
      aria-label="Scroll to top"
      title="Back to top"
      tabIndex={!shouldHide ? 0 : -1}
    >
      <svg 
        viewBox="0 0 24 24" 
        fill="none" 
        stroke="currentColor" 
        strokeWidth="2.5" 
        strokeLinecap="round" 
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polyline points="18 15 12 9 6 15" />
      </svg>
    </button>
  )
}
