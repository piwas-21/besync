/** A sampled sine wave as an SVG path ("M x y L ..."). Pure, so the art stays deterministic. */
export function wavePath(x0: number, x1: number, y: number, amplitude: number, periods: number, phase = 0): string {
  const steps = Math.max(12, Math.round(periods * 16));
  const points: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const x = x0 + (x1 - x0) * f;
    const py = y + amplitude * Math.sin(phase + f * periods * Math.PI * 2);
    points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${py.toFixed(2)}`);
  }
  return points.join(' ');
}
