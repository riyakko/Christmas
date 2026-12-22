import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flower2,
  Gift,
  Heart,
  Lightbulb,
  Ribbon,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react'
import { CONFIG } from './config'
import Atmosphere from './components/Atmosphere'
import MemoryPreview from './components/MemoryPreview'
import MusicPlayer from './components/MusicPlayer'
import SceneCanvas from './components/SceneCanvas'
import './App.css'

const EXTRA_KEYS = ['baubles', 'candyCanes', 'bells', 'ribbons']
const TOPPER_ICONS = [Star, Heart, Ribbon]

function PhotoFrame({ src, alt }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={`letter-photo ${failed ? 'letter-photo-failed' : ''}`}>
      {!failed && <img src={src} alt={alt} onError={() => setFailed(true)} />}
      {failed && (
        <div className="letter-photo-fallback">
          <span>✦</span>
          <small>{CONFIG.TEXT.imageFallback}</small>
        </div>
      )}
    </div>
  )
}

function getLightSwatchStyle(colorKey) {
  const val = CONFIG.LIGHT_COLORS[colorKey]
  if (Array.isArray(val)) {
    return { background: `conic-gradient(${val.join(', ')})` }
  }
  return { background: val }
}

function App() {
  const [phase, setPhase] = useState('landing')
  const [audioUnlocked, setAudioUnlocked] = useState(false)
  const [panelOpen, setPanelOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 720 : true))
  const [palette, setPalette] = useState(CONFIG.DEFAULTS.palette)
  const [topper, setTopper] = useState(CONFIG.DEFAULTS.topper)
  const [showLights, setShowLights] = useState(CONFIG.DEFAULTS.showLights)
  const [lightColor, setLightColor] = useState(CONFIG.DEFAULTS.lightColor)
  const [lightPattern, setLightPattern] = useState(CONFIG.DEFAULTS.lightPattern)
  const [extras, setExtras] = useState(CONFIG.DEFAULTS.extras)
  const [selectedPhoto, setSelectedPhoto] = useState(null)
  const [unwrapClicks, setUnwrapClicks] = useState(0)
  const [burstKey, setBurstKey] = useState(0)
  const [silverFlower, setSilverFlower] = useState(false)
  const [flowerRising, setFlowerRising] = useState(false)

  useEffect(() => {
    document.title = CONFIG.TEXT.title
  }, [])

  const startExperience = () => {
    setAudioUnlocked(true)
    setPhase('tree')
  }

  const finishTree = () => setPhase('cutscene')

  const openPresent = () => {
    setUnwrapClicks(0)
    setBurstKey(0)
    setPhase('unwrap')
  }

  const unwrapPresent = () => {
    if (unwrapClicks >= 6) return
    const nextClick = unwrapClicks + 1
    setUnwrapClicks(nextClick)
    setBurstKey((key) => key + 1)
    if (nextClick === 6) {
      window.setTimeout(() => setPhase('letter'), 680)
    }
  }

  const closeLetter = () => {
    setPhase('flower')
    window.setTimeout(() => setFlowerRising(true), 120)
  }

  const resetExperience = () => {
    setFlowerRising(false)
    setUnwrapClicks(0)
    setSelectedPhoto(null)
    setPhase('landing')
  }

  const sceneSettings = { palette, showLights, lightColor, lightPattern, extras, topper }
  const activeMessage = CONFIG.UNWRAP_MESSAGES[Math.min(Math.max(unwrapClicks - 1, 0), 5)]
  const lightColorKeys = Object.keys(CONFIG.LIGHT_COLORS)

  return (
    <main className="experience-shell">
      <SceneCanvas
        phase={phase}
        settings={sceneSettings}
        onPhotoClick={setSelectedPhoto}
        onPresentClick={openPresent}
        silverFlower={silverFlower}
        flowerRising={flowerRising}
      />
      <Atmosphere />
      <MusicPlayer startRequested={audioUnlocked} />

      <AnimatePresence mode="wait">
        {phase === 'landing' && (
          <motion.section
            className="landing-screen"
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.03 }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="landing-copy">
              <motion.div
                className="ornament-mark"
                initial={{ scale: 0, rotate: -25 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.25, type: 'spring', stiffness: 150, damping: 14 }}
              >
                <Heart size={19} fill="currentColor" />
              </motion.div>
              <motion.span
                className="eyebrow"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35, duration: 0.6 }}
              >
                {CONFIG.TEXT.letterEyebrow}
              </motion.span>
              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45, duration: 0.7 }}
              >
                {CONFIG.TEXT.title}
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.56, duration: 0.65 }}
              >
                {CONFIG.TEXT.subtitle}
              </motion.p>
              <motion.button
                type="button"
                className="primary-button cta-shimmer"
                onClick={startExperience}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                transition={{ delay: 0.68, duration: 0.5 }}
              >
                <Sparkles size={15} />
                <span>{CONFIG.TEXT.start}</span>
              </motion.button>
              <motion.span
                className="landing-note"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.85, duration: 0.7 }}
              >
                ✦ &nbsp; {CONFIG.TEXT.landingNote} &nbsp; ✦
              </motion.span>
            </div>
            <div className="landing-vignette" />
          </motion.section>
        )}
      </AnimatePresence>

      {phase === 'tree' && (
        <motion.div
          className="tree-ui"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
        >
          <header className="scene-heading">
            <span className="eyebrow">{CONFIG.TEXT.treeHint}</span>
            <h2>{CONFIG.TEXT.treeTitle}</h2>
          </header>

          <button
            type="button"
            className={`panel-toggle frosted-panel ${panelOpen ? 'is-open' : ''}`}
            aria-label={CONFIG.TEXT.togglePanel}
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen((open) => !open)}
          >
            <SlidersHorizontal size={15} />
            <span>{CONFIG.TEXT.ornamentTitle}</span>
            {panelOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>

          <AnimatePresence>
            {panelOpen && (
              <motion.aside
                className="control-panel frosted-panel"
                initial={{ opacity: 0, x: 20, y: 6 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, x: 20, y: 6 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              >
                <div className="panel-section">
                  <div className="section-head">
                    <span>{CONFIG.TEXT.palettes}</span>
                    <span className="section-value">{CONFIG.TEXT.paletteNames[palette]}</span>
                  </div>
                  <div className="palette-grid" role="radiogroup" aria-label={CONFIG.TEXT.treeColors}>
                    {CONFIG.PALETTES.map((item, index) => {
                      const active = palette === index
                      return (
                        <button
                          key={item.name}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`palette-pill ${active ? 'active' : ''} ${index === 0 ? 'signature' : ''}`}
                          onClick={() => setPalette(index)}
                        >
                          <span className="swatch-dots" aria-hidden="true">
                            <i style={{ background: item.tree }} />
                            <i style={{ background: item.bauble }} />
                            <i style={{ background: item.accent }} />
                          </span>
                          <span className="palette-name">{CONFIG.TEXT.paletteNames[index]}</span>
                          {index === 0 && <span className="signature-dot" title="Signature">✦</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="panel-section">
                  <div className="section-head">
                    <span>{CONFIG.TEXT.options}</span>
                  </div>
                  <div className="extra-options">
                    {CONFIG.TEXT.extras.map((label, index) => {
                      const key = EXTRA_KEYS[index]
                      const selected = extras[key]
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`chip ${selected ? 'selected' : ''}`}
                          onClick={() => setExtras((value) => ({ ...value, [key]: !value[key] }))}
                        >
                          {selected && <Check size={11} strokeWidth={2.6} />}
                          <span>{label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="panel-section">
                  <div className="section-head">
                    <span>{CONFIG.TEXT.topper}</span>
                  </div>
                  <div className="segmented-row" role="radiogroup" aria-label={CONFIG.TEXT.chooseTopper}>
                    {CONFIG.TREE_TOPPERS.map((item, index) => {
                      const Icon = TOPPER_ICONS[index] ?? Star
                      const active = topper === item
                      return (
                        <button
                          key={item}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`segment-pill ${active ? 'active' : ''}`}
                          onClick={() => setTopper(item)}
                        >
                          <Icon size={12} />
                          <span>{CONFIG.TEXT.topperNames[index]}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="panel-section lights-control">
                  <label className="switch-row">
                    <span className="switch-label">
                      <Lightbulb size={14} />
                      {CONFIG.TEXT.lights}
                    </span>
                    <span className={`toggle-track ${showLights ? 'on' : ''}`}>
                      <input
                        type="checkbox"
                        checked={showLights}
                        onChange={(event) => setShowLights(event.target.checked)}
                        aria-label={CONFIG.TEXT.fairyLights}
                      />
                      <span className="toggle-thumb" />
                    </span>
                  </label>

                  <div className={`lights-body ${showLights ? '' : 'dimmed'}`}>
                    <div className="light-swatches" role="radiogroup" aria-label={CONFIG.TEXT.lightColor}>
                      {lightColorKeys.map((key, index) => {
                        const active = lightColor === key
                        return (
                          <button
                            key={key}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={`light-swatch ${active ? 'active' : ''}`}
                            onClick={() => setLightColor(key)}
                            title={CONFIG.TEXT.lightColors[index]}
                          >
                            <i style={getLightSwatchStyle(key)} />
                            <span>{CONFIG.TEXT.lightColors[index]}</span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="segmented-row pattern-row" role="radiogroup" aria-label={CONFIG.TEXT.lightPattern}>
                      {CONFIG.LIGHT_PATTERNS.map((item, index) => {
                        const active = lightPattern === item
                        return (
                          <button
                            key={item}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={`segment-pill ${active ? 'active' : ''}`}
                            onClick={() => setLightPattern(item)}
                          >
                            <span>{CONFIG.TEXT.lightPatterns[index].split(' ')[0]}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>

                <button type="button" className="primary-button cta-shimmer finish-button" onClick={finishTree}>
                  <span>{CONFIG.TEXT.finishTree}</span>
                  <Sparkles size={14} />
                </button>
              </motion.aside>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {phase === 'cutscene' && (
        <motion.button
          type="button"
          className="gift-prompt frosted-panel"
          onClick={openPresent}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.98 }}
          transition={{ delay: 0.85, duration: 0.5 }}
        >
          <span className="gift-prompt-icon"><Gift size={16} /></span>
          <span className="gift-prompt-text">
            <span className="eyebrow">{CONFIG.TEXT.giftPrompt}</span>
            <strong>{CONFIG.TEXT.clickToOpen}</strong>
          </span>
        </motion.button>
      )}

      <MemoryPreview
        index={selectedPhoto}
        onClose={() => setSelectedPhoto(null)}
        onSelect={setSelectedPhoto}
      />

      <AnimatePresence>
        {(phase === 'unwrap' || phase === 'letter') && (
          <motion.div
            className="story-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
          >
            {phase === 'unwrap' ? (
              <motion.section
                key="unwrap-modal"
                className="unwrap-card frosted-panel"
                initial={{ opacity: 0, scale: 0.88, y: 26 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: -12 }}
                transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              >
                <span className="eyebrow">{CONFIG.TEXT.giftPrompt}</span>
                <h2>{CONFIG.TEXT.unwrapTitle}</h2>

                <motion.button
                  type="button"
                  className={`unwrap-gift tug-${Math.min(unwrapClicks, 6)}`}
                  onClick={unwrapPresent}
                  aria-label={CONFIG.TEXT.unwrapHint}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.93 }}
                  animate={
                    unwrapClicks > 0
                      ? {
                          rotate: [0, unwrapClicks % 2 ? -7 : 7, unwrapClicks % 2 ? 5 : -5, 0],
                          y: [0, -10 - unwrapClicks * 1.5, 0],
                        }
                      : {}
                  }
                  transition={{ type: 'spring', stiffness: 420, damping: 16 }}
                  key={`gift-${burstKey}`}
                >
                  <span className={`gift-glow glow-level-${Math.min(unwrapClicks, 6)}`} />
                  <span className="gift-box"><i /><b /></span>
                  <span className={`gift-lid ${unwrapClicks >= 3 ? 'cracked' : ''} ${unwrapClicks >= 5 ? 'loose' : ''}`}><i /><b /></span>
                  <span className={`gift-bow ${unwrapClicks >= 5 ? 'flying' : ''}`}><i /><i /></span>

                  {unwrapClicks > 0 && (
                    <span className="burst-ring" key={`burst-${burstKey}`}>
                      {Array.from({ length: 14 }, (_, idx) => {
                        const angle = (idx / 14) * 360
                        const dist = 54 + (idx % 3) * 20 + unwrapClicks * 4
                        return (
                          <motion.i
                            key={idx}
                            className={`burst-particle ${idx % 3 === 0 ? 'silver' : 'gold'}`}
                            initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
                            animate={{
                              x: Math.cos((angle * Math.PI) / 180) * dist,
                              y: Math.sin((angle * Math.PI) / 180) * dist - 14,
                              scale: [0.3, 1.35, 0],
                              opacity: [1, 1, 0],
                            }}
                            transition={{ duration: 0.65, ease: 'easeOut' }}
                          />
                        )
                      })}
                    </span>
                  )}
                </motion.button>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={unwrapClicks}
                    className="unwrap-message"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                  >
                    {unwrapClicks ? activeMessage : CONFIG.TEXT.unwrapHint}
                  </motion.p>
                </AnimatePresence>

                <div className="progress-track">
                  <motion.span
                    initial={false}
                    animate={{ width: `${(unwrapClicks / 6) * 100}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  />
                </div>
                <span className="progress-count">
                  {unwrapClicks}/6 {CONFIG.TEXT.progress}
                </span>
              </motion.section>
            ) : (
              <motion.section
                key="letter-modal"
                className="letter-card"
                initial={{ opacity: 0, y: 44, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 210, damping: 22 }}
              >
                <div className="letter-content">
                  <div className="letter-topline">
                    <span>{CONFIG.TEXT.letterEyebrow}</span>
                    <span className="letter-emblem">✦</span>
                  </div>
                  <div className="letter-rule" />
                  <PhotoFrame src={CONFIG.LETTER_PHOTO_URL} alt={CONFIG.TEXT.imageFallback} />
                  <h2>{CONFIG.TEXT.letterHeading}</h2>
                  <p>{CONFIG.TEXT.letterBody}</p>
                  <div className="letter-signoff">
                    <span>{CONFIG.TEXT.letterSignoff}</span>
                    <Heart size={15} fill="currentColor" />
                  </div>
                  <button type="button" className="primary-button cta-shimmer letter-button" onClick={closeLetter}>
                    <span>{CONFIG.TEXT.closeLetter}</span>
                    <Sparkles size={14} />
                  </button>
                </div>
              </motion.section>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {phase === 'flower' && (
        <motion.section
          className="flower-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8 }}
        >
          <div className="flower-copy">
            <span className="eyebrow">{CONFIG.TEXT.flowerHint}</span>
            <h2>{CONFIG.FLOWER_CAPTION}</h2>

            <div className="flower-toggle frosted-panel" role="radiogroup" aria-label="Flower style">
              <button
                type="button"
                role="radio"
                aria-checked={!silverFlower}
                className={!silverFlower ? 'active' : ''}
                onClick={() => setSilverFlower(false)}
              >
                <Sun size={13} />
                <span>{CONFIG.TEXT.sunflower}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={silverFlower}
                className={silverFlower ? 'active silver-active' : ''}
                onClick={() => setSilverFlower(true)}
              >
                <Flower2 size={13} />
                <span>{CONFIG.TEXT.silverRose}</span>
              </button>
            </div>

            <div className="flower-actions">
              <button type="button" className="primary-button cta-shimmer" onClick={resetExperience}>
                <RotateCcw size={14} />
                <span>{CONFIG.TEXT.replay}</span>
              </button>
              <button type="button" className="secondary-button" onClick={() => setPhase('tree')}>
                {CONFIG.TEXT.backToTree}
              </button>
            </div>
          </div>
          <span className="flower-credit">
            <span>✧</span> {CONFIG.TEXT.flowerCredit} <span>✧</span>
          </span>
        </motion.section>
      )}
    </main>
  )
}

export default App
