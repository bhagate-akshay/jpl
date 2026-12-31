import { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { jsPDF } from 'jspdf'
import AdminFormLayout from '../../components/AdminFormLayout'
import TablePagination, { TABLE_PAGE_SIZE } from '../../components/TablePagination'
import { addPlayer, deletePlayer, getPlayers, updatePlayer } from '../../services/playerService'
import { normalizePhotoPath, resolvePhotoUrl, validatePlayerForm } from '../../utils/importValidation'
import { isPlayerDeletable } from '../../utils/playerRules'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import {
  AUCTION_BID_INCREMENT_AFTER_10000_POINTS,
  AUCTION_BID_INCREMENT_POINTS,
  AUCTION_BID_INCREMENT_THRESHOLD_POINTS,
  AUCTION_OPENING_BID_POINTS,
} from '../../utils/auctionRules'

const initialValues = {
  name: '',
  age: '',
  contact: '',
  playerType: '',
  tshirtSize: '',
  photoPath: 'abc.jpg',
}

const tshirtSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL']

export default function PlayerForm() {
  const [values, setValues] = useState(initialValues)
  const [players, setPlayers] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [editingPlayerId, setEditingPlayerId] = useState(null)
  const [deletingPlayerId, setDeletingPlayerId] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [errorMessage, setErrorMessage] = useState('')
  const [loadError, setLoadError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [photoPreviewError, setPhotoPreviewError] = useState(false)
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState('')

  const filteredPlayers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return players

    return players.filter((player) =>
      [player.name, player.age, player.contact, player.playerType, player.tshirtSize, player.status]
        .some((value) => String(value || '').toLowerCase().includes(query)),
    )
  }, [players, searchTerm])
  const pageCount = Math.max(1, Math.ceil(filteredPlayers.length / TABLE_PAGE_SIZE))
  const visiblePage = Math.min(currentPage, pageCount)
  const visiblePlayers = filteredPlayers.slice(
    (visiblePage - 1) * TABLE_PAGE_SIZE,
    visiblePage * TABLE_PAGE_SIZE,
  )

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

  const browsePlayerPhoto = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    setSelectedPhotoUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl)
      return URL.createObjectURL(file)
    })
    setValues((current) => ({ ...current, photoPath: file.name }))
    setFieldErrors((current) => ({ ...current, photoPath: '' }))
    setPhotoPreviewError(false)
  }

  const refreshPlayers = async () => {
    setPlayers(await getPlayers())
  }

  const exportPlayersPdf = () => {
    if (players.length === 0) return

    setIsExporting(true)
    try {
      const document = new jsPDF()
      const pageWidth = document.internal.pageSize.getWidth()
      const pageHeight = document.internal.pageSize.getHeight()
      const margin = 16
      const tableWidth = pageWidth - margin * 2
      const columns = [
        { label: 'S.No.', width: 15 },
        { label: 'Name', width: 46 },
        { label: 'Number', width: 31 },
        { label: 'Age', width: 15 },
        { label: 'Type', width: 25 },
        { label: 'T-Size', width: 18 },
        { label: 'Status', width: tableWidth - 15 - 46 - 31 - 15 - 25 - 18 },
      ]
      const tableLeft = margin
      const headerHeight = 10
      const rowPadding = 3
      let y = 22

      const ensureSpace = (height = 10) => {
        if (y + height <= pageHeight - 16) return
        document.addPage()
        y = 22
      }

      const drawTableRow = (values, options = {}) => {
        const fontSize = options.fontSize || 9
        const lineHeight = fontSize * 0.45
        const cellLines = values.map((value, index) =>
          document.splitTextToSize(String(value || '-'), columns[index].width - rowPadding * 2),
        )
        const rowHeight = Math.max(
          headerHeight,
          ...cellLines.map((lines) => lines.length * lineHeight + rowPadding * 2),
        )

        ensureSpace(rowHeight)
        document.setFillColor(options.header ? 242 : 255, options.header ? 236 : 255, options.header ? 226 : 255)
        document.rect(tableLeft, y, tableWidth, rowHeight, 'FD')

        let x = tableLeft
        columns.forEach((column, index) => {
          document.setDrawColor(225, 214, 201)
          document.line(x, y, x, y + rowHeight)
          document.setTextColor(options.header ? 73 : 73, options.header ? 54 : 54, options.header ? 38 : 38)
          document.setFont('helvetica', options.header ? 'bold' : 'normal')
          document.setFontSize(fontSize)
          document.text(
            cellLines[index],
            x + rowPadding,
            y + rowPadding + fontSize * 0.35,
            { baseline: 'top' },
          )
          x += column.width
        })
        document.line(x, y, x, y + rowHeight)
        y += rowHeight
      }

      document.setTextColor(73, 54, 38)
      document.setFont('helvetica', 'bold')
      document.setFontSize(19)
      document.text('All players', margin, y)
      y += 10
      document.setFont('helvetica', 'normal')
      document.setFontSize(10)
      document.text(`Total players: ${players.length}`, margin, y)
      y += 9

      drawTableRow(columns.map((column) => column.label), { header: true })
      players.forEach((player, index) => {
        const status = player.isIconPlayer
          ? 'Icon player'
          : player.isTeamOwner
            ? 'Owner'
            : 'Available'
        drawTableRow([
          index + 1,
          player.name || 'Unnamed player',
          player.contact || '-',
          player.age ?? '-',
          getPlayerTypePresentation(player.playerType).label,
          player.tshirtSize || '-',
          status,
        ])
      })

      document.setTextColor(129, 113, 93)
      document.setFontSize(8)
      document.text(
        'Generated by Cricket Auction Admin',
        pageWidth / 2,
        pageHeight - 8,
        { align: 'center' },
      )
      document.save('all-players.pdf')
    } catch (error) {
      console.error('Could not export players PDF:', error)
      setErrorMessage('The player list PDF could not be exported. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const cancelEdit = () => {
    setEditingPlayerId(null)
    setValues(initialValues)
    setFieldErrors({})
    setErrorMessage('')
    setPhotoPreviewError(false)
    setSelectedPhotoUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl)
      return ''
    })
  }

  const startEdit = (player) => {
    setEditingPlayerId(player.id)
    setValues({
      name: player.name || '',
      age: player.age == null ? '' : String(player.age),
      contact: player.contact || '',
      playerType: player.playerType || '',
      tshirtSize: player.tshirtSize || '',
      photoPath: player.photoUrl || '',
    })
    setFieldErrors({})
    setErrorMessage('')
    setSuccessMessage('')
    setPhotoPreviewError(false)
    setSelectedPhotoUrl('')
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
      if (editingPlayerId) {
        await updatePlayer(editingPlayerId, result.value)
      } else {
        await addPlayer(result.value)
      }
      setEditingPlayerId(null)
      setValues(initialValues)
      setPhotoPreviewError(false)
      setSelectedPhotoUrl((currentUrl) => {
        if (currentUrl) URL.revokeObjectURL(currentUrl)
        return ''
      })
      setFieldErrors({})
      setSuccessMessage(editingPlayerId
        ? 'Player details updated successfully.'
        : 'Player added successfully. Contact details are visible only to admins.')
      try {
        await refreshPlayers()
      } catch (error) {
        console.error('Player was saved, but the list could not refresh:', error)
        setSuccessMessage('Player was saved, but the list could not refresh. Reload the page to see it.')
      }
    } catch (error) {
      console.error('Could not save player:', error)
      setErrorMessage(error.message || 'Could not save the player. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (player) => {
    if (!window.confirm(`Delete ${player.name}? This also removes the player's private contact details.`)) {
      return
    }

    setErrorMessage('')
    setSuccessMessage('')
    setDeletingPlayerId(player.id)
    try {
      await deletePlayer(player.id)
      if (editingPlayerId === player.id) cancelEdit()
      setSuccessMessage(`${player.name} was deleted.`)
      try {
        await refreshPlayers()
      } catch (error) {
        console.error('Player was deleted, but the list could not refresh:', error)
        setSuccessMessage('Player was deleted, but the list could not refresh. Reload the page to see the changes.')
      }
    } catch (error) {
      console.error('Could not delete player:', error)
      setErrorMessage(error.message || 'Could not delete the player. Please try again.')
    } finally {
      setDeletingPlayerId(null)
    }
  }

  const photo = normalizePhotoPath(values.photoPath, 'players')
  const isEditing = Boolean(editingPlayerId)

  return (
    <AdminFormLayout
      eyebrow={isEditing ? 'PLAYER MANAGEMENT / EDIT' : 'PLAYER MANAGEMENT'}
      title={isEditing ? 'Edit player' : 'Add a player'}
      description={isEditing
        ? 'Update this player’s profile. Contact details remain visible to admins only.'
        : 'Create a player profile for the auction. Photos stay in the project assets folder, and contact details are stored privately.'}
    >
      {loadError && <p className="admin-form-alert admin-form-alert-error" role="alert">{loadError}</p>}
      {errorMessage && <p className="admin-form-alert admin-form-alert-error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="admin-form-alert admin-form-alert-success" role="status">{successMessage}</p>}

      <form className="admin-data-card" onSubmit={handleSubmit} noValidate>
        <div className="admin-card-heading">
          <span className="admin-card-step" aria-hidden="true">{isEditing ? 'EDIT' : '01'}</span>
          <div>
            <h2>{isEditing ? 'Edit player details' : 'Player profile'}</h2>
            <p>{isEditing ? 'Make the required changes and save the updated profile.' : 'Complete the details used for player registration and auction listings.'}</p>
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
            <input id="player-photo-path" name="photoPath" value={values.photoPath} onChange={updateField} placeholder="abc.jpg" aria-invalid={Boolean(fieldErrors.photoPath)} aria-describedby={fieldErrors.photoPath ? 'player-photo-help player-photo-error' : 'player-photo-help'} required />
            <input
              id="player-photo-file"
              type="file"
              accept="image/*"
              onChange={browsePlayerPhoto}
            />
            <label htmlFor="player-photo-file" className="admin-photo-browse-button">Browse image</label>
            <p id="player-photo-help" className="admin-form-help">Select an image to fill the filename. The selected image must also be available in public/assets/players/ before it can be used in saved player records.</p>
            {fieldErrors.photoPath && <p id="player-photo-error" className="admin-form-field-error">{fieldErrors.photoPath}</p>}
            {(selectedPhotoUrl || photo.value) && !photoPreviewError && (
              <div className="admin-photo-preview">
                <img src={selectedPhotoUrl || resolvePhotoUrl(photo.value)} alt="Player photo preview" onError={() => setPhotoPreviewError(true)} />
                <span>Photo preview</span>
              </div>
            )}
            {photo.value && photoPreviewError && <p className="admin-form-field-error">Photo not found at {photo.value}</p>}
          </div>
          <div className="admin-form-summary admin-form-field-full">
            <span className="admin-summary-value" aria-hidden="true">{AUCTION_OPENING_BID_POINTS.toLocaleString()}</span>
            <div className="admin-summary-copy">
              <strong>Opening bid</strong>
              <span>
                Fixed base price. Bids increase by {AUCTION_BID_INCREMENT_POINTS.toLocaleString()} points through{' '}
                {AUCTION_BID_INCREMENT_THRESHOLD_POINTS.toLocaleString()}, then by{' '}
                {AUCTION_BID_INCREMENT_AFTER_10000_POINTS.toLocaleString()} points.
              </span>
            </div>
            <span className="admin-summary-total">POINTS</span>
          </div>
        </div>
        <div className="admin-form-submit-row">
          <p className="admin-form-submit-note">Player contact details are visible to admins only.</p>
          <div className="admin-form-submit-actions">
            {isEditing && (
              <button className="admin-form-cancel" type="button" onClick={cancelEdit} disabled={isSaving}>
                Cancel
              </button>
            )}
            <button className="admin-form-submit" type="submit" disabled={isSaving || deletingPlayerId !== null}>
              {isSaving ? 'Saving player...' : isEditing ? 'Update player' : 'Add player'}
            </button>
          </div>
        </div>
      </form>

      <section className="admin-data-card admin-list-card" aria-labelledby="existing-players-heading">
        <div className="admin-list-heading">
          <h2 id="existing-players-heading">Existing players</h2>
          <div className="admin-list-tools">
            {!isLoading && players.length > 0 && (
              <button
                className="admin-player-export-button"
                type="button"
                onClick={exportPlayersPdf}
                disabled={isExporting}
              >
                <Download size={14} aria-hidden="true" />
                {isExporting ? 'Exporting...' : 'Download PDF'}
              </button>
            )}
            {!isLoading && players.length > 0 && (
              <label className="admin-list-search">
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value)
                    setCurrentPage(1)
                  }}
                  placeholder="Search players"
                  aria-label="Search players"
                />
              </label>
            )}
            <span className="admin-list-count">{isLoading ? '...' : players.length}</span>
          </div>
        </div>
        {loadError ? <p className="admin-table-state admin-table-empty" role="alert">{loadError}</p> : isLoading ? (
          <p className="admin-table-state admin-table-empty">Loading players...</p>
        ) : players.length === 0 ? (
          <p className="admin-table-state admin-table-empty">No players have been added yet.</p>
        ) : filteredPlayers.length === 0 ? (
          <p className="admin-table-state admin-table-empty">No players match “{searchTerm}”.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-data-table">
              <thead>
                <tr><th>Player</th><th>Age</th><th>Contact (admin only)</th><th>Type</th><th>T-shirt</th><th>Opening bid</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {visiblePlayers.map((player) => (
                  <tr key={player.id}>
                    <td><span className="admin-table-person">{player.photoUrl && <img src={resolvePhotoUrl(player.photoUrl)} alt="" />}{player.name}</span></td>
                    <td>{player.age}</td>
                    <td>{player.contact}</td>
                    <td>{player.playerType}</td>
                    <td>{player.tshirtSize}</td>
                    <td>{player.basePoints} pts</td>
                    <td>
                      <span className={`admin-player-status ${isPlayerDeletable(player) ? 'admin-player-status-available' : 'admin-player-status-assigned'}`}>
                        {player.status === 'available' ? 'Available' : player.status === 'icon' ? 'Icon player' : player.status === 'owner' ? 'Team owner' : player.status || 'Assigned'}
                      </span>
                    </td>
                    <td>
                      <div className="admin-table-actions">
                        <button
                          className="admin-row-action"
                          type="button"
                          onClick={() => startEdit(player)}
                          disabled={isSaving || deletingPlayerId !== null}
                        >
                          Edit
                        </button>
                        <button
                          className="admin-row-action admin-row-action-danger"
                          type="button"
                          onClick={() => handleDelete(player)}
                          disabled={!isPlayerDeletable(player) || isSaving || deletingPlayerId !== null}
                          title={isPlayerDeletable(player) ? 'Delete player' : 'Players assigned to a team or auction cannot be deleted'}
                          aria-label={`Delete ${player.name}`}
                        >
                          {deletingPlayerId === player.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!isLoading && !loadError && filteredPlayers.length > 0 && (
          <TablePagination
            currentPage={visiblePage}
            itemLabel="players"
            onPageChange={setCurrentPage}
            totalItems={filteredPlayers.length}
          />
        )}
      </section>
    </AdminFormLayout>
  )
}
