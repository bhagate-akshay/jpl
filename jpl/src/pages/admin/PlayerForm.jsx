import { useEffect, useState } from 'react'
import AdminFormLayout from '../../components/AdminFormLayout'
import { addPlayer, getPlayers } from '../../services/playerService'
import { normalizePhotoPath, validatePlayerForm } from '../../utils/importValidation'

const initialValues = {
  name: '',
  age: '',
  contact: '',
  playerType: '',
  tshirtSize: '',
  photoPath: '',
}

const tshirtSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL']

export default function PlayerForm() {
  const [values, setValues] = useState(initialValues)
  const [players, setPlayers] = useState([])
  const [fieldErrors, setFieldErrors] = useState({})
  const [errorMessage, setErrorMessage] = useState('')
  const [loadError, setLoadError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [photoPreviewError, setPhotoPreviewError] = useState(false)

  useEffect(() => {
    let isMounted = true
    getPlayers()
      .then((result) => {
        if (isMounted) setPlayers(result)
      })
      .catch((error) => {
        console.error('Could not load players:', error)
        if (isMounted) setLoadError('Could not load existing players. Check your admin access and refresh the page.')
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const updateField = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => ({ ...current, [name]: '' }))
    setErrorMessage('')
    setSuccessMessage('')
    if (name === 'photoPath') setPhotoPreviewError(false)
  }

  const refreshPlayers = async () => {
    setPlayers(await getPlayers())
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    const result = validatePlayerForm(values)
    setFieldErrors(result.errors)
    if (!result.value) return

    setIsSaving(true)
    try {
      await addPlayer(result.value)
      setValues(initialValues)
      setPhotoPreviewError(false)
      setFieldErrors({})
      setSuccessMessage('Player added successfully. Contact details are visible only to admins.')
      try {
        await refreshPlayers()
      } catch (error) {
        console.error('Player was added, but the list could not refresh:', error)
        setSuccessMessage('Player was added, but the list could not refresh. Reload the page to see it.')
      }
    } catch (error) {
      console.error('Could not add player:', error)
      setErrorMessage(error.message || 'Could not add the player. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const photo = normalizePhotoPath(values.photoPath, 'players')

  return (
    <AdminFormLayout
      eyebrow="PLAYER MANAGEMENT"
      title="Add a player"
      description="Create a player profile for the auction. Photos stay in the project assets folder, and contact details are stored privately."
    >
      {loadError && <p className="admin-form-alert admin-form-alert-error" role="alert">{loadError}</p>}
      {errorMessage && <p className="admin-form-alert admin-form-alert-error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="admin-form-alert admin-form-alert-success" role="status">{successMessage}</p>}

      <form className="admin-data-card" onSubmit={handleSubmit} noValidate>
        <div className="admin-card-heading">
          <span className="admin-card-step" aria-hidden="true">01</span>
          <div>
            <h2>Player profile</h2>
            <p>Complete the details used for player registration and auction listings.</p>
          </div>
          <span className="admin-required-note"><span className="admin-required-mark">*</span> Required fields</span>
        </div>
        <div className="admin-form-grid">
          <div className="admin-form-field">
            <label htmlFor="player-name">Player name <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="player-name" name="name" value={values.name} onChange={updateField} autoComplete="name" aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? 'player-name-error' : undefined} required />
            {fieldErrors.name && <p id="player-name-error" className="admin-form-field-error">{fieldErrors.name}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="player-age">Age <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="player-age" name="age" type="number" min="1" max="100" step="1" value={values.age} onChange={updateField} aria-invalid={Boolean(fieldErrors.age)} aria-describedby={fieldErrors.age ? 'player-age-error' : undefined} required />
            {fieldErrors.age && <p id="player-age-error" className="admin-form-field-error">{fieldErrors.age}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="player-contact">Contact number <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="player-contact" name="contact" type="tel" value={values.contact} onChange={updateField} autoComplete="tel" aria-invalid={Boolean(fieldErrors.contact)} aria-describedby={fieldErrors.contact ? 'player-contact-error' : undefined} required />
            {fieldErrors.contact && <p id="player-contact-error" className="admin-form-field-error">{fieldErrors.contact}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="player-type">Player type <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <select id="player-type" name="playerType" value={values.playerType} onChange={updateField} aria-invalid={Boolean(fieldErrors.playerType)} aria-describedby={fieldErrors.playerType ? 'player-type-error' : undefined} required>
              <option value="">Select player type</option>
              <option value="batsman">Batsman</option>
              <option value="bowler">Bowler</option>
              <option value="allrounder">All-rounder</option>
            </select>
            {fieldErrors.playerType && <p id="player-type-error" className="admin-form-field-error">{fieldErrors.playerType}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="player-tshirt-size">T-shirt size <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <select id="player-tshirt-size" name="tshirtSize" value={values.tshirtSize} onChange={updateField} aria-invalid={Boolean(fieldErrors.tshirtSize)} aria-describedby={fieldErrors.tshirtSize ? 'player-tshirt-size-error' : undefined} required>
              <option value="">Select T-shirt size</option>
              {tshirtSizes.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
            {fieldErrors.tshirtSize && <p id="player-tshirt-size-error" className="admin-form-field-error">{fieldErrors.tshirtSize}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="player-photo-path">Photo filename <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="player-photo-path" name="photoPath" value={values.photoPath} onChange={updateField} placeholder="player-name.jpg" aria-invalid={Boolean(fieldErrors.photoPath)} aria-describedby={fieldErrors.photoPath ? 'player-photo-help player-photo-error' : 'player-photo-help'} required />
            <p id="player-photo-help" className="admin-form-help">Place the image in public/assets/players/. JPG, PNG, WebP, or AVIF.</p>
            {fieldErrors.photoPath && <p id="player-photo-error" className="admin-form-field-error">{fieldErrors.photoPath}</p>}
            {photo.value && !photoPreviewError && (
              <div className="admin-photo-preview">
                <img src={photo.value} alt="Player photo preview" onError={() => setPhotoPreviewError(true)} />
                <span>Photo preview</span>
              </div>
            )}
            {photo.value && photoPreviewError && <p className="admin-form-field-error">Photo not found at {photo.value}</p>}
          </div>
          <div className="admin-form-summary admin-form-field-full">
            <span className="admin-summary-value" aria-hidden="true">500</span>
            <div className="admin-summary-copy">
              <strong>Opening bid</strong>
              <span>Fixed base price. Bids increase in 100-point increments.</span>
            </div>
            <span className="admin-summary-total">POINTS</span>
          </div>
        </div>
        <div className="admin-form-submit-row">
          <p className="admin-form-submit-note">Player contact details are visible to admins only.</p>
          <button className="admin-form-submit" type="submit" disabled={isSaving}>
            {isSaving ? 'Saving player...' : 'Add player'}
          </button>
        </div>
      </form>

      <section className="admin-data-card admin-list-card" aria-labelledby="existing-players-heading">
        <div className="admin-list-heading">
          <h2 id="existing-players-heading">Existing players</h2>
          <span className="admin-list-count">{isLoading ? '...' : players.length}</span>
        </div>
        {loadError ? <p className="admin-table-state admin-table-empty" role="alert">{loadError}</p> : isLoading ? (
          <p className="admin-table-state admin-table-empty">Loading players...</p>
        ) : players.length === 0 ? (
          <p className="admin-table-state admin-table-empty">No players have been added yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-data-table">
              <thead>
                <tr><th>Player</th><th>Age</th><th>Contact (admin only)</th><th>Type</th><th>T-shirt</th><th>Opening bid</th></tr>
              </thead>
              <tbody>
                {players.map((player) => (
                  <tr key={player.id}>
                    <td><span className="admin-table-person">{player.photoUrl && <img src={player.photoUrl} alt="" />}{player.name}</span></td>
                    <td>{player.age}</td>
                    <td>{player.contact}</td>
                    <td>{player.playerType}</td>
                    <td>{player.tshirtSize}</td>
                    <td>{player.basePoints} pts</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminFormLayout>
  )
}
