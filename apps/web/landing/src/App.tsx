import { useTranslation } from 'react-i18next'
import { useState, useEffect } from 'react'
import Navbar from './components/Navbar'
import Hero from './sections/Hero'
import Problem from './sections/Problem'
import Manifesto from './sections/Manifesto'
import Promises from './sections/Promises'
import Features from './sections/Features'
import Pricing from './sections/Pricing'
import FAQ from './sections/FAQ'
import CTA from './sections/CTA'
import './App.css'

function App() {
  useTranslation('landing') // Initialize i18n namespace
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  
  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])
  
  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark')
  }

  return (
    <div className="app">
      <Navbar theme={theme} onThemeToggle={toggleTheme} />
      <main>
        <Hero />
        <Problem />
        <Manifesto />
        <Promises />
        <Features />
        <Pricing />
        <FAQ />
        <CTA />
      </main>
    </div>
  )
}

export default App


