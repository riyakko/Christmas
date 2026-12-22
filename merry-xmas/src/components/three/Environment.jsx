import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GlowPoints, GlowSprite } from './effects'
import { SKY, getKnitTexture, hash, moundHeight } from './utils'

/* ------------------------------------------------------------------ */
/*  Midnight-slate sky dome with a soft glow behind the tree             */
/* ------------------------------------------------------------------ */

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`

const skyFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uGlow;
  uniform vec3 uWarm;
  uniform float uTime;
  varying vec3 vDir;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.7, h));
    col = mix(col, uBottom, smoothstep(0.0, -0.2, h));

    // soft volumetric-style glow behind the tree
    float g = max(dot(dir, normalize(vec3(0.0, 0.16, -1.0))), 0.0);
    col += uGlow * (pow(g, 9.0) * 0.55 + pow(g, 2.5) * 0.18);
    // faint warm horizon band
    col += uWarm * exp(-abs(h - 0.02) * 22.0) * 0.12;

    // tiny twinkling stars
    vec3 d = dir * 240.0;
    vec3 cell = floor(d);
    float r = hash3(cell);
    float dist = length(fract(d) - 0.5);
    float star = step(0.9965, r) * smoothstep(0.42, 0.0, dist) * smoothstep(0.08, 0.45, h);
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + r * 3.0) + r * 80.0);
    col += vec3(0.85, 0.9, 1.0) * star * twinkle * 0.9;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

export function SkyDome() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    uniforms: {
      uTop: { value: new THREE.Color(SKY.top) },
      uHorizon: { value: new THREE.Color(SKY.horizon) },
      uBottom: { value: new THREE.Color(SKY.bottom) },
      uGlow: { value: new THREE.Color('#5b7590') },
      uWarm: { value: new THREE.Color('#c9a679') },
      uTime: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock, camera }, _delta) => {
    material.uniforms.uTime.value = clock.getElapsedTime()
    if (meshRef.current) meshRef.current.position.copy(camera.position)
  })
  const meshRef = useRef(null)
  return (
    <mesh ref={meshRef} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[70, 48, 24]} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/*  Snowy ground + mound                                               */
/* ------------------------------------------------------------------ */

function bumps(x, z) {
  return Math.sin(x * 2.1 + z * 1.3) * 0.5 + Math.sin(x * 4.7 - z * 3.9) * 0.25 + Math.sin(z * 7.3 + x * 1.1) * 0.12
}

function buildMoundGeometry(size) {
  const geometry = new THREE.PlaneGeometry(size * 2, size * 2, 110, 110)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const r = Math.sqrt(x * x + z * z)
    const edge = Math.min(Math.max((r - 0.5) / 1.2, 0), 1) * Math.exp(-(((r - 2.4) / 1.4) ** 2))
    position.setY(i, moundHeight(r) + bumps(x, z) * 0.03 * edge)
  }
  geometry.computeVertexNormals()
  return geometry
}

const snowMaterial = new THREE.MeshStandardMaterial({ color: '#e4eaef', roughness: 0.88, metalness: 0, emissive: '#8fa3b8', emissiveIntensity: 0.06 })

export function SnowMound({ scale = 1, glints = true }) {
  const geometry = useMemo(() => buildMoundGeometry(3.9), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  const glint = useMemo(() => {
    const count = 170
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const color = new THREE.Color()
    for (let i = 0; i < count; i += 1) {
      const r = 1.45 + hash(i) * 2.1
      const a = hash(i + 0.4) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      positions.set([x, moundHeight(r) + 0.02, z], i * 3)
      color.set(hash(i + 3) > 0.7 ? '#ffe6b8' : '#dfeaff').toArray(colors, i * 3)
      sizes[i] = 0.04 + hash(i + 2) * 0.04
    }
    return { positions, colors, sizes }
  }, [])

  const intensity = useRef(null)
  useFrame(({ clock }) => {
    const attribute = intensity.current
    if (!attribute) return
    const t = clock.getElapsedTime()
    for (let i = 0; i < attribute.count; i += 1) {
      attribute.array[i] = Math.max(Math.sin(t * (0.8 + hash(i) * 1.6) + i * 2.3), 0) ** 10
    }
    attribute.needsUpdate = true
  })

  return (
    <group scale={scale}>
      <mesh geometry={geometry} material={snowMaterial} receiveShadow />
      {glints && <GlowPoints {...glint} intensityRef={intensity} strength={0.9} />}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  Knit tree skirt                                                    */
/* ------------------------------------------------------------------ */

function buildSkirtGeometry(inner, outer) {
  const thetaSegments = 96
  const phiSegments = 8
  const geometry = new THREE.RingGeometry(inner, outer, thetaSegments, phiSegments)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let j = 0; j <= phiSegments; j += 1) {
    for (let i = 0; i <= thetaSegments; i += 1) {
      const index = j * (thetaSegments + 1) + i
      const x = position.getX(index)
      const z = position.getZ(index)
      const r = Math.sqrt(x * x + z * z)
      const a = Math.atan2(z, x)
      const k = (r - inner) / (outer - inner)
      const folds = Math.sin(a * 9) * 0.045 * k + Math.sin(a * 23 + 1.3) * 0.01 * k
      position.setY(index, moundHeight(r) + 0.035 + folds - 0.05 * k * k)
      uv.setXY(index, i / thetaSegments, k)
    }
  }
  geometry.computeVertexNormals()
  return geometry
}

export function TreeSkirt() {
  const geometry = useMemo(() => buildSkirtGeometry(0.2, 1.5), [])
  const trim = useMemo(() => {
    const points = []
    for (let i = 0; i <= 192; i += 1) {
      const a = (i / 192) * Math.PI * 2
      const r = 1.5
      const y = moundHeight(r) + 0.035 + Math.sin(a * 9) * 0.045 + Math.sin(a * 23 + 1.3) * 0.01 - 0.05
      points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r))
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 192, 0.045, 8, true)
  }, [])
  useEffect(() => () => { geometry.dispose(); trim.dispose() }, [geometry, trim])
  const map = getKnitTexture()
  return (
    <group>
      <mesh geometry={geometry} receiveShadow castShadow>
        <meshStandardMaterial map={map} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={trim} receiveShadow>
        <meshStandardMaterial color="#ebe4d6" roughness={1} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  Ground plane & backdrop glow                                       */
/* ------------------------------------------------------------------ */

export function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
      <circleGeometry args={[60, 64]} />
      <meshStandardMaterial color="#4a5663" roughness={0.95} />
    </mesh>
  )
}

export function BackGlow({ color = '#8ea7c4', position = [0, 2.6, -3.2], scale = 10, opacity = 0.16 }) {
  return <GlowSprite color={color} position={position} scale={scale} opacity={opacity} pulse={0.03} speed={0.5} />
}
