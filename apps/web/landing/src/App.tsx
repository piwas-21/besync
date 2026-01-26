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
import './App.css'

function App() {
  useTranslation('landing') // Initialize i18n namespace
  useTranslation('legal') // Initialize legal namespace
  
  // Initialize theme from localStorage with fallback to 'dark'
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('besync-theme')
    return (saved === 'light' || saved === 'dark') ? saved : 'dark'
  })
  const location = useLocation()
  
  // Apply theme to document and persist to localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('besync-theme', theme)
  }, [theme])

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  
  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark')
  }

  // Legal pages have their own nav/footer
  const isLegalPage = ['/privacy', '/terms', '/contact'].includes(location.pathname)

  return (
    <div className="app">
      {!isLegalPage && <Navbar theme={theme} onThemeToggle={toggleTheme} />}
      <main>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/contact" element={<Contact />} />
        </Routes>
      </main>
      {!isLegalPage && <Footer />}
      <ScrollToTop />
    </div>
  )
}

export default App
