import { useTranslation } from 'react-i18next'
import { useState, useEffect } from 'react'
import Navbar from './components/Navbar'
import Hero from './sections/Hero'
import './App.css'

function App() {
  const { t } = useTranslation('landing')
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
        {/* More sections will be added here */}
        <section className="coming-soon">
          <div className="container">
            <h2>🚧 More sections coming soon...</h2>
            <p>Manifesto, Features, Pricing, FAQ, and more!</p>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
