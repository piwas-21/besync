import { useEffect, useRef } from 'react'
import styles from './DopamineGraph.module.css'

export default function DopamineGraph() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animationFrameId: number
    let time = 0
    
    // Set explicit size for high DPI
    const dpr = window.devicePixelRatio || 1
    const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0]
        if (entry) {
            const { width, height } = entry.contentRect
            canvas.width = width * dpr
            canvas.height = height * dpr
            ctx.scale(dpr, dpr)
        }
    })
    resizeObserver.observe(canvas.parentElement!)

    const animate = () => {
      const width = canvas.width / dpr
      const height = canvas.height / dpr
      
      ctx.clearRect(0, 0, width, height)
      time += 0.03

      // Gradient Line
      const gradient = ctx.createLinearGradient(0, 0, width, 0)
      gradient.addColorStop(0, '#6366f1')   // Indigo/Violet (Chaos)
      gradient.addColorStop(0.5, '#8b5cf6') // Mid
      gradient.addColorStop(1, '#22d3ee')   // Cyan (Peace)
      
      ctx.beginPath()
      ctx.lineWidth = 4
      ctx.strokeStyle = gradient
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      // Draw Wave
      const points = []
      for (let x = 0; x <= width; x += 2) {
        const progress = x / width
        
        // Amplitude reduction: Starts high (chaos), becomes minimal but steady (peace)
        // Reference image shows some steady waves at the end too, just smaller
        const amplitude = x < width * 0.8 
            ? 25 * Math.sin(progress * Math.PI) * (1 - progress * 0.5) 
            : 5 // Stable flow at the end
            
        // Variable frequency
        const frequency = x < width * 0.8 ? 0.06 : 0.04
        
        const y = height / 2 + Math.sin(x * frequency + time) * amplitude
        points.push({x, y})
      }

      if (points.length > 0) {
        ctx.moveTo(points[0].x, points[0].y)
        // Quadratic bezier curve for smoothness
        for (let i = 1; i < points.length - 1; i++) {
           const xc = (points[i].x + points[i + 1].x) / 2
           const yc = (points[i].y + points[i + 1].y) / 2
           ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc)
        }
      }
      ctx.stroke()

      // Vertical Separator Line (The "Now" line)
      const separatorX = width * 0.85
      ctx.beginPath()
      ctx.moveTo(separatorX, height * 0.2)
      ctx.lineTo(separatorX, height * 0.8)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 4])
      ctx.stroke()
      ctx.setLineDash([])

      animationFrameId = requestAnimationFrame(animate)
    }

    animate()

    return () => {
        cancelAnimationFrame(animationFrameId)
        resizeObserver.disconnect()
    }
  }, [])

  return (
    <div className={styles.container}>
      <canvas ref={canvasRef} className={styles.canvas} style={{ width: '100%', height: '100%' }} />
      <div className={styles.overlay}>
        <span className={styles.labelLeft}>High Dopamine (Chaos)</span>
        <span className={styles.labelRight}>Stable Focus (Peace)</span>
      </div>
    </div>
  )
}
