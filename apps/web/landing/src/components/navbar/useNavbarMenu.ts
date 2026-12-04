import { useState, useEffect, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

// Pages that should show close button (X) instead of CTA
// Includes all dedicated pages that aren't the main landing page
const CLOSEABLE_PAGES = new Set([
  '/privacy', '/terms', '/contact', '/about', '/careers', '/cookies',
  '/features', '/blog', '/unsubscribe'
])

// Check if path starts with /blog (for individual posts)
export const isCloseablePage = (pathname: string) => {
  return CLOSEABLE_PAGES.has(pathname) || pathname.startsWith('/blog/')
}

const scrollToSection = (hash: string, delay: number) => {
  setTimeout(() => {
    const element = document.querySelector(`#${hash}`)
    element?.scrollIntoView({ behavior: 'smooth' })
  }, delay)
}

/**
 * Mobile drawer state and the Navbar's navigation behaviour: Escape handling,
 * body scroll lock, closing dedicated pages and in-page section links.
 */
export function useNavbarMenu(onMobileMenuChange?: (isOpen: boolean) => void) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  // Check if current page is a closeable page (shows X button)
  const isLegalPage = isCloseablePage(location.pathname)

  // Notify parent component when mobile menu state changes
  useEffect(() => {
    onMobileMenuChange?.(isMenuOpen)
  }, [isMenuOpen, onMobileMenuChange])

  // Handle close/back for legal pages
  const handleCloseLegalPage = useCallback(() => {
    // Set flag to tell App.tsx to restore scroll position
    sessionStorage.setItem('besync-restore-scroll', 'true')

    // Navigate to home - App.tsx will handle scroll restoration
    navigate('/')
  }, [navigate])

  // Close menu on escape key (or close legal page)
  const handleEscapeKey = useCallback((e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    if (isLegalPage) {
      handleCloseLegalPage()
    } else if (isMenuOpen) {
      setIsMenuOpen(false)
    }
  }, [isMenuOpen, isLegalPage, handleCloseLegalPage])

  // Body scroll lock when drawer is open
  useEffect(() => {
    document.body.style.overflow = isMenuOpen ? 'hidden' : ''

    document.addEventListener('keydown', handleEscapeKey)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', handleEscapeKey)
    }
  }, [isMenuOpen, handleEscapeKey])

  const closeMenu = useCallback(() => setIsMenuOpen(false), [])
  const toggleMenu = useCallback(() => setIsMenuOpen((open) => !open), [])

  // Close drawer and scroll to section
  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    setIsMenuOpen(false)
    if (!href.startsWith('#') && !href.startsWith('/#')) return

    e.preventDefault()
    const hash = href.split('#')[1]

    if (isLegalPage) {
      // On a dedicated page, navigate home first
      navigate('/')
      scrollToSection(hash, 100)
    } else {
      // Wait for drawer close animation, then scroll
      scrollToSection(hash, 150)
    }
  }

  return { isMenuOpen, isLegalPage, closeMenu, toggleMenu, handleCloseLegalPage, handleNavClick }
}
