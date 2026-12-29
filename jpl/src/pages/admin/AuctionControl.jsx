import { useEffect, useMemo, useState } from 'react'
import {
  CircleDollarSign,
  ExternalLink,
  Flag,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import AdminShell from '../../components/AdminShell'
import {
  clearAuctionData,
  finishAuction,
  markCurrentPlayerUnsold,
  pauseAuction,
  placeAuctionBid,
  resumeAuction,
  sellCurrentPlayer,
  startAuction,
  subscribeAuctionOverview,
} from '../../services/auctionService'
import { canTeamPlaceAuctionBid, getNextAuctionBid } from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './AuctionControl.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

const getRosterNames = (team, playersById) =>
  (team.rosterPlayerIds || [])
    .map((playerId) => playersById.get(playerId)?.name)
    .filter(Boolean)

export default function AuctionControl() {
  const [overview, setOverview] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [teamSearchTerm, setTeamSearchTerm] = useState('')
  const [activeAction, setActiveAction] = useState('')
  const isActing = activeAction !== ''

  useEffect(() => subscribeAuctionOverview(
    (result) => {
      setOverview(result)
      setLoadError('')
    },
    (error) => {
      console.error('Could not load auction control data:', error)
      setLoadError(error?.code === 'permission-denied'
        ? 'Firestore denied access to auction data. Deploy the updated rules with `firebase deploy --only firestore:rules --project cricket-auction-app-fbe99`, then refresh.'
        : 'Could not load auction data. Check your connection and verify the updated Firestore rules are deployed, then refresh.')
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
  const currentTeam = teamsById.get(auction.currentTeamId)
  const isRunning = auction.status === 'running'
  const isPaused = auction.status === 'paused'
  const isActive = isRunning || isPaused
  const nextBidPoints = getNextAuctionBid(auction)
  const upcomingPlayers = (auction.remainingPlayerIds || [])
    .map((playerId) => playersById.get(playerId))
    .filter((player) => player?.status === 'available')
  const availablePlayers = players.filter((player) => player.status === 'available')
  const soldCount = players.filter((player) => player.status === 'sold').length
  const unsoldCount = players.filter((player) => player.status === 'unsold').length
  const eligibleTeams = teams.filter((team) =>
    team.id !== auction.currentTeamId &&
    canTeamPlaceAuctionBid(team, nextBidPoints),
  )
  const selectedTeam = eligibleTeams.find((team) => team.id === selectedTeamId)
  const filteredTeams = teams.filter((team) =>
    String(team.teamName || '').toLowerCase().includes(teamSearchTerm.trim().toLowerCase()),
  )

  const runAction = async (action, message, actionType) => {
    setActionError('')
    setActionMessage('')
    setActiveAction(actionType)
    try {
      await action()
      setActionMessage(message)
      setSelectedTeamId('')
    } catch (error) {
      console.error('Auction action failed:', error)
      setActionError(error.message || 'Could not update the auction. Please try again.')
    } finally {
      setActiveAction('')
    }
  }

  const handleSell = () => {
    if (!currentTeam || !currentPlayer) return
    if (!window.confirm(`Sell ${currentPlayer.name} to ${currentTeam.teamName} for ${formatPoints(auction.currentBidPoints)}?`)) {
      return
    }
    void runAction(
      () => sellCurrentPlayer({
        playerId: currentPlayer.id,
        teamId: currentTeam.id,
        bidPoints: auction.currentBidPoints,
      }),
      `${currentPlayer.name} sold to ${currentTeam.teamName}.`,
      'sell',
    )
  }

  const handleUnsold = () => {
    if (!currentPlayer) return
    if (!window.confirm(`Mark ${currentPlayer.name} as unsold and move to the next player?`)) {
      return
    }
    void runAction(
      () => markCurrentPlayerUnsold(currentPlayer.id),
      `${currentPlayer.name} marked unsold.`,
      'unsold',
    )
  }

  const handleFinish = () => {
    if (!window.confirm('Finish the auction now? The current and remaining eligible players will be marked unsold. Sold results will be kept.')) {
      return
    }
    void runAction(finishAuction, 'Auction finished. Remaining players were marked unsold.', 'finish')
  }

  const handleReset = () => {
    if (!window.confirm('Reset all auction results? Sold, unsold, and current players will return to available. Team budgets and rosters will be restored to their starting state. Player and team profiles, photos, and icon/owner assignments will be kept.')) {
      return
    }
    void runAction(
      clearAuctionData,
      'Auction data cleared. Player and team records were preserved.',
      'reset',
    )
  }

  const remainingCount = isActive
    ? upcomingPlayers.length + (currentPlayer ? 1 : 0)
    : auction.status === 'idle'
      ? availablePlayers.length
      : 0
  const isLoading = overview === null && !loadError

  return (
    <AdminShell>
      <main className="auction-control-page">
        <div className="auction-control-heading">
          <div>
            <p className="admin-eyebrow">AUCTION MANAGEMENT</p>
            <h1>Auction control</h1>
            <p>Run the live auction, manage bids, and track every team’s roster and budget.</p>
          </div>
          <div className="auction-heading-actions">
            <button
              className="auction-reset-button"
              type="button"
              onClick={handleReset}
              disabled={!overview || isActing}
            >
              <RotateCcw size={14} aria-hidden="true" />
              {activeAction === 'reset' ? 'Resetting...' : 'Reset auction'}
            </button>
            <Link className="auction-live-link" to="/auction/live" target="_blank" rel="noreferrer">
              <ExternalLink size={15} aria-hidden="true" />
              Open live board
            </Link>
          </div>
        </div>

        {loadError && <p className="auction-control-alert" role="alert">{loadError}</p>}
        {actionError && <p className="auction-control-alert" role="alert">{actionError}</p>}
        {actionMessage && <p className="auction-control-success" role="status">{actionMessage}</p>}

        <section className="auction-control-stats" aria-label="Auction summary">
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon"><UsersRound size={18} aria-hidden="true" /></span>
            <div><span>Players remaining</span><strong>{overview ? remainingCount : '—'}</strong></div>
          </article>
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon is-sold"><CircleDollarSign size={18} aria-hidden="true" /></span>
            <div><span>Players sold</span><strong>{overview ? soldCount : '—'}</strong></div>
          </article>
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon is-unsold"><SkipForward size={18} aria-hidden="true" /></span>
            <div><span>Players unsold</span><strong>{overview ? unsoldCount : '—'}</strong></div>
          </article>
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon is-teams"><Gavel size={18} aria-hidden="true" /></span>
            <div><span>Teams</span><strong>{overview ? teams.length : '—'}</strong></div>
          </article>
        </section>

        {!isLoading && !loadError && (auction.status === 'idle' || isPaused) && (
          <section className="auction-start-card">
            <div className="auction-start-copy">
              <span className="auction-start-icon"><Play size={19} aria-hidden="true" /></span>
              <div>
                <h2>{isPaused ? 'Auction paused' : 'Ready to start?'}</h2>
                <p>
                  {isPaused
                    ? `${remainingCount} players remain. Resume when you are ready to continue.`
                    : teams.length === 0
                    ? 'Add at least one team before starting the auction.'
                    : availablePlayers.length === 0
                      ? 'Add available players before starting the auction.'
                        : `${availablePlayers.length} available players · opening bid 500 pts · +100 pts per bid.`}
                </p>
              </div>
            </div>
            <button
              className="auction-primary-button"
              type="button"
              onClick={() => void runAction(
                isPaused ? resumeAuction : startAuction,
                isPaused ? 'Auction resumed.' : 'Auction started.',
                isPaused ? 'resume' : 'start',
              )}
              disabled={isActing || (isPaused
                ? !auction.currentPlayerId
                : teams.length === 0 || availablePlayers.length === 0)}
            >
              <Play size={15} aria-hidden="true" />
              {activeAction === 'resume'
                ? 'Resuming...'
                : activeAction === 'start'
                  ? 'Starting...'
                : isPaused ? 'Resume auction' : 'Start auction'}
            </button>
          </section>
        )}

        {!isLoading && auction.status === 'completed' && (
          <section className="auction-completed-banner" role="status">
            <strong>Auction complete</strong>
            <span>Review team roster sizes below. Teams need at least 8 players and can have up to 10.</span>
          </section>
        )}

        <section className="auction-control-board" aria-label="Current auction and team bidding">
          <div className="auction-current-lot">
            <div className="auction-section-heading">
              <div>
                <p className="admin-eyebrow">NOW BIDDING</p>
                <h2>Current player</h2>
              </div>
              <span className={`auction-status-pill is-${!overview && loadError ? 'unavailable' : auction.status || 'idle'}`}>
                {!overview && loadError
                  ? 'Unavailable'
                  : auction.status === 'running'
                    ? 'Live'
                    : isPaused
                      ? 'Paused'
                    : auction.status === 'completed'
                      ? 'Completed'
                      : 'Not started'}
              </span>
            </div>
            {currentPlayer ? (
              <div className="auction-current-player">
                {currentPlayer.photoUrl
                  ? <img src={resolvePhotoUrl(currentPlayer.photoUrl)} alt="" />
                  : <span className="auction-player-placeholder">{currentPlayer.name?.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <h3>{currentPlayer.name}</h3>
                  <div className="auction-current-player-meta">
                    <span className={`auction-player-type is-${currentPlayerType.variant}`}>
                      {currentPlayerType.label}
                    </span>
                    <span className="auction-player-age">Age {currentPlayer.age ?? '—'}</span>
                  </div>
                  <span className="auction-player-base">Opening bid {formatPoints(currentPlayer.basePoints ?? 500)}</span>
                </div>
              </div>
            ) : (
              <div className="auction-empty-current">
                {loadError && !overview
                  ? 'Auction data is unavailable.'
                  : auction.status === 'completed'
                  ? 'All queued players have been processed.'
                  : auction.status === 'idle'
                    ? 'Start the auction to display the first available player.'
                    : 'The current player is loading or no longer available.'}
              </div>
            )}
            <div className="auction-bid-summary">
              <div>
                <span className="admin-eyebrow">CURRENT BID</span>
                <strong className="auction-current-bid">
                  {isActive ? formatPoints(auction.currentBidPoints) : '—'}
                </strong>
              </div>
              <div className="auction-leading-team">
                <span>Leading team</span>
                <strong>{currentTeam?.teamName || (isActive ? 'No bids yet' : '—')}</strong>
              </div>
            </div>
          </div>

          <section className="auction-team-picker" aria-label="Select team to bid">
            <div className="auction-team-picker-heading">
              <div>
                <p className="admin-eyebrow">SELECT TEAM TO BID</p>
                <h2>{isRunning ? `${eligibleTeams.length} eligible teams` : 'Teams & budgets'}</h2>
              </div>
              <label className="auction-team-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={teamSearchTerm}
                  onChange={(event) => setTeamSearchTerm(event.target.value)}
                  placeholder="Search teams..."
                  aria-label="Search teams"
                />
              </label>
            </div>
            {filteredTeams.length > 0 ? (
              <div className="auction-team-grid">
                {filteredTeams.map((team, index) => {
                  const eligible = isRunning && eligibleTeams.some((item) => item.id === team.id)
                  const isSelected = selectedTeam?.id === team.id
                  const rosterCount = Number(team.rosterCount || 0)
                  const maxRosterSize = Number(team.maxRosterSize ?? 10)
                  return (
                    <button
                      className={`auction-team-option${isSelected ? ' is-selected' : ''}`}
                      type="button"
                      key={team.id}
                      onClick={() => setSelectedTeamId(team.id)}
                      disabled={isActing || !eligible}
                      aria-pressed={isSelected}
                    >
                      <span className="auction-team-option-number">{String(index + 1).padStart(2, '0')}</span>
                      {team.photoUrl
                        ? <img className="auction-team-option-logo" src={resolvePhotoUrl(team.photoUrl)} alt="" />
                        : <span className="auction-team-option-logo is-placeholder">{team.teamName?.slice(0, 1).toUpperCase()}</span>}
                      <span className="auction-team-option-copy">
                        <strong>{team.teamName}</strong>
                        <small>{rosterCount}/{maxRosterSize} players</small>
                      </span>
                      <span className="auction-team-option-budget">{formatPoints(team.remainingPoints)}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="auction-team-picker-empty">
                {teamSearchTerm.trim() ? 'No teams match your search.' : 'Add a team before starting the auction.'}
              </p>
            )}
          </section>
        </section>

        <section className="auction-bid-toolbar" aria-label="Auction actions">
          <div className="auction-next-bid">
            <span>Next bid</span>
            <strong>{formatPoints(nextBidPoints)}</strong>
            <small>+100 pts per bid</small>
          </div>
          <button
            className="auction-primary-button auction-bid-button"
            type="button"
            onClick={() => void runAction(
              () => placeAuctionBid(selectedTeamId),
              `${selectedTeam?.teamName || 'Team'} bid ${formatPoints(nextBidPoints)}.`,
              'bid',
            )}
            disabled={!isRunning || isActing || !selectedTeam}
          >
            <Gavel size={15} aria-hidden="true" />
            {activeAction === 'bid' ? 'Recording bid...' : `Place bid · ${formatPoints(nextBidPoints)}`}
          </button>
          {isRunning && currentPlayer && (
            <div className="auction-lot-actions">
              <button
                className="auction-sell-button"
                type="button"
                onClick={handleSell}
                disabled={isActing || !currentTeam}
              >
                {activeAction === 'sell' ? 'Selling...' : 'Sell player'}
              </button>
              <button
                className="auction-unsold-button"
                type="button"
                onClick={handleUnsold}
                disabled={isActing}
              >
                {activeAction === 'unsold' ? 'Marking unsold...' : 'Mark unsold'}
              </button>
            </div>
          )}
          {isActive && (
            <div className="auction-session-actions">
              {isRunning && (
                <button
                  className="auction-pause-button"
                  type="button"
                  onClick={() => void runAction(pauseAuction, 'Auction paused.', 'pause')}
                  disabled={isActing}
                >
                  <Pause size={13} aria-hidden="true" />
                  {activeAction === 'pause' ? 'Pausing...' : 'Pause auction'}
                </button>
              )}
              <button
                className="auction-finish-button"
                type="button"
                onClick={handleFinish}
                disabled={isActing}
              >
                <Flag size={13} aria-hidden="true" />
                {activeAction === 'finish' ? 'Finishing...' : 'Finish auction'}
              </button>
            </div>
          )}
        </section>

        <div className="auction-control-lower-grid">
          <section className="auction-data-panel" aria-labelledby="auction-upcoming-heading">
            <div className="auction-section-heading">
              <div>
                <p className="admin-eyebrow">PLAYER QUEUE</p>
                <h2 id="auction-upcoming-heading">Upcoming players</h2>
              </div>
              <span className="auction-count-badge">{overview ? upcomingPlayers.length : '—'}</span>
            </div>
            {upcomingPlayers.length > 0 ? (
              <ol className="auction-upcoming-list">
                {upcomingPlayers.slice(0, 8).map((player) => (
                  <li key={player.id}>
                    <span className="auction-upcoming-number">{player.name?.slice(0, 1).toUpperCase()}</span>
                    <div><strong>{player.name}</strong><small>{player.playerType || 'Player'} · Base {formatPoints(player.basePoints ?? 500)}</small></div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="auction-panel-empty">{loadError && !overview
                ? 'Player queue is unavailable.'
                : auction.status === 'idle'
                  ? 'Players will appear here when the auction starts.'
                  : 'No upcoming players in the queue.'}</p>
            )}
          </section>

          <section className="auction-data-panel" aria-labelledby="auction-teams-heading">
            <div className="auction-section-heading">
              <div>
                <p className="admin-eyebrow">TEAM STATUS</p>
                <h2 id="auction-teams-heading">Teams &amp; budgets</h2>
              </div>
              <span className="auction-count-badge">{overview ? teams.length : '—'}</span>
            </div>
            {teams.length > 0 ? (
              <div className="auction-team-list">
                {teams.map((team) => {
                  const rosterNames = getRosterNames(team, playersById)
                  const minRosterSize = Number(team.minRosterSize ?? 8)
                  const maxRosterSize = Number(team.maxRosterSize ?? 10)
                  return (
                    <article className="auction-team-row" key={team.id}>
                      <div className="auction-team-row-heading">
                        <strong>{team.teamName}</strong>
                        <span>{formatPoints(team.remainingPoints)} remaining</span>
                      </div>
                      <div className="auction-team-roster-meta">
                        <span>{team.rosterCount ?? rosterNames.length}/{maxRosterSize} players</span>
                        <span className={Number(team.rosterCount) >= minRosterSize ? 'is-roster-ready' : ''}>
                          {Math.max(0, minRosterSize - Number(team.rosterCount || 0)) === 0
                            ? 'Minimum met'
                            : `${Math.max(0, minRosterSize - Number(team.rosterCount || 0))} to minimum`}
                        </span>
                      </div>
                      <p>{rosterNames.length > 0 ? rosterNames.join(', ') : 'No roster players yet'}</p>
                    </article>
                  )
                })}
              </div>
            ) : (
              <p className="auction-panel-empty">{loadError && !overview
                ? 'Team data is unavailable.'
                : 'Add a team before starting the auction.'}</p>
            )}
          </section>
        </div>
      </main>
    </AdminShell>
  )
}
