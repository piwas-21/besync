import { useState, useEffect, useCallback } from 'react'

interface UseTypingEffectOptions {
  words: string[]
  typeSpeed?: number
  deleteSpeed?: number
  pauseTime?: number
  switchTime?: number
}

/**
 * useTypingEffect - Custom hook for typing animation effect
 * 
 * Cycles through an array of words with typewriter animation.
 * Used in Hero section for dynamic tagline: "Reimagined." → "Transparent." → "Fair." → "Respectful."
 * 
 * @param options Configuration for typing speeds and words
 * @returns Current displayed text
 */
export function useTypingEffect({
  words,
  typeSpeed = 150,
  deleteSpeed = 50,
  pauseTime = 2000,
  switchTime = 500
}: UseTypingEffectOptions): string {
  const [displayText, setDisplayText] = useState(words[0] || '')
  const [wordIndex, setWordIndex] = useState(0)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isStarted, setIsStarted] = useState(false)

  const type = useCallback(() => {
    const currentWord = words[wordIndex]
    
    if (isDeleting) {
      // Deleting characters
      setDisplayText(prev => prev.slice(0, -1))
    } else {
      // Typing characters
      setDisplayText(prev => currentWord.slice(0, prev.length + 1))
    }
  }, [isDeleting, wordIndex, words])

  useEffect(() => {
    // Initial delay before starting animation
    if (!isStarted) {
      const startTimer = setTimeout(() => {
        setIsStarted(true)
        setIsDeleting(true) // Start by deleting first word
      }, pauseTime)
      return () => clearTimeout(startTimer)
    }

    const currentWord = words[wordIndex]
    let delay: number

    if (!isDeleting && displayText === currentWord) {
      // Finished typing, pause before deleting
      delay = pauseTime
      const timer = setTimeout(() => setIsDeleting(true), delay)
      return () => clearTimeout(timer)
    } else if (isDeleting && displayText === '') {
      // Finished deleting, move to next word
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Timer callback, not sync effect
      setIsDeleting(false)
      setWordIndex(prev => (prev + 1) % words.length)
      delay = switchTime
      const timer = setTimeout(type, delay)
      return () => clearTimeout(timer)
    } else {
      // Continue typing or deleting
      delay = isDeleting ? deleteSpeed : typeSpeed
      const timer = setTimeout(type, delay)
      return () => clearTimeout(timer)
    }
  }, [displayText, isDeleting, isStarted, wordIndex, words, type, pauseTime, switchTime, typeSpeed, deleteSpeed])

  return displayText
}

export default useTypingEffect
