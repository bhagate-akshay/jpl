import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  ExternalLink,
  Flag,
  Gavel,
  Info,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipForward,
  Undo2,
  UsersRound,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import AdminShell from '../../components/AdminShell'
import {
  applyAuctionPointUpdates,
  clearAuctionData,
  finishAuction,
  markCurrentPlayerUnsold,
  pauseAuction,
  placeAuctionBid,
  resumeAuction,
  sellCurrentPlayer,
  startAuction,
  subscribeAuctionOverview,
  undoLastAuctionBid,
} from '../../services/auctionService'
import {
  AUCTION_BID_INCREMENT_POINTS,
  AUCTION_BID_INCREMENT_AFTER_10000_POINTS,
  AUCTION_BID_INCREMENT_THRESHOLD_POINTS,
  AUCTION_MAX_ROSTER_SIZE,
  AUCTION_MIN_ROSTER_SIZE,
  AUCTION_MINIMUM_PLAYER_BASE_POINTS,
  AUCTION_OPENING_BID_POINTS,
  AUCTION_OWNER_FEE_POINTS,
  AUCTION_TEAM_BUDGET_POINTS,
  canTeamPlaceAuctionBid,
  getAuctionBidIncrement,
  getRosterReservePoints,
  getNextAuctionBid,
} from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './AuctionControl.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

export default function AuctionControl() {
  const [overview, setOverview] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [activeAction, setActiveAction] = useState('')
  const [showSellModal, setShowSellModal] = useState(false)
  const [showUnsoldModal, setShowUnsoldModal] = useState(false)
  const [showResetModal, setShowResetModal] = useState(false)
  const [showPointsModal, setShowPointsModal] = useState(false)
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
  const filteredTeams = teams

  const runAction = async (action, message, actionType) => {
    setActionError('')
    setActionMessage('')
    setActiveAction(actionType)
    try {
      const result = await action()
      setActionMessage(typeof message === 'function' ? message(result) : message)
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
    setShowSellModal(true)
  }

  const confirmSell = () => {
    if (!currentTeam || !currentPlayer) return
    setShowSellModal(false)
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
    setShowUnsoldModal(true)
  }

  const confirmUnsold = () => {
    if (!currentPlayer) return
    setShowUnsoldModal(false)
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
    setShowResetModal(true)
  }

  const confirmReset = () => {
    setShowResetModal(false)
    void runAction(
      clearAuctionData,
      'Auction data cleared. Player and team records were preserved.',
      'reset',
    )
  }

  const handleApplyPointUpdates = () => {
    setShowPointsModal(true)
  }

  const confirmApplyPointUpdates = () => {
    setShowPointsModal(false)
    void runAction(
      applyAuctionPointUpdates,
      ({ playersUpdated, teamsUpdated, currentBidUpdated }) =>
        `Updated ${playersUpdated} player base values and ${teamsUpdated} team policies to ${AUCTION_MIN_ROSTER_SIZE}-${AUCTION_MAX_ROSTER_SIZE} players${currentBidUpdated ? `; current opening bid set to ${AUCTION_OPENING_BID_POINTS.toLocaleString()}` : ''}. Existing data and auction progress were preserved.`,
      'points',
    )
  }

  const remainingCount = isActive
    ? upcomingPlayers.length + (currentPlayer ? 1 : 0)
    : auction.status === 'idle'
      ? availablePlayers.length
      : 0
  const isLoading = overview === null && !loadError

  return (
    <AdminShell auctionStatus={overview ? auction.status : null}>
      <main className="auction-control-page">
        <div className="auction-control-heading">
          <div>
            <p className="admin-eyebrow">AUCTION MANAGEMENT</p>
            <h1>Auction control</h1>
            <p>Run live bidding and track every team’s roster and budget.</p>
          </div>
          <div className="auction-heading-actions">
            {(teams.length > 0 || players.length > 0) && (
              <button
                className="auction-budget-button"
                type="button"
                onClick={handleApplyPointUpdates}
                disabled={!overview || isActing}
              >
                {activeAction === 'points' ? 'Updating points...' : 'Apply point updates'}
              </button>
            )}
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
            <Link className="auction-live-link" to="/auction/live-screen" target="_blank" rel="noreferrer">
              <ExternalLink size={15} aria-hidden="true" />
              Open live screen
            </Link>
          </div>
        </div>

        {loadError && <p className="auction-control-alert" role="alert">{loadError}</p>}
        {actionError && <p className="auction-control-alert" role="alert">{actionError}</p>}
        {actionMessage && <p className="auction-control-success" role="status">{actionMessage}</p>}

        {showSellModal && currentPlayer && currentTeam && (
          <div className="auction-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.currentTarget === event.target) setShowSellModal(false)
          }}>
            <section className="auction-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="sell-modal-title">
              <button
                className="auction-modal-close"
                type="button"
                onClick={() => setShowSellModal(false)}
                aria-label="Close confirmation"
              >
                <X size={18} aria-hidden="true" />
              </button>
              <span className="auction-modal-icon"><Gavel size={28} aria-hidden="true" /></span>
              <p className="admin-eyebrow">CONFIRM SALE</p>
              <h2 id="sell-modal-title">Sell {currentPlayer.name}?</h2>
              <p>
                Confirm the sale to <strong>{currentTeam.teamName}</strong> for{' '}
                <strong>{formatPoints(auction.currentBidPoints)}</strong>.
              </p>
              <div className="auction-modal-actions">
                <button
                  className="auction-modal-cancel"
                  type="button"
                  onClick={() => setShowSellModal(false)}
                  disabled={isActing}
                >
                  Cancel
                </button>
                <button
                  className="auction-modal-confirm"
                  type="button"
                  onClick={confirmSell}
                  disabled={isActing}
                >
                  <Check size={15} aria-hidden="true" />
                  {activeAction === 'sell' ? 'Selling...' : 'Confirm sale'}
                </button>
              </div>
            </section>
          </div>
        )}

        {showUnsoldModal && currentPlayer && (
          <div className="auction-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.currentTarget === event.target) setShowUnsoldModal(false)
          }}>
            <section className="auction-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="unsold-modal-title">
              <button
                className="auction-modal-close"
                type="button"
                onClick={() => setShowUnsoldModal(false)}
                aria-label="Close confirmation"
              >
                <X size={18} aria-hidden="true" />
              </button>
              <span className="auction-modal-icon is-unsold"><SkipForward size={28} aria-hidden="true" /></span>
              <p className="admin-eyebrow">CONFIRM UNSOLD</p>
              <h2 id="unsold-modal-title">Mark {currentPlayer.name} unsold?</h2>
              <p>The player will be marked unsold and the auction will move to the next player.</p>
              <div className="auction-modal-actions">
                <button
                  className="auction-modal-cancel"
                  type="button"
                  onClick={() => setShowUnsoldModal(false)}
                  disabled={isActing}
                >
                  Cancel
                </button>
                <button
                  className="auction-modal-confirm is-unsold"
                  type="button"
                  onClick={confirmUnsold}
                  disabled={isActing}
                >
                  <SkipForward size={15} aria-hidden="true" />
                  {activeAction === 'unsold' ? 'Updating...' : 'Mark unsold'}
                </button>
              </div>
            </section>
          </div>
        )}

        {showResetModal && (
          <div className="auction-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.currentTarget === event.target) setShowResetModal(false)
          }}>
            <section className="auction-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="reset-modal-title">
              <button
                className="auction-modal-close"
                type="button"
                onClick={() => setShowResetModal(false)}
                aria-label="Close confirmation"
              >
                <X size={18} aria-hidden="true" />
              </button>
              <span className="auction-modal-icon is-unsold"><RotateCcw size={28} aria-hidden="true" /></span>
              <p className="admin-eyebrow">RESET AUCTION</p>
              <h2 id="reset-modal-title">Reset all auction results?</h2>
              <p>
                Sold, unsold, and current players will return to available. Team budgets and rosters will be restored to their starting state. Player and team profiles, photos, and assignments will be kept.
              </p>
              <div className="auction-modal-actions">
                <button
                  className="auction-modal-cancel"
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  disabled={isActing}
                >
                  Cancel
                </button>
                <button
                  className="auction-modal-confirm is-unsold"
                  type="button"
                  onClick={confirmReset}
                  disabled={isActing}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  {activeAction === 'reset' ? 'Resetting...' : 'Reset auction'}
                </button>
              </div>
            </section>
          </div>
        )}

        {showPointsModal && (
          <div className="auction-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.currentTarget === event.target) setShowPointsModal(false)
          }}>
            <section className="auction-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="points-modal-title">
              <button
                className="auction-modal-close"
                type="button"
                onClick={() => setShowPointsModal(false)}
                aria-label="Close confirmation"
              >
                <X size={18} aria-hidden="true" />
              </button>
              <span className="auction-modal-icon"><Shield size={28} aria-hidden="true" /></span>
              <p className="admin-eyebrow">APPLY POINT UPDATES</p>
              <h2 id="points-modal-title">Update auction rules and points?</h2>
              <p>
                Players will use a {AUCTION_OPENING_BID_POINTS.toLocaleString()}-point base value. Teams will use {AUCTION_TEAM_BUDGET_POINTS.toLocaleString()} points, with {AUCTION_OWNER_FEE_POINTS.toLocaleString()} deducted for an owner player, and rosters will allow {AUCTION_MIN_ROSTER_SIZE}-{AUCTION_MAX_ROSTER_SIZE} players.
              </p>
              <p>
                Existing records and auction progress are preserved. A current opening bid changes only when no team has bid.
              </p>
              <div className="auction-modal-actions">
                <button
                  className="auction-modal-cancel"
                  type="button"
                  onClick={() => setShowPointsModal(false)}
                  disabled={isActing}
                >
                  Cancel
                </button>
                <button
                  className="auction-modal-confirm"
                  type="button"
                  onClick={confirmApplyPointUpdates}
                  disabled={isActing}
                >
                  <Check size={15} aria-hidden="true" />
                  {activeAction === 'points' ? 'Updating...' : 'Apply updates'}
                </button>
              </div>
            </section>
          </div>
        )}

        <section className="auction-control-stats" aria-label="Auction summary">
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon"><UsersRound size={18} aria-hidden="true" /></span>
            <div><span>Players remaining</span><strong>{overview ? remainingCount : '—'}</strong></div>
          </article>
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon is-sold"><Check size={18} aria-hidden="true" /></span>
            <div><span>Players sold</span><strong>{overview ? soldCount : '—'}</strong></div>
          </article>
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon is-unsold"><SkipForward size={18} aria-hidden="true" /></span>
            <div><span>Players unsold</span><strong>{overview ? unsoldCount : '—'}</strong></div>
          </article>
          <article className="auction-control-stat">
            <span className="auction-control-stat-icon is-teams"><Shield size={18} aria-hidden="true" /></span>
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
                        : `${availablePlayers.length} available players · opening bid ${AUCTION_OPENING_BID_POINTS.toLocaleString()} pts · +${AUCTION_BID_INCREMENT_POINTS.toLocaleString()} pts through ${AUCTION_BID_INCREMENT_THRESHOLD_POINTS.toLocaleString()}, then +${AUCTION_BID_INCREMENT_AFTER_10000_POINTS.toLocaleString()} pts.`}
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
            <span>Teams need at least {AUCTION_MIN_ROSTER_SIZE} players and can have up to {AUCTION_MAX_ROSTER_SIZE}, including the icon player and participating owner.</span>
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
                  ? <img className="auction-current-player-icon" src={resolvePhotoUrl(currentPlayer.photoUrl)} alt={`${currentPlayer.name} profile`} />
                  : <span className="auction-current-player-icon" aria-hidden="true"><Gavel size={22} strokeWidth={1.8} /></span>}
                <div>
                  <h3>{currentPlayer.name}</h3>
                  <div className="auction-current-player-meta">
                    <span className={`auction-player-type is-${currentPlayerType.variant}`}>
                      {currentPlayerType.label}
                    </span>
                    <span className="auction-player-age">Age {currentPlayer.age ?? '—'}</span>
                  </div>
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
                <span className="admin-eyebrow">NOW BIDDING</span>
                <strong className="auction-current-bid">
                  {isActive ? formatPoints(auction.currentBidPoints) : '—'}
                </strong>
              </div>
              <div className="auction-leading-team">
                <span>Leading team</span>
                <strong>{currentTeam?.teamName || (isActive ? 'No bids yet' : '—')}</strong>
              </div>
            </div>
            {currentPlayer && (
              <p className="auction-opening-bid">
                <Info size={12} aria-hidden="true" />
                Opening bid: {formatPoints(currentPlayer.basePoints ?? AUCTION_OPENING_BID_POINTS)}
              </p>
            )}
          </div>

          <section className="auction-team-picker" aria-label="Select team to bid">
            {filteredTeams.length > 0 ? (
              <div className="auction-team-grid">
                {filteredTeams.map((team, index) => {
                  const eligible = isRunning && eligibleTeams.some((item) => item.id === team.id)
                  const isSelected = selectedTeam?.id === team.id
                  const rosterCount = Number(team.rosterCount || 0)
                  const maxRosterSize = AUCTION_MAX_ROSTER_SIZE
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
                        ? <img className="auction-team-option-photo" src={resolvePhotoUrl(team.photoUrl)} alt="" />
                        : <span className="auction-team-option-photo is-placeholder" aria-hidden="true">{team.teamName?.slice(0, 1).toUpperCase()}</span>}
                      <span className="auction-team-option-copy">
                        <strong>{team.teamName}</strong>
                        <small className="auction-team-option-budget">{formatPoints(team.remainingPoints)}</small>
                      </span>
                      <small className="auction-team-option-roster">{rosterCount}/{maxRosterSize} players</small>
                      <span className="auction-team-option-radio" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="auction-team-picker-empty">
                'Add a team before starting the auction.'
              </p>
            )}
            {isRunning && (
              <p className="auction-team-picker-hint">
                <Info size={12} aria-hidden="true" />
                {selectedTeam
                  ? `The next bid must leave ${formatPoints(getRosterReservePoints(selectedTeam))} reserved to reach the ${AUCTION_MIN_ROSTER_SIZE}-player minimum.`
                  : `Select a team to enable the next bid. Keep ${AUCTION_MINIMUM_PLAYER_BASE_POINTS.toLocaleString()} points for each player needed to reach ${AUCTION_MIN_ROSTER_SIZE}.`}
              </p>
            )}
          </section>
        </section>

        <section className="auction-bid-toolbar" aria-label="Auction actions">
          <div className="auction-next-bid">
            <span>Next bid</span>
            <strong>{formatPoints(nextBidPoints)}</strong>
            <small>
              +{getAuctionBidIncrement(auction.currentBidPoints).toLocaleString()} pts per bid
            </small>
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
          {isRunning && auction.previousBidTeamId !== undefined && (
            <button
              className="auction-undo-bid-button"
              type="button"
              onClick={() => void runAction(undoLastAuctionBid, 'Last bid undone.', 'undo')}
              disabled={isActing}
            >
              <Undo2 size={15} aria-hidden="true" />
              {activeAction === 'undo' ? 'Undoing...' : 'Undo last bid'}
            </button>
          )}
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
              <>
                <ol className="auction-upcoming-list">
                  {upcomingPlayers.slice(0, 4).map((player, index) => (
                    <li key={player.id}>
                      <span className="auction-upcoming-number">{String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <strong>{player.name}</strong>
                        <small>{player.playerType || 'Player'}</small>
                      </div>
                      <span className="auction-upcoming-bid">
                        <strong>{formatPoints(player.basePoints ?? AUCTION_OPENING_BID_POINTS)}</strong>
                        <small>Base bid</small>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="auction-panel-footer">
                  Showing {Math.min(4, upcomingPlayers.length)} of {upcomingPlayers.length} upcoming players
                </p>
              </>
            ) : (
              <p className="auction-panel-empty">{loadError && !overview
                ? 'Player queue is unavailable.'
                : auction.status === 'idle'
                  ? 'Players will appear here when the auction starts.'
                  : 'No upcoming players in the queue.'}</p>
            )}
          </section>

        </div>
      </main>
    </AdminShell>
  )
}
