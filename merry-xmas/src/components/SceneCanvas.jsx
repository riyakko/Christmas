import { useEffect, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { BackGlow, Ground, SkyDome, SnowMound, TreeSkirt } from './three/Environment'
import { SKY } from './three/utils'
import Flower from './three/Flower'
import Present from './three/Present'
import Tree from './three/Tree'
import { SnowField } from './three/effects'

const CAMERA_PRESETS = {
  landing: { pos: new THREE.Vector3(0.4, 3.1, 9.6), target: new THREE.Vector3(0, 2.35, 0) },
  tree: { pos: new THREE.Vector3(0, 3.15, 9.4), target: new THREE.Vector3(0, 2.35, 0) },
  cutscene: { pos: new THREE.Vector3(3.7, 1.55, 4.9), target: new THREE.Vector3(1.15, 0.72, 0.65) },
  flower: { pos: new THREE.Vector3(0, 2.55, 6.2), target: new THREE.Vector3(0, 2.05, 0) },
}

function getPreset(phase) {
  if (phase === 'flower') return CAMERA_PRESETS.flower
  if (phase === 'cutscene' || phase === 'unwrap' || phase === 'letter') return CAMERA_PRESETS.cutscene
  if (phase === 'tree') return CAMERA_PRESETS.tree
  return CAMERA_PRESETS.landing
}

function CameraRig({ phase, controlsRef }) {
  const transitioning = useRef(false)
  const targetVec = useRef(CAMERA_PRESETS.landing.target.clone())
  const prevPhase = useRef(phase)

  useEffect(() => {
    if (prevPhase.current !== phase) {
      transitioning.current = true
      prevPhase.current = phase
    }
  }, [phase])

  useFrame(({ camera, clock }, delta) => {
    const preset = getPreset(phase)
    const controls = controlsRef.current
    const dt = Math.min(delta, 1 / 20)
    const k = 1 - Math.exp(-dt * 2.4)

    if (phase === 'landing') {
      // Slow cinematic drift on the landing screen
      const t = clock.getElapsedTime()
      const desired = new THREE.Vector3(
        Math.sin(t * 0.16) * 2.1,
        3.05 + Math.sin(t * 0.25) * 0.14,
        9.4 + Math.cos(t * 0.16) * 0.5,
      )
      camera.position.lerp(desired, k)
      targetVec.current.lerp(preset.target, k)
      camera.lookAt(targetVec.current)
      if (controls) controls.target.copy(targetVec.current)
      return
    }

    if (phase === 'tree') {
      if (transitioning.current) {
        camera.position.lerp(preset.pos, k)
        targetVec.current.lerp(preset.target, k)
        if (controls) {
          controls.target.copy(targetVec.current)
          controls.update()
        } else {
          camera.lookAt(targetVec.current)
        }
        if (camera.position.distanceTo(preset.pos) < 0.08) {
          transitioning.current = false
        }
      }
      return
    }

    // Cutscene / Unwrap / Letter / Flower — smooth guided camera
    camera.position.lerp(preset.pos, k)
    targetVec.current.lerp(preset.target, k)
    if (controls) {
      controls.target.copy(targetVec.current)
      controls.update()
    } else {
      camera.lookAt(targetVec.current)
    }
  })

  return null
}

function Lighting({ isFlower, silverFlower }) {
  return (
    <>
      {/* Procedural studio HDR reflections (offline, zero network requests) */}
      <Environment resolution={256} frames={1}>
        {/* Warm key softbox */}
        <Lightformer form="rect" intensity={2.4} color="#fff1d8" scale={[8, 6, 1]} position={[6, 6, 6]} target={[0, 2, 0]} />
        {/* Cool winter rim strip */}
        <Lightformer form="rect" intensity={2.2} color="#a9cce8" scale={[10, 5, 1]} position={[-7, 5, -5]} target={[0, 2, 0]} />
        {/* Subtle overhead winter skylight */}
        <Lightformer form="ring" intensity={1.1} color="#dce8f4" scale={8} position={[0, 10, 0]} target={[0, 0, 0]} />
        {/* Soft warm ground bounce */}
        <Lightformer form="rect" intensity={0.7} color="#c5a67c" scale={[12, 12, 1]} position={[0, -4, 2]} target={[0, 1, 0]} />
      </Environment>

      {/* Soft hemisphere ambient */}
      <hemisphereLight args={['#8fb2d4', '#1d242d', 0.62]} />

      {/* Warm key light */}
      <directionalLight
        position={[5.5, 8.5, 6.2]}
        intensity={isFlower ? 1.9 : 2.15}
        color={isFlower && silverFlower ? '#e6eef7' : '#fff0d6'}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-1.5}
        shadow-bias={-0.0005}
      />

      {/* Cool silver-blue rim light */}
      <directionalLight
        position={[-5.5, 5.2, -5.2]}
        intensity={1.3}
        color="#a4c9eb"
      />

      {/* Gentle front-left fill */}
      <directionalLight
        position={[-4, 2.8, 5]}
        intensity={0.45}
        color="#c9d9e8"
      />
    </>
  )
}

function Scene({ phase, settings, onPhotoClick, onPresentClick, silverFlower, flowerRising }) {
  const controlsRef = useRef(null)
  const isFlower = phase === 'flower'
  const showPresent = phase === 'cutscene' || phase === 'unwrap' || phase === 'letter'

  return (
    <>
      <color attach="background" args={[SKY.bottom]} />
      <fog attach="fog" args={[SKY.horizon, 14, 42]} />

      <SkyDome />
      <Lighting isFlower={isFlower} silverFlower={silverFlower} />
      <CameraRig phase={phase} controlsRef={controlsRef} />
      <SnowField />

      {!isFlower ? (
        <>
          <BackGlow color="#7e9bb8" position={[0, 2.7, -3.5]} scale={10.5} opacity={0.18} />
          <BackGlow color="#f0cf95" position={[0, 1.9, -2.6]} scale={6.2} opacity={0.1} />
          <Tree {...settings} onPhotoClick={onPhotoClick} />
          <TreeSkirt />
          <SnowMound />
          <Ground />
          <Present visible={showPresent} onClick={onPresentClick} />
          <ContactShadows
            position={[0, 0.22, 0]}
            opacity={0.42}
            scale={7.5}
            blur={2.2}
            far={4.2}
            resolution={256}
            color="#070d16"
          />
        </>
      ) : (
        <>
          <BackGlow
            color={silverFlower ? '#9eb4c9' : '#e8be76'}
            position={[0, 2.4, -3.0]}
            scale={8.5}
            opacity={0.22}
          />
          <SnowMound scale={0.78} glints />
          <Ground />
          <Flower silver={silverFlower} rising={flowerRising} />
          <ContactShadows
            position={[0, 0.16, 0]}
            opacity={0.45}
            scale={5}
            blur={2.4}
            far={3.5}
            resolution={256}
            color="#070d16"
          />
        </>
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={phase === 'tree'}
        enableDamping
        dampingFactor={0.06}
        enablePan={false}
        minPolarAngle={Math.PI * 0.22}
        maxPolarAngle={Math.PI * 0.485}
        minDistance={6.2}
        maxDistance={12.8}
        target={[0, 2.35, 0]}
      />
    </>
  )
}

export default function SceneCanvas(props) {
  return (
    <Canvas
      className="scene-canvas"
      shadows
      dpr={[1, 2]}
      camera={{ position: [0.4, 3.1, 9.6], fov: 39, near: 0.1, far: 120 }}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
    >
      <Scene {...props} />
    </Canvas>
  )
}
