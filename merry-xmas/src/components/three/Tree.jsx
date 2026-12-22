import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CONFIG } from '../../config'
import { GlowPoints, GlowSprite, PopIn, Sway } from './effects'
import {
  TREE,
  damp,
  getCandyTexture,
  getNeedleTexture,
  getPhotoFallbackTexture,
  hash,
  heartShape,
  isSmallScreen,
  makeRibbonLoopGeometry,
  starShape,
  surfaceRadius,
  treeRadius,
} from './utils'

/* ================================================================== */
/*  Shared geometries (created once, reused by every instance)         */
/* ================================================================== */

function buildFrondGeometry() {
  const parts = []
  const main = new THREE.ConeGeometry(0.17, 1, 7, 5)
  main.rotateZ(-Math.PI / 2)
  main.translate(0.5, 0, 0)
  parts.push(main)
  for (const side of [-1, 1]) {
    for (const k of [0, 1, 2]) {
      const length = 0.46 - k * 0.1
      const spray = new THREE.ConeGeometry(0.085, length, 6, 2)
      spray.rotateZ(-Math.PI / 2)
      spray.translate(length / 2, 0, 0)
      spray.rotateY(side * (0.62 + k * 0.08))
      spray.translate(0.22 + k * 0.24, 0, 0)
      parts.push(spray)
    }
  }
  const geometry = mergeGeometries(parts)
  parts.forEach((part) => part.dispose())
  geometry.scale(1, 0.4, 1)

  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    // organic droop + jitter
    const droop = 0.2 * x * x
    const jitter = (hash(Math.round(x * 97) + Math.round(z * 53) * 7.1) - 0.5) * 0.035
    position.setXYZ(i, x, y - droop + jitter, z + jitter * 0.6)
    // darker near the trunk, brighter frosted tips
    const shade = 0.5 + 0.55 * Math.min(Math.max(x, 0), 1) + (y > 0 ? 0.06 : -0.04)
    colors[i * 3] = shade
    colors[i * 3 + 1] = shade
    colors[i * 3 + 2] = shade
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

const GEO = {
  frond: null,
  snowCap: new THREE.SphereGeometry(1, 9, 6),
  bauble: new THREE.SphereGeometry(1, 28, 20),
  cap: new THREE.CylinderGeometry(0.03, 0.034, 0.045, 14),
  loop: new THREE.TorusGeometry(0.014, 0.0045, 6, 14),
  bulb: new THREE.SphereGeometry(0.026, 8, 6),
  string: new THREE.CylinderGeometry(0.0035, 0.0035, 1, 4),
  bell: new THREE.LatheGeometry([
    [0.001, 0.13], [0.03, 0.128], [0.048, 0.11], [0.056, 0.08], [0.062, 0.04],
    [0.074, 0.0], [0.094, -0.035], [0.108, -0.055], [0.11, -0.065], [0.1, -0.068],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 28),
  clapper: new THREE.SphereGeometry(0.026, 12, 10),
  bellRim: new THREE.TorusGeometry(0.104, 0.007, 6, 28),
  locketFrame: new THREE.TorusGeometry(0.27, 0.032, 14, 56),
  locketBead: new THREE.TorusGeometry(0.302, 0.009, 6, 56),
  locketBack: new THREE.CylinderGeometry(0.27, 0.27, 0.04, 44),
  locketPhoto: new THREE.CircleGeometry(0.245, 48),
  locketGlass: new THREE.SphereGeometry(0.25, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
  candy: (() => {
    const points = [[0, -0.2], [0, -0.12], [0, -0.04], [0, 0.04]]
    for (let k = 0; k <= 10; k += 1) {
      const theta = Math.PI - (k / 10) * Math.PI
      points.push([0.055 + Math.cos(theta) * 0.055, 0.06 + Math.sin(theta) * 0.055])
    }
    points.push([0.11, 0.025])
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)))
    return new THREE.TubeGeometry(curve, 72, 0.016, 10, false)
  })(),
  bowLoop: makeRibbonLoopGeometry(0.26, 0.07),
  miniBowLoop: makeRibbonLoopGeometry(0.05, 0.016),
}
GEO.locketBack.rotateX(Math.PI / 2)
GEO.locketGlass.rotateX(Math.PI / 2)
GEO.locketGlass.scale(1, 1, 0.22)

const getFrondGeometry = () => {
  if (!GEO.frond) GEO.frond = buildFrondGeometry()
  return GEO.frond
}

const TONES = ['#2d4a3f', '#8ea294', '#4e6c7b']

/* ================================================================== */
/*  Branch layout                                                      */
/* ================================================================== */

function buildBranchLayout() {
  const fronds = []
  const tiers = 13
  for (let i = 0; i < tiers; i += 1) {
    const t = i / (tiers - 1)
    const y = TREE.base + t * (TREE.top - TREE.base - 0.3)
    const R = treeRadius(y)
    const rings = [
      { count: Math.round(7 + 12 * (1 - t)), lengthScale: 1, lift: 0, pitchBase: 0.2 + 0.3 * (1 - t) },
      { count: Math.round(4 + 8 * (1 - t)), lengthScale: 0.72, lift: 0.14, pitchBase: 0.05 + 0.2 * (1 - t) },
    ]
    rings.forEach((ring, ringIndex) => {
      for (let j = 0; j < ring.count; j += 1) {
        const k = i * 131 + j * 7 + ringIndex * 1000
        const angle = (j / ring.count) * Math.PI * 2 + i * 0.9 + ringIndex * 0.45 + (hash(k) - 0.5) * 0.4
        const length = R * ring.lengthScale * (0.92 + hash(k + 1) * 0.24)
        const pitch = -(ring.pitchBase + hash(k + 2) * 0.12)
        const roll = (hash(k + 3) - 0.5) * 0.9
        const thickness = 0.72 + length * 0.32
        fronds.push({
          position: [Math.cos(angle) * 0.05, y + ring.lift + (hash(k + 4) - 0.5) * 0.12, Math.sin(angle) * 0.05],
          rotation: [roll, -angle, pitch],
          scale: [length, thickness, thickness],
          t,
          k,
        })
      }
    })
  }
  return fronds
}

function Branches({ palette }) {
  const tree = CONFIG.PALETTES[palette]
  const frondRef = useRef(null)
  const snowRef = useRef(null)
  const layout = useMemo(() => buildBranchLayout(), [])
  const snowy = useMemo(() => layout.filter((f) => (f.t > 0.18 && hash(f.k + 9) > 0.35) || hash(f.k + 11) > 0.82), [layout])
  const geometry = getFrondGeometry()

  const frondMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
    bumpMap: getNeedleTexture(),
    bumpScale: 2.2,
  }), [])
  const coreMaterial = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1 }), [])
  const snowMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#eef3f6', roughness: 0.9, emissive: '#9fb3c8', emissiveIntensity: 0.12 }), [])

  useEffect(() => () => { frondMaterial.dispose(); coreMaterial.dispose(); snowMaterial.dispose() }, [frondMaterial, coreMaterial, snowMaterial])

  // matrices (static)
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const local = new THREE.Matrix4()
    const frondMatrix = new THREE.Matrix4()
    layout.forEach((frond, index) => {
      dummy.position.set(...frond.position)
      dummy.rotation.set(frond.rotation[0], frond.rotation[1], frond.rotation[2], 'YZX')
      dummy.scale.set(...frond.scale)
      dummy.updateMatrix()
      frondRef.current.setMatrixAt(index, dummy.matrix)
    })
    frondRef.current.instanceMatrix.needsUpdate = true
    snowy.forEach((frond, index) => {
      dummy.position.set(...frond.position)
      dummy.rotation.set(frond.rotation[0], frond.rotation[1], frond.rotation[2], 'YZX')
      dummy.scale.set(...frond.scale)
      dummy.updateMatrix()
      frondMatrix.copy(dummy.matrix)
      const along = 0.55 + hash(frond.k + 5) * 0.25
      local.compose(
        new THREE.Vector3(along, 0.035 - 0.2 * along * along, 0),
        new THREE.Quaternion(),
        new THREE.Vector3(0.22 + hash(frond.k + 6) * 0.12, 0.05, 0.1),
      )
      frondMatrix.multiply(local)
      snowRef.current.setMatrixAt(index, frondMatrix)
    })
    snowRef.current.instanceMatrix.needsUpdate = true
  }, [layout, snowy])

  // colours (palette dependent) – eased transition between palettes
  const target = useMemo(() => {
    const deep = new THREE.Color(tree.deepTree)
    const main = new THREE.Color(tree.tree)
    const tones = TONES.map((tone) => new THREE.Color(tone))
    const out = new Float32Array(layout.length * 3)
    const color = new THREE.Color()
    layout.forEach((frond, index) => {
      color.copy(deep).lerp(main, 0.35 + frond.t * 0.65)
      color.lerp(tones[Math.floor(hash(frond.k + 7) * 3)], 0.12 + hash(frond.k + 8) * 0.16)
      color.multiplyScalar(0.92 + hash(frond.k + 10) * 0.18)
      color.toArray(out, index * 3)
    })
    return { out, core: deep.clone().multiplyScalar(0.55) }
  }, [layout, tree.deepTree, tree.tree])

  const current = useRef(null)
  useFrame((_, delta) => {
    const mesh = frondRef.current
    if (!mesh) return
    if (!current.current) {
      current.current = Float32Array.from(target.out)
    } else {
      const arr = current.current
      let moving = false
      const k = 1 - Math.exp(-delta * 3.5)
      for (let i = 0; i < arr.length; i += 1) {
        const d = target.out[i] - arr[i]
        if (Math.abs(d) > 0.0005) moving = true
        arr[i] += d * k
      }
      if (!moving && mesh.userData.settled) return
      mesh.userData.settled = !moving
    }
    const color = new THREE.Color()
    for (let i = 0; i < layout.length; i += 1) {
      color.fromArray(current.current, i * 3)
      mesh.setColorAt(i, color)
    }
    mesh.instanceColor.needsUpdate = true
    coreMaterial.color.lerp(target.core, 1 - Math.exp(-delta * 3.5))
  })

  return (
    <group>
      <instancedMesh ref={frondRef} args={[geometry, frondMaterial, layout.length]} castShadow receiveShadow />
      <instancedMesh ref={snowRef} args={[GEO.snowCap, snowMaterial, snowy.length]} receiveShadow />
      {/* dense inner body so no gaps show between fronds */}
      <mesh position={[0, (TREE.base + TREE.top) / 2 - 0.1, 0]} material={coreMaterial} receiveShadow>
        <coneGeometry args={[TREE.maxRadius * 0.62, TREE.top - TREE.base + 0.25, 14]} />
      </mesh>
      <mesh position={[0, TREE.top + 0.02, 0]} material={frondMaterial}>
        <coneGeometry args={[0.07, 0.5, 7]} />
      </mesh>
      {/* trunk */}
      <mesh position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.22, 0.85, 12]} />
        <meshStandardMaterial color="#4a3a30" roughness={0.95} />
      </mesh>
    </group>
  )
}

/* ================================================================== */
/*  Ornament slots                                                     */
/* ================================================================== */

function buildPhotoSlots(count) {
  return Array.from({ length: count }, (_, index) => {
    const spread = Math.min(0.62, 4.2 / Math.max(count, 1))
    const angle = Math.PI / 2 + (index - (count - 1) / 2) * spread
    const y = 1.05 + ((index * 0.618 + 0.15) % 1) * 2.2
    const radius = surfaceRadius(y) + 0.16
    return { position: [Math.cos(angle) * radius, y + 0.43, Math.sin(angle) * radius], facing: Math.PI / 2 - angle, centre: [Math.cos(angle) * radius, y, Math.sin(angle) * radius] }
  })
}

function buildSlots(photoSlots) {
  const total = 52
  const slots = []
  for (let k = 0; k < total; k += 1) {
    const y = 3.95 - 3.1 * Math.sqrt((k + 0.5) / total)
    const angle = k * 2.39996 + 0.4
    const radius = surfaceRadius(y) + 0.02
    const position = [Math.cos(angle) * radius, y, Math.sin(angle) * radius]
    const blocked = photoSlots.some((photo) => {
      const dx = photo.centre[0] - position[0]
      const dy = photo.centre[1] - position[1]
      const dz = photo.centre[2] - position[2]
      return dx * dx + dy * dy + dz * dz < 0.36
    })
    if (!blocked) slots.push({ position, angle, k })
  }
  return slots
}

/* ================================================================== */
/*  Ornaments                                                          */
/* ================================================================== */

function usePaletteMaterials(tree) {
  const materials = useMemo(() => ({
    glossy: new THREE.MeshPhysicalMaterial({ color: tree.bauble, metalness: 0.55, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
    satin: new THREE.MeshPhysicalMaterial({ color: tree.accent, metalness: 0.9, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    frosted: new THREE.MeshPhysicalMaterial({ color: tree.bauble, metalness: 0.25, roughness: 0.55, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(tree.accent) }),
    accentGloss: new THREE.MeshPhysicalMaterial({ color: tree.accent, metalness: 0.7, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 }),
    ribbon: new THREE.MeshPhysicalMaterial({ color: tree.ribbon, metalness: 0.35, roughness: 0.38, sheen: 1, sheenColor: new THREE.Color(tree.ribbon), sheenRoughness: 0.3 }),
  }), [tree.accent, tree.bauble, tree.ribbon])
  useEffect(() => () => Object.values(materials).forEach((material) => material.dispose()), [materials])
  return materials
}

const goldMaterial = new THREE.MeshPhysicalMaterial({ color: '#d8bf86', metalness: 1, roughness: 0.22, clearcoat: 0.6 })
const champagneMaterial = new THREE.MeshPhysicalMaterial({ color: '#dcc48f', metalness: 1, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 })
const bellMaterial = champagneMaterial.clone()
bellMaterial.side = THREE.DoubleSide
const stringMaterial = new THREE.MeshStandardMaterial({ color: '#cbbf9f', roughness: 0.6, metalness: 0.4 })
const candyMaterial = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 })

function Bauble({ position, radius, material, seed }) {
  return (
    <group position={position}>
      <Sway seed={seed} amount={0.05} speed={1.1}>
        <mesh geometry={GEO.loop} material={goldMaterial} position={[0, -0.004, 0]} rotation={[0, seed, 0]} />
        <mesh geometry={GEO.cap} material={goldMaterial} position={[0, -0.03, 0]} scale={radius / 0.1} />
        <mesh geometry={GEO.bauble} material={material} position={[0, -0.04 - radius, 0]} scale={radius} castShadow />
      </Sway>
    </group>
  )
}

function Bell({ position, seed, ribbon }) {
  return (
    <group position={position}>
      <Sway seed={seed} amount={0.13} speed={1.7}>
        <mesh geometry={GEO.loop} material={champagneMaterial} position={[0, -0.01, 0]} scale={1.3} />
        <group position={[0, -0.16, 0]}>
          <mesh geometry={GEO.bell} material={bellMaterial} castShadow />
          <mesh geometry={GEO.bellRim} material={champagneMaterial} position={[0, -0.064, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <mesh geometry={GEO.clapper} material={champagneMaterial} position={[0, -0.072, 0]} />
          <group position={[0, 0.12, 0.03]}>
            <mesh geometry={GEO.miniBowLoop} material={ribbon} rotation={[0, 0, 0.35]} />
            <mesh geometry={GEO.miniBowLoop} material={ribbon} rotation={[0, Math.PI, 0.35]} />
          </group>
        </group>
      </Sway>
    </group>
  )
}

function CandyCane({ position, angle, seed }) {
  const map = getCandyTexture()
  if (candyMaterial.map !== map) {
    candyMaterial.map = map
    candyMaterial.needsUpdate = true
  }
  return (
    <group position={position} rotation={[0, -angle + Math.PI / 2 + (hash(seed) - 0.5), 0]}>
      <Sway seed={seed} amount={0.07} speed={1.25}>
        <mesh geometry={GEO.candy} material={candyMaterial} position={[-0.11, -0.1, 0]} castShadow />
      </Sway>
    </group>
  )
}

function garlandPoints(offset, turns, sag, lift = 0) {
  const points = []
  const steps = 320
  const anchors = turns * 5
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const y = 0.82 + t * 3.1 + lift
    const angle = offset + t * turns * Math.PI * 2
    const f = (t * anchors) % 1
    const swing = Math.sin(f * Math.PI)
    const radius = surfaceRadius(y) + 0.05 + swing * 0.05
    points.push(new THREE.Vector3(Math.cos(angle) * radius, y - swing * sag * (1 - t * 0.45), Math.sin(angle) * radius))
  }
  return points
}

function Garlands({ materials }) {
  const { ribbonGeometry, tinselGeometry, sparkle } = useMemo(() => {
    const ribbonCurve = new THREE.CatmullRomCurve3(garlandPoints(0.3, 3.2, 0.16))
    const tinselPoints = garlandPoints(0.3 + Math.PI, 3.2, 0.12, 0.08)
    const tinselCurve = new THREE.CatmullRomCurve3(tinselPoints)
    const count = 150
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const color = new THREE.Color('#ffe7b3')
    for (let i = 0; i < count; i += 1) {
      const p = tinselCurve.getPointAt((i + hash(i)) / count)
      positions.set([p.x + (hash(i + 1) - 0.5) * 0.04, p.y + (hash(i + 2) - 0.5) * 0.04, p.z + (hash(i + 3) - 0.5) * 0.04], i * 3)
      color.toArray(colors, i * 3)
      sizes[i] = 0.07 + hash(i + 4) * 0.06
    }
    return {
      ribbonGeometry: new THREE.TubeGeometry(ribbonCurve, 700, 0.022, 6, false),
      tinselGeometry: new THREE.TubeGeometry(tinselCurve, 700, 0.011, 5, false),
      sparkle: { positions, colors, sizes },
    }
  }, [])
  useEffect(() => () => { ribbonGeometry.dispose(); tinselGeometry.dispose() }, [ribbonGeometry, tinselGeometry])

  const intensity = useRef(null)
  useFrame(({ clock }) => {
    const attribute = intensity.current
    if (!attribute) return
    const time = clock.getElapsedTime()
    for (let i = 0; i < attribute.count; i += 1) {
      const s = Math.sin(time * (2 + hash(i) * 3) + i * 1.7)
      attribute.array[i] = 0.15 + Math.max(s, 0) ** 6 * 1.1
    }
    attribute.needsUpdate = true
  })

  return (
    <group>
      <mesh geometry={ribbonGeometry} material={materials.ribbon} castShadow />
      <mesh geometry={tinselGeometry} material={champagneMaterial} />
      <GlowPoints {...sparkle} intensityRef={intensity} strength={0.9} />
    </group>
  )
}

/* ================================================================== */
/*  Fairy lights                                                       */
/* ================================================================== */

function FairyLights({ showLights, lightColor, lightPattern }) {
  const count = useMemo(() => (isSmallScreen() ? 90 : 130), [])
  const bulbs = useRef(null)
  const glowGeometry = useRef(null)
  const fill = useRef(null)
  const state = useRef({ master: showLights ? 1 : 0, weights: [0, 0, 0] })

  const layout = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const order = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1)
      const y = 0.7 + t * 3.55 + (hash(i * 3.1) - 0.5) * 0.12
      const angle = t * Math.PI * 2 * 7.5 + (hash(i * 5.7) - 0.5) * 0.3
      const radius = surfaceRadius(y) + 0.015 + (hash(i * 7.3) - 0.5) * 0.08
      positions.set([Math.cos(angle) * radius, y, Math.sin(angle) * radius], i * 3)
      sizes[i] = 0.26 + hash(i * 9.1) * 0.1
      order[i] = i
    }
    return { positions, sizes, order }
  }, [count])

  const targetColors = useMemo(() => {
    const value = CONFIG.LIGHT_COLORS[lightColor] ?? CONFIG.LIGHT_COLORS[CONFIG.DEFAULTS.lightColor]
    const list = Array.isArray(value) ? value : [value]
    const out = new Float32Array(count * 3)
    const color = new THREE.Color()
    for (let i = 0; i < count; i += 1) {
      color.set(list[i % list.length]).toArray(out, i * 3)
    }
    return out
  }, [count, lightColor])

  const colors = useMemo(() => Float32Array.from(targetColors), []) // eslint-disable-line react-hooks/exhaustive-deps
  const bulbMaterial = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), [])
  useEffect(() => () => bulbMaterial.dispose(), [bulbMaterial])

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    for (let i = 0; i < count; i += 1) {
      dummy.position.fromArray(layout.positions, i * 3)
      dummy.updateMatrix()
      bulbs.current.setMatrixAt(i, dummy.matrix)
      bulbs.current.setColorAt(i, new THREE.Color('#ffffff'))
    }
    bulbs.current.instanceMatrix.needsUpdate = true
  }, [count, layout])

  useFrame(({ clock }, delta) => {
    const st = state.current
    const time = clock.getElapsedTime()
    st.master = damp(st.master, showLights ? 1 : 0, 4, delta)
    const patternIndex = Math.max(CONFIG.LIGHT_PATTERNS.indexOf(lightPattern), 0)
    st.weights = st.weights.map((weight, index) => damp(weight, index === patternIndex ? 1 : 0, 3.2, delta))

    const k = 1 - Math.exp(-delta * 4)
    const geometry = glowGeometry.current
    const intensity = geometry ? geometry.getAttribute('aIntensity') : null
    const colorAttribute = geometry ? geometry.getAttribute('aColor') : null
    const color = new THREE.Color()
    let sum = 0
    for (let i = 0; i < count; i += 1) {
      for (let c = 0; c < 3; c += 1) colors[i * 3 + c] += (targetColors[i * 3 + c] - colors[i * 3 + c]) * k
      const twinkle = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(time * (1.6 + hash(i) * 2.2) + hash(i + 1) * 6.28)) ** 2
      const wave = 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(i * 0.32 - time * 3.6)) ** 4
      const level = st.master * (st.weights[0] + st.weights[1] * twinkle + st.weights[2] * wave)
      sum += level
      if (intensity) intensity.array[i] = level
      color.fromArray(colors, i * 3)
      // unlit bulbs read as dim glass, lit bulbs blow out to white-hot
      const glowLevel = 0.18 + level * 1.4
      color.multiplyScalar(glowLevel)
      bulbs.current?.setColorAt(i, color)
    }
    if (intensity) intensity.needsUpdate = true
    if (colorAttribute) {
      colorAttribute.array.set(colors)
      colorAttribute.needsUpdate = true
    }
    if (bulbs.current?.instanceColor) bulbs.current.instanceColor.needsUpdate = true
    if (fill.current) {
      fill.current.intensity = (sum / count) * 2.4
      fill.current.color.fromArray(colors, 0)
    }
  })

  const glowColors = useMemo(() => Float32Array.from(targetColors), []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <group>
      <instancedMesh ref={bulbs} args={[GEO.bulb, bulbMaterial, count]} />
      <GlowPoints positions={layout.positions} colors={glowColors} sizes={layout.sizes} geometryRef={glowGeometry} />
      <pointLight ref={fill} position={[0, 2.1, 0]} distance={5.5} decay={1.6} intensity={1.5} color="#ffd9a0" />
    </group>
  )
}

/* ================================================================== */
/*  Tree topper                                                        */
/* ================================================================== */

const starGeometry = (() => {
  const geometry = new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: true, bevelSegments: 4, steps: 1, bevelSize: 0.03, bevelThickness: 0.035 })
  geometry.center()
  return geometry
})()
const heartGeometry = (() => {
  const geometry = new THREE.ExtrudeGeometry(heartShape, { depth: 0.08, bevelEnabled: true, bevelSegments: 6, steps: 1, bevelSize: 0.04, bevelThickness: 0.05, curveSegments: 24 })
  geometry.center()
  return geometry
})()
const bowTailGeometry = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.08, -0.14, 0.03), new THREE.Vector3(0.12, -0.3, 0), new THREE.Vector3(0.19, -0.44, 0.02),
  ])
  const geometry = new THREE.TubeGeometry(curve, 30, 0.055, 6, false)
  geometry.scale(1, 1, 0.3)
  return geometry
})()

const starMaterial = new THREE.MeshPhysicalMaterial({ color: '#f3d58c', metalness: 1, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#d49a3a', emissiveIntensity: 0.65 })
const heartMaterial = new THREE.MeshPhysicalMaterial({ color: '#dc8794', metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.8, sheenColor: new THREE.Color('#ffd2d8'), emissive: '#7a3040', emissiveIntensity: 0.45 })
const silverMaterial = new THREE.MeshPhysicalMaterial({ color: '#dfe5e9', metalness: 1, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.15, emissive: '#5f6c78', emissiveIntensity: 0.25 })

function Topper({ type }) {
  const spin = useRef(null)
  const glint = useRef(null)
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (spin.current) spin.current.rotation.y = Math.sin(t * 0.6) * 0.35
    if (glint.current) {
      glint.current.material.rotation = t * 0.25
      glint.current.material.opacity = 0.35 + Math.sin(t * 1.7) * 0.12
    }
  })
  const isStar = type === CONFIG.TREE_TOPPERS[0]
  const isHeart = type === CONFIG.TREE_TOPPERS[1]
  const haloColor = isStar ? '#ffd88f' : isHeart ? '#ffb3bd' : '#d9e6ff'
  return (
    <group position={[0, TREE.topperY, 0]}>
      <GlowSprite color={haloColor} scale={2.4} opacity={0.32} pulse={0.08} speed={1.4} />
      <GlowSprite color="#ffffff" scale={0.9} opacity={0.45} pulse={0.12} speed={2.1} />
      <sprite ref={glint} scale={[2.2, 0.05, 1]} renderOrder={3}>
        <spriteMaterial color={haloColor} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <group ref={spin}>
        {isStar && <mesh geometry={starGeometry} material={starMaterial} castShadow />}
        {isHeart && <mesh geometry={heartGeometry} material={heartMaterial} castShadow />}
        {!isStar && !isHeart && (
          <group scale={1.05}>
            <mesh geometry={GEO.bowLoop} material={silverMaterial} rotation={[0, 0, 0.32]} castShadow />
            <mesh geometry={GEO.bowLoop} material={silverMaterial} rotation={[0, Math.PI, 0.32]} castShadow />
            <mesh material={silverMaterial} scale={[0.085, 0.075, 0.06]}>
              <sphereGeometry args={[1, 18, 14]} />
            </mesh>
            <mesh geometry={bowTailGeometry} material={silverMaterial} position={[0.02, -0.03, 0]} />
            <mesh geometry={bowTailGeometry} material={silverMaterial} position={[-0.02, -0.03, 0]} scale={[-1, 1, 1]} />
          </group>
        )}
      </group>
      <pointLight color={haloColor} intensity={1.6} distance={2.6} decay={1.8} position={[0, 0, 0.25]} />
    </group>
  )
}

/* ================================================================== */
/*  Photo locket ornaments                                             */
/* ================================================================== */

const silverFrame = new THREE.MeshPhysicalMaterial({ color: '#cfd6da', metalness: 1, roughness: 0.3, clearcoat: 0.5, emissive: '#ffcf8a', emissiveIntensity: 0 })
const goldFrame = new THREE.MeshPhysicalMaterial({ color: '#c9a86a', metalness: 1, roughness: 0.34, clearcoat: 0.5, emissive: '#ffcf8a', emissiveIntensity: 0 })
const glassMaterial = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.14, depthWrite: false, envMapIntensity: 2 })

function usePhotoTexture(src) {
  const [texture, setTexture] = useState(() => getPhotoFallbackTexture())
  useEffect(() => {
    let active = true
    let loaded = null
    const image = new Image()
    image.onload = () => {
      if (!active) return
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 320
      const context = canvas.getContext('2d')
      if (!context) return
      const scale = Math.max(canvas.width / image.width, canvas.height / image.height)
      const width = image.width * scale
      const height = image.height * scale
      context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height)
      loaded = new THREE.CanvasTexture(canvas)
      loaded.colorSpace = THREE.SRGBColorSpace
      setTexture(loaded)
    }
    image.onerror = () => {
      if (active) setTexture(getPhotoFallbackTexture())
    }
    image.src = src
    return () => {
      active = false
      loaded?.dispose()
    }
  }, [src])
  return texture
}

function PhotoOrnament({ photo, position, facing, gold, seed, onClick }) {
  const texture = usePhotoTexture(photo.src)
  const [hovered, setHovered] = useState(false)
  const body = useRef(null)
  const halo = useRef(null)
  const frameMaterial = useMemo(() => (gold ? goldFrame : silverFrame).clone(), [gold])
  useEffect(() => () => frameMaterial.dispose(), [frameMaterial])

  useFrame((_, delta) => {
    if (!body.current) return
    const target = hovered ? 1.14 : 1
    body.current.scale.setScalar(damp(body.current.scale.x, target, 9, delta))
    frameMaterial.emissiveIntensity = damp(frameMaterial.emissiveIntensity, hovered ? 0.35 : 0, 8, delta)
    if (halo.current) halo.current.material.opacity = damp(halo.current.material.opacity, hovered ? 0.55 : 0.12, 8, delta)
  })

  useEffect(() => () => { document.body.style.cursor = 'default' }, [])

  return (
    <group position={position} rotation={[0, facing, 0]}>
      <Sway seed={seed} amount={0.045} speed={0.9}>
        <mesh geometry={GEO.string} material={stringMaterial} position={[0, -0.06, 0]} scale={[1, 0.12, 1]} />
        <group
          ref={body}
          position={[0, -0.12, 0]}
          onClick={(event) => { event.stopPropagation(); onClick() }}
          onPointerOver={(event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer' }}
          onPointerOut={() => { setHovered(false); document.body.style.cursor = 'default' }}
        >
          <mesh geometry={GEO.loop} material={frameMaterial} scale={1.4} rotation={[0, Math.PI / 2, 0]} />
          <mesh geometry={GEO.cap} material={frameMaterial} position={[0, -0.03, 0]} scale={[1.1, 1, 1.1]} />
          <group position={[0, -0.31, 0]}>
            <GlowSprite ref={halo} color="#ffd9a1" scale={1.3} opacity={0.12} position={[0, 0, -0.06]} />
            <mesh geometry={GEO.locketBack} material={frameMaterial} castShadow />
            <mesh geometry={GEO.locketFrame} material={frameMaterial} position={[0, 0, 0.022]} />
            <mesh geometry={GEO.locketBead} material={frameMaterial} position={[0, 0, 0.008]} />
            <mesh geometry={GEO.locketPhoto} position={[0, 0, 0.0215]}>
              <meshBasicMaterial map={texture} toneMapped={false} color="#efe9df" />
            </mesh>
            <mesh geometry={GEO.locketGlass} material={glassMaterial} position={[0, 0, 0.022]} renderOrder={2} />
          </group>
        </group>
      </Sway>
    </group>
  )
}

/* ================================================================== */
/*  Tree                                                               */
/* ================================================================== */

export default function Tree({ palette, showLights, lightColor, lightPattern, extras, topper, onPhotoClick }) {
  const tree = CONFIG.PALETTES[palette] ?? CONFIG.PALETTES[0]
  const materials = usePaletteMaterials(tree)
  const photoSlots = useMemo(() => buildPhotoSlots(CONFIG.PHOTO_ORNAMENTS.length), [])
  const slots = useMemo(() => buildSlots(photoSlots), [photoSlots])

  const groups = useMemo(() => ({
    baubles: slots.filter((_, index) => index % 2 === 0).slice(0, 22),
    bells: slots.filter((_, index) => index % 6 === 1),
    canes: slots.filter((_, index) => index % 6 === 3),
    extra: slots.filter((_, index) => index % 6 === 5),
  }), [slots])

  const baubleMaterial = (index) => [materials.glossy, materials.satin, materials.frosted][index % 3]

  return (
    <group>
      <Branches palette={palette} />

      {groups.baubles.map((slot, index) => (
        <PopIn key={`bauble-${slot.k}`} delay={0.4 + index * 0.03} pulseKey={palette}>
          <Bauble position={slot.position} radius={0.095 + hash(slot.k) * 0.03} material={baubleMaterial(index)} seed={slot.k} />
        </PopIn>
      ))}

      {groups.extra.map((slot, index) => (
        <PopIn key={`extra-${slot.k}`} visible={extras.baubles} delay={index * 0.06} pulseKey={palette}>
          <Bauble position={slot.position} radius={0.15} material={index % 2 ? materials.accentGloss : materials.satin} seed={slot.k + 0.5} />
        </PopIn>
      ))}

      {groups.bells.map((slot, index) => (
        <PopIn key={`bell-${slot.k}`} visible={extras.bells} delay={index * 0.06}>
          <Bell position={slot.position} seed={slot.k} ribbon={materials.ribbon} />
        </PopIn>
      ))}

      {groups.canes.map((slot, index) => (
        <PopIn key={`cane-${slot.k}`} visible={extras.candyCanes} delay={index * 0.06}>
          <CandyCane position={slot.position} angle={slot.angle} seed={slot.k} />
        </PopIn>
      ))}

      <PopIn visible={extras.ribbons} stiffness={90} damping={11} pulseKey={palette}>
        <Garlands materials={materials} />
      </PopIn>

      <FairyLights showLights={showLights} lightColor={lightColor} lightPattern={lightPattern} />

      {CONFIG.PHOTO_ORNAMENTS.map((photo, index) => (
        <PopIn key={photo.src} delay={0.7 + index * 0.12}>
          <PhotoOrnament
            photo={photo}
            position={photoSlots[index].position}
            facing={photoSlots[index].facing}
            gold={index % 2 === 1}
            seed={index * 1.7}
            onClick={() => onPhotoClick(index)}
          />
        </PopIn>
      ))}

      <PopIn key={topper} stiffness={140} damping={10}>
        <Topper type={topper} />
      </PopIn>
    </group>
  )
}
