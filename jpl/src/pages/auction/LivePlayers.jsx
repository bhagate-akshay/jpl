import { useEffect, useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import PlayerPhotoModal from '../../components/PlayerPhotoModal'
import { subscribeAuctionOverview } from '../../services/auctionService'
import { AUCTION_OPENING_BID_POINTS } from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './LiveAuction.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`
const PAGE_SIZE = 10

export default function LivePlayers() {
  const [overview, setOverview] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedPlayer, setSelectedPlayer] = useState(null)

  useEffect(() => subscribeAuctionOverview(
    (result) => {
      setOverview(result)
      setErrorMessage('')
    },
    (error) => {
      console.error('Could not load players:', error)
      setErrorMessage('The player list could not be loaded. Check the connection and try again.')
    },
  ), [])

  const players = overview?.players || EMPTY_LIST
  const query = searchTerm.trim().toLowerCase()
  const visiblePlayers = players.filter((player) =>
    [player.name, player.playerType, player.status]
      .some((value) => String(value || '').toLowerCase().includes(query)),
  )
  const pageCount = Math.max(1, Math.ceil(visiblePlayers.length / PAGE_SIZE))
  const safeCurrentPage = Math.min(currentPage, pageCount)
  const pagePlayers = visiblePlayers.slice(
    (safeCurrentPage - 1) * PAGE_SIZE,
    safeCurrentPage * PAGE_SIZE,
  )

  return (
    <main className="live-auction-page">
      <header className="live-auction-header">
        <Link className="live-auction-brand" to="/auction/live">
          <span className="live-auction-brand-mark"><ArrowLeft size={20} aria-hidden="true" /></span>
          <strong>Cricket Auction</strong>
        </Link>
        <span className="live-auction-header-label">PLAYER LIST</span>
      </header>

      <div className="live-auction-content live-team-details-content">
        <Link className="live-team-back-link" to="/auction/live">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to live board
        </Link>

        <section className="live-team-profile live-players-profile">
          <div>
            <p className="live-auction-eyebrow">AUCTION PLAYERS</p>
            <h1>Players list</h1>
            <p>{overview ? `${players.length} registered players` : 'Loading registered players...'}</p>
          </div>
        </section>

        {errorMessage && <p className="live-auction-error" role="alert">{errorMessage}</p>}

        <section className="live-team-roster-panel" aria-labelledby="live-players-heading">
          <div className="live-team-roster-heading">
            <div>
              <p className="live-auction-eyebrow">ALL PLAYERS</p>
              <h2 id="live-players-heading">Player details</h2>
            </div>
            <label className="live-players-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Search players..."
                aria-label="Search players"
              />
            </label>
          </div>

          {!overview && !errorMessage ? (
            <p className="live-auction-empty-roster">Loading players...</p>
          ) : visiblePlayers.length > 0 ? (
            <div className="live-team-roster-list">
              {pagePlayers.map((player) => {
                const playerType = getPlayerTypePresentation(player.playerType)
                return (
                  <article
                    className="live-team-player live-player-trigger"
                    key={player.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`View ${player.name}'s photo and details`}
                    onClick={() => {
                      setSelectedPlayer(player)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setSelectedPlayer(player)
                      }
                    }}
                  >
                    {player.photoUrl
                      ? <img src={resolvePhotoUrl(player.photoUrl)} alt={`${player.name} profile`} />
                      : <span className="live-team-player-placeholder">{player.name?.slice(0, 1).toUpperCase()}</span>}
                    <div className="live-team-player-copy">
                      <strong>{player.name}</strong>
                      <span>{playerType.label} · Age {player.age ?? '—'}</span>
                      <small className={`live-player-status is-${player.status || 'available'}`}>
                        {player.status || 'available'}
                      </small>
                    </div>
                    <strong className="live-team-player-points">
                      {formatPoints(player.basePoints ?? AUCTION_OPENING_BID_POINTS)}
                    </strong>
                  </article>
                )
              })}
            </div>
          ) : (
            <p className="live-auction-empty-roster">
              {query ? 'No players match your search.' : 'No players are registered.'}
            </p>
          )}
          {visiblePlayers.length > 0 && (
            <nav className="live-players-pagination" aria-label="Player list pagination">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={safeCurrentPage === 1}
              >
                Previous
              </button>
              <span>
                Page {safeCurrentPage} of {pageCount}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                disabled={safeCurrentPage === pageCount}
              >
                Next
              </button>
            </nav>
          )}
        </section>
      </div>
      {selectedPlayer && (
        <PlayerPhotoModal player={selectedPlayer} onClose={setSelectedPlayer} />
      )}
    </main>
  )
}
