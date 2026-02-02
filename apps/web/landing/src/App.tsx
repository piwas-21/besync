import { useTranslation } from 'react-i18next'
import { useState, useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import ScrollToTop from './components/ScrollToTop'
import Landing from './pages/Landing'
import Privacy from './pages/Privacy'
import Terms from './pages/Terms'
import Contact from './pages/Contact'
import About from './pages/About'
import Careers from './pages/Careers'
import Cookies from './pages/Cookies'
import Unsubscribe from './pages/Unsubscribe'
import Features from './pages/Features'
import { Blog, BlogPost } from './pages/Blog'
import './App.css'

function App() {
  useTranslation('landing') // Initialize i18n namespace
  useTranslation('legal') // Initialize legal namespace
  
  // Initialize theme from localStorage with fallback to 'dark'
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('besync-theme')
    return (saved === 'light' || saved === 'dark') ? saved : 'dark'
  })
  
  // Track mobile drawer state for scroll-to-top visibility
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  
  const location = useLocation()
  
  // Apply theme to document and persist to localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('besync-theme', theme)
  }, [theme])

  // Scroll behavior on route change
  useEffect(() => {
    const shouldRestoreScroll = sessionStorage.getItem('besync-restore-scroll')
    
    if (shouldRestoreScroll === 'true') {
      // Restore scroll position when returning from legal page via X button
      sessionStorage.removeItem('besync-restore-scroll')
      const savedPosition = sessionStorage.getItem('besync-scroll-position')
      
      if (savedPosition) {
        // Use multiple requestAnimationFrame calls for reliable scroll after full render
        const scrollToPosition = () => {
          window.scrollTo({
            top: parseInt(savedPosition, 10),
            behavior: 'instant'
          })
        }
        
        // Wait for content to be fully rendered
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            scrollToPosition()
          })
        })
      }
    } else {
      // Normal navigation - scroll to top
      window.scrollTo(0, 0)
    }
  }, [location.pathname])
  
  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark')
  }

  return (
    <div className="app">
      <Navbar 
        theme={theme} 
        onThemeToggle={toggleTheme}
        onMobileMenuChange={setIsMobileMenuOpen}
      />
      <main>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/about" element={<About />} />
          <Route path="/careers" element={<Careers />} />
          <Route path="/cookies" element={<Cookies />} />
          <Route path="/unsubscribe" element={<Unsubscribe />} />
          <Route path="/features" element={<Features />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
        </Routes>
      </main>
      <Footer />
      <ScrollToTop hideWhenDrawerOpen={isMobileMenuOpen} />
    </div>
  )
}

export default App
