import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, CircleDollarSign, Plus, Search, Shield, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import AdminShell from '../../components/AdminShell'
import TablePagination, { TABLE_PAGE_SIZE } from '../../components/TablePagination'
import { getPublicPlayers } from '../../services/playerService'
import { getTeams } from '../../services/teamService'
import { AUCTION_OPENING_BID_POINTS, AUCTION_TEAM_BUDGET_POINTS } from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { PLAYER_TYPE_LABELS } from '../../utils/playerTypePresentation'
import './AdminDashboard.css'

function getStatusLabel(player) {
  if (player.status === 'icon' || player.isIconPlayer) return 'Icon player'
  if (player.status === 'owner' || player.isTeamOwner) return 'Team owner'
  if (player.status === 'available') return 'Available'
  return player.status || 'Registered'
}

export default function AdminDashboard() {
  const [players, setPlayers] = useState([])
  const [teams, setTeams] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [loadError, setLoadError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isMounted = true
    Promise.all([getPublicPlayers(), getTeams()])
      .then(([playerResult, teamResult]) => {
        if (!isMounted) return
        setPlayers(playerResult)
        setTeams(teamResult)
      })
      .catch((error) => {
        console.error('Could not load admin dashboard data:', error)
        if (isMounted) setLoadError('Could not load dashboard data. Check your admin access and refresh the page.')
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const filteredPlayers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return players

    return players.filter((player) =>
      [player.name, player.playerType, player.status]
        .some((value) => String(value || '').toLowerCase().includes(query)),
    )
  }, [players, searchTerm])

  const pageCount = Math.max(1, Math.ceil(filteredPlayers.length / TABLE_PAGE_SIZE))
  const visiblePage = Math.min(currentPage, pageCount)
  const visiblePlayers = filteredPlayers.slice(
    (visiblePage - 1) * TABLE_PAGE_SIZE,
    visiblePage * TABLE_PAGE_SIZE,
  )
  const availablePlayers = players.filter((player) => player.status === 'available').length

  return (
    <AdminShell>
      <main className="admin-dashboard-content">
        <div className="admin-dashboard-heading">
          <div>
            <p className="admin-eyebrow">OVERVIEW</p>
            <h1>Dashboard</h1>
            <p className="admin-dashboard-intro">Your auction workspace at a glance. Manage players and teams from here.</p>
          </div>
          <Link className="admin-primary-action" to="/admin/players">
            <Plus size={17} strokeWidth={2.2} aria-hidden="true" />
            <span>Add player</span>
          </Link>
        </div>

        {loadError && <p className="admin-dashboard-error" role="alert">{loadError}</p>}

        <section className="admin-dashboard-stats" aria-label="Auction summary">
          <article className="admin-stat-card">
            <span className="admin-stat-icon admin-stat-icon-orange"><UsersRound size={19} strokeWidth={1.8} aria-hidden="true" /></span>
            <div className="admin-stat-details">
              <span>Total players</span>
              <strong>{isLoading ? '—' : players.length}</strong>
              <small>Registered in the auction pool</small>
            </div>
          </article>
          <article className="admin-stat-card">
            <span className="admin-stat-icon admin-stat-icon-green"><CircleDollarSign size={19} strokeWidth={1.8} aria-hidden="true" /></span>
            <div className="admin-stat-details">
              <span>Available players</span>
              <strong>{isLoading ? '—' : availablePlayers}</strong>
              <small>Ready to be assigned or auctioned</small>
            </div>
          </article>
          <article className="admin-stat-card">
            <span className="admin-stat-icon admin-stat-icon-gold"><Shield size={19} strokeWidth={1.8} aria-hidden="true" /></span>
            <div className="admin-stat-details">
              <span>Teams registered</span>
              <strong>{isLoading ? '—' : teams.length}</strong>
              <small>Each team starts with {AUCTION_TEAM_BUDGET_POINTS.toLocaleString()} points</small>
            </div>
          </article>
        </section>

        <section className="admin-dashboard-panel" aria-labelledby="dashboard-player-list">
          <header className="admin-dashboard-panel-header">
            <div>
              <p className="admin-eyebrow">AUCTION ROSTER</p>
              <h2 id="dashboard-player-list">Players</h2>
              <p className="admin-panel-description">Review player profiles and keep your auction list up to date.</p>
            </div>
            <div className="admin-panel-actions">
              {!isLoading && players.length > 0 && (
                <label className="admin-player-search">
                  <Search size={15} strokeWidth={1.8} aria-hidden="true" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(event) => {
                      setSearchTerm(event.target.value)
                      setCurrentPage(1)
                    }}
                    placeholder="Search players"
                    aria-label="Search players"
                  />
                </label>
              )}
              <Link className="admin-panel-link" to="/admin/players">
                Manage players <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </header>

          {isLoading ? (
            <div className="admin-dashboard-state">Loading players...</div>
          ) : loadError ? (
            <div className="admin-dashboard-state admin-dashboard-state-error">{loadError}</div>
          ) : players.length === 0 ? (
            <div className="admin-dashboard-empty">
              <span className="admin-empty-icon"><UsersRound size={22} strokeWidth={1.7} aria-hidden="true" /></span>
              <h3>No players yet</h3>
              <p>Add your first player to start building the auction list.</p>
              <Link className="admin-empty-action" to="/admin/players">
                <Plus size={15} aria-hidden="true" /> Add first player
              </Link>
            </div>
          ) : filteredPlayers.length === 0 ? (
            <div className="admin-dashboard-state">No players match “{searchTerm}”.</div>
          ) : (
            <div className="admin-dashboard-table-wrap">
              <table className="admin-dashboard-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Player type</th>
                    <th>Age</th>
                    <th>Opening bid</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePlayers.map((player) => (
                    <tr key={player.id}>
                      <td>
                        <span className="admin-dashboard-player">
                          {player.photoUrl
                            ? <img src={resolvePhotoUrl(player.photoUrl)} alt="" />
                            : <span className="admin-dashboard-player-placeholder">{player.name?.slice(0, 1).toUpperCase()}</span>}
                          <strong>{player.name}</strong>
                        </span>
                      </td>
                      <td>{PLAYER_TYPE_LABELS[player.playerType] || player.playerType || '—'}</td>
                      <td>{player.age ?? '—'}</td>
                      <td>{(player.basePoints ?? AUCTION_OPENING_BID_POINTS).toLocaleString()} pts</td>
                      <td>
                        <span className={`admin-dashboard-status ${player.status === 'available' ? 'is-available' : ''}`}>
                          {getStatusLabel(player)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!isLoading && !loadError && filteredPlayers.length > 0 && (
            <TablePagination
              currentPage={visiblePage}
              itemLabel="players"
              onPageChange={setCurrentPage}
              totalItems={filteredPlayers.length}
            />
          )}
        </section>
      </main>
    </AdminShell>
  )
}
