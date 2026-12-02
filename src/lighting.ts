// Aproximação de temperatura de cor (Kelvin) para RGB.
// Representa cor da luz, não brilho, potência ou consumo.
export function kelvinToRgb(kelvin: number): [number, number, number] {
  const t = kelvin / 100
  let r: number, g: number, b: number

  if (t <= 66) {
    r = 255
    g = 99.4708025861 * Math.log(t) - 161.1195681661
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
  }

  if (t >= 66) {
    b = 255
  } else if (t <= 19) {
    b = 0
  } else {
    b = 138.5177312231 * Math.log(t - 10) - 305.0447927307
  }

  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return [clamp(r), clamp(g), clamp(b)]
}

export function kelvinToCss(kelvin: number): string {
  const [r, g, b] = kelvinToRgb(kelvin)
  return `rgb(${r}, ${g}, ${b})`
}

export const KELVIN_PRESETS: { label: string; kelvin: number }[] = [
  { label: 'Muito quente', kelvin: 2000 },
  { label: 'Quente', kelvin: 2700 },
  { label: 'Quente', kelvin: 3000 },
  { label: 'Neutra', kelvin: 4000 },
  { label: 'Fria', kelvin: 5000 },
  { label: 'Muito fria', kelvin: 6500 },
]
