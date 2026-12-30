import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CircleDollarSign, UsersRound } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { subscribeAuctionOverview } from '../../services/auctionService'
import { AUCTION_MAX_ROSTER_SIZE, AUCTION_MIN_ROSTER_SIZE } from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './LiveAuction.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

function getTeamIdCandidates(teamId) {
  const candidates = [teamId]
  try {
    candidates.push(decodeURIComponent(teamId))
  } catch {
    // Keep the route value as-is when it is not valid URI encoding.
  }
  try {
    candidates.push(encodeURIComponent(teamId))
  } catch {
    // Keep the route value as-is when it cannot be encoded.
  }
  return [...new Set(candidates)]
}

export default function LiveTeamDetails() {
  const { teamId } = useParams()
  const [overview, setOverview] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => subscribeAuctionOverview(
    (result) => {
      setOverview(result)
      setErrorMessage('')
    },
    (error) => {
      console.error('Could not load team details:', error)
      setErrorMessage('Team details could not be loaded. Check the connection and try again.')
    },
  ), [])

  const players = overview?.players || EMPTY_LIST
  const teams = overview?.teams || EMPTY_LIST
  const teamIdCandidates = getTeamIdCandidates(teamId)
  const team = teams.find((item) => teamIdCandidates.includes(item.id))
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players])
  const ownerPlayer = team?.ownerPlayerId ? playersById.get(team.ownerPlayerId) : null
  const iconPlayer = team?.iconPlayerId ? playersById.get(team.iconPlayerId) : null
  const rosterPlayers = (team?.rosterPlayerIds || [])
    .map((playerId) => playersById.get(playerId))
    .filter(Boolean)
  const rosterCount = Number(team?.rosterCount ?? rosterPlayers.length)
  const spentPoints = Number(team?.spentPoints || 0) + Number(team?.ownerFeePoints || 0)
  const remainingPoints = Number(team?.remainingPoints || 0)

  return (
    <main className="live-auction-page">
      <header className="live-auction-header">
        <Link className="live-auction-brand" to="/auction/live">
          <span className="live-auction-brand-mark"><ArrowLeft size={20} aria-hidden="true" /></span>
          <strong>Cricket Auction</strong>
        </Link>
        <span className="live-auction-header-label">TEAM DETAILS</span>
      </header>

      <div className="live-auction-content live-team-details-content">
        <Link className="live-team-back-link" to="/auction/live">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to live board
        </Link>

        {!overview && !errorMessage && <p className="live-auction-empty">Loading team details...</p>}
        {errorMessage && <p className="live-auction-error" role="alert">{errorMessage}</p>}

        {overview && !team && (
          <p className="live-auction-empty">This team could not be found.</p>
        )}

        {team && (
          <>
            <section className="live-team-profile">
              {team.photoUrl
                ? <img src={resolvePhotoUrl(team.photoUrl)} alt={`${team.teamName} profile`} />
                : <span className="live-team-profile-placeholder">{team.teamName?.slice(0, 1).toUpperCase()}</span>}
              <div>
                <p className="live-auction-eyebrow">AUCTION TEAM</p>
                <h1>{team.teamName}</h1>
                <p>{rosterCount}/{AUCTION_MAX_ROSTER_SIZE} players · Minimum {AUCTION_MIN_ROSTER_SIZE}</p>
              </div>
            </section>

            <section className="live-team-people" aria-label="Team owner and icon player">
              <article>
                {ownerPlayer?.photoUrl
                  ? <img src={resolvePhotoUrl(ownerPlayer.photoUrl)} alt={`${ownerPlayer.name} profile`} />
                  : <span>{(team.ownerName || 'Team owner')?.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <p className="live-auction-eyebrow">TEAM OWNER</p>
                  <strong>{team.ownerName || 'Not assigned'}</strong>
                  {team.ownerPlays && <small>Owner is a playing member</small>}
                </div>
              </article>
              <article>
                {iconPlayer?.photoUrl
                  ? <img src={resolvePhotoUrl(iconPlayer.photoUrl)} alt={`${iconPlayer.name} profile`} />
                  : <span>{(team.iconPlayerName || 'Icon player')?.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <p className="live-auction-eyebrow">ICON PLAYER</p>
                  <strong>{team.iconPlayerName || 'Not assigned'}</strong>
                  <small>Free icon player</small>
                </div>
              </article>
            </section>

            <section className="live-team-summary" aria-label="Team budget summary">
              <article>
                <CircleDollarSign size={20} aria-hidden="true" />
                <span>Points spent</span>
                <strong>{formatPoints(spentPoints)}</strong>
              </article>
              <article>
                <CircleDollarSign size={20} aria-hidden="true" />
                <span>Points remaining</span>
                <strong>{formatPoints(remainingPoints)}</strong>
              </article>
              <article>
                <UsersRound size={20} aria-hidden="true" />
                <span>Roster</span>
                <strong>{rosterCount}/{AUCTION_MAX_ROSTER_SIZE}</strong>
              </article>
            </section>

            <section className="live-team-roster-panel" aria-labelledby="live-team-roster-heading">
              <div className="live-team-roster-heading">
                <div>
                  <p className="live-auction-eyebrow">TEAM SQUAD</p>
                  <h2 id="live-team-roster-heading">Players and points</h2>
                </div>
                <span>{rosterPlayers.length} players</span>
              </div>
              {rosterPlayers.length > 0 ? (
                <div className="live-team-roster-list">
                  {rosterPlayers.map((player) => {
                    const isIconPlayer = player.id === team.iconPlayerId
                    const isOwnerPlayer = player.id === team.ownerPlayerId
                    const pointsPaid = player.soldFor ??
                      (isOwnerPlayer
                        ? Number(team.ownerFeePoints || 0)
                        : isIconPlayer
                          ? Number(team.iconPlayerCost || 0)
                          : null)
                    const playerType = getPlayerTypePresentation(player.playerType)
                    return (
                      <article className="live-team-player" key={player.id}>
                        {player.photoUrl
                          ? <img src={resolvePhotoUrl(player.photoUrl)} alt={`${player.name} profile`} />
                          : <span className="live-team-player-placeholder">{player.name?.slice(0, 1).toUpperCase()}</span>}
                        <div className="live-team-player-copy">
                          <strong>{player.name}</strong>
                          <span>{playerType.label} · Age {player.age ?? '—'}</span>
                          <small>{isIconPlayer ? 'Icon player' : isOwnerPlayer ? 'Owner player' : 'Auction player'}</small>
                        </div>
                        <strong className="live-team-player-points">
                          {pointsPaid === null ? 'Base / —' : formatPoints(pointsPaid)}
                        </strong>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <p className="live-auction-empty-roster">No players are currently listed on this team.</p>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  )
}
