import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, CircleX, Gavel, Trophy, UsersRound } from 'lucide-react'
import { subscribeAuctionOverview } from '../../services/auctionService'
import AuctionResultAnimation from './AuctionResultAnimation'
import { getAuctionBidIncrement } from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './LiveAuctionScreen.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

export default function LiveAuctionScreen() {
  const [overview, setOverview] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => subscribeAuctionOverview(
    (result) => {
      setOverview(result)
      setErrorMessage('')
    },
    (error) => {
      console.error('Could not load the live auction screen:', error)
      setErrorMessage('Live auction data is temporarily unavailable.')
    },
  ), [])

  const auction = overview?.auction || { status: 'idle' }
  const players = overview?.players || EMPTY_LIST
  const teams = overview?.teams || EMPTY_LIST
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players])
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams])
  const currentPlayer = playersById.get(auction.currentPlayerId)
  const leadingTeam = teamsById.get(auction.currentTeamId)
  const currentPlayerType = currentPlayer
    ? getPlayerTypePresentation(currentPlayer.playerType)
    : null
  const isActive =   auction.status === 'running' || auction.status === 'paused'
  const soldCount = players.filter((player) => player.status === 'sold').length
  const unsoldCount = players.filter((player) => player.status === 'unsold').length
  const queuedPlayerCount = players.filter((player) => player.status === 'available').length
  const remainingCount = auction.remainingPlayerIds
    ? auction.remainingPlayerIds.length + (currentPlayer ? 1 : 0)
    : players.filter((player) => player.status === 'available').length

  return (
    <main className="live-screen">
      <AuctionResultAnimation players={players} teams={teams} />
      <section className="live-screen-stage" aria-label="Current player bidding">
        {errorMessage ? (
          <div className="live-screen-empty">
            <Gavel size={72} strokeWidth={1.2} aria-hidden="true" />
            <h1>Live auction unavailable</h1>
            <p>{errorMessage}</p>
          </div>
        ) : currentPlayer ? (
          <>
            <div className="live-screen-live-layout">
              <section className="live-screen-overview" aria-label="Auction overview">
                <section className="live-screen-reference-stats" aria-label="Auction progress">
                  <article>
                    <span><UsersRound size={24} aria-hidden="true" /></span>
                    <div><strong>{overview ? remainingCount : '—'}</strong><small>Players Remaining</small></div>
                  </article>
                  <article>
                    <span><CircleCheck size={24} aria-hidden="true" /></span>
                    <div><strong>{overview ? soldCount : '—'}</strong><small>Players Sold</small></div>
                  </article>
                  <article>
                    <span><CircleX size={24} aria-hidden="true" /></span>
                    <div><strong>{overview ? unsoldCount : '—'}</strong><small>Players Unsold</small></div>
                  </article>
                </section>
              </section>
              <div className="live-screen-feature-grid">
                <div className="live-screen-player">
                  <div className="live-screen-player-identity">
                    <div className="live-screen-photo-frame">
                      {currentPlayer.photoUrl
                        ? <img src={resolvePhotoUrl(currentPlayer.photoUrl)} alt={`${currentPlayer.name} profile`} />
                        : <span>{currentPlayer.name?.slice(0, 1).toUpperCase()}</span>}
                    </div>
                  </div>
                  <div className="live-screen-player-info">
                    <p>NOW BIDDING</p>
                    <h1>{currentPlayer.name}</h1>
                    <div className="live-screen-player-meta">
                      <span>{currentPlayerType?.label || 'Player'}</span>
                      <span>Age {currentPlayer.age ?? '—'}</span>
                    </div>
                    <div className="live-screen-current-bid">
                      <div className="live-screen-bidding-heading">
                        <p>CURRENT BID</p>
                        {auction.status !== 'running' && (
                          <span className={`live-screen-status is-${auction.status}`}>
                            <i aria-hidden="true" />
                            {auction.status === 'paused' ? 'Paused' : 'Waiting'}
                          </span>
                        )}
                      </div>
                      <div className="live-screen-current-bid-value">
                        <strong>
                          {isActive ? Number(auction.currentBidPoints || 0).toLocaleString() : '—'}
                          {isActive && <small> pts</small>}
                        </strong>
                        {leadingTeam?.photoUrl && (
                          <img
                            src={resolvePhotoUrl(leadingTeam.photoUrl)}
                            alt={`${leadingTeam.teamName} logo`}
                          />
                        )}
                      </div>
                    </div>
                    <div className="live-screen-auction-details">
                      <div className="live-screen-leading">
                        <span className="live-screen-leading-icon"><UsersRound size={20} aria-hidden="true" /></span>
                        <div>
                          <small>LEADING TEAM</small>
                          <b>{leadingTeam?.teamName || (isActive ? 'No bids yet' : '—')}</b>
                          {leadingTeam && (
                            <span className="live-screen-leading-purse">
                              {formatPoints(leadingTeam.remainingPoints)} remaining
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="live-screen-next">
                        <span className="live-screen-leading-icon"><Trophy size={20} aria-hidden="true" /></span>
                        <span>
                          <small>NEXT BID INCREASE</small>
                          <b>{getAuctionBidIncrement(auction.currentBidPoints).toLocaleString()} pts</b>
                        </span>
                      </div>
                    </div>
                    {auction.status === 'paused' && (
                      <span className="live-screen-paused">Bidding is paused</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : overview && auction.status === 'idle' ? (
          <div className="live-screen-pre-auction">
            <div className="live-screen-pre-auction-copy">
              <p className="live-screen-pre-auction-eyebrow">JAIN PREMIER LEAGUE | VEER SEVA DAL NANDANI</p>
              <h1>The auction starts here.</h1>
            </div>
            <div className="live-screen-pre-auction-stats" role="group" aria-label="Auction details">
              <article>
                <UsersRound size={26} aria-hidden="true" />
                <div><strong>{queuedPlayerCount}</strong><span>Players ready</span></div>
              </article>
              <div className="live-screen-pre-auction-art">
                <div className="live-screen-pre-auction-orbit">
                  <span>
                    <img
                      className="live-screen-pre-auction-logo"
                      src={resolvePhotoUrl('/assets/teams/jpl.png')}
                      alt="Jain Premier League logo"
                    />
                  </span>
                </div>
                <i className="live-screen-pre-auction-ball" aria-hidden="true" />
                <i className="live-screen-pre-auction-spark live-screen-pre-auction-spark-one" aria-hidden="true" />
                <i className="live-screen-pre-auction-spark live-screen-pre-auction-spark-two" aria-hidden="true" />
              </div>
              <article>
                <Trophy size={26} aria-hidden="true" />
                <div><strong>{teams.length}</strong><span>Teams competing</span></div>
              </article>
            </div>
          </div>
        ) : (
          <div className="live-screen-empty">
            <Gavel size={72} strokeWidth={1.2} aria-hidden="true" />
            <h1>{overview ? 'Waiting for the next player' : 'Loading live auction...'}</h1>
            <p>{overview ? 'The current player will appear here as soon as bidding starts.' : 'Connecting to live auction data.'}</p>
          </div>
        )}
      </section>

    </main>
  )
}
