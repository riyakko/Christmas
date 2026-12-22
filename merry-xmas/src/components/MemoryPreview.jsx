import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { CONFIG } from '../config'

export default function MemoryPreview({ index, onClose, onSelect }) {
  const total = CONFIG.PHOTO_ORNAMENTS.length
  const photo = index === null ? null : CONFIG.PHOTO_ORNAMENTS[index]
  const [failedSrc, setFailedSrc] = useState(null)
  const imgFailed = photo ? failedSrc === photo.src : false

  useEffect(() => {
    if (index === null) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight' && onSelect) onSelect((index + 1) % total)
      if (event.key === 'ArrowLeft' && onSelect) onSelect((index - 1 + total) % total)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [index, onClose, onSelect, total])

  return (
    <AnimatePresence>
      {photo && (
        <motion.div
          className="memory-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
        >
          <motion.div
            className="memory-card frosted-panel"
            initial={{ y: 24, scale: 0.93, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 12, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="icon-button memory-close"
              aria-label={CONFIG.TEXT.closePreview}
              onClick={onClose}
            >
              <X size={16} />
            </button>

            <div className="memory-photo">
              {!imgFailed && (
                <img
                  key={photo.src}
                  src={photo.src}
                  alt={photo.caption}
                  onError={() => setFailedSrc(photo.src)}
                />
              )}
              {imgFailed && (
                <div className="memory-placeholder">
                  <span className="memory-star">✦</span>
                  <span>{CONFIG.TEXT.missingPhoto}</span>
                </div>
              )}
            </div>

            <div className="memory-meta">
              <span className="eyebrow">{CONFIG.TEXT.photoPreview}</span>
              <span className="memory-counter">
                {index + 1} {CONFIG.TEXT.counterOf} {total}
              </span>
            </div>

            <p>{photo.caption}</p>

            {onSelect && total > 1 && (
              <div className="memory-nav">
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Previous memory"
                  onClick={() => onSelect((index - 1 + total) % total)}
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="memory-dots">
                  {CONFIG.PHOTO_ORNAMENTS.map((item, idx) => (
                    <button
                      key={item.src}
                      type="button"
                      className={`memory-dot ${idx === index ? 'active' : ''}`}
                      aria-label={`Memory ${idx + 1}`}
                      onClick={() => onSelect(idx)}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Next memory"
                  onClick={() => onSelect((index + 1) % total)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
