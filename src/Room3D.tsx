import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { CanvasTexture, Color, Object3D, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { kelvinToCss } from './lighting'

// Sala de estar fechada, à noite: a cor das luminárias segue a temperatura (Kelvin)
// e rebate nas paredes. A cena só é redesenhada quando algo muda (frameloop "demand"),
// o que poupa bateria e processador no celular.

RectAreaLightUniformsLib.init()

type Props = {
  kelvin: number
  strip: boolean
  spots: boolean
  intensity: number // 0–100
  resetSignal: number
}

// Sala: x de -3 a 3, z de -2.5 (parede do sofá) a 3.5, pé-direito 2.8 m
const W = 6
const Z0 = -2.5
const Z1 = 3.5
const D = Z1 - Z0
const ZC = (Z0 + Z1) / 2
const H = 2.8
const SANCA_Y = 2.55 // parte de baixo do forro rebaixado
const SANCA_L = 0.45 // largura da faixa de gesso

const SPOTS: [number, number][] = [
  [-1.2, -1.75],
  [1.2, -1.75],
  [-1.1, 0.9],
  [1.1, 0.9],
]

// ---------- texturas desenhadas em código (nada baixado de fora) ----------
function textura(w: number, h: number, desenhar: (c: CanvasRenderingContext2D) => void, repetir?: [number, number]) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  desenhar(cv.getContext('2d')!)
  const t = new CanvasTexture(cv)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  if (repetir) {
    t.wrapS = t.wrapT = RepeatWrapping
    t.repeat.set(...repetir)
  }
  return t
}

function aleatorio(semente: number) {
  let s = semente
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

function texPiso() {
  const r = aleatorio(7)
  return textura(1024, 1024, (c) => {
    const linhas = 8
    const alt = 1024 / linhas
    for (let i = 0; i < linhas; i++) {
      let x = -r() * 400
      while (x < 1024) {
        const len = 300 + r() * 380
        const tom = 0.82 + r() * 0.3
        c.fillStyle = `rgb(${Math.round(132 * tom)}, ${Math.round(92 * tom)}, ${Math.round(60 * tom)})`
        c.fillRect(x, i * alt, len, alt)
        // veios da madeira
        for (let k = 0; k < 14; k++) {
          c.strokeStyle = `rgba(60, 38, 22, ${0.06 + r() * 0.1})`
          c.lineWidth = 1 + r() * 1.5
          const y = i * alt + r() * alt
          c.beginPath()
          c.moveTo(x, y)
          c.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 8, x + len * 0.7, y + (r() - 0.5) * 8, x + len, y)
          c.stroke()
        }
        c.fillStyle = 'rgba(35, 22, 14, 0.55)'
        c.fillRect(x, i * alt, 2, alt) // junta
        x += len
      }
      c.fillStyle = 'rgba(35, 22, 14, 0.5)'
      c.fillRect(0, i * alt, 1024, 2)
    }
  }, [2.2, 2.2])
}

function texTapete() {
  return textura(512, 512, (c) => {
    c.fillStyle = '#b9ad9b'
    c.fillRect(0, 0, 512, 512)
    const r = aleatorio(3)
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${r() > 0.5 ? '255,250,240' : '90,80,70'}, ${0.05 + r() * 0.08})`
      c.fillRect(r() * 512, r() * 512, 2, 2)
    }
    c.strokeStyle = '#7d705f'
    c.lineWidth = 10
    c.strokeRect(26, 26, 460, 460)
  })
}

// Céu de entardecer com prédios ao longe, visto pela janela
function texCeu() {
  const r = aleatorio(11)
  return textura(1024, 640, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 640)
    g.addColorStop(0, '#0f1d3d')
    g.addColorStop(0.45, '#2c4a7c')
    g.addColorStop(0.72, '#9c6f86')
    g.addColorStop(0.86, '#e79a63')
    g.addColorStop(1, '#f3b878')
    c.fillStyle = g
    c.fillRect(0, 0, 1024, 640)
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.5})`
      c.fillRect(r() * 1024, r() * 200, 1.5, 1.5)
    }
    let x = 0
    while (x < 1024) {
      const w = 30 + r() * 70
      const h = 120 + r() * 200
      c.fillStyle = r() > 0.5 ? '#141b2b' : '#192133'
      c.fillRect(x, 640 - h, w, h)
      for (let wy = 640 - h + 10; wy < 630; wy += 16) {
        for (let wx = x + 6; wx < x + w - 8; wx += 12) {
          if (r() > 0.62) {
            c.fillStyle = r() > 0.3 ? 'rgba(255, 205, 130, 0.85)' : 'rgba(200, 225, 255, 0.75)'
            c.fillRect(wx, wy, 5, 7)
          }
        }
      }
      x += w + 4
    }
  })
}

// ---------- peças ----------
function Parede({ pos, rot, tam, cor = '#ebe6de' }: { pos: [number, number, number]; rot?: [number, number, number]; tam: [number, number]; cor?: string }) {
  return (
    <mesh position={pos} rotation={rot} receiveShadow>
      <planeGeometry args={tam} />
      <meshStandardMaterial color={cor} roughness={0.92} />
    </mesh>
  )
}

function Janela({ ceu }: { ceu: CanvasTexture }) {
  // vão na parede esquerda (x = -3): z de -1.3 a 1.1, y de 0.85 a 2.25
  const za = -1.3
  const zb = 1.1
  const ya = 0.85
  const yb = 2.25
  const zc = (za + zb) / 2
  const larg = zb - za
  const alt = yb - ya
  const rot: [number, number, number] = [0, Math.PI / 2, 0]
  const alu = <meshStandardMaterial color="#2a2f36" metalness={0.6} roughness={0.35} />
  return (
    <group>
      {/* parede em volta do vão */}
      <Parede pos={[-3, ya / 2, ZC]} rot={rot} tam={[D, ya]} />
      <Parede pos={[-3, (yb + H) / 2, ZC]} rot={rot} tam={[D, H - yb]} />
      <Parede pos={[-3, (ya + yb) / 2, (Z0 + za) / 2]} rot={rot} tam={[za - Z0, alt]} />
      <Parede pos={[-3, (ya + yb) / 2, (zb + Z1) / 2]} rot={rot} tam={[Z1 - zb, alt]} />
      {/* lá fora */}
      <mesh position={[-6, 2.3, zc]} rotation={rot}>
        <planeGeometry args={[9, 5.6]} />
        <meshBasicMaterial map={ceu} toneMapped={false} color="#9aa3b5" />
      </mesh>
      {/* caixilho de alumínio e vidro */}
      {[ya, yb].map((y) => (
        <mesh key={y} position={[-3, y, zc]}>
          <boxGeometry args={[0.12, 0.05, larg + 0.05]} />
          {alu}
        </mesh>
      ))}
      {[za, zc, zb].map((z) => (
        <mesh key={z} position={[-3, (ya + yb) / 2, z]}>
          <boxGeometry args={[0.12, alt, 0.05]} />
          {alu}
        </mesh>
      ))}
      <mesh position={[-3, (ya + yb) / 2, zc]} rotation={rot}>
        <planeGeometry args={[larg, alt]} />
        <meshStandardMaterial color="#b8cde0" transparent opacity={0.12} roughness={0.05} metalness={0.2} />
      </mesh>
      {/* peitoril */}
      <mesh position={[-2.93, ya - 0.02, zc]} castShadow receiveShadow>
        <boxGeometry args={[0.18, 0.04, larg + 0.2]} />
        <meshStandardMaterial color="#d9d4cb" roughness={0.6} />
      </mesh>
      {/* cortinas de linho */}
      {[za - 0.32, zb + 0.32].map((z) => (
        <group key={z} position={[-2.86, 0, z]}>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} position={[i % 2 ? 0.035 : 0, (SANCA_Y - 0.02) / 2, (i - 2.5) * 0.085]} castShadow receiveShadow>
              <boxGeometry args={[0.05, SANCA_Y - 0.02, 0.1]} />
              <meshStandardMaterial color="#e4dccd" roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function Sanca({ luz, nivel }: { luz: Color; nivel: number }) {
  // forro de gesso rebaixado em volta da sala, com a fita LED escondida na borda interna
  const esp = 0.08
  const y = SANCA_Y + esp / 2
  const gesso = <meshStandardMaterial color="#f1eee9" roughness={0.95} />
  const xi = 3 - SANCA_L
  const zi0 = Z0 + SANCA_L
  const zi1 = Z1 - SANCA_L
  const faixas: { pos: [number, number, number]; tam: [number, number, number] }[] = [
    { pos: [0, y, Z0 + SANCA_L / 2], tam: [W, esp, SANCA_L] },
    { pos: [0, y, Z1 - SANCA_L / 2], tam: [W, esp, SANCA_L] },
    { pos: [-3 + SANCA_L / 2, y, ZC], tam: [SANCA_L, esp, D - 2 * SANCA_L] },
    { pos: [3 - SANCA_L / 2, y, ZC], tam: [SANCA_L, esp, D - 2 * SANCA_L] },
  ]
  // cortineiro sobre a janela
  const on = nivel > 0
  const brilho = (
    <meshStandardMaterial color="#111" emissive={luz} emissiveIntensity={on ? 3 * nivel : 0} toneMapped={false} />
  )
  const lado = SANCA_Y + esp + 0.012
  return (
    <group>
      {faixas.map((f, i) => (
        <mesh key={i} position={f.pos} castShadow receiveShadow>
          <boxGeometry args={f.tam} />
          {gesso}
        </mesh>
      ))}
      {/* fita LED (o que se vê de baixo é o brilho no teto, como na obra real) */}
      <mesh position={[0, lado, zi0 + 0.03]}>
        <boxGeometry args={[2 * xi, 0.012, 0.012]} />
        {brilho}
      </mesh>
      <mesh position={[0, lado, zi1 - 0.03]}>
        <boxGeometry args={[2 * xi, 0.012, 0.012]} />
        {brilho}
      </mesh>
      <mesh position={[-xi + 0.03, lado, ZC]}>
        <boxGeometry args={[0.012, 0.012, zi1 - zi0]} />
        {brilho}
      </mesh>
      <mesh position={[xi - 0.03, lado, ZC]}>
        <boxGeometry args={[0.012, 0.012, zi1 - zi0]} />
        {brilho}
      </mesh>
      {/* luz rebatida para cima, lavando o teto */}
      {[
        { pos: [0, lado, zi0 + 0.05] as [number, number, number], w: 2 * xi, ry: 0 },
        { pos: [0, lado, zi1 - 0.05] as [number, number, number], w: 2 * xi, ry: 0 },
        { pos: [-xi + 0.05, lado, ZC] as [number, number, number], w: zi1 - zi0, ry: Math.PI / 2 },
        { pos: [xi - 0.05, lado, ZC] as [number, number, number], w: zi1 - zi0, ry: Math.PI / 2 },
      ].map((l, i) => (
        <group key={i} position={l.pos} rotation={[0, l.ry, 0]}>
          <rectAreaLight rotation={[Math.PI / 2, 0, 0]} width={l.w} height={0.06} color={luz} intensity={on ? 9 * nivel : 0} />
        </group>
      ))}
    </group>
  )
}

function Sofa() {
  const tecido = <meshStandardMaterial color="#5b6573" roughness={0.95} />
  const almofada = <meshStandardMaterial color="#6a7482" roughness={0.95} />
  return (
    <group position={[0, 0, -1.85]}>
      <RoundedBox args={[2.5, 0.42, 0.95]} radius={0.06} position={[0, 0.27, 0]} castShadow receiveShadow>
        {tecido}
      </RoundedBox>
      <RoundedBox args={[2.5, 0.55, 0.22]} radius={0.07} position={[0, 0.7, -0.37]} castShadow receiveShadow>
        {tecido}
      </RoundedBox>
      {[-1.3, 1.3].map((x) => (
        <RoundedBox key={x} args={[0.2, 0.6, 0.95]} radius={0.07} position={[x, 0.42, 0]} castShadow receiveShadow>
          {tecido}
        </RoundedBox>
      ))}
      {[-0.6, 0.6].map((x) => (
        <RoundedBox key={x} args={[1.15, 0.14, 0.72]} radius={0.06} position={[x, 0.55, 0.08]} castShadow receiveShadow>
          {almofada}
        </RoundedBox>
      ))}
      {[
        [-0.85, '#c9a227'],
        [0.75, '#d9d2c5'],
      ].map(([x, c]) => (
        <RoundedBox key={String(x)} args={[0.42, 0.4, 0.13]} radius={0.06} position={[x as number, 0.78, -0.2]} rotation={[-0.15, 0, (x as number) * 0.12]} castShadow>
          <meshStandardMaterial color={c as string} roughness={0.9} />
        </RoundedBox>
      ))}
      {/* pés */}
      {[-1.2, 1.2].flatMap((x) =>
        [-0.4, 0.4].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.03, z]}>
            <cylinderGeometry args={[0.025, 0.02, 0.06, 10]} />
            <meshStandardMaterial color="#2a1d14" />
          </mesh>
        )),
      )}
    </group>
  )
}

function Ripado() {
  // painel de madeira ripada atrás do sofá
  const n = 26
  const larg = 2.9
  return (
    <group position={[0, 0, Z0 + 0.03]}>
      <mesh position={[0, SANCA_Y / 2, -0.005]} receiveShadow>
        <boxGeometry args={[larg + 0.04, SANCA_Y, 0.01]} />
        <meshStandardMaterial color="#2b1e15" roughness={0.9} />
      </mesh>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[-larg / 2 + (i + 0.5) * (larg / n), SANCA_Y / 2, 0.02]} castShadow receiveShadow>
          <boxGeometry args={[0.07, SANCA_Y, 0.035]} />
          <meshStandardMaterial color="#8a5d3b" roughness={0.65} />
        </mesh>
      ))}
    </group>
  )
}

function Planta({ pos }: { pos: [number, number, number] }) {
  const folhas: [number, number, number, number][] = [
    [0, 0.95, 0, 0.26],
    [0.14, 1.15, 0.05, 0.2],
    [-0.12, 1.2, -0.04, 0.22],
    [0.02, 1.38, 0.02, 0.17],
    [-0.08, 0.85, 0.12, 0.18],
  ]
  return (
    <group position={pos}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.15, 0.5, 24]} />
        <meshStandardMaterial color="#d8d1c4" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.015, 0.02, 0.7, 6]} />
        <meshStandardMaterial color="#4a3726" />
      </mesh>
      {folhas.map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <icosahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={i % 2 ? '#3d6b3a' : '#2f5a30'} roughness={0.8} flatShading />
        </mesh>
      ))}
    </group>
  )
}

function Moveis({ tapete }: { tapete: CanvasTexture }) {
  return (
    <group>
      {/* tapete */}
      <mesh position={[0, 0.006, -0.55]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[3.2, 2.3]} />
        <meshStandardMaterial map={tapete} roughness={1} />
      </mesh>
      <Sofa />
      {/* mesa de centro: tampo de madeira, base preta */}
      <group position={[0, 0, -0.45]}>
        <RoundedBox args={[1.2, 0.05, 0.65]} radius={0.02} position={[0, 0.4, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#9b6b45" roughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 0.19, 0]} castShadow>
          <boxGeometry args={[0.9, 0.38, 0.4]} />
          <meshStandardMaterial color="#1d1f23" roughness={0.6} />
        </mesh>
        {/* livros e vaso */}
        <mesh position={[-0.3, 0.45, 0.05]} castShadow>
          <boxGeometry args={[0.3, 0.05, 0.22]} />
          <meshStandardMaterial color="#c9a227" roughness={0.7} />
        </mesh>
        <mesh position={[0.3, 0.5, -0.05]} castShadow>
          <cylinderGeometry args={[0.06, 0.08, 0.16, 20]} />
          <meshStandardMaterial color="#efe9df" roughness={0.3} />
        </mesh>
      </group>
      {/* poltrona */}
      <group position={[1.8, 0, -0.2]} rotation={[0, -0.7, 0]}>
        <RoundedBox args={[0.85, 0.4, 0.8]} radius={0.06} position={[0, 0.3, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#b07a4f" roughness={0.75} />
        </RoundedBox>
        <RoundedBox args={[0.85, 0.5, 0.15]} radius={0.06} position={[0, 0.7, -0.33]} castShadow receiveShadow>
          <meshStandardMaterial color="#b07a4f" roughness={0.75} />
        </RoundedBox>
      </group>
      {/* luminária de piso (decorativa) */}
      <group position={[-1.75, 0, -2.1]}>
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.03, 24]} />
          <meshStandardMaterial color="#1d1f23" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.75, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, 1.45, 8]} />
          <meshStandardMaterial color="#1d1f23" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.5, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.22, 0.28, 28, 1, true]} />
          <meshStandardMaterial color="#efe6d6" roughness={1} side={2} />
        </mesh>
      </group>
      <Planta pos={[1.75, 0, -2.05]} />
      {/* rodapé */}
      {[
        { p: [0, 0.05, Z0 + 0.006] as [number, number, number], s: [W, 0.1, 0.012] as [number, number, number] },
        { p: [3 - 0.006, 0.05, ZC] as [number, number, number], s: [0.012, 0.1, D] as [number, number, number] },
        { p: [-3 + 0.006, 0.05, ZC] as [number, number, number], s: [0.012, 0.1, D] as [number, number, number] },
      ].map((r, i) => (
        <mesh key={i} position={r.p}>
          <boxGeometry args={r.s} />
          <meshStandardMaterial color="#f4f1ec" roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

function SpotEmbutido({ luz, nivel, sombra, mira }: { luz: Color; nivel: number; sombra: boolean; mira: number }) {
  // o alvo precisa estar na cena para o facho apontar para baixo
  const alvo = useMemo(() => new Object3D(), [])
  return (
    <>
      <primitive object={alvo} position={[0, -3, mira]} />
      <spotLight
        position={[0, -0.02, 0]}
        target={alvo}
        color={luz}
        intensity={nivel > 0 ? 38 * nivel : 0}
        angle={0.62}
        penumbra={0.85}
        distance={7}
        decay={2}
        castShadow={sombra}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0004}
      />
    </>
  )
}

function Sala({ kelvin, strip, spots, intensity }: Omit<Props, 'resetSignal'>) {
  const luz = useMemo(() => new Color(kelvinToCss(kelvin)), [kelvin])
  const nivel = intensity / 100
  const fita = strip ? nivel : 0
  const spot = spots ? nivel : 0
  const piso = useMemo(texPiso, [])
  const tapete = useMemo(texTapete, [])
  const ceu = useMemo(texCeu, [])

  // Luz que rebate nas paredes, no piso e no teto: tem a cor da lâmpada.
  // É o que faz o ambiente inteiro "esquentar" ou "esfriar", como na vida real.
  const rebatida = 0.55 * fita + 0.35 * spot
  const chao = useMemo(() => luz.clone().multiply(new Color('#8a6a50')), [luz])

  return (
    <>
      {/* noite lá fora: um pouco de luz azulada entra pela janela, mesmo com tudo apagado */}
      <hemisphereLight args={['#4a5c80', '#1a1d25', 0.5]} />
      <directionalLight position={[-6, 2.2, 0]} color="#7d93c4" intensity={0.9} />
      <hemisphereLight args={[luz, chao, rebatida]} />

      {/* piso, teto e paredes */}
      <mesh position={[0, 0, ZC]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={piso} roughness={0.5} />
      </mesh>
      <mesh position={[0, H, ZC]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#f3f0eb" roughness={1} />
      </mesh>
      <Parede pos={[0, H / 2, Z0]} tam={[W, H]} />
      <Parede pos={[0, H / 2, Z1]} rot={[0, Math.PI, 0]} tam={[W, H]} />
      <Parede pos={[3, H / 2, ZC]} rot={[0, -Math.PI / 2, 0]} tam={[D, H]} cor="#e6e0d6" />
      <Janela ceu={ceu} />
      <Ripado />
      <Moveis tapete={tapete} />
      <Sanca luz={luz} nivel={fita} />

      {/* spots embutidos no forro */}
      {SPOTS.map(([x, z], i) => (
        <group key={i} position={[x, SANCA_Y, z]}>
          <mesh position={[0, 0.004, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.055, 0.075, 28]} />
            <meshStandardMaterial color="#d9d9d9" metalness={0.6} roughness={0.3} side={2} />
          </mesh>
          <mesh position={[0, 0.003, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.055, 28]} />
            <meshStandardMaterial color="#222" emissive={luz} emissiveIntensity={spot > 0 ? 4 * spot : 0} toneMapped={false} side={2} />
          </mesh>
          <SpotEmbutido luz={luz} nivel={spot} sombra={i < 2} mira={i < 2 ? -0.35 : 0} />
        </group>
      ))}
    </>
  )
}

// Câmera "olhar em volta": fica parada num canto da sala, como uma pessoa em pé,
// e só gira a cabeça. Assim nunca atravessa parede, chão ou teto.
const OLHO = new Vector3(1.9, 1.5, 1.9)
const ALVO = new Vector3(-0.6, 1.15, -0.9)
const GIRO_MAX = 0.62 // ~35° para cada lado
const INCL_MIN = -0.32 // olhar para baixo
const INCL_MAX = 0.22 // olhar para cima

function Olhar({ resetSignal }: { resetSignal: number }) {
  const { camera, gl, invalidate } = useThree()
  const base = useMemo(() => {
    const d = ALVO.clone().sub(OLHO)
    return { giro: Math.atan2(d.x, d.z), incl: Math.atan2(d.y, Math.hypot(d.x, d.z)) }
  }, [])
  const quer = useRef({ giro: 0, incl: 0 })
  const agora = useRef({ giro: 0, incl: 0 })

  useEffect(() => {
    camera.position.copy(OLHO)
    const el = gl.domElement
    let ult: { x: number; y: number } | null = null
    const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
    const baixo = (e: PointerEvent) => {
      ult = { x: e.clientX, y: e.clientY }
      el.setPointerCapture(e.pointerId)
      el.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => {
      if (!ult) return
      const k = 2.2 / el.clientWidth // arrastar a largura toda ≈ 2,2 rad
      quer.current.giro = limitar(quer.current.giro + (e.clientX - ult.x) * k, -GIRO_MAX, GIRO_MAX)
      // no toque, o arrasto vertical continua rolando a página
      if (e.pointerType === 'mouse') quer.current.incl = limitar(quer.current.incl + (e.clientY - ult.y) * k, INCL_MIN, INCL_MAX)
      ult = { x: e.clientX, y: e.clientY }
      invalidate()
    }
    const solta = () => {
      ult = null
      el.style.cursor = 'grab'
    }
    el.style.cursor = 'grab'
    el.addEventListener('pointerdown', baixo)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', solta)
    el.addEventListener('pointercancel', solta)
    invalidate()
    return () => {
      el.removeEventListener('pointerdown', baixo)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', solta)
      el.removeEventListener('pointercancel', solta)
    }
  }, [camera, gl, invalidate])

  useEffect(() => {
    if (resetSignal > 0) {
      quer.current = { giro: 0, incl: 0 }
      invalidate()
    }
  }, [resetSignal, invalidate])

  useFrame((_, dt) => {
    const a = agora.current
    const q = quer.current
    const f = 1 - Math.exp(-dt * 9) // suaviza o movimento
    a.giro += (q.giro - a.giro) * f
    a.incl += (q.incl - a.incl) * f
    const g = base.giro + a.giro
    const i = base.incl + a.incl
    camera.position.copy(OLHO)
    camera.lookAt(OLHO.x + Math.sin(g) * Math.cos(i), OLHO.y + Math.sin(i), OLHO.z + Math.cos(g) * Math.cos(i))
    if (Math.abs(q.giro - a.giro) > 0.0005 || Math.abs(q.incl - a.incl) > 0.0005) invalidate()
  })
  return null
}

export default function Room3D({ resetSignal, ...lightProps }: Props) {
  return (
    <Canvas
      shadows
      frameloop="demand"
      dpr={[1, 1.75]}
      camera={{ position: [OLHO.x, OLHO.y, OLHO.z], fov: 52, near: 0.05, far: 30 }}
      gl={{ antialias: true }}
      style={{ touchAction: 'pan-y' }}
    >
      <color attach="background" args={['#1a2235']} />
      <Sala {...lightProps} />
      <Olhar resetSignal={resetSignal} />
    </Canvas>
  )
}
