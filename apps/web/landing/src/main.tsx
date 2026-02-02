import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { inject } from '@vercel/analytics'
import { injectSpeedInsights } from '@vercel/speed-insights'
import './i18n/config'
import './index.css'
import App from './App'

// ============================================
// Vercel Analytics & Speed Insights
// ============================================
inject() // Vercel Analytics - visitor tracking
injectSpeedInsights() // Speed Insights - Core Web Vitals (LCP, CLS, INP)

// ============================================
// Service Worker Registration
// ============================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('[BeSync] Service Worker registered:', registration.scope)
      })
      .catch((error) => {
        console.log('[BeSync] Service Worker registration failed:', error)
      })
  })
}

// ============================================
// Console Easter Egg - Trust-Grade AI Platform
// ============================================
console.log(`
%c◆ BeSync
%cDon't just match. Be Sync.

No Ads. No Auto-Renewal. Just True Connections.
Trust-Grade AI Platform powered by Cognitive Intelligence.

Built with love in Amsterdam 🇳🇱
`,
'color: #22d3ee; font-size: 24px; font-weight: bold;',
'color: #a78bfa; font-size: 14px;'
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<div className="loading">Loading...</div>}>
        <App />
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
)
