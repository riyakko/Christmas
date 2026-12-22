import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getGlowTexture, hash, isSmallScreen } from './utils'

/* ------------------------------------------------------------------ */
/*  Additive point halos (cheap bloom substitute)                       */
/* ------------------------------------------------------------------ */

const haloVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aIntensity;
  attribute float aSize;
  uniform float uScale;
  varying vec3 vColor;
  varying float vIntensity;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale * (0.55 + 0.45 * aIntensity) / max(-mv.z, 0.1);
    vColor = aColor;
    vIntensity = aIntensity;
  }
`

const haloFragment = /* glsl */ `
  uniform float uStrength;
  varying vec3 vColor;
  varying float vIntensity;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float halo = exp(-d * d * 4.5) * 0.55;
    float core = smoothstep(0.22, 0.0, d);
    vec3 color = mix(vColor, vec3(1.0), core * 0.55);
    gl_FragColor = vec4(color, (halo + core * 0.85) * vIntensity * uStrength);
    #include <colorspace_fragment>
  }
`

/**
 * Renders a cloud of additive glowing points.
 * `intensityRef` receives the Float32Array so callers can animate it.
 */
export function GlowPoints({ positions, colors, sizes, intensityRef, geometryRef, strength = 1, renderOrder = 2 }) {
  const { size, camera } = useThree()
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const count = positions.length / 3
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    const intensity = new THREE.BufferAttribute(new Float32Array(count).fill(1), 1)
    intensity.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aIntensity', intensity)
    return g
  }, [positions, colors, sizes])

  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: haloVertex,
    fragmentShader: haloFragment,
    uniforms: { uScale: { value: 400 }, uStrength: { value: strength } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), [strength])

  useEffect(() => {
    if (intensityRef) intensityRef.current = geometry.getAttribute('aIntensity')
    if (geometryRef) geometryRef.current = geometry
  }, [geometry, intensityRef, geometryRef])

  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])

  useFrame(() => {
    const fov = camera.fov ?? 40
    material.uniforms.uScale.value = (size.height * 0.5) / Math.tan(THREE.MathUtils.degToRad(fov / 2))
  })

  return <points geometry={geometry} material={material} renderOrder={renderOrder} frustumCulled={false} />
}

/* ------------------------------------------------------------------ */
/*  Billboard glow sprite                                              */
/* ------------------------------------------------------------------ */

export function GlowSprite({ color = '#ffe2a8', scale = 1, opacity = 0.6, pulse = 0, speed = 1.6, ref: externalRef, ...props }) {
  const ref = useRef(null)
  const map = getGlowTexture()
  const setRef = (node) => {
    ref.current = node
    if (typeof externalRef === 'function') externalRef(node)
    else if (externalRef) externalRef.current = node
  }
  useFrame(({ clock }) => {
    if (!ref.current || !pulse) return
    const t = clock.getElapsedTime() * speed
    const k = 1 + Math.sin(t) * pulse
    ref.current.scale.setScalar(scale * k)
    ref.current.material.opacity = opacity * (0.85 + Math.sin(t) * 0.15)
  })
  return (
    <sprite ref={setRef} scale={scale} renderOrder={3} {...props}>
      <spriteMaterial map={map} color={color} opacity={opacity} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </sprite>
  )
}

/* ------------------------------------------------------------------ */
/*  GPU snowfall – three parallax depths                                */
/* ------------------------------------------------------------------ */

const snowVertex = /* glsl */ `
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uHeight;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * aSpeed, uHeight) - 0.6;
    p.x += sin(uTime * 0.35 + aPhase) * 0.45 + sin(uTime * 0.9 + aPhase * 2.0) * 0.08;
    p.z += cos(uTime * 0.28 + aPhase) * 0.3;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(-mv.z, 0.2);
    float fadeBottom = smoothstep(-0.6, 0.6, p.y);
    float fadeTop = 1.0 - smoothstep(uHeight - 2.5, uHeight - 0.6, p.y);
    vAlpha = fadeBottom * fadeTop;
  }
`

const snowFragment = /* glsl */ `
  uniform float uOpacity;
  uniform float uSoftness;
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = 1.0 - smoothstep(1.0 - uSoftness, 1.0, d);
    gl_FragColor = vec4(uColor, a * uOpacity * vAlpha);
    #include <colorspace_fragment>
  }
`

function SnowLayer({ count, area, size, speed, opacity, softness, seed }) {
  const { size: viewport, camera } = useThree()
  const [geometry, material] = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const spd = new Float32Array(count)
    const phase = new Float32Array(count)
    const sz = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      const k = i + seed * 1000
      pos[i * 3] = area.x[0] + hash(k) * (area.x[1] - area.x[0])
      pos[i * 3 + 1] = hash(k + 0.31) * area.height
      pos[i * 3 + 2] = area.z[0] + hash(k + 0.73) * (area.z[1] - area.z[0])
      spd[i] = speed * (0.65 + hash(k + 1.7) * 0.7)
      phase[i] = hash(k + 2.9) * Math.PI * 2
      sz[i] = size * (0.6 + hash(k + 4.1) * 0.8)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: snowVertex,
      fragmentShader: snowFragment,
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: area.height },
        uScale: { value: 400 },
        uOpacity: { value: opacity },
        uSoftness: { value: softness },
        uColor: { value: new THREE.Color('#eef3f7') },
      },
      transparent: true,
      depthWrite: false,
    })
    return [g, m]
  }, [count, area, size, speed, opacity, softness, seed])

  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.getElapsedTime()
    material.uniforms.uScale.value = (viewport.height * 0.5) / Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 40) / 2))
  })

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />
}

const FAR = { x: [-22, 22], z: [-22, -3], height: 16 }
const MID = { x: [-9, 9], z: [-5, 5], height: 9 }
const NEAR = { x: [-5, 5], z: [5, 9.5], height: 8 }

export function SnowField() {
  const factor = useMemo(() => (isSmallScreen() ? 0.5 : 1), [])
  return (
    <group>
      <SnowLayer seed={1} count={Math.round(900 * factor)} area={FAR} size={0.07} speed={0.35} opacity={0.55} softness={0.6} />
      <SnowLayer seed={2} count={Math.round(420 * factor)} area={MID} size={0.055} speed={0.5} opacity={0.8} softness={0.55} />
      <SnowLayer seed={3} count={Math.round(70 * factor)} area={NEAR} size={0.13} speed={0.75} opacity={0.32} softness={0.95} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  Spring pop-in / pop-out wrapper                                     */
/* ------------------------------------------------------------------ */

/**
 * Springs its children from 0 → 1 on mount, back to 0 when `visible`
 * turns false (then unmounts), and gives a small bounce whenever
 * `pulseKey` changes (e.g. palette switch).
 */
export function PopIn({ visible = true, delay = 0, pulseKey, children, stiffness = 170, damping = 13, ...props }) {
  const ref = useRef(null)
  const [mounted, setMounted] = useState(visible)
  const state = useRef({ s: 0, v: 0, since: 0, armed: false })

  if (visible && !mounted) setMounted(true)

  useEffect(() => {
    state.current.armed = false
  }, [visible])

  const lastPulse = useRef(pulseKey)
  useEffect(() => {
    if (lastPulse.current !== pulseKey) {
      lastPulse.current = pulseKey
      state.current.v -= 4.5
    }
  }, [pulseKey])

  useFrame(({ clock }, delta) => {
    const st = state.current
    const now = clock.getElapsedTime()
    if (!st.armed) {
      st.armed = true
      st.since = now
    }
    if (!visible && st.s === 0) return
    const target = visible && now - st.since >= delay ? 1 : 0
    const dt = Math.min(delta, 1 / 30)
    st.v += (target - st.s) * stiffness * dt
    st.v *= Math.exp(-damping * dt)
    st.s += st.v * dt
    if (!visible && st.s < 0.02 && Math.abs(st.v) < 0.2) {
      st.s = 0
      setMounted(false)
    }
    if (ref.current) {
      const s = Math.max(st.s, 0.0001)
      ref.current.scale.setScalar(s)
      ref.current.visible = st.s > 0.002
    }
  })

  if (!mounted) return null
  return (
    <group ref={ref} scale={0.0001} {...props}>
      {children}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  Pendulum sway                                                       */
/* ------------------------------------------------------------------ */

export function Sway({ amount = 0.06, speed = 1.2, seed = 0, children, ...props }) {
  const ref = useRef(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.getElapsedTime() * speed + seed * 3.17
    ref.current.rotation.z = Math.sin(t) * amount
    ref.current.rotation.x = Math.sin(t * 0.73 + 1.3) * amount * 0.6
  })
  return <group ref={ref} {...props}>{children}</group>
}
