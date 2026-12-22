import * as THREE from 'three'

/* ------------------------------------------------------------------ */
/*  Small deterministic helpers                                        */
/* ------------------------------------------------------------------ */

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export const clamp01 = (value) => Math.min(Math.max(value, 0), 1)
export const lerp = (a, b, t) => a + (b - a) * t
export const easeOutCubic = (t) => 1 - (1 - clamp01(t)) ** 3
export const easeInOutCubic = (t) => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
export const easeOutBack = (t, s = 1.70158) => {
  const x = clamp01(t) - 1
  return 1 + (s + 1) * x * x * x + s * x * x
}
export const damp = (current, target, lambda, delta) => lerp(current, target, 1 - Math.exp(-lambda * delta))

export const isSmallScreen = () => typeof window !== 'undefined' && window.innerWidth < 720

/* ------------------------------------------------------------------ */
/*  Tree silhouette (shared so ornaments / lights hug the branches)    */
/* ------------------------------------------------------------------ */

export const TREE = {
  base: 0.62,
  top: 4.42,
  maxRadius: 1.86,
  topperY: 4.62,
}

export const SKY = {
  top: '#060b13',
  horizon: '#1b2938',
  bottom: '#0c131c',
}

export function moundHeight(r) {
  return 0.21 * Math.exp(-((r / 2.25) ** 2.6)) - 0.012
}

/** Radius of the branch cone at height y (before droop). */
export function treeRadius(y) {
  const t = clamp01((y - TREE.base) / (TREE.top - TREE.base))
  return 0.1 + TREE.maxRadius * (1 - t) ** 0.93
}

/** Visible outer surface radius at height y – used to hang ornaments and lights. */
export function surfaceRadius(y) {
  return treeRadius(y + 0.26) * 0.9 + 0.04
}

/* ------------------------------------------------------------------ */
/*  Canvas textures (memoised singletons)                              */
/* ------------------------------------------------------------------ */

const cache = new Map()
function cached(key, factory) {
  if (!cache.has(key)) cache.set(key, factory())
  return cache.get(key)
}

function canvasTexture(width, height, draw, { repeat, srgb = true } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context) draw(context, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(repeat[0], repeat[1])
  }
  texture.anisotropy = 4
  return texture
}

/** Soft radial glow used by halos and sprites. */
export const getGlowTexture = () => cached('glow', () => canvasTexture(128, 128, (ctx, w) => {
  const gradient = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.18, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.14)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, w)
}))

/** Fine needle streaks used as a bump map on the pine fronds. */
export const getNeedleTexture = () => cached('needles', () => canvasTexture(128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 900; i += 1) {
    const x = hash(i) * w
    const y = hash(i + 0.5) * h
    const len = 6 + hash(i + 0.9) * 10
    const lean = (hash(i + 1.3) - 0.5) * 5
    ctx.strokeStyle = hash(i + 2.1) > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + lean, y + len)
    ctx.stroke()
  }
}, { repeat: [3, 2], srgb: false }))

/** Red / cream diagonal stripes for candy canes. */
export const getCandyTexture = () => cached('candy', () => canvasTexture(128, 32, (ctx, w, h) => {
  ctx.fillStyle = '#f6efe6'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#b9545a'
  for (let x = -h; x < w + h; x += 32) {
    ctx.beginPath()
    ctx.moveTo(x, h)
    ctx.lineTo(x + 12, h)
    ctx.lineTo(x + 12 + h, 0)
    ctx.lineTo(x + h, 0)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(0, h * 0.32, w, 2)
}, { repeat: [7, 1] }))

/** Chunky cable-knit chevrons in slate gray & cream for the tree skirt. */
export const getKnitTexture = () => cached('knit', () => canvasTexture(256, 256, (ctx, w, h) => {
  const bands = ['#5c666d', '#5c666d', '#e6dfd2', '#5c666d', '#7b858b', '#5c666d', '#e6dfd2', '#5c666d']
  const rows = 16
  const cols = 16
  const cw = w / cols
  const rh = h / rows
  for (let r = 0; r < rows; r += 1) {
    const base = bands[Math.floor(r / 2) % bands.length]
    for (let c = 0; c < cols; c += 1) {
      const pattern = (Math.floor(r / 2) % 4 === 2) && ((c + r) % 4 === 0)
      ctx.fillStyle = pattern ? '#e6dfd2' : base
      // a "V" stitch
      ctx.beginPath()
      ctx.moveTo(c * cw, r * rh)
      ctx.quadraticCurveTo(c * cw + cw * 0.2, r * rh + rh, c * cw + cw / 2, r * rh + rh)
      ctx.quadraticCurveTo(c * cw + cw * 0.8, r * rh + rh, c * cw + cw, r * rh)
      ctx.lineTo(c * cw + cw / 2, r * rh + rh * 0.45)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
}, { repeat: [6, 1] }))

/** Subtle repeating snowflake pattern on matte slate wrapping paper. */
export const getWrapTexture = () => cached('wrap', () => canvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#5f6a72'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${hash(i) * 0.04})`
    ctx.fillRect(hash(i + 1) * w, hash(i + 2) * h, 1.4, 1.4)
  }
  ctx.strokeStyle = 'rgba(226,232,236,0.22)'
  ctx.lineWidth = 1.4
  const flake = (cx, cy, s) => {
    for (let k = 0; k < 6; k += 1) {
      const a = (k * Math.PI) / 3
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s)
      ctx.stroke()
    }
  }
  flake(64, 64, 13)
  flake(192, 192, 13)
  flake(192, 64, 6)
  flake(64, 192, 6)
}, { repeat: [1.5, 1.5] }))

/** Petal gradients – UV.v runs base (0) → tip (1). */
export const getPetalTexture = (silver) => cached(`petal-${silver}`, () => canvasTexture(64, 256, (ctx, w, h) => {
  const gradient = ctx.createLinearGradient(0, h, 0, 0)
  if (silver) {
    gradient.addColorStop(0, '#4f5a63')
    gradient.addColorStop(0.35, '#8f9aa3')
    gradient.addColorStop(0.8, '#d6dde2')
    gradient.addColorStop(1, '#f1f3f4')
  } else {
    gradient.addColorStop(0, '#a5480f')
    gradient.addColorStop(0.22, '#df8a1c')
    gradient.addColorStop(0.65, '#f6bf2c')
    gradient.addColorStop(1, '#ffd955')
  }
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
  // longitudinal veins
  for (let i = 0; i < 14; i += 1) {
    const x = (i + 0.5) * (w / 14) + (hash(i) - 0.5) * 2
    ctx.strokeStyle = silver ? 'rgba(40,50,60,0.16)' : 'rgba(140,60,0,0.18)'
    ctx.lineWidth = 0.8 + hash(i + 9) * 0.8
    ctx.beginPath()
    ctx.moveTo(w / 2 + (x - w / 2) * 0.25, h)
    ctx.quadraticCurveTo(x, h * 0.5, x, h * 0.04)
    ctx.stroke()
  }
}))

/** Leaf veins – grayscale so the material colour can tint it. */
export const getLeafTexture = () => cached('leaf', () => canvasTexture(256, 128, (ctx, w, h) => {
  const gradient = ctx.createLinearGradient(0, 0, w, 0)
  gradient.addColorStop(0, '#9a9a9a')
  gradient.addColorStop(1, '#dedede')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, h / 2)
  ctx.lineTo(w, h / 2)
  ctx.stroke()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  for (let i = 1; i < 11; i += 1) {
    const x = (i / 11) * w
    for (const dir of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(x - 14, h / 2)
      ctx.quadraticCurveTo(x + 6, h / 2 + dir * h * 0.22, x + 22, h / 2 + dir * h * 0.48)
      ctx.stroke()
    }
  }
}))

/** Fallback image for photo ornaments when a photo is missing. */
export const getPhotoFallbackTexture = () => cached('photo-fallback', () => canvasTexture(256, 256, (ctx, w, h) => {
  const gradient = ctx.createLinearGradient(0, 0, w, h)
  gradient.addColorStop(0, '#d9dedf')
  gradient.addColorStop(1, '#9aa6aa')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#5d696e'
  ctx.font = '72px Georgia'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('✦', w / 2, h / 2 + 4)
}))

/* ------------------------------------------------------------------ */
/*  Shapes                                                             */
/* ------------------------------------------------------------------ */

export const heartShape = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0.08)
  shape.bezierCurveTo(-0.15, 0.23, -0.36, 0.27, -0.36, 0.06)
  shape.bezierCurveTo(-0.36, -0.1, -0.16, -0.25, 0, -0.36)
  shape.bezierCurveTo(0.16, -0.25, 0.36, -0.1, 0.36, 0.06)
  shape.bezierCurveTo(0.36, 0.27, 0.15, 0.23, 0, 0.08)
  return shape
})()

export const starShape = (() => {
  const shape = new THREE.Shape()
  for (let point = 0; point < 10; point += 1) {
    const radius = point % 2 === 0 ? 0.33 : 0.14
    const angle = (point * Math.PI) / 5 + Math.PI / 2
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (point === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return shape
})()

/** Ribbon loop curve used by bows (one loop, pointing +X). */
export class BowLoopCurve extends THREE.Curve {
  constructor(size = 0.2) {
    super()
    this.size = size
  }

  getPoint(t, target = new THREE.Vector3()) {
    const a = t * Math.PI * 2
    const s = this.size
    // teardrop loop starting and ending at the knot
    const x = (1 - Math.cos(a)) * 0.5 * s * 1.3
    const y = Math.sin(a) * s * 0.42 * (1 - Math.cos(a)) * 0.6
    const z = Math.sin(a * 2) * s * 0.06
    return target.set(x, y, z)
  }
}

/** Flat ribbon cross-section tube (scaled tube). */
export function makeRibbonLoopGeometry(size = 0.2, width = 0.06) {
  const geometry = new THREE.TubeGeometry(new BowLoopCurve(size), 40, width, 6, true)
  geometry.scale(1, 1, 0.38)
  return geometry
}
