import { useEffect, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Color } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { kelvinToCss } from './lighting'

type Props = {
  kelvin: number
  strip: boolean
  spots: boolean
  intensity: number // 0–100
  resetSignal: number
}

const SPOT_POSITIONS: [number, number, number][] = [
  [-1.3, 2.78, -0.9],
  [0, 2.78, -0.9],
  [1.3, 2.78, -0.9],
  [-1.3, 2.78, 0.9],
  [1.3, 2.78, 0.9],
]

function Room({ kelvin, strip, spots, intensity }: Omit<Props, 'resetSignal'>) {
  const light = new Color(kelvinToCss(kelvin))
  const level = intensity / 100
  const stripOn = strip && level > 0
  const spotsOn = spots && level > 0

  return (
    <>
      {/* Luz ambiente mínima, para a cena não ficar totalmente preta */}
      <hemisphereLight args={['#2b3340', '#0b0d12', 0.35]} />

      {/* Estrutura da sala: piso, parede de fundo, parede esquerda e teto */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6, 5]} />
        <meshStandardMaterial color="#8a8d92" roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.4, -2.5]} receiveShadow>
        <planeGeometry args={[6, 2.8]} />
        <meshStandardMaterial color="#d6d8dc" roughness={0.95} />
      </mesh>
      <mesh position={[-3, 1.4, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[5, 2.8]} />
        <meshStandardMaterial color="#cfd2d7" roughness={0.95} />
      </mesh>
      <mesh position={[0, 2.8, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6, 5]} />
        <meshStandardMaterial color="#e4e6ea" roughness={1} />
      </mesh>

      {/* Tapete */}
      <mesh position={[0, 0.011, -0.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.8, 1.9]} />
        <meshStandardMaterial color="#2a313c" roughness={1} />
      </mesh>

      {/* Sofá */}
      <group position={[0, 0, -1.65]}>
        <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.3, 0.45, 0.95]} />
          <meshStandardMaterial color="#39424f" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.7, -0.38]} castShadow receiveShadow>
          <boxGeometry args={[2.3, 0.6, 0.2]} />
          <meshStandardMaterial color="#39424f" roughness={0.9} />
        </mesh>
        {[-1.2, 1.2].map((x) => (
          <mesh key={x} position={[x, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.2, 0.55, 0.95]} />
            <meshStandardMaterial color="#39424f" roughness={0.9} />
          </mesh>
        ))}
      </group>

      {/* Mesa de centro */}
      <group position={[0, 0, -0.3]}>
        <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.1, 0.06, 0.6]} />
          <meshStandardMaterial color="#c9a227" metalness={0.4} roughness={0.4} />
        </mesh>
        {[
          [-0.48, -0.24],
          [0.48, -0.24],
          [-0.48, 0.24],
          [0.48, 0.24],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0.19, z]} castShadow>
            <boxGeometry args={[0.05, 0.38, 0.05]} />
            <meshStandardMaterial color="#1c232d" />
          </mesh>
        ))}
      </group>

      {/* Quadro acima do sofá */}
      <mesh position={[0, 1.65, -2.48]} receiveShadow>
        <boxGeometry args={[1.3, 0.8, 0.03]} />
        <meshStandardMaterial color="#1c232d" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.65, -2.46]}>
        <boxGeometry args={[1.1, 0.6, 0.02]} />
        <meshStandardMaterial color="#c9a227" metalness={0.5} roughness={0.35} />
      </mesh>

      {/* Fita LED indireta no rodateto */}
      <mesh position={[0, 2.72, -2.46]}>
        <boxGeometry args={[5.8, 0.04, 0.04]} />
        <meshStandardMaterial
          color="#222"
          emissive={light}
          emissiveIntensity={stripOn ? 2.2 * level : 0}
        />
      </mesh>
      <mesh position={[-2.96, 2.72, 0]}>
        <boxGeometry args={[0.04, 0.04, 4.9]} />
        <meshStandardMaterial
          color="#222"
          emissive={light}
          emissiveIntensity={stripOn ? 2.2 * level : 0}
        />
      </mesh>
      {[
        [-1.8, 2.6, -2.3],
        [0, 2.6, -2.3],
        [1.8, 2.6, -2.3],
        [-2.8, 2.6, -1],
        [-2.8, 2.6, 1],
      ].map(([x, y, z]) => (
        <pointLight
          key={`${x}${z}`}
          position={[x, y, z]}
          color={light}
          intensity={stripOn ? 5 * level : 0}
          distance={7}
          decay={1.6}
        />
      ))}

      {/* Spots no teto */}
      {SPOT_POSITIONS.map((p, i) => (
        <group key={i}>
          <mesh position={p}>
            <cylinderGeometry args={[0.07, 0.07, 0.03, 20]} />
            <meshStandardMaterial
              color="#222"
              emissive={light}
              emissiveIntensity={spotsOn ? 3 * level : 0}
            />
          </mesh>
          <spotLight
            position={[p[0], p[1] - 0.05, p[2]]}
            color={light}
            intensity={spotsOn ? 90 * level : 0}
            angle={0.75}
            penumbra={0.7}
            distance={8}
            decay={2}
            castShadow
            shadow-mapSize={[512, 512]}
          />
        </group>
      ))}
    </>
  )
}

export default function Room3D({ resetSignal, ...lightProps }: Props) {
  const controls = useRef<OrbitControlsImpl>(null)

  useEffect(() => {
    controls.current?.saveState()
  }, [])

  useEffect(() => {
    if (resetSignal > 0) controls.current?.reset()
  }, [resetSignal])

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [4.4, 1.9, 5.2], fov: 42 }}
      gl={{ antialias: true }}
      style={{ touchAction: 'pan-y' }}
    >
      <color attach="background" args={['#090b0f']} />
      <Room {...lightProps} />
      <OrbitControls
        ref={controls}
        target={[0, 1.1, -0.6]}
        enablePan={false}
        enableZoom={false}
        minAzimuthAngle={-0.35}
        maxAzimuthAngle={0.9}
        minPolarAngle={1.1}
        maxPolarAngle={1.6}
      />
    </Canvas>
  )
}
