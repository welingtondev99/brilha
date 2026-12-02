import { kelvinToCss } from './lighting'

type Props = {
  kelvin: number
  strip: boolean
  spots: boolean
  intensity: number
}

// Visualização 2D simplificada (usada enquanto o 3D carrega ou se o 3D não estiver disponível).
export default function Scene2D({ kelvin, strip, spots, intensity }: Props) {
  const light = kelvinToCss(kelvin)
  const level = strip || spots ? intensity / 100 : 0
  const glow = (base: number) => (base * level).toFixed(2)
  const rgba = (a: string) => light.replace('rgb', 'rgba').replace(')', `, ${a})`)

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: `radial-gradient(ellipse at 50% 0%, ${rgba(glow(0.55))}, rgba(20,25,34,1) 70%)` }}
    >
      {strip && (
        <div
          className="absolute inset-x-[10%] top-[18%] h-1.5 rounded-full transition-all duration-500"
          style={{ background: light, boxShadow: `0 0 ${Math.round(24 * level)}px ${light}`, opacity: level }}
        />
      )}
      {spots &&
        [22, 50, 78].map((x) => (
          <div
            key={x}
            className="absolute top-[6%] h-4 w-4 -translate-x-1/2 rounded-full transition-all duration-500"
            style={{
              left: `${x}%`,
              background: light,
              boxShadow: `0 0 ${Math.round(40 * level)}px ${Math.round(12 * level)}px ${light}`,
              opacity: level,
            }}
          />
        ))}
      <div className="absolute inset-x-0 bottom-0 h-[28%] bg-gradient-to-t from-background to-surface-elevated/40" />
      <div
        className="absolute bottom-[20%] left-1/2 h-[18%] w-[52%] -translate-x-1/2 rounded-[14px] border border-border transition-colors duration-500"
        style={{ background: `linear-gradient(180deg, ${rgba(glow(0.35))}, #1c232d)` }}
      />
    </div>
  )
}
