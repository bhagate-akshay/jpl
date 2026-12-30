import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import AdminFormLayout from '../../components/AdminFormLayout'
import TablePagination, { TABLE_PAGE_SIZE } from '../../components/TablePagination'
import { getPublicPlayers } from '../../services/playerService'
import { addTeam, deleteTeam, getAvailableTeamPlayers, getTeams, updateTeam } from '../../services/teamService'
import { normalizePhotoPath, resolvePhotoUrl, validateTeamForm } from '../../utils/importValidation'
import {
  AUCTION_MAX_ROSTER_SIZE,
  AUCTION_MIN_ROSTER_SIZE,
  AUCTION_OWNER_FEE_POINTS,
  AUCTION_TEAM_BUDGET_POINTS,
} from '../../utils/auctionRules'
import { isTeamDeletable } from '../../utils/teamRules'

const initialValues = {
  teamName: '',
  ownerPlayerId: '',
  ownerEmail: '',
  ownerPlays: false,
  iconPlayerId: '',
  photoPath: '',
}

export default function TeamForm() {
  const [values, setValues] = useState(initialValues)
  const [teams, setTeams] = useState([])
  const [players, setPlayers] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [availablePlayers, setAvailablePlayers] = useState([])
  const [editingTeamId, setEditingTeamId] = useState(null)
  const [deletingTeamId, setDeletingTeamId] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [errorMessage, setErrorMessage] = useState('')
  const [loadError, setLoadError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [photoPreviewError, setPhotoPreviewError] = useState(false)
  const isEditing = Boolean(editingTeamId)
  const editedTeam = teams.find((team) => team.id === editingTeamId)

  const formPlayers = useMemo(() => {
    if (!editingTeamId) return availablePlayers
    if (!editedTeam) return availablePlayers

    const assignedPlayers = [
      { id: editedTeam.ownerPlayerId, name: editedTeam.ownerName },
      { id: editedTeam.iconPlayerId, name: editedTeam.iconPlayerName },
    ].filter((player) =>
      player.id &&
      !availablePlayers.some((availablePlayer) => availablePlayer.id === player.id),
    )

    return [...availablePlayers, ...assignedPlayers]
      .sort((left, right) => (left.name || '').localeCompare(right.name || ''))
  }, [availablePlayers, editedTeam, editingTeamId])
  const ownerPlayerOptions = formPlayers.filter((player) =>
    player.id !== values.iconPlayerId &&
    player.id !== editedTeam?.iconPlayerId,
  )
  const iconPlayerOptions = formPlayers.filter((player) =>
    player.id !== values.ownerPlayerId &&
    player.id !== editedTeam?.ownerPlayerId,
  )
  const minimumPlayerChoices = values.ownerPlays ? 2 : 1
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
    const [teamResult, playerResult, publicPlayerResult] = await Promise.all([
      getTeams({ includePrivate: true }),
      getAvailableTeamPlayers(),
      getPublicPlayers(),
    ])
    setTeams(teamResult)
    setAvailablePlayers(playerResult)
    setPlayers(publicPlayerResult)
  }

  useEffect(() => {
    let isMounted = true
    Promise.all([
      getTeams({ includePrivate: true }),
      getAvailableTeamPlayers(),
      getPublicPlayers(),
    ])
      .then(([teamResult, playerResult, publicPlayerResult]) => {
        if (!isMounted) return
        setTeams(teamResult)
        setAvailablePlayers(playerResult)
        setPlayers(publicPlayerResult)
      })
      .catch((error) => {
        console.error('Could not load team form data:', error)
        if (isMounted) {
          setLoadError('Could not load teams and available players. Check your admin access and refresh the page.')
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
    setValues((current) => {
      const nextValues = { ...current, [name]: type === 'checkbox' ? checked : value }
      if (name === 'ownerPlays' && !checked) nextValues.ownerPlayerId = ''
      return nextValues
    })
    setFieldErrors((current) => ({
      ...current,
      [name]: '',
      ...(name === 'ownerPlays' && !checked ? { ownerPlayerId: '' } : {}),
    }))
    setErrorMessage('')
    setSuccessMessage('')
    if (name === 'photoPath') setPhotoPreviewError(false)
  }

  const cancelEdit = () => {
    setEditingTeamId(null)
    setValues(initialValues)
    setFieldErrors({})
    setErrorMessage('')
    setPhotoPreviewError(false)
  }

  const startEdit = (team) => {
    setEditingTeamId(team.id)
    setValues({
      teamName: team.teamName || '',
      ownerPlayerId: team.ownerPlays ? team.ownerPlayerId || '' : '',
      ownerEmail: team.ownerEmail || '',
      ownerPlays: team.ownerPlays === true,
      iconPlayerId: team.iconPlayerId || '',
      photoPath: team.photoUrl || '',
    })
    setFieldErrors({})
    setErrorMessage('')
    setSuccessMessage('')
    setPhotoPreviewError(false)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    const result = validateTeamForm(values, formPlayers)
    setFieldErrors(result.errors)
    if (!result.value) return

    setIsSaving(true)
    try {
      if (isEditing) {
        await updateTeam(editingTeamId, result.value)
      } else {
        await addTeam(result.value)
      }
      const wasEditing = isEditing
      setEditingTeamId(null)
      setValues(initialValues)
      setPhotoPreviewError(false)
      setFieldErrors({})
      setSuccessMessage(wasEditing
        ? 'Team details updated successfully.'
        : 'Team added. The icon player is assigned free of charge.')
      try {
        await refreshData()
      } catch (error) {
        console.error('Team was saved, but the list could not refresh:', error)
        setSuccessMessage('Team was saved, but the lists could not refresh. Reload the page to see the changes.')
      }
    } catch (error) {
      console.error('Could not save team:', error)
      setErrorMessage(error.message || 'Could not save the team. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (team) => {
    if (!window.confirm(`Delete ${team.teamName}? Its icon player will become available again.`)) {
      return
    }

    setErrorMessage('')
    setSuccessMessage('')
    setDeletingTeamId(team.id)
    try {
      await deleteTeam(team.id)
      if (editingTeamId === team.id) cancelEdit()
      setSuccessMessage(`${team.teamName} was deleted.`)
      try {
        await refreshData()
      } catch (error) {
        console.error('Team was deleted, but the list could not refresh:', error)
        setSuccessMessage('Team was deleted, but the lists could not refresh. Reload the page to see the changes.')
      }
    } catch (error) {
      console.error('Could not delete team:', error)
      setErrorMessage(error.message || 'Could not delete the team. Please try again.')
    } finally {
      setDeletingTeamId(null)
    }
  }

  const photo = normalizePhotoPath(values.photoPath, 'teams')

  return (
    <AdminFormLayout
      eyebrow={isEditing ? 'TEAM MANAGEMENT / EDIT' : 'TEAM MANAGEMENT'}
      title={isEditing ? 'Edit team' : 'Add a team'}
      description={isEditing
        ? 'Update the team profile, owner, or icon player.'
        : 'Create a team profile, choose an available icon player, and optionally add the owner as a playing member.'}
    >
      {loadError && <p className="admin-form-alert admin-form-alert-error" role="alert">{loadError}</p>}
      {errorMessage && <p className="admin-form-alert admin-form-alert-error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="admin-form-alert admin-form-alert-success" role="status">{successMessage}</p>}

      <form className="admin-data-card" onSubmit={handleSubmit} noValidate>
        <div className="admin-card-heading">
          <span className="admin-card-step" aria-hidden="true">{isEditing ? 'EDIT' : '01'}</span>
          <div>
            <h2>{isEditing ? 'Edit team details' : 'Team profile'}</h2>
            <p>{isEditing ? 'Make the required changes and save the updated team.' : 'Set the team identity, owner, and free icon player.'}</p>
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
            <label htmlFor="team-owner-email">Owner email <span className="admin-form-help">(optional, private)</span></label>
            <input id="team-owner-email" name="ownerEmail" type="email" value={values.ownerEmail} onChange={updateField} autoComplete="email" aria-invalid={Boolean(fieldErrors.ownerEmail)} aria-describedby={fieldErrors.ownerEmail ? 'team-owner-email-error' : undefined} />
            {fieldErrors.ownerEmail && <p id="team-owner-email-error" className="admin-form-field-error">{fieldErrors.ownerEmail}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="team-photo-path">Team photo filename <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <input id="team-photo-path" name="photoPath" value={values.photoPath} onChange={updateField} placeholder="team-name.jpg" aria-invalid={Boolean(fieldErrors.photoPath)} aria-describedby={fieldErrors.photoPath ? 'team-photo-help team-photo-error' : 'team-photo-help'} required />
            <p id="team-photo-help" className="admin-form-help">Place the image in public/assets/teams/. JPG, PNG, WebP, or AVIF.</p>
            {fieldErrors.photoPath && <p id="team-photo-error" className="admin-form-field-error">{fieldErrors.photoPath}</p>}
            {photo.value && !photoPreviewError && (
              <div className="admin-photo-preview">
                <img src={resolvePhotoUrl(photo.value)} alt="Team photo preview" onError={() => setPhotoPreviewError(true)} />
                <span>Photo preview</span>
              </div>
            )}
            {photo.value && photoPreviewError && <p className="admin-form-field-error">Photo not found at {photo.value}</p>}
          </div>
          <div className="admin-form-field">
            <label htmlFor="team-icon-player">Icon player <span className="admin-required-mark" aria-hidden="true">*</span></label>
            <select id="team-icon-player" name="iconPlayerId" value={values.iconPlayerId} onChange={updateField} aria-invalid={Boolean(fieldErrors.iconPlayerId)} aria-describedby={fieldErrors.iconPlayerId ? 'team-icon-player-error' : 'team-icon-player-help'} required>
              <option value="">Select an available player</option>
              {iconPlayerOptions.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
            </select>
            {fieldErrors.iconPlayerId && <p id="team-icon-player-error" className="admin-form-field-error">{fieldErrors.iconPlayerId}</p>}
            {!fieldErrors.iconPlayerId && <p id="team-icon-player-help" className="admin-form-help">{isEditing ? 'Keep the current icon player or choose another unassigned player.' : 'Only unassigned players appear here. The icon player is free.'}</p>}
            {!loadError && !isLoading && !values.ownerPlays && formPlayers.length < minimumPlayerChoices && <p className="admin-form-field-error">Add at least one available player to assign an icon player.</p>}
          </div>
        </div>
        <div className="admin-team-rules">
          <div className="admin-team-owner-settings">
            <label className="admin-form-checkbox">
              <input name="ownerPlays" type="checkbox" checked={values.ownerPlays} onChange={updateField} />
              <span>
                Owner participates in the auction
                <span className="admin-form-help">Adds the selected owner to the roster and deducts {AUCTION_OWNER_FEE_POINTS.toLocaleString()} points.</span>
              </span>
            </label>
            <div className="admin-form-field admin-team-owner-field">
              <label htmlFor="team-owner-player">Owner player {values.ownerPlays && <span className="admin-required-mark" aria-hidden="true">*</span>}</label>
              <select id="team-owner-player" name="ownerPlayerId" value={values.ownerPlayerId} onChange={updateField} aria-invalid={Boolean(fieldErrors.ownerPlayerId)} aria-describedby={fieldErrors.ownerPlayerId ? 'team-owner-player-error' : 'team-owner-player-help'} disabled={!values.ownerPlays} required={values.ownerPlays}>
                <option value="">Select an available player</option>
                {ownerPlayerOptions.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
              </select>
              {fieldErrors.ownerPlayerId && <p id="team-owner-player-error" className="admin-form-field-error">{fieldErrors.ownerPlayerId}</p>}
              {!fieldErrors.ownerPlayerId && <p id="team-owner-player-help" className="admin-form-help">{values.ownerPlays ? 'Reserved for this team; unavailable for auction.' : 'Enable owner participation to select a player.'}</p>}
              {!loadError && !isLoading && values.ownerPlays && formPlayers.length < minimumPlayerChoices && <p className="admin-form-field-error">Add at least two available players to assign both the owner and icon player.</p>}
            </div>
          </div>
          <div className="admin-rule-summary" aria-label="Team budget and roster summary">
            <div className="admin-rule-summary-item"><span>Starting budget</span><strong>{AUCTION_TEAM_BUDGET_POINTS.toLocaleString()} points</strong></div>
            <div className="admin-rule-summary-item"><span>Owner fee</span><strong>{values.ownerPlays ? `${AUCTION_OWNER_FEE_POINTS.toLocaleString()} points` : 'No fee'}</strong></div>
            <div className="admin-rule-summary-item"><span>Initial roster</span><strong>{values.ownerPlays ? '2' : '1'} of {AUCTION_MAX_ROSTER_SIZE} slots</strong></div>
          </div>
          <p className="admin-team-rules-note">
            A selected owner player is reserved from the auction. They count toward the {AUCTION_MIN_ROSTER_SIZE}–{AUCTION_MAX_ROSTER_SIZE} player roster only when participation is enabled. The icon player is assigned free.
          </p>
        </div>
        <div className="admin-form-submit-row">
          <p className="admin-form-submit-note">Team owner email addresses are stored privately.</p>
          <div className="admin-form-submit-actions">
            {isEditing && (
              <button className="admin-form-cancel" type="button" onClick={cancelEdit} disabled={isSaving}>
                Cancel
              </button>
            )}
            <button className="admin-form-submit" type="submit" disabled={isSaving || isLoading || formPlayers.length < minimumPlayerChoices || deletingTeamId !== null}>
              {isSaving ? 'Saving team...' : isEditing ? 'Update team' : 'Add team'}
            </button>
          </div>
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
                <tr><th>Team</th><th>Owner</th><th>Icon player</th><th>Owner playing</th><th>Roster</th><th>Points remaining</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {visibleTeams.map((team) => {
                  const owner = players.find((player) => player.id === team.ownerPlayerId)
                  const iconPlayer = players.find((player) => player.id === team.iconPlayerId)
                  const rosterPlayers = (team.rosterPlayerIds || [])
                    .map((playerId) => players.find((player) => player.id === playerId))
                    .filter(Boolean)
                  return (
                    <tr key={team.id}>
                      <td>
                        <Link className="admin-table-person admin-team-details-link" to={`/admin/teams/${encodeURIComponent(team.id)}`}>
                          {team.photoUrl && <img src={resolvePhotoUrl(team.photoUrl)} alt="" />}
                          {team.teamName}
                        </Link>
                      </td>
                      <td>
                        <span className="admin-table-person">
                          {owner?.photoUrl && <img src={resolvePhotoUrl(owner.photoUrl)} alt="" />}
                          {team.ownerName || 'Not assigned'}
                        </span>
                      </td>
                      <td>
                        <span className="admin-table-person">
                          {iconPlayer?.photoUrl && <img src={resolvePhotoUrl(iconPlayer.photoUrl)} alt="" />}
                          {team.iconPlayerName || 'Not assigned'}
                        </span>
                      </td>
                      <td>{team.ownerPlays ? `Yes (${AUCTION_OWNER_FEE_POINTS.toLocaleString()} pts)` : 'No'}</td>
                      <td>
                        <div className="admin-team-roster">
                          <strong>{team.rosterCount} / {AUCTION_MAX_ROSTER_SIZE} players</strong>
                          {rosterPlayers.length > 0 && (
                            <div className="admin-team-roster-names">
                              {rosterPlayers.map((player) => (
                                <span key={player.id}>
                                  {player.photoUrl && <img src={resolvePhotoUrl(player.photoUrl)} alt="" />}
                                  {player.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td>{team.remainingPoints?.toLocaleString() ?? '—'} pts</td>
                      <td>
                        <div className="admin-table-actions">
                          <button
                            className="admin-row-action"
                            type="button"
                            onClick={() => startEdit(team)}
                            disabled={isSaving || deletingTeamId !== null}
                          >
                            Edit
                          </button>
                          <button
                            className="admin-row-action admin-row-action-danger"
                            type="button"
                            onClick={() => handleDelete(team)}
                            disabled={!isTeamDeletable(team) || isSaving || deletingTeamId !== null}
                            title={isTeamDeletable(team) ? 'Delete team' : 'Teams with auction players or spending cannot be deleted'}
                            aria-label={`Delete ${team.teamName}`}
                          >
                            {deletingTeamId === team.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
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
