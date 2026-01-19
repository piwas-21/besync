import { useRef, useEffect } from 'react'
import styles from './ParticleMesh.module.css'

export default function ParticleMesh() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animationFrameId: number
    let width = canvas.width = canvas.parentElement?.clientWidth || window.innerWidth
    let height = canvas.height = canvas.parentElement?.clientHeight || 600

    const particleCount = 40
    const connectionDistance = 150
    const mouseParams = { x: 0, y: 0, radius: 200 }

    // Particle state
    const particles = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      size: Math.random() * 2 + 1
    }))

    const updateParticle = (p: typeof particles[0]) => {
      p.x += p.vx
      p.y += p.vy

      // Bounce off edges
      if (p.x < 0 || p.x > width) p.vx *= -1
      if (p.y < 0 || p.y > height) p.vy *= -1

      // Mouse interaction
      const dx = mouseParams.x - p.x
      const dy = mouseParams.y - p.y
      const distance = Math.sqrt(dx * dx + dy * dy)

      if (distance < mouseParams.radius) {
        const angle = Math.atan2(dy, dx)
        const force = (mouseParams.radius - distance) / mouseParams.radius
        const pushX = Math.cos(angle) * force * 0.5
        const pushY = Math.sin(angle) * force * 0.5
        
        p.x -= pushX
        p.y -= pushY
      }
    }

    const drawParticle = (p: typeof particles[0]) => {
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(34, 211, 238, 0.5)' // Cyan
      ctx.fill()
    }

    const drawLines = () => {
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x
          const dy = particles[i].y - particles[j].y
          const distance = Math.sqrt(dx * dx + dy * dy)

          if (distance < connectionDistance) {
            const opacity = 1 - distance / connectionDistance
            ctx.beginPath()
            ctx.moveTo(particles[i].x, particles[i].y)
            ctx.lineTo(particles[j].x, particles[j].y)
            ctx.strokeStyle = `rgba(34, 211, 238, ${opacity * 0.15})`
            ctx.lineWidth = 1
            ctx.stroke()
          }
        }
      }
    }

    const animate = () => {
      ctx.clearRect(0, 0, width, height)
      
      particles.forEach(p => {
        updateParticle(p)
        drawParticle(p)
      })
      
      drawLines()
      animationFrameId = requestAnimationFrame(animate)
    }

    animate()

    const handleResize = () => {
      width = canvas.width = canvas.parentElement?.clientWidth || window.innerWidth
      height = canvas.height = canvas.parentElement?.clientHeight || 600
    }

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouseParams.x = e.clientX - rect.left
      mouseParams.y = e.clientY - rect.top
    }

    window.addEventListener('resize', handleResize)
    canvas.addEventListener('mousemove', handleMouseMove)

    return () => {
      window.removeEventListener('resize', handleResize)
      canvas.removeEventListener('mousemove', handleMouseMove)
      cancelAnimationFrame(animationFrameId)
    }
  }, [])

  return <canvas ref={canvasRef} className={styles.canvas} />
}
