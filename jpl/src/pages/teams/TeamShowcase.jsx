import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getTeams } from '../../services/teamService'
import { resolvePhotoUrl } from '../../utils/importValidation'
import './TeamShowcase.css'

const SLIDE_DURATION = 5000

export default function TeamShowcase() {
  const [teams, setTeams] = useState([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(true)
  const [failedImageTeamId, setFailedImageTeamId] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const team = teams[activeIndex]

  useEffect(() => {
    let isMounted = true

    getTeams()
      .then((result) => {
        if (isMounted) setTeams(result)
      })
      .catch((error) => {
        console.error('Could not load teams for the team showcase:', error)
        if (isMounted) setErrorMessage('Teams could not be loaded. Check your connection and try again.')
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    if (!isPlaying || teams.length < 2) return undefined

    const intervalId = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % teams.length)
    }, SLIDE_DURATION)

    return () => window.clearInterval(intervalId)
  }, [isPlaying, teams.length])

  const showTeam = (index) => {
    setActiveIndex((index + teams.length) % teams.length)
  }

  return (
    <main className="live-auction-page team-showcase-page">
      <header className="live-auction-header">
        <Link className="live-auction-brand" to="/auction/live">
          <span className="live-auction-brand-mark"><ArrowLeft size={20} aria-hidden="true" /></span>
          <strong>Cricket Auction</strong>
        </Link>
        <span className="live-auction-header-label">JPL TEAMS</span>
      </header>

      <section className="team-showcase" aria-label="JPL team slideshow">
        <div className="team-showcase-heading">
          <p className="live-auction-eyebrow"><Trophy size={14} aria-hidden="true" /> THE LINEUP</p>
          <h1>Meet the teams</h1>
          <p>{teams.length
            ? `${teams.length} teams. One trophy. Get to know the challengers.`
            : 'Get to know the challengers for the JPL trophy.'}</p>
        </div>

        {errorMessage && <p className="live-auction-error" role="alert">{errorMessage}</p>}
        {isLoading && <p className="team-showcase-status">Loading teams...</p>}
        {!isLoading && !errorMessage && teams.length === 0 && (
          <p className="team-showcase-status">No teams have been added yet.</p>
        )}

        {team && (
          <div className="team-showcase-stage">
            <button
              className="team-showcase-arrow team-showcase-previous"
              type="button"
              onClick={() => showTeam(activeIndex - 1)}
              aria-label="Previous team"
              disabled={teams.length < 2}
            >
              <ChevronLeft size={24} aria-hidden="true" />
            </button>

            <article className="team-showcase-slide" key={team.id} aria-live="polite">
              <div className="team-showcase-logo-wrap">
                {team.photoUrl && failedImageTeamId !== team.id
                  ? (
                    <img
                      className="team-showcase-logo"
                      src={resolvePhotoUrl(team.photoUrl)}
                      alt={`${team.teamName} logo`}
                      onError={() => setFailedImageTeamId(team.id)}
                    />
                  )
                  : null}
                <span
                  className="team-showcase-logo-fallback"
                  hidden={Boolean(team.photoUrl) && failedImageTeamId !== team.id}
                  aria-hidden="true"
                >
                  {team.teamName?.slice(0, 1).toUpperCase()}
                </span>
              </div>
              <p className="team-showcase-number">
                TEAM {String(activeIndex + 1).padStart(2, '0')} <span>/ {String(teams.length).padStart(2, '0')}</span>
              </p>
              <h2>{team.teamName}</h2>
            </article>

            <button
              className="team-showcase-arrow team-showcase-next"
              type="button"
              onClick={() => showTeam(activeIndex + 1)}
              aria-label="Next team"
              disabled={teams.length < 2}
            >
              <ChevronRight size={24} aria-hidden="true" />
            </button>
          </div>
        )}

        {teams.length > 1 && (
          <div className="team-showcase-controls">
            <div className="team-showcase-pagination" aria-label="Choose a team">
              {teams.map((item, index) => (
                <button
                  key={item.id}
                  className={`team-showcase-dot${index === activeIndex ? ' is-active' : ''}`}
                  type="button"
                  onClick={() => showTeam(index)}
                  aria-label={`Show ${item.teamName}`}
                  aria-current={index === activeIndex ? 'true' : undefined}
                />
              ))}
            </div>
            <button
              className="team-showcase-play"
              type="button"
              onClick={() => setIsPlaying((playing) => !playing)}
              aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
            >
              {isPlaying
                ? <Pause size={16} fill="currentColor" aria-hidden="true" />
                : <Play size={16} fill="currentColor" aria-hidden="true" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
