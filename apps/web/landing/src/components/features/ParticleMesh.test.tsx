import { render } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import ParticleMesh from './ParticleMesh'

function fakeContext() {
  return {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
  }
}

describe('ParticleMesh', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('draws every particle, links the close ones and stops on unmount', () => {
    const context = fakeContext()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    )
    // All particles start on the same spot, so every pair is within linking distance.
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 7))
    const cancel = vi.fn()
    vi.stubGlobal('cancelAnimationFrame', cancel)

    const { unmount } = render(<ParticleMesh />)

    expect(context.arc).toHaveBeenCalledTimes(40)
    expect(context.lineTo).toHaveBeenCalledTimes((40 * 39) / 2)
    unmount()
    expect(cancel).toHaveBeenCalledWith(7)
  })
})
