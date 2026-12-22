import { useEffect, useRef, useState } from 'react'
import { Headphones, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { CONFIG } from '../config'

export default function MusicPlayer({ startRequested }) {
  const audioRef = useRef(null)
  const [trackIndex, setTrackIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(0.45)
  const [unavailable, setUnavailable] = useState(false)
  const track = CONFIG.PLAYLIST[trackIndex]

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !track) return undefined

    let cancelled = false

    const tryPlay = () => {
      if (cancelled || !audioRef.current) return
      audioRef.current.play()
        .then(() => {
          if (cancelled) return
          setPlaying(true)
          setUnavailable(false)
        })
        .catch((err) => {
          if (cancelled) return
          setPlaying(false)
          if (err?.name !== 'NotAllowedError') {
            setUnavailable(true)
          }
        })
    }

    tryPlay()

    const unlockOnGesture = () => {
      tryPlay()
    }
    window.addEventListener('pointerdown', unlockOnGesture, { once: true })
    window.addEventListener('keydown', unlockOnGesture, { once: true })

    return () => {
      cancelled = true
      window.removeEventListener('pointerdown', unlockOnGesture)
      window.removeEventListener('keydown', unlockOnGesture)
    }
  }, [startRequested, trackIndex, track])

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume
      audioRef.current.muted = muted
    }
  }, [muted, volume])

  const moveTrack = (direction) => {
    setTrackIndex((current) => (current + direction + CONFIG.PLAYLIST.length) % CONFIG.PLAYLIST.length)
    setUnavailable(false)
  }

  const togglePlayback = async () => {
    if (!audioRef.current || !track) return
    if (playing) {
      audioRef.current.pause()
      setPlaying(false)
      return
    }
    try {
      await audioRef.current.play()
      setPlaying(true)
      setUnavailable(false)
    } catch {
      setPlaying(false)
      setUnavailable(true)
    }
  }

  return (
    <div className={`music-player frosted-panel ${playing ? 'is-playing' : ''}`}>
      <div className="music-icon" aria-hidden="true">
        {playing ? (
          <span className="equalizer">
            <i />
            <i />
            <i />
            <i />
          </span>
        ) : (
          <Headphones size={15} />
        )}
      </div>

      <div className="music-track">
        <span className="music-label">{CONFIG.TEXT.musicLabel}</span>
        <span className="music-title">{track?.title ?? ''}</span>
      </div>

      <div className="music-controls">
        <button type="button" aria-label={CONFIG.TEXT.previousTrack} onClick={() => moveTrack(-1)}>
          <SkipBack size={14} />
        </button>
        <button
          type="button"
          className="music-play"
          aria-label={playing ? CONFIG.TEXT.pause : CONFIG.TEXT.play}
          onClick={togglePlayback}
        >
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        </button>
        <button type="button" aria-label={CONFIG.TEXT.nextTrack} onClick={() => moveTrack(1)}>
          <SkipForward size={14} />
        </button>
        <button
          type="button"
          className="music-mute"
          aria-label={muted ? CONFIG.TEXT.unmute : CONFIG.TEXT.mute}
          onClick={() => setMuted((value) => !value)}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
        <input
          aria-label={CONFIG.TEXT.volume}
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(event) => setVolume(Number(event.target.value))}
        />
      </div>

      {unavailable && <span className="music-error">{CONFIG.TEXT.musicUnavailable}</span>}
      {track && (
        <audio
          ref={audioRef}
          src={track.src}
          autoPlay
          onEnded={() => moveTrack(1)}
          onError={() => {
            setPlaying(false)
            setUnavailable(true)
          }}
        />
      )}
    </div>
  )
}
