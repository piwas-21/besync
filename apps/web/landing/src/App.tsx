import { useTranslation } from 'react-i18next'
import { useState, useEffect } from 'react'
import Navbar from './components/Navbar'
import Hero from './sections/Hero'
import Problem from './sections/Problem'
import Manifesto from './sections/Manifesto'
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
        {/* More sections will be added: Features, Pricing, FAQ */}
      </main>
    </div>
  )
}

export default App

