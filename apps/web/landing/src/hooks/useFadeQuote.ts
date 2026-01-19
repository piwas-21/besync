import { useState, useEffect, useCallback } from 'react'

interface UseFadeQuoteOptions {
  quotes: string[]
  displayTime?: number   // How long each quote is visible (ms)
  fadeTime?: number      // Duration of fade animation (ms)
}

interface UseFadeQuoteReturn {
  currentQuote: string
  isVisible: boolean
  quoteIndex: number
}

/**
 * useFadeQuote - Elegant fade rotation for manifesto quotes
 * 
 * Professional alternative to typing effect. Quotes fade in/out
 * with smooth transitions for a sophisticated, Apple-like feel.
 * 
 * @param options Configuration for quote rotation
 * @returns Current quote, visibility state, and index
 */
export function useFadeQuote({
  quotes,
  displayTime = 4000,
  fadeTime = 800
}: UseFadeQuoteOptions): UseFadeQuoteReturn {
  const [quoteIndex, setQuoteIndex] = useState(0)
  const [isVisible, setIsVisible] = useState(true)

  const rotateQuote = useCallback(() => {
    // Fade out
    setIsVisible(false)
    
    // After fade out, change quote and fade in
    setTimeout(() => {
      setQuoteIndex(prev => (prev + 1) % quotes.length)
      setIsVisible(true)
    }, fadeTime)
  }, [quotes.length, fadeTime])

  useEffect(() => {
    const interval = setInterval(rotateQuote, displayTime + fadeTime)
    return () => clearInterval(interval)
  }, [rotateQuote, displayTime, fadeTime])

  return {
    currentQuote: quotes[quoteIndex],
    isVisible,
    quoteIndex
  }
}

export default useFadeQuote
