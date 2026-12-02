import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import Scene2D from './Scene2D'

const Room3D = lazy(() => import('./Room3D'))

type Props = {
  kelvin: number
  strip: boolean
  spots: boolean
  intensity: number
  resetSignal: number
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

// Se o 3D falhar em tempo de execução, cai para a versão 2D.
class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function LabScene({ resetSignal, ...light }: Props) {
  const webgl = useMemo(hasWebGL, [])
  const flat = <Scene2D {...light} />
  // O 3D (three.js, ~250 KB comprimido + compilação de shaders) só carrega quando a
  // seção chega perto da tela. Antes ele carregava junto com a página e travava a
  // animação da logo no celular.
  const caixa = useRef<HTMLDivElement>(null)
  const [perto, setPerto] = useState(false)
  useEffect(() => {
    const el = caixa.current
    if (!el || !webgl) return
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setPerto(true)
          io.disconnect()
        }
      },
      { rootMargin: '400px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [webgl])

  return (
    <div
      ref={caixa}
      className="relative aspect-[4/3] overflow-hidden rounded-card border border-border bg-background"
      role="img"
      aria-label={`Sala iluminada em ${light.kelvin} K`}
    >
      {webgl && perto ? (
        <Boundary fallback={flat}>
          <Suspense fallback={flat}>
            <Room3D {...light} resetSignal={resetSignal} />
          </Suspense>
        </Boundary>
      ) : (
        flat
      )}
      <p className="pointer-events-none absolute bottom-3 left-4 font-technical text-xs text-text-primary/80">
        {light.kelvin} K
      </p>
    </div>
  )
}
