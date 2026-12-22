import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GlowPoints, GlowSprite } from './effects'
import {
  clamp01,
  damp,
  easeOutBack,
  easeOutCubic,
  getLeafTexture,
  getPetalTexture,
  hash,
  isSmallScreen,
} from './utils'

/* ================================================================== */
/*  Sculpted geometries                                                */
/* ================================================================== */

/**
 * Curved, tapered sunflower petal along +Y (0 → 1).
 * Narrow base, broad mid-blade, tapered tip, cupped cross-section and gentle arch.
 */
function buildPetalGeometry() {
  const segU = 8
  const segV = 14
  const positions = []
  const uvs = []
  const indices = []

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV
    // organic teardrop width profile
    const width = 0.05 + 0.24 * Math.sin(Math.pow(v, 0.72) * Math.PI) * (1 - 0.15 * v)
    // gentle outward arch & subtle tip curl
    const zArch = Math.sin(v * Math.PI * 0.85) * 0.085 - v * v * 0.14
    const y = v * 0.92
    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU
      const s = u * 2 - 1 // -1 .. 1
      const x = s * width
      // subtle cup / ridge along the center
      const cup = (1 - s * s) * 0.032 * Math.sin(v * Math.PI)
      const z = zArch + cup
      positions.push(x, y, z)
      uvs.push(u, v)
    }
  }

  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * (segU + 1) + iu
      const b = a + 1
      const c = a + (segU + 1)
      const d = c + 1
      indices.push(a, b, c, b, d, c)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * Sculpted veined leaf extending along +X (0 → 1).
 * Heart-shaped base tapering to a soft point, with midrib fold and graceful droop.
 */
function buildLeafGeometry() {
  const segU = 14 // length
  const segV = 8  // width
  const positions = []
  const uvs = []
  const indices = []

  for (let iu = 0; iu <= segU; iu += 1) {
    const u = iu / segU
    const halfWidth = 0.02 + 0.34 * Math.sin(Math.pow(u, 0.62) * Math.PI)
    const x = u * 0.95
    const droop = -u * u * 0.24 + Math.sin(u * Math.PI) * 0.06
    for (let iv = 0; iv <= segV; iv += 1) {
      const v = iv / segV
      const s = v * 2 - 1 // -1 .. 1
      const z = s * halfWidth
      // midrib V-fold
      const fold = Math.abs(s) * 0.065 * Math.sin(u * Math.PI)
      const y = droop + fold
      positions.push(x, y, z)
      uvs.push(u, v)
    }
  }

  for (let iu = 0; iu < segU; iu += 1) {
    for (let iv = 0; iv < segV; iv += 1) {
      const a = iu * (segV + 1) + iv
      const b = a + 1
      const c = a + (segV + 1)
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** Calyx sepal pointing radially outward/backward behind the petals. */
function buildSepalGeometry() {
  const geometry = buildPetalGeometry()
  geometry.scale(0.65, 0.56, 0.8)
  return geometry
}

const FLOWER_GEO = {
  petal: buildPetalGeometry(),
  leaf: buildLeafGeometry(),
  sepal: buildSepalGeometry(),
  floret: new THREE.SphereGeometry(0.024, 7, 6),
  receptacle: (() => {
    const g = new THREE.SphereGeometry(0.45, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52)
    g.rotateX(Math.PI / 2)
    g.scale(1, 1, 0.42)
    return g
  })(),
  cup: (() => {
    const points = [
      [0.055, -0.22], [0.09, -0.15], [0.22, -0.07], [0.39, -0.02], [0.46, 0.01],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const g = new THREE.LatheGeometry(points, 28)
    g.rotateX(Math.PI / 2)
    return g
  })(),
  stem: (() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.07, 0.72, 0.03),
      new THREE.Vector3(0.04, 1.52, -0.02),
      new THREE.Vector3(0.0, 2.28, 0.06),
    ])
    return new THREE.TubeGeometry(curve, 48, 0.062, 12, false)
  })(),
}

/* ================================================================== */
/*  Fibonacci floret center (packed Vogel spiral)                      */
/* ================================================================== */

const FLORET_COUNT = 260
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

function SeedCenter({ silver }) {
  const meshRef = useRef(null)
  const layout = useMemo(() => {
    const items = []
    for (let i = 0; i < FLORET_COUNT; i += 1) {
      const t = (i + 0.5) / FLORET_COUNT
      const r = 0.415 * Math.sqrt(t)
      const angle = i * GOLDEN_ANGLE
      const x = Math.cos(angle) * r
      const y = Math.sin(angle) * r
      const domeZ = Math.sqrt(Math.max(1 - (r / 0.45) ** 2, 0)) * 0.19
      const scale = 0.72 + t * 0.45 + (hash(i) - 0.5) * 0.15
      items.push({ x, y, z: domeZ + 0.01, t, scale, angle })
    }
    return items
  }, [])

  const material = useMemo(() => new THREE.MeshStandardMaterial({
    roughness: 0.72,
    metalness: 0.18,
  }), [])

  useEffect(() => () => material.dispose(), [material])

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    layout.forEach((item, index) => {
      dummy.position.set(item.x, item.y, item.z)
      dummy.scale.set(item.scale, item.scale, item.scale * 1.15)
      dummy.updateMatrix()
      meshRef.current.setMatrixAt(index, dummy.matrix)
    })
    meshRef.current.instanceMatrix.needsUpdate = true
  }, [layout])

  // Smoothly shift floret colors between rich warm sunflower center and ethereal silver-slate
  const colorTarget = useMemo(() => {
    const inner = new THREE.Color(silver ? '#2c343d' : '#261409')
    const mid = new THREE.Color(silver ? '#57626d' : '#4f2b12')
    const rim = new THREE.Color(silver ? '#c2ccd4' : '#c6832c')
    const out = new Float32Array(FLORET_COUNT * 3)
    const c = new THREE.Color()
    layout.forEach((item, index) => {
      if (item.t < 0.72) c.copy(inner).lerp(mid, item.t / 0.72)
      else c.copy(mid).lerp(rim, (item.t - 0.72) / 0.28)
      c.multiplyScalar(0.88 + hash(index + 7) * 0.24)
      c.toArray(out, index * 3)
    })
    return out
  }, [layout, silver])

  const currentColors = useRef(null)
  useFrame((_, delta) => {
    if (!meshRef.current) return
    material.metalness = damp(material.metalness, silver ? 0.58 : 0.12, 4, delta)
    material.roughness = damp(material.roughness, silver ? 0.36 : 0.78, 4, delta)
    if (!currentColors.current) {
      currentColors.current = Float32Array.from(colorTarget)
    } else {
      const k = 1 - Math.exp(-delta * 4.5)
      let moving = false
      for (let i = 0; i < currentColors.current.length; i += 1) {
        const d = colorTarget[i] - currentColors.current[i]
        if (Math.abs(d) > 0.0008) moving = true
        currentColors.current[i] += d * k
      }
      if (!moving && meshRef.current.userData.settled) return
      meshRef.current.userData.settled = !moving
    }
    const c = new THREE.Color()
    for (let i = 0; i < FLORET_COUNT; i += 1) {
      c.fromArray(currentColors.current, i * 3)
      meshRef.current.setColorAt(i, c)
    }
    meshRef.current.instanceColor.needsUpdate = true
  })

  return (
    <group>
      <mesh geometry={FLOWER_GEO.receptacle} castShadow receiveShadow>
        <meshStandardMaterial color={silver ? '#343d46' : '#2e190c'} roughness={0.85} metalness={silver ? 0.4 : 0.08} />
      </mesh>
      <instancedMesh ref={meshRef} args={[FLOWER_GEO.floret, material, FLORET_COUNT]} castShadow />
    </group>
  )
}

/* ================================================================== */
/*  Floating golden / silver dust motes                                */
/* ================================================================== */

function DustMotes({ silver }) {
  const count = useMemo(() => (isSmallScreen() ? 70 : 120), [])
  const glowGeometry = useRef(null)

  const layout = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const base = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      const r = 0.7 + hash(i * 1.7) * 3.6
      const a = hash(i * 2.9) * Math.PI * 2
      const x = Math.cos(a) * r
      const y = 0.25 + hash(i * 4.3) * 4.2
      const z = Math.sin(a) * r * 0.75
      positions.set([x, y, z], i * 3)
      base.set([x, y, z], i * 3)
      sizes[i] = 0.08 + hash(i * 5.1) * 0.11
    }
    return { positions, sizes, base }
  }, [count])

  const initialColors = useMemo(() => {
    const out = new Float32Array(count * 3)
    const c = new THREE.Color('#f7d586')
    for (let i = 0; i < count; i += 1) c.toArray(out, i * 3)
    return out
  }, [count])

  const targetColors = useMemo(() => {
    const out = new Float32Array(count * 3)
    const a = new THREE.Color(silver ? '#e4edf5' : '#ffe39c')
    const b = new THREE.Color(silver ? '#a4b7c9' : '#f2b84b')
    const c = new THREE.Color()
    for (let i = 0; i < count; i += 1) {
      c.copy(a).lerp(b, hash(i * 6.7)).toArray(out, i * 3)
    }
    return out
  }, [count, silver])

  useFrame(({ clock }, delta) => {
    const geom = glowGeometry.current
    if (!geom) return
    const pos = geom.getAttribute('position')
    const col = geom.getAttribute('aColor')
    const intensity = geom.getAttribute('aIntensity')
    const t = clock.getElapsedTime()
    const k = 1 - Math.exp(-delta * 4)

    for (let i = 0; i < count; i += 1) {
      const bx = layout.base[i * 3]
      const by = layout.base[i * 3 + 1]
      const bz = layout.base[i * 3 + 2]
      const speed = 0.18 + hash(i * 8.3) * 0.22
      const y = ((by + t * speed) % 4.5) + 0.15
      const x = bx + Math.sin(t * 0.55 + i * 1.1) * 0.22
      const z = bz + Math.cos(t * 0.45 + i * 1.4) * 0.18
      pos.setXYZ(i, x, y, z)

      const fade = Math.sin(clamp01((y - 0.15) / 4.5) * Math.PI)
      const twinkle = 0.45 + 0.55 * Math.sin(t * (1.4 + hash(i) * 2.2) + i)
      intensity.array[i] = fade * twinkle

      for (let c = 0; c < 3; c += 1) {
        col.array[i * 3 + c] += (targetColors[i * 3 + c] - col.array[i * 3 + c]) * k
      }
    }
    pos.needsUpdate = true
    col.needsUpdate = true
    intensity.needsUpdate = true
  })

  return (
    <GlowPoints
      positions={layout.positions}
      colors={initialColors}
      sizes={layout.sizes}
      geometryRef={glowGeometry}
      strength={0.95}
    />
  )
}

/* ================================================================== */
/*  Hero 3D Flower (Sunflower & Silver-Gray Mode)                      */
/* ================================================================== */

export default function Flower({ silver, rising }) {
  const rootRef = useRef(null)
  const stemRef = useRef(null)
  const headRef = useRef(null)
  const leafRefs = useRef([])
  const petalRefs = useRef([])
  const haloRef = useRef(null)
  const rimLight = useRef(null)
  const progress = useRef(0)

  const petalLayers = useMemo(() => {
    const layers = [
      { count: 18, radius: 0.37, z: 0.055, scale: [0.82, 0.86, 1], openTilt: 0.32, start: 0.34, span: 0.36, offset: 0.0 },
      { count: 24, radius: 0.41, z: 0.015, scale: [0.96, 1.06, 1], openTilt: 0.14, start: 0.46, span: 0.38, offset: 0.14 },
      { count: 26, radius: 0.43, z: -0.025, scale: [1.02, 1.15, 1], openTilt: -0.05, start: 0.58, span: 0.4, offset: 0.27 },
    ]
    const all = []
    layers.forEach((layer, layerIndex) => {
      for (let i = 0; i < layer.count; i += 1) {
        const k = layerIndex * 100 + i
        const angle = (i / layer.count) * Math.PI * 2 + layer.offset + (hash(k) - 0.5) * 0.08
        const lengthVar = 0.92 + hash(k + 1) * 0.17
        const twist = (hash(k + 2) - 0.5) * 0.16
        all.push({
          angle,
          radius: layer.radius,
          z: layer.z + (hash(k + 3) - 0.5) * 0.018,
          scale: [layer.scale[0] * (0.94 + hash(k + 4) * 0.12), layer.scale[1] * lengthVar, 1],
          openTilt: layer.openTilt + (hash(k + 5) - 0.5) * 0.08,
          closedTilt: 1.38 + (hash(k + 6) - 0.5) * 0.1,
          twist,
          start: layer.start + (i / layer.count) * 0.08,
          span: layer.span,
        })
      }
    })
    return all
  }, [])

  const leafMap = getLeafTexture()
  const goldPetalMap = getPetalTexture(false)
  const silverPetalMap = getPetalTexture(true)

  const petalMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    map: silver ? silverPetalMap : goldPetalMap,
    color: '#ffffff',
    roughness: silver ? 0.34 : 0.48,
    metalness: silver ? 0.52 : 0.04,
    clearcoat: silver ? 0.55 : 0.12,
    clearcoatRoughness: 0.28,
    sheen: 0.9,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(silver ? '#e6eef5' : '#ffe89e'),
    side: THREE.DoubleSide,
  }), [silver, silverPetalMap, goldPetalMap])

  const leafMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    map: leafMap,
    color: silver ? '#7d8a94' : '#587854',
    roughness: silver ? 0.42 : 0.62,
    metalness: silver ? 0.42 : 0.04,
    sheen: 0.55,
    sheenColor: new THREE.Color(silver ? '#cfd9e2' : '#96b385'),
    side: THREE.DoubleSide,
  }), [leafMap, silver])

  const stemMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: silver ? '#6e7b85' : '#4a6847',
    roughness: silver ? 0.48 : 0.72,
    metalness: silver ? 0.38 : 0.04,
  }), [silver])

  useEffect(() => () => {
    petalMaterial.dispose()
    leafMaterial.dispose()
    stemMaterial.dispose()
  }, [petalMaterial, leafMaterial, stemMaterial])

  // Reset bloom progress when leaving flower phase
  useEffect(() => {
    if (!rising) progress.current = 0
  }, [rising])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 1 / 30)
    const time = clock.getElapsedTime()

    if (rising) {
      progress.current = Math.min(progress.current + dt / 2.7, 1)
    } else {
      progress.current = Math.max(progress.current - dt * 2.5, 0)
    }

    const p = progress.current
    const stemGrow = easeOutCubic(clamp01(p / 0.48))

    if (rootRef.current) {
      // Gentle idle swaying once risen
      rootRef.current.rotation.z = Math.sin(time * 0.75) * 0.032 * stemGrow
      rootRef.current.rotation.y = Math.sin(time * 0.42) * 0.09
    }

    if (stemRef.current) {
      stemRef.current.scale.set(0.6 + 0.4 * stemGrow, Math.max(stemGrow, 0.001), 0.6 + 0.4 * stemGrow)
    }

    // Veined leaves unfurl along the stem
    const leafConfigs = [
      { start: 0.24, side: -1, baseRotZ: 0.35, rotY: 0.25 },
      { start: 0.32, side: 1, baseRotZ: -0.28, rotY: -0.35 },
      { start: 0.4, side: -1, baseRotZ: 0.18, rotY: -0.75 },
    ]
    leafConfigs.forEach((cfg, idx) => {
      const node = leafRefs.current[idx]
      if (!node) return
      const lp = easeOutBack(clamp01((p - cfg.start) / 0.34), 1.3)
      const s = Math.max(lp, 0.001)
      node.scale.set(s, s, s)
      node.rotation.z = cfg.baseRotZ + (1 - clamp01(lp)) * (cfg.side * 0.9) + Math.sin(time * 1.1 + idx) * 0.025
    })

    // Flower head scales up & tilts slightly upward/toward viewer
    if (headRef.current) {
      const hp = easeOutCubic(clamp01((p - 0.18) / 0.42))
      const hs = Math.max(hp, 0.001)
      headRef.current.scale.setScalar(hs)
      headRef.current.position.y = 2.28 * stemGrow
      headRef.current.rotation.x = -0.14 + (1 - hp) * 0.45 + Math.sin(time * 0.85) * 0.025
    }

    // Petals unfurl sequentially from center outward
    petalLayers.forEach((petal, idx) => {
      const node = petalRefs.current[idx]
      if (!node) return
      const pp = easeOutCubic(clamp01((p - petal.start) / petal.span))
      const tilt = petal.closedTilt + (petal.openTilt - petal.closedTilt) * pp
      const breeze = Math.sin(time * 1.3 + petal.angle * 2) * 0.018 * pp
      node.rotation.x = tilt + breeze
      const ps = 0.25 + 0.75 * pp
      node.scale.set(petal.scale[0] * ps, petal.scale[1] * ps, 1)
    })

    if (haloRef.current) {
      haloRef.current.material.opacity = (0.22 + 0.08 * Math.sin(time * 1.3)) * easeOutCubic(clamp01((p - 0.3) / 0.5))
    }
    if (rimLight.current) {
      rimLight.current.intensity = (2.6 + Math.sin(time * 1.1) * 0.3) * stemGrow
    }
  })

  return (
    <group position={[0, 0.15, 0]}>
      <group ref={rootRef}>
        {/* Curved stem */}
        <mesh ref={stemRef} geometry={FLOWER_GEO.stem} material={stemMaterial} castShadow />

        {/* Veined leaves along stem */}
        <group
          ref={(el) => { leafRefs.current[0] = el }}
          position={[-0.05, 0.88, 0.04]}
          rotation={[0.15, 0.25, 0.35]}
        >
          <mesh geometry={FLOWER_GEO.leaf} material={leafMaterial} rotation={[0, Math.PI, 0]} scale={[1.05, 1, 1.05]} castShadow />
        </group>

        <group
          ref={(el) => { leafRefs.current[1] = el }}
          position={[0.02, 1.32, 0.01]}
          rotation={[0.1, -0.35, -0.28]}
        >
          <mesh geometry={FLOWER_GEO.leaf} material={leafMaterial} scale={[0.92, 1, 0.92]} castShadow />
        </group>

        <group
          ref={(el) => { leafRefs.current[2] = el }}
          position={[-0.02, 1.66, -0.02]}
          rotation={[-0.12, -0.75, 0.18]}
        >
          <mesh geometry={FLOWER_GEO.leaf} material={leafMaterial} rotation={[0, Math.PI, 0]} scale={[0.68, 1, 0.68]} castShadow />
        </group>

        {/* Flower Head */}
        <group ref={headRef} position={[0, 2.28, 0.06]}>
          {/* Back calyx cup & sepals */}
          <mesh geometry={FLOWER_GEO.cup} material={stemMaterial} position={[0, 0, -0.03]} castShadow />
          {Array.from({ length: 12 }, (_, idx) => {
            const angle = (idx / 12) * Math.PI * 2
            return (
              <group key={`sepal-${idx}`} rotation={[0, 0, angle]}>
                <mesh
                  geometry={FLOWER_GEO.sepal}
                  material={leafMaterial}
                  position={[0, 0.36, -0.06]}
                  rotation={[-0.36, 0, 0]}
                />
              </group>
            )
          })}

          {/* Multi-layered sculpted petals */}
          {petalLayers.map((petal, idx) => (
            <group key={`petal-${idx}`} rotation={[0, 0, petal.angle]}>
              <group position={[0, petal.radius, petal.z]} rotation={[0, petal.twist, 0]}>
                <mesh
                  ref={(el) => { petalRefs.current[idx] = el }}
                  geometry={FLOWER_GEO.petal}
                  material={petalMaterial}
                  castShadow
                />
              </group>
            </group>
          ))}

          {/* Packed Fibonacci floret seed center */}
          <SeedCenter silver={silver} />

          {/* Soft cinematic glow behind the blossom */}
          <GlowSprite
            ref={haloRef}
            color={silver ? '#cddce8' : '#ffd884'}
            scale={3.6}
            opacity={0.26}
            position={[0, 0, -0.35]}
          />
        </group>
      </group>

      {/* Dedicated rim & front accent lighting for Pixar-like petal edge highlights */}
      <pointLight
        ref={rimLight}
        position={[-1.6, 3.2, -1.6]}
        color={silver ? '#d8e8f8' : '#ffe1a1'}
        intensity={2.6}
        distance={7}
        decay={1.6}
      />
      <pointLight
        position={[1.4, 2.5, 1.8]}
        color={silver ? '#e6eef7' : '#fff0cc'}
        intensity={1.5}
        distance={6}
        decay={1.8}
      />

      {/* Floating golden / silver dust motes */}
      <DustMotes silver={silver} />
    </group>
  )
}
