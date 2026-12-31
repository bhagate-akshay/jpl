import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, CircleX, Gavel, Trophy, UsersRound } from 'lucide-react'
import { subscribeAuctionOverview } from '../../services/auctionService'
import AuctionResultAnimation from './AuctionResultAnimation'
import {
  AUCTION_OPENING_BID_POINTS,
  getAuctionBidIncrement,
} from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import './LiveAuctionScreen.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

function AuctionLeagueTitle({ className }) {
  return (
    <p className={className}>
      <span className="is-red">JAIN</span>{' '}
      <span className="is-yellow">PREMIER</span>{' '}
      <span className="is-white">LEAGUE</span>{' '}
      <span className="is-white">·</span>{' '}
      <span className="is-green">NANDANI</span>{' '}
      <span className="is-blue">SEASON - 1</span>
    </p>
  )
}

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
            <div className="live-screen-feature-grid">
              <div className="live-screen-player">
                <AuctionLeagueTitle className="live-screen-league-title live-screen-active-league" />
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
                  <div className="live-screen-base">
                    <small>BASE PRICE</small>
                    <strong>{formatPoints(currentPlayer.basePoints ?? AUCTION_OPENING_BID_POINTS)}</strong>
                  </div>
                </div>
              </div>

              <div className="live-screen-bidding">
                <div className="live-screen-bidding-heading">
                  <p>CURRENT BID</p>
                  <span className={`live-screen-status is-${auction.status}`}>
                    <i aria-hidden="true" />
                    {auction.status === 'running' ? 'Live now' : auction.status === 'paused' ? 'Paused' : 'Waiting'}
                  </span>
                </div>
                <strong>
                  {isActive ? Number(auction.currentBidPoints || 0).toLocaleString() : '—'}
                  {isActive && <small> pts</small>}
                </strong>
                <div className="live-screen-leading">
                  <span className="live-screen-leading-icon"><UsersRound size={24} aria-hidden="true" /></span>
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
                  <span className="live-screen-leading-icon"><Trophy size={24} aria-hidden="true" /></span>
                  <span>
                    <small>NEXT BID INCREASE</small>
                    <b>{getAuctionBidIncrement(auction.currentBidPoints).toLocaleString()} pts</b>
                  </span>
                </div>
                {auction.status === 'paused' && (
                  <span className="live-screen-paused">Bidding is paused</span>
                )}
              </div>
            </div>
            <section className="live-screen-overview" aria-labelledby="live-screen-overview-heading">
              <h2 id="live-screen-overview-heading">Auction overview</h2>
              <section className="live-screen-reference-stats" aria-label="Auction progress">
                <article>
                  <span><UsersRound size={34} aria-hidden="true" /></span>
                  <div><strong>{overview ? remainingCount : '—'}</strong><small>Players Remaining</small></div>
                </article>
                <article>
                  <span><CircleCheck size={34} aria-hidden="true" /></span>
                  <div><strong>{overview ? soldCount : '—'}</strong><small>Players Sold</small></div>
                </article>
                <article>
                  <span><CircleX size={34} aria-hidden="true" /></span>
                  <div><strong>{overview ? unsoldCount : '—'}</strong><small>Players Unsold</small></div>
                </article>
                <article>
                  <span><Trophy size={34} aria-hidden="true" /></span>
                  <div><strong>{overview ? teams.length : '—'}</strong><small>Teams</small></div>
                </article>
              </section>
            </section>
          </>
        ) : overview && auction.status === 'idle' ? (
          <div className="live-screen-pre-auction">
            <AuctionLeagueTitle className="live-screen-league-title live-screen-pre-auction-league" />
            <div className="live-screen-pre-auction-copy">
              <p className="live-screen-pre-auction-eyebrow">THE BIDDING BATTLE IS ALMOST HERE</p>
              <h1>The auction floor is ready.</h1>
              <p className="live-screen-pre-auction-description">
                Teams are set and players are waiting. Stay tuned — the first player is up as soon as bidding begins.
              </p>
              <div className="live-screen-pre-auction-stats" aria-label="Auction details">
                <article>
                  <UsersRound size={18} aria-hidden="true" />
                  <div><strong>{queuedPlayerCount}</strong><span>Players ready</span></div>
                </article>
                <article>
                  <Trophy size={18} aria-hidden="true" />
                  <div><strong>{teams.length}</strong><span>Teams competing</span></div>
                </article>
                <article>
                  <Gavel size={18} aria-hidden="true" />
                  <div><strong>{formatPoints(AUCTION_OPENING_BID_POINTS)}</strong><span>Opening bid</span></div>
                </article>
              </div>
            </div>
            <div className="live-screen-pre-auction-art" aria-hidden="true">
              <div className="live-screen-pre-auction-orbit">
                <span><Trophy size={56} strokeWidth={1.4} /></span>
              </div>
              <i className="live-screen-pre-auction-ball" />
              <i className="live-screen-pre-auction-spark live-screen-pre-auction-spark-one" />
              <i className="live-screen-pre-auction-spark live-screen-pre-auction-spark-two" />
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
