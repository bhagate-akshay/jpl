import { useEffect, useMemo, useRef, useState } from 'react'
import { CircleCheck, CircleX } from 'lucide-react'
import './LiveAuctionScreen.css'

const FIREWORK_LOCATIONS = [
  { x: 430, y: 205, delay: '1.55s', className: 'is-impact' },
  { x: 260, y: 145, delay: '1.68s', className: 'is-left' },
  { x: 940, y: 110, delay: '1.78s', className: 'is-right' },
]

const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

export default function AuctionResultAnimation({ players, teams }) {
  const [soldCelebration, setSoldCelebration] = useState(null)
  const [unsoldNotice, setUnsoldNotice] = useState(null)
  const previousPlayersRef = useRef(new Map())
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams])

  useEffect(() => {
    const previousPlayers = previousPlayersRef.current
    const soldPlayer = players.find((player) => {
      const previousPlayer = previousPlayers.get(player.id)
      return previousPlayer?.status === 'auctioning' && player.status === 'sold'
    })
    const unsoldPlayer = players.find((player) => {
      const previousPlayer = previousPlayers.get(player.id)
      return previousPlayer?.status === 'auctioning' && player.status === 'unsold'
    })

    previousPlayersRef.current = new Map(players.map((player) => [player.id, player]))
    if (soldPlayer) {
      setUnsoldNotice(null)
      setSoldCelebration({
        player: soldPlayer,
        team: teamsById.get(soldPlayer.teamId),
      })
    } else if (unsoldPlayer) {
      setSoldCelebration(null)
      setUnsoldNotice(unsoldPlayer)
    }
  }, [players, teamsById])

  useEffect(() => {
    if (!soldCelebration) return undefined
    const timeoutId = window.setTimeout(() => setSoldCelebration(null), 4200)
    return () => window.clearTimeout(timeoutId)
  }, [soldCelebration])

  useEffect(() => {
    if (!unsoldNotice) return undefined
    const timeoutId = window.setTimeout(() => setUnsoldNotice(null), 3600)
    return () => window.clearTimeout(timeoutId)
  }, [unsoldNotice])

  return (
    <>
      {soldCelebration && (
        <div className="live-screen-sold-celebration" role="status" aria-live="assertive">
          <svg className="live-screen-cricket-hit" viewBox="0 0 1200 700" aria-hidden="true">
            <defs>
              <linearGradient id="batWood" x1="0" x2="1">
                <stop offset="0" stopColor="#a96534" />
                <stop offset=".48" stopColor="#f1c58a" />
                <stop offset="1" stopColor="#9e5d31" />
              </linearGradient>
              <radialGradient id="ballRed" cx=".32" cy=".28" r=".8">
                <stop offset="0" stopColor="#ff806d" />
                <stop offset=".55" stopColor="#d84b3f" />
                <stop offset="1" stopColor="#7d201b" />
              </radialGradient>
              <filter id="impactGlow">
                <feGaussianBlur stdDeviation="10" />
              </filter>
            </defs>
            <g className="live-screen-bat">
              <rect x="-12" y="44" width="46" height="130" rx="12" fill="url(#batWood)" stroke="#70401f" strokeWidth="3" />
              <rect x="0" y="0" width="22" height="44" rx="9" fill="#d84b3f" />
              <path d="M-5 62 L27 62" stroke="#f6dda9" strokeWidth="3" opacity=".7" />
              <path d="M-5 78 L27 78" stroke="#8b502c" strokeWidth="2" opacity=".45" />
            </g>
            <circle className="live-screen-ball" cx="0" cy="0" r="24" fill="url(#ballRed)" />
            <path className="live-screen-ball-seam" d="M-9-19 Q12-2 -9 19" />
            <circle className="live-screen-hit-burst" cx="0" cy="0" r="28" fill="none" stroke="#ffd54f" strokeWidth="8" filter="url(#impactGlow)" />
            <circle className="live-screen-hit-core" cx="0" cy="0" r="10" fill="#fff6be" />
            {FIREWORK_LOCATIONS.map((location) => (
              <g
                className={`live-screen-fireworks ${location.className}`}
                key={location.className}
                style={{ '--firework-delay': location.delay }}
              >
                {Array.from({ length: 24 }, (_, index) => (
                  <circle
                    key={index}
                    cx={location.x}
                    cy={location.y}
                    r={index % 3 === 0 ? 5 : 3}
                    fill={index % 4 === 0 ? '#ffd54f' : index % 4 === 1 ? '#ff7a59' : index % 4 === 2 ? '#fff' : '#69d98a'}
                    style={{ '--firework-angle': `${index * 15}deg`, '--firework-distance': `${70 + (index % 5) * 14}px` }}
                  />
                ))}
              </g>
            ))}
          </svg>
          <div className="live-screen-sold-card">
            <CircleCheck size={42} aria-hidden="true" />
            <p>SOLD</p>
            <h1>{soldCelebration.player.name}</h1>
            <span>to</span>
            <strong>{soldCelebration.team?.teamName || 'Winning team'}</strong>
            <b>{formatPoints(soldCelebration.player.soldFor)}</b>
          </div>
        </div>
      )}
      {unsoldNotice && (
        <div className="live-screen-unsold-warning" role="status" aria-live="assertive">
          <div className="live-screen-unsold-pulse" aria-hidden="true" />
          <svg className="live-screen-unsold-wickets" viewBox="0 0 1200 700" aria-hidden="true">
            <g className="live-screen-stumps">
              <rect className="live-screen-stump-left" x="565" y="110" width="18" height="180" rx="9" fill="#f3cf91" />
              <rect className="live-screen-stump-middle" x="591" y="110" width="18" height="180" rx="9" fill="#f3cf91" />
              <rect className="live-screen-stump-right" x="617" y="110" width="18" height="180" rx="9" fill="#f3cf91" />
              <rect className="live-screen-bail live-screen-bail-left" x="568" y="102" width="64" height="10" rx="5" fill="#ffd54f" />
            </g>
            <circle className="live-screen-unsold-ball" cx="0" cy="0" r="24" fill="#d84b3f" />
            <path className="live-screen-unsold-ball-seam" d="M-9-19 Q12-2 -9 19" />
            <circle className="live-screen-unsold-impact" cx="600" cy="205" r="24" fill="none" stroke="#ffd54f" strokeWidth="8" />
          </svg>
          <div className="live-screen-unsold-card">
            <CircleX size={48} aria-hidden="true" />
            <p>UNSOLD</p>
            <h1>{unsoldNotice.name}</h1>
            <strong>Player remains unsold</strong>
            <span>Moving to the next player</span>
          </div>
        </div>
      )}
    </>
  )
}
