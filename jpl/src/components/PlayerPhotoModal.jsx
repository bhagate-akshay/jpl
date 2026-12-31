import { useEffect, useState } from 'react'
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react'
import { resolvePhotoUrl } from '../utils/importValidation'
import './PlayerPhotoModal.css'

export default function PlayerPhotoModal({ player, onClose }) {
  const [photoZoom, setPhotoZoom] = useState(1)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose(null)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  return (
    <div
      className="player-photo-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose(null)
      }}
    >
      <section
        className="player-photo-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-photo-modal-title"
      >
        <button
          className="player-photo-modal-close"
          type="button"
          aria-label="Close player photo"
          onClick={() => onClose(null)}
          autoFocus
        >
          <X size={20} aria-hidden="true" />
        </button>
        <h2 id="player-photo-modal-title">{player.name}</h2>
        <div className="player-photo-modal-image">
          {player.photoUrl ? (
            <img
              src={resolvePhotoUrl(player.photoUrl)}
              alt={`${player.name} profile`}
              style={{ transform: `scale(${photoZoom})` }}
            />
          ) : (
            <span>{player.name?.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="player-photo-modal-zoom" role="group" aria-label="Photo zoom controls">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setPhotoZoom((zoom) => Math.max(1, zoom - 0.5))}
            disabled={photoZoom === 1}
          >
            <ZoomOut size={18} aria-hidden="true" />
          </button>
          <span>{Math.round(photoZoom * 100)}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setPhotoZoom((zoom) => Math.min(3, zoom + 0.5))}
            disabled={photoZoom === 3}
          >
            <ZoomIn size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Reset photo zoom"
            onClick={() => setPhotoZoom(1)}
            disabled={photoZoom === 1}
          >
            <RotateCcw size={17} aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  )
}
