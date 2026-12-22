import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { GlowSprite, PopIn } from './effects'
import { damp, getWrapTexture, makeRibbonLoopGeometry, moundHeight } from './utils'

const bowLoopGeo = makeRibbonLoopGeometry(0.24, 0.068)
const bowTailGeo = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.09, -0.02, 0.06),
    new THREE.Vector3(0.18, -0.05, 0.12),
    new THREE.Vector3(0.26, -0.07, 0.14),
  ])
  const geo = new THREE.TubeGeometry(curve, 24, 0.044, 6, false)
  geo.scale(1, 0.25, 1)
  return geo
})()

export default function Present({ onClick, visible }) {
  const group = useRef(null)
  const lid = useRef(null)
  const seamMat = useRef(null)
  const light = useRef(null)
  const halo = useRef(null)
  const [hovered, setHovered] = useState(false)

  const basePosition = useMemo(() => {
    const x = 1.28
    const z = 0.72
    const r = Math.hypot(x, z)
    return [x, moundHeight(r) + 0.34, z]
  }, [])

  const wrapMap = getWrapTexture()

  const ribbonMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: '#d9bc7a',
    metalness: 0.42,
    roughness: 0.28,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    sheen: 1,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color('#f7e4b2'),
  }), [])

  useEffect(() => () => ribbonMaterial.dispose(), [ribbonMaterial])
  useEffect(() => () => { document.body.style.cursor = 'default' }, [])

  useFrame(({ clock }, delta) => {
    if (!visible || !group.current) return
    const t = clock.getElapsedTime()
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6)

    // Gentle hover lift + subtle breathing
    const targetScale = hovered ? 1.07 : 1
    group.current.scale.setScalar(damp(group.current.scale.x, targetScale, 8, delta))
    group.current.position.y = basePosition[1] + Math.sin(t * 2.1) * 0.022 + (hovered ? 0.03 : 0)
    group.current.rotation.y = -0.36 + Math.sin(t * 0.85) * 0.04

    // Lid breathes slightly to reveal the warm golden light leak inside
    if (lid.current) {
      lid.current.position.y = 0.31 + pulse * 0.018 + (hovered ? 0.025 : 0)
      lid.current.rotation.z = Math.sin(t * 2.6) * 0.014
    }

    if (seamMat.current) {
      seamMat.current.emissiveIntensity = 1.6 + pulse * 1.4 + (hovered ? 0.9 : 0)
    }
    if (light.current) {
      light.current.intensity = 1.7 + pulse * 1.1 + (hovered ? 0.8 : 0)
    }
    if (halo.current) {
      halo.current.material.opacity = 0.26 + pulse * 0.16 + (hovered ? 0.14 : 0)
    }
  })

  return (
    <PopIn visible={visible} stiffness={130} damping={12}>
      <group
        ref={group}
        position={basePosition}
        rotation={[0, -0.36, 0]}
        onClick={(event) => {
          event.stopPropagation()
          onClick()
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          document.body.style.cursor = 'default'
        }}
      >
        {/* Main box body — matte slate-gray wrapping paper */}
        <RoundedBox args={[0.88, 0.62, 0.78]} radius={0.03} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial map={wrapMap} color="#79848d" roughness={0.86} metalness={0.08} />
        </RoundedBox>

        {/* Crosswise satin ribbons around box body */}
        <mesh position={[0, 0.0, 0]} material={ribbonMaterial} castShadow>
          <boxGeometry args={[0.135, 0.635, 0.8]} />
        </mesh>
        <mesh position={[0, 0.0, 0]} material={ribbonMaterial} castShadow>
          <boxGeometry args={[0.9, 0.635, 0.135]} />
        </mesh>

        {/* Pulsing warm light leak at the lid seam */}
        <mesh position={[0, 0.305, 0]}>
          <boxGeometry args={[0.84, 0.045, 0.74]} />
          <meshStandardMaterial
            ref={seamMat}
            color="#ffefc4"
            emissive="#ffca6b"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>

        {/* Lid + satin ribbon + sculpted multi-loop bow */}
        <group ref={lid} position={[0, 0.31, 0]}>
          <RoundedBox args={[0.96, 0.13, 0.86]} radius={0.025} smoothness={4} castShadow receiveShadow>
            <meshStandardMaterial map={wrapMap} color="#8e99a2" roughness={0.8} metalness={0.12} />
          </RoundedBox>
          <mesh position={[0, 0.005, 0]} material={ribbonMaterial} castShadow>
            <boxGeometry args={[0.145, 0.14, 0.875]} />
          </mesh>
          <mesh position={[0, 0.005, 0]} material={ribbonMaterial} castShadow>
            <boxGeometry args={[0.975, 0.14, 0.145]} />
          </mesh>

          {/* Sculpted 4-loop satin bow + tails */}
          <group position={[0, 0.085, 0]}>
            <mesh geometry={bowLoopGeo} material={ribbonMaterial} rotation={[0, 0.18, 0.28]} castShadow />
            <mesh geometry={bowLoopGeo} material={ribbonMaterial} rotation={[0, Math.PI + 0.18, 0.28]} castShadow />
            <mesh geometry={bowLoopGeo} material={ribbonMaterial} rotation={[0, Math.PI * 0.5 - 0.18, 0.34]} scale={0.86} castShadow />
            <mesh geometry={bowLoopGeo} material={ribbonMaterial} rotation={[0, -Math.PI * 0.5 - 0.18, 0.34]} scale={0.86} castShadow />
            <mesh material={ribbonMaterial} scale={[0.075, 0.055, 0.075]}>
              <sphereGeometry args={[1, 16, 12]} />
            </mesh>
            <mesh geometry={bowTailGeo} material={ribbonMaterial} position={[0.03, 0, 0.03]} />
            <mesh geometry={bowTailGeo} material={ribbonMaterial} position={[-0.03, 0, -0.03]} rotation={[0, Math.PI, 0]} />
          </group>
        </group>

        {/* Soft volumetric halo & warm point light */}
        <GlowSprite ref={halo} color="#ffd58a" scale={2.15} opacity={0.32} position={[0, 0.45, 0]} />
        <pointLight ref={light} position={[0, 0.62, 0.1]} color="#ffd58a" intensity={2.2} distance={3.8} decay={1.8} />
      </group>
    </PopIn>
  )
}
