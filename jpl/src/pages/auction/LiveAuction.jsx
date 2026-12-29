import { Fragment, useEffect, useMemo, useState } from 'react'
import { ChevronDown, CircleDollarSign, Gavel, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { subscribeAuctionOverview } from '../../services/auctionService'
import {
  AUCTION_BID_INCREMENT_POINTS,
  AUCTION_MAX_ROSTER_SIZE,
  AUCTION_MIN_ROSTER_SIZE,
  AUCTION_OPENING_BID_POINTS,
} from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './LiveAuction.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

export default function LiveAuction() {
  const [overview, setOverview] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [showAllPlayers, setShowAllPlayers] = useState(false)
  const [showAllTeams, setShowAllTeams] = useState(false)
  const [expandedTeamId, setExpandedTeamId] = useState(null)

  useEffect(() => subscribeAuctionOverview(
    (result) => {
      setOverview(result)
      setErrorMessage('')
    },
    (error) => {
      console.error('Could not load the live auction board:', error)
      setErrorMessage(error?.code === 'permission-denied'
        ? 'Firestore denied access to auction data. Deploy the updated rules with `firebase deploy --only firestore:rules --project cricket-auction-app-fbe99`, then refresh.'
        : 'The live auction board could not be loaded. Check your connection and verify the updated Firestore rules are deployed, then refresh.')
    },
  ), [])

  const auction = overview?.auction || { status: 'idle' }
  const players = overview?.players || EMPTY_LIST
  const teams = overview?.teams || EMPTY_LIST
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players])
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams])
  const currentPlayer = playersById.get(auction.currentPlayerId)
  const currentPlayerType = currentPlayer
    ? getPlayerTypePresentation(currentPlayer.playerType)
    : null
  const leadingTeam = teamsById.get(auction.currentTeamId)
  const isActive = auction.status === 'running' || auction.status === 'paused'
  const upcomingPlayers = (auction.remainingPlayerIds || [])
    .map((playerId) => playersById.get(playerId))
    .filter((player) => player?.status === 'available')
  const soldCount = players.filter((player) => player.status === 'sold').length
  const unsoldCount = players.filter((player) => player.status === 'unsold').length
  const remainingCount = isActive
    ? upcomingPlayers.length + (currentPlayer ? 1 : 0)
    : auction.status === 'idle'
      ? players.filter((player) => player.status === 'available').length
      : 0
  const isLoading = overview === null && !errorMessage
  const boardStatus = !overview && errorMessage ? 'unavailable' : auction.status

  return (
    <main className="live-auction-page">
      <header className="live-auction-header">
        <Link className="live-auction-brand" to="/">
          <span className="live-auction-brand-mark"><Gavel size={24} strokeWidth={1.8} aria-hidden="true" /></span>
          <strong>Cricket Auction</strong>
        </Link>
        <span className="live-auction-header-label">LIVE BOARD</span>
      </header>

      <div className="live-auction-content">
        <div className="live-auction-title">
          <h1>Live Auction</h1>
          <span className={`live-auction-live-badge is-${boardStatus || 'idle'}`}>
            <span aria-hidden="true" />
            {boardStatus === 'running'
              ? 'LIVE'
              : boardStatus === 'paused'
                ? 'PAUSED'
              : boardStatus === 'completed'
                ? 'COMPLETE'
                : boardStatus === 'unavailable'
                  ? 'OFFLINE'
                  : 'WAITING'}
          </span>
          <p>Follow the current player, bidding team, and every team’s roster and points.</p>
        </div>

        {errorMessage && <p className="live-auction-error" role="alert">{errorMessage}</p>}

        <section className="live-auction-main" aria-label="Current player and bid">
          <div className="live-auction-player">
            <p className="live-auction-eyebrow">NOW BIDDING</p>
            {currentPlayer ? (
              <div className="live-auction-player-content">
                {currentPlayer.photoUrl
                  ? <img src={resolvePhotoUrl(currentPlayer.photoUrl)} alt="" />
                  : <span className="live-auction-player-placeholder">{currentPlayer.name?.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <h2>{currentPlayer.name}</h2>
                  <div className="live-auction-player-meta">
                    <span className={`live-auction-player-type is-${currentPlayerType.variant}`}>
                      {currentPlayerType.label}
                    </span>
                    <span className="live-auction-player-age">Age {currentPlayer.age ?? '—'}</span>
                  </div>
                  <span className="live-auction-base-bid">Base {formatPoints(currentPlayer.basePoints ?? AUCTION_OPENING_BID_POINTS)}</span>
                </div>
              </div>
            ) : (
              <div className="live-auction-awaiting">
                {errorMessage && !overview
                  ? 'Auction data is unavailable.'
                  : isLoading
                    ? 'Loading auction...'
                  : auction.status === 'completed'
                    ? 'All players in the auction queue have been processed.'
                    : auction.status === 'idle'
                      ? 'The auction will appear here when the admin starts it.'
                      : 'Waiting for the current player details...'}
              </div>
            )}
          </div>
          <div className="live-auction-bid">
            <p className="live-auction-eyebrow">CURRENT BID</p>
            <strong aria-live="polite">
              {isActive ? Number(auction.currentBidPoints || 0).toLocaleString() : '—'}
              {isActive && <small> pts</small>}
            </strong>
            <div className="live-auction-leading-team">
              <span>Leading team</span>
              <b>{leadingTeam?.teamName || (isActive ? 'No bids yet' : '—')}</b>
            </div>
            {leadingTeam && <small className="live-auction-leading-purse">{formatPoints(leadingTeam.remainingPoints)} remaining</small>}
            {auction.status === 'running' && <small>Next bid increases by {AUCTION_BID_INCREMENT_POINTS.toLocaleString()} points.</small>}
            {auction.status === 'paused' && <small>The auction is paused; bidding will resume when the admin restarts it.</small>}
          </div>
        </section>

        <section className="live-auction-stats" aria-label="Auction progress">
          <article>
            <span className="live-auction-stat-icon is-remaining"><UsersRound size={18} aria-hidden="true" /></span>
            <div><span>Players remaining</span><strong>{overview ? remainingCount : '—'}</strong></div>
          </article>
          <article>
            <span className="live-auction-stat-icon is-sold"><CircleDollarSign size={18} aria-hidden="true" /></span>
            <div><span>Players sold</span><strong>{overview ? soldCount : '—'}</strong></div>
          </article>
          <article>
            <span className="live-auction-stat-icon is-unsold"><Gavel size={18} aria-hidden="true" /></span>
            <div><span>Players unsold</span><strong>{overview ? unsoldCount : '—'}</strong></div>
          </article>
          <article>
            <span className="live-auction-stat-icon is-teams"><UsersRound size={18} aria-hidden="true" /></span>
            <div><span>Teams</span><strong>{overview ? teams.length : '—'}</strong></div>
          </article>
        </section>

        <div className="live-auction-lower">
          <section className="live-auction-panel" aria-labelledby="live-upcoming-heading">
            <div className="live-auction-panel-title">
              <div><p className="live-auction-eyebrow">PLAYER QUEUE</p><h2 id="live-upcoming-heading">Upcoming players</h2></div>
              <div className="live-auction-panel-actions">
                <span>{overview ? upcomingPlayers.length : '—'}</span>
                {upcomingPlayers.length > 2 && (
                  <button type="button" onClick={() => setShowAllPlayers((value) => !value)}>
                    {showAllPlayers ? 'Show fewer' : 'Show all players'}
                  </button>
                )}
              </div>
            </div>
            {upcomingPlayers.length > 0 ? (
              <>
                <div className="live-auction-upcoming-wrap">
                  <table className="live-auction-upcoming-table">
                    <thead>
                      <tr><th scope="col">Player</th><th scope="col">Base points</th></tr>
                    </thead>
                    <tbody>
                      {upcomingPlayers.slice(0, showAllPlayers ? upcomingPlayers.length : 2).map((player) => (
                        <tr key={player.id}>
                          <td>
                            <div className="live-auction-upcoming-person">
                              <span>{player.name?.slice(0, 1).toUpperCase()}</span>
                              <div><strong>{player.name}</strong><small>{player.playerType || 'Player'}</small></div>
                            </div>
                          </td>
                          <td><strong className="live-auction-upcoming-points">{formatPoints(player.basePoints ?? AUCTION_OPENING_BID_POINTS)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="live-auction-panel-footer">
                  Showing {Math.min(showAllPlayers ? upcomingPlayers.length : 2, upcomingPlayers.length)} of {upcomingPlayers.length} upcoming players
                </p>
              </>
            ) : (
              <p className="live-auction-empty">{errorMessage && !overview
                ? 'Player queue is unavailable.'
                : auction.status === 'idle'
                  ? 'The queue will appear when the auction starts.'
                  : 'No upcoming players.'}</p>
            )}
          </section>

          <section className="live-auction-panel live-auction-teams-panel" aria-labelledby="live-teams-heading">
            <div className="live-auction-panel-title">
              <div><p className="live-auction-eyebrow">TEAM OVERVIEW</p><h2 id="live-teams-heading">Teams &amp; points</h2></div>
              <div className="live-auction-panel-actions">
                <span>{overview ? teams.length : '—'}</span>
                {teams.length > 2 && (
                  <button type="button" onClick={() => setShowAllTeams((value) => !value)}>
                    {showAllTeams ? 'Show fewer' : 'Show all teams'}
                  </button>
                )}
              </div>
            </div>
            {teams.length > 0 ? (
              <>
                <div className="live-auction-team-table-wrap">
                  <table className="live-auction-team-table">
                    <thead>
                      <tr>
                        <th scope="col">Team</th>
                        <th scope="col">Squad</th>
                        <th scope="col">Purse remaining</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teams.slice(0, showAllTeams ? teams.length : 2).map((team, index) => {
                        const rosterCount = Number(team.rosterCount || 0)
                        const maxRosterSize = AUCTION_MAX_ROSTER_SIZE
                        const minRosterSize = AUCTION_MIN_ROSTER_SIZE
                        const rosterPlayers = (team.rosterPlayerIds || [])
                          .map((playerId) => playersById.get(playerId))
                          .filter(Boolean)
                        const isExpanded = expandedTeamId === team.id
                        return (
                          <Fragment key={team.id}>
                            <tr className={`${team.id === auction.currentTeamId ? 'is-leading ' : ''}${isExpanded ? 'is-expanded' : ''}`}>
                              <td>
                                <button
                                  className="live-auction-team-name"
                                  type="button"
                                  aria-expanded={isExpanded}
                                  aria-controls={`live-team-roster-${team.id}`}
                                  onClick={() => setExpandedTeamId(isExpanded ? null : team.id)}
                                >
                                  <span className="live-auction-team-rank">{String(index + 1).padStart(2, '0')}</span>
                                  {team.photoUrl
                                    ? <img src={resolvePhotoUrl(team.photoUrl)} alt="" />
                                    : <span className="live-auction-team-logo-placeholder">{team.teamName?.slice(0, 1).toUpperCase()}</span>}
                                  <strong>{team.teamName}</strong>
                                  {team.id === auction.currentTeamId && <span className="live-auction-leading-tag">Leading</span>}
                                  <ChevronDown className="live-auction-team-chevron" size={14} aria-hidden="true" />
                                </button>
                              </td>
                              <td>
                                <div className="live-auction-team-squad">
                                  <strong>{rosterCount}/{maxRosterSize} players</strong>
                                  <div
                                    className="live-auction-roster-track"
                                    role="img"
                                    aria-label={`${rosterCount} of ${maxRosterSize} roster places filled`}
                                  >
                                    <span style={{ width: `${Math.min(100, (rosterCount / maxRosterSize) * 100)}%` }} />
                                  </div>
                                  <small className={rosterCount >= minRosterSize ? 'is-ready' : ''}>
                                    {rosterCount >= minRosterSize
                                      ? 'Minimum met'
                                      : `${Math.max(0, minRosterSize - rosterCount)} more to minimum`}
                                  </small>
                                </div>
                              </td>
                              <td><strong className="live-auction-team-purse">{formatPoints(team.remainingPoints)}</strong></td>
                            </tr>
                            {isExpanded && (
                              <tr className="live-auction-team-detail-row">
                                <td id={`live-team-roster-${team.id}`} colSpan={3}>
                                  <div className="live-auction-team-detail">
                                    <div className="live-auction-team-detail-summary">
                                      <div><span>Players</span><strong>{rosterPlayers.length}/{maxRosterSize}</strong></div>
                                      <div><span>Points spent</span><strong>{formatPoints(Number(team.spentPoints || 0) + Number(team.ownerFeePoints || 0))}</strong></div>
                                      <div><span>Points remaining</span><strong>{formatPoints(team.remainingPoints)}</strong></div>
                                    </div>
                                    {rosterPlayers.length > 0 ? (
                                      <ul className="live-auction-roster-list">
                                        {rosterPlayers.map((player) => {
                                          const isIconPlayer = player.id === team.iconPlayerId
                                          const isOwnerPlayer = player.id === team.ownerPlayerId
                                          const pointsPaid = player.soldFor ??
                                            (isOwnerPlayer ? Number(team.ownerFeePoints || 0) : isIconPlayer ? Number(team.iconPlayerCost || 0) : null)
                                          const playerType = getPlayerTypePresentation(player.playerType)
                                          return (
                                            <li key={player.id}>
                                              {player.photoUrl
                                                ? <img src={resolvePhotoUrl(player.photoUrl)} alt="" />
                                                : <span className="live-auction-roster-placeholder">{player.name?.slice(0, 1).toUpperCase()}</span>}
                                              <span className="live-auction-roster-player-copy">
                                                <strong>{player.name}</strong>
                                                <small>{playerType.label} · Age {player.age ?? '—'}</small>
                                              </span>
                                              <span className="live-auction-roster-player-role">
                                                {isIconPlayer ? 'Icon player' : isOwnerPlayer ? 'Owner player' : 'Auction'}
                                              </span>
                                              <strong className="live-auction-roster-player-points">
                                                {pointsPaid === null ? '—' : formatPoints(pointsPaid)}
                                              </strong>
                                            </li>
                                          )
                                        })}
                                      </ul>
                                    ) : (
                                      <p className="live-auction-empty-roster">No players are currently listed on this roster.</p>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="live-auction-panel-footer">
                  Showing {Math.min(showAllTeams ? teams.length : 2, teams.length)} of {teams.length} teams
                </p>
              </>
            ) : (
              <p className="live-auction-empty">{errorMessage && !overview
                ? 'Team data is unavailable.'
                : 'Teams will appear here once registered.'}</p>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
