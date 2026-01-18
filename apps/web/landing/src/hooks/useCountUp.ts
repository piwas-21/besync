import { useState, useEffect, useRef } from 'react'

interface UseCountUpOptions {
  start?: number
  end: number
  duration?: number
  delay?: number
}

/**
 * useCountUp - Animated counter hook
 * 
 * Animates a number from start to end value with easeOutExpo curve.
 * Professional effect for social proof counters like waitlist counts.
 * 
 * @param options Configuration for the counter animation
 * @returns Object with current count and increment function
 */
export function useCountUp({
  start = 0,
  end,
  duration = 2000,
  delay = 300
}: UseCountUpOptions) {
  const [count, setCount] = useState(start)
  const [hasStarted, setHasStarted] = useState(false)
  const targetRef = useRef(end)

  // Update target when end changes (e.g., after user signup)
  useEffect(() => {
    targetRef.current = end
  }, [end])

  // Initial count-up animation
  useEffect(() => {
    const startTimer = setTimeout(() => {
      setHasStarted(true)
      
      const startTime = Date.now()
      const startValue = count
      const endValue = targetRef.current

      const animate = () => {
        const elapsed = Date.now() - startTime
        const progress = Math.min(elapsed / duration, 1)
        
        // easeOutExpo curve for smooth deceleration
        const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress)
        
        const currentCount = Math.floor(startValue + (endValue - startValue) * easeProgress)
        setCount(currentCount)

        if (progress < 1) {
          requestAnimationFrame(animate)
        }
      }

      requestAnimationFrame(animate)
    }, delay)

    return () => clearTimeout(startTimer)
  // Only run once on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Animate increment when target changes after initial animation
  const increment = (by: number = 1) => {
    const startValue = count
    const endValue = count + by
    targetRef.current = endValue
    
    const startTime = Date.now()
    const animDuration = 500 // Quick animation for increments

    const animate = () => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(elapsed / animDuration, 1)
      
      // easeOutExpo curve
      const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress)
      
      const currentCount = Math.floor(startValue + (endValue - startValue) * easeProgress)
      setCount(currentCount)

      if (progress < 1) {
        requestAnimationFrame(animate)
      }
    }

    requestAnimationFrame(animate)
  }

  // Format number with separator
  const formattedCount = count.toLocaleString('en-US')

  return {
    count,
    formattedCount,
    increment,
    hasStarted
  }
}

export default useCountUp
