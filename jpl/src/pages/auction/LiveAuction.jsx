import { useEffect, useMemo, useState } from 'react'
import { CircleDollarSign, Gavel, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { subscribeAuctionOverview } from '../../services/auctionService'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './LiveAuction.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

export default function LiveAuction() {
  const [overview, setOverview] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')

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
          <span className="live-auction-brand-mark" aria-hidden="true">C</span>
          <span><strong>CRICKET AUCTION</strong><small>LIVE BOARD</small></span>
        </Link>
        <div className={`live-auction-state is-${boardStatus || 'idle'}`}>
          <span aria-hidden="true" />
          {boardStatus === 'unavailable'
            ? 'Data unavailable'
            : auction.status === 'running'
              ? 'Live auction'
              : auction.status === 'paused'
                ? 'Auction paused'
              : auction.status === 'completed'
                ? 'Auction complete'
                : 'Waiting to start'}
        </div>
      </header>

      <div className="live-auction-content">
        <div className="live-auction-title">
          <div>
            <p className="live-auction-eyebrow">CRICKET AUCTION</p>
            <h1>Live Auction</h1>
            <p>Follow the current player, bidding team, and every team’s roster and points.</p>
          </div>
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
        </div>

        {errorMessage && <p className="live-auction-error" role="alert">{errorMessage}</p>}

        <section className="live-auction-stats" aria-label="Auction progress">
          <article><UsersRound size={18} aria-hidden="true" /><span>Players remaining</span><strong>{overview ? remainingCount : '—'}</strong></article>
          <article><CircleDollarSign size={18} aria-hidden="true" /><span>Sold</span><strong>{overview ? soldCount : '—'}</strong></article>
          <article><Gavel size={18} aria-hidden="true" /><span>Unsold</span><strong>{overview ? unsoldCount : '—'}</strong></article>
          <article><UsersRound size={18} aria-hidden="true" /><span>Teams</span><strong>{overview ? teams.length : '—'}</strong></article>
        </section>

        <section className="live-auction-main" aria-label="Current player and bid">
          <div className="live-auction-player">
            <p className="live-auction-eyebrow">NOW BIDDING</p>
            {currentPlayer ? (
              <div className="live-auction-player-content">
                {currentPlayer.photoUrl
                  ? <img src={currentPlayer.photoUrl} alt="" />
                  : <span className="live-auction-player-placeholder">{currentPlayer.name?.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <h2>{currentPlayer.name}</h2>
                  <div className="live-auction-player-meta">
                    <span className={`live-auction-player-type is-${currentPlayerType.variant}`}>
                      {currentPlayerType.label}
                    </span>
                    <span className="live-auction-player-age">Age {currentPlayer.age ?? '—'}</span>
                  </div>
                  <span className="live-auction-base-bid">Base {formatPoints(currentPlayer.basePoints ?? 500)}</span>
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
            <strong aria-live="polite">{isActive ? formatPoints(auction.currentBidPoints) : '—'}</strong>
            <span>Leading team</span>
            <b>{leadingTeam?.teamName || (isActive ? 'No bids yet' : '—')}</b>
            {auction.status === 'running' && <small>Next bid increases by 100 points.</small>}
            {auction.status === 'paused' && <small>The auction is paused; bidding will resume when the admin restarts it.</small>}
          </div>
        </section>

        <div className="live-auction-lower">
          <section className="live-auction-panel" aria-labelledby="live-upcoming-heading">
            <div className="live-auction-panel-title">
              <div><p className="live-auction-eyebrow">PLAYER QUEUE</p><h2 id="live-upcoming-heading">Upcoming players</h2></div>
              <span>{overview ? upcomingPlayers.length : '—'}</span>
            </div>
            {upcomingPlayers.length > 0 ? (
              <ol className="live-auction-upcoming">
                {upcomingPlayers.slice(0, 6).map((player) => (
                  <li key={player.id}>
                    <span>{player.name?.slice(0, 1).toUpperCase()}</span>
                    <div><strong>{player.name}</strong><small>{player.playerType || 'Player'} · {formatPoints(player.basePoints ?? 500)}</small></div>
                  </li>
                ))}
              </ol>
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
              <span>{overview ? teams.length : '—'}</span>
            </div>
            {teams.length > 0 ? (
              <div className="live-auction-team-grid">
                {teams.map((team) => {
                  const rosterNames = (team.rosterPlayerIds || [])
                    .map((playerId) => playersById.get(playerId)?.name)
                    .filter(Boolean)
                  const rosterCount = Number(team.rosterCount || 0)
                  const maxRosterSize = Number(team.maxRosterSize || 10)
                  const minRosterSize = Number(team.minRosterSize || 8)
                  return (
                    <article className={`live-auction-team-card${team.id === auction.currentTeamId ? ' is-leading' : ''}`} key={team.id}>
                      <div className="live-auction-team-card-heading">
                        <div>
                          {team.photoUrl && <img src={team.photoUrl} alt="" />}
                          <strong>{team.teamName}</strong>
                        </div>
                        {team.id === auction.currentTeamId && <span>LEADING</span>}
                      </div>
                      <strong className="live-auction-team-points">{formatPoints(team.remainingPoints)} <small>remaining</small></strong>
                      <div className="live-auction-roster-line">
                        <span>Roster</span>
                        <strong>{rosterCount}/{maxRosterSize}</strong>
                        <div className="live-auction-roster-track" aria-label={`${rosterCount} of ${maxRosterSize} roster places filled`}>
                          <span style={{ width: `${Math.min(100, (rosterCount / maxRosterSize) * 100)}%` }} />
                        </div>
                      </div>
                      <p className="live-auction-roster-names">{rosterNames.length > 0 ? rosterNames.join(', ') : 'No players assigned yet'}</p>
                      <small className="live-auction-min-roster">
                        {Math.max(0, minRosterSize - rosterCount) === 0
                          ? 'Minimum roster reached'
                          : `${Math.max(0, minRosterSize - rosterCount)} more to reach minimum`}
                      </small>
                    </article>
                  )
                })}
              </div>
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
