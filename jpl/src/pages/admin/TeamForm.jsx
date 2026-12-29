import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import AdminFormLayout from '../../components/AdminFormLayout'
import TablePagination, { TABLE_PAGE_SIZE } from '../../components/TablePagination'
import { addTeam, getAvailableIconPlayers, getTeams } from '../../services/teamService'
import { normalizePhotoPath, validateTeamForm } from '../../utils/importValidation'

const initialValues = {
  teamName: '',
  ownerName: '',
  ownerEmail: '',
  ownerPlays: false,
  iconPlayerId: '',
  photoPath: '',
}

export default function TeamForm() {
  const [values, setValues] = useState(initialValues)
  const [teams, setTeams] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [iconPlayers, setIconPlayers] = useState([])
  const [fieldErrors, setFieldErrors] = useState({})
  const [errorMessage, setErrorMessage] = useState('')
  const [loadError, setLoadError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [photoPreviewError, setPhotoPreviewError] = useState(false)

  const filteredTeams = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return teams

    return teams.filter((team) =>
      [team.teamName, team.ownerName, team.iconPlayerName]
        .some((value) => String(value || '').toLowerCase().includes(query)),
    )
  }, [searchTerm, teams])
  const pageCount = Math.max(1, Math.ceil(filteredTeams.length / TABLE_PAGE_SIZE))
  const visiblePage = Math.min(currentPage, pageCount)
  const visibleTeams = filteredTeams.slice(
    (visiblePage - 1) * TABLE_PAGE_SIZE,
    visiblePage * TABLE_PAGE_SIZE,
  )

  const refreshData = async () => {
    const [teamResult, playerResult] = await Promise.all([getTeams(), getAvailableIconPlayers()])
    setTeams(teamResult)
    setIconPlayers(playerResult)
  }

  useEffect(() => {
    let isMounted = true
    Promise.all([getTeams(), getAvailableIconPlayers()])
      .then(([teamResult, playerResult]) => {
        if (!isMounted) return
        setTeams(teamResult)
        setIconPlayers(playerResult)
      })
      .catch((error) => {
        console.error('Could not load team form data:', error)
        if (isMounted) {
          setLoadError('Could not load teams and available icon players. Check your admin access and refresh the page.')
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const updateField = (event) => {
    const { name, value, checked, type } = event.target
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
    setFieldErrors((current) => ({ ...current, [name]: '' }))
    setErrorMessage('')
    setSuccessMessage('')
    if (name === 'photoPath') setPhotoPreviewError(false)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    const result = validateTeamForm(values, iconPlayers)
    setFieldErrors(result.errors)
    if (!result.value) return

    setIsSaving(true)
    try {
      await addTeam(result.value)
      setValues(initialValues)
      setPhotoPreviewError(false)
      setFieldErrors({})
      setSuccessMessage('Team added. The icon player is assigned free of charge.')
      try {
        await refreshData()
      } catch (error) {
        console.error('Team was added, but the list could not refresh:', error)
        setSuccessMessage('Team was added, but the lists could not refresh. Reload the page to see the changes.')
      }
    } catch (error) {
      console.error('Could not add team:', error)
      setErrorMessage(error.message || 'Could not add the team. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const photo = normalizePhotoPath(values.photoPath, 'teams')

  return (
    <AdminFormLayout
      eyebrow="TEAM MANAGEMENT"
      title="Add a team"
      description="Create a team profile, assign its owner, and choose one available icon player."
    >
      {loadError && <p className="admin-form-alert admin-form-alert-error" role="alert">{loadError}</p>}
      {errorMessage && <p className="admin-form-alert admin-form-alert-error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="admin-form-alert admin-form-alert-success" role="status">{successMessage}</p>}

      <form className="admin-data-card" onSubmit={handleSubmit} noValidate>
        <div className="admin-card-heading">
          <span className="admin-card-step" aria-hidden="true">01</span>
          <div>
            <h2>Team profile</h2>
            <p>Set the team identity, owner, and free icon player.</p>
          </div>
          <span className="admin-required-note"><span className="admin-required-mark">*</span> Required fields</span>
        </div>
        <div className="admin-form-grid">
          <div className="admin-form-field">
            <label htmlFor="team-name">Team name <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="team-name" name="teamName" value={values.teamName} onChange={updateField} aria-invalid={Boolean(fieldErrors.teamName)} aria-describedby={fieldErrors.teamName ? 'team-name-error' : undefined} required />
            {fieldErrors.teamName && <p id="team-name-error" className="admin-form-field-error">{fieldErrors.teamName}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="team-owner-name">Owner name <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="team-owner-name" name="ownerName" value={values.ownerName} onChange={updateField} aria-invalid={Boolean(fieldErrors.ownerName)} aria-describedby={fieldErrors.ownerName ? 'team-owner-name-error' : undefined} required />
            {fieldErrors.ownerName && <p id="team-owner-name-error" className="admin-form-field-error">{fieldErrors.ownerName}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="team-owner-email">Owner email <span className="admin-form-help">(optional, private)</span></label>
            <input id="team-owner-email" name="ownerEmail" type="email" value={values.ownerEmail} onChange={updateField} autoComplete="email" aria-invalid={Boolean(fieldErrors.ownerEmail)} aria-describedby={fieldErrors.ownerEmail ? 'team-owner-email-error' : undefined} />
            {fieldErrors.ownerEmail && <p id="team-owner-email-error" className="admin-form-field-error">{fieldErrors.ownerEmail}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="team-icon-player">Icon player <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <select id="team-icon-player" name="iconPlayerId" value={values.iconPlayerId} onChange={updateField} aria-invalid={Boolean(fieldErrors.iconPlayerId)} aria-describedby={fieldErrors.iconPlayerId ? 'team-icon-player-error' : 'team-icon-player-help'} required>
              <option value="">Select an available player</option>
              {iconPlayers.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
            </select>
            {fieldErrors.iconPlayerId && <p id="team-icon-player-error" className="admin-form-field-error">{fieldErrors.iconPlayerId}</p>}
            {!fieldErrors.iconPlayerId && <p id="team-icon-player-help" className="admin-form-help">Only unassigned players appear here. The icon player is free.</p>}
            {!loadError && !isLoading && iconPlayers.length === 0 && <p className="admin-form-field-error">Add at least one player before creating a team.</p>}
          </div>
          <div className="admin-form-field admin-form-field-full">
            <label htmlFor="team-photo-path">Team photo filename <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="team-photo-path" name="photoPath" value={values.photoPath} onChange={updateField} placeholder="team-name.jpg" aria-invalid={Boolean(fieldErrors.photoPath)} aria-describedby={fieldErrors.photoPath ? 'team-photo-help team-photo-error' : 'team-photo-help'} required />
            <p id="team-photo-help" className="admin-form-help">Place the image in public/assets/teams/. JPG, PNG, WebP, or AVIF.</p>
            {fieldErrors.photoPath && <p id="team-photo-error" className="admin-form-field-error">{fieldErrors.photoPath}</p>}
            {photo.value && !photoPreviewError && (
              <div className="admin-photo-preview">
                <img src={photo.value} alt="Team photo preview" onError={() => setPhotoPreviewError(true)} />
                <span>Photo preview</span>
              </div>
            )}
            {photo.value && photoPreviewError && <p className="admin-form-field-error">Photo not found at {photo.value}</p>}
          </div>
        </div>
        <div className="admin-team-rules">
          <label className="admin-form-checkbox">
            <input name="ownerPlays" type="checkbox" checked={values.ownerPlays} onChange={updateField} />
            <span>
              Owner participates in the auction
              <span className="admin-form-help">Adds the owner to the roster and deducts 5,000 points.</span>
            </span>
          </label>
          <div className="admin-rule-summary" aria-label="Team budget and roster summary">
            <div className="admin-rule-summary-item"><span>Starting budget</span><strong>50,000 points</strong></div>
            <div className="admin-rule-summary-item"><span>Owner fee</span><strong>{values.ownerPlays ? '5,000 points' : 'No fee'}</strong></div>
            <div className="admin-rule-summary-item"><span>Initial roster</span><strong>2 of 10 slots</strong></div>
          </div>
          <p className="admin-team-rules-note">
            The owner and icon player each count toward the 8–10 player roster. Icon players are assigned free of charge.
          </p>
        </div>
        <div className="admin-form-submit-row">
          <p className="admin-form-submit-note">Team owner email addresses are stored privately.</p>
          <button className="admin-form-submit" type="submit" disabled={isSaving || isLoading || iconPlayers.length === 0}>
            {isSaving ? 'Saving team...' : 'Add team'}
          </button>
        </div>
      </form>

      <section className="admin-data-card admin-list-card" aria-labelledby="existing-teams-heading">
        <div className="admin-list-heading">
          <h2 id="existing-teams-heading">Existing teams</h2>
          <div className="admin-list-tools">
            {!isLoading && teams.length > 0 && (
              <label className="admin-list-search">
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value)
                    setCurrentPage(1)
                  }}
                  placeholder="Search teams"
                  aria-label="Search teams"
                />
              </label>
            )}
            <span className="admin-list-count">{isLoading ? '...' : teams.length}</span>
          </div>
        </div>
        {loadError ? <p className="admin-table-state admin-table-empty" role="alert">{loadError}</p> : isLoading ? (
          <p className="admin-table-state admin-table-empty">Loading teams...</p>
        ) : teams.length === 0 ? (
          <p className="admin-table-state admin-table-empty">No teams have been added yet.</p>
        ) : filteredTeams.length === 0 ? (
          <p className="admin-table-state admin-table-empty">No teams match “{searchTerm}”.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-data-table">
              <thead>
                <tr><th>Team</th><th>Owner</th><th>Icon player</th><th>Owner playing</th><th>Roster</th><th>Points remaining</th></tr>
              </thead>
              <tbody>
                {visibleTeams.map((team) => (
                  <tr key={team.id}>
                    <td><span className="admin-table-person">{team.photoUrl && <img src={team.photoUrl} alt="" />}{team.teamName}</span></td>
                    <td>{team.ownerName}</td>
                    <td>{team.iconPlayerName}</td>
                    <td>{team.ownerPlays ? 'Yes (5,000 pts)' : 'No'}</td>
                    <td>{team.rosterCount} / 10</td>
                    <td>{team.remainingPoints?.toLocaleString() ?? '—'} pts</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!isLoading && !loadError && filteredTeams.length > 0 && (
          <TablePagination
            currentPage={visiblePage}
            itemLabel="teams"
            onPageChange={setCurrentPage}
            totalItems={filteredTeams.length}
          />
        )}
      </section>
    </AdminFormLayout>
  )
}
