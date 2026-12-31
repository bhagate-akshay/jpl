import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CircleDollarSign, Download, UsersRound } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { jsPDF } from 'jspdf'
import AdminShell from '../../components/AdminShell'
import { subscribeAuctionOverview } from '../../services/auctionService'
import { getPlayers } from '../../services/playerService'
import { AUCTION_MAX_ROSTER_SIZE, AUCTION_MIN_ROSTER_SIZE } from '../../utils/auctionRules'
import { resolvePhotoUrl } from '../../utils/importValidation'
import { getPlayerTypePresentation } from '../../utils/playerTypePresentation'
import '../auction/LiveAuction.css'

const EMPTY_LIST = []
const formatPoints = (points) => `${Number(points || 0).toLocaleString()} pts`

function safePdfFilename(teamName) {
  const name = String(teamName || 'team')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${name || 'team'}-team-details.pdf`
}

export default function AdminTeamDetails() {
  const { teamId } = useParams()
  const [overview, setOverview] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [isExporting, setIsExporting] = useState(false)
  const [playerContacts, setPlayerContacts] = useState({})

  useEffect(() => subscribeAuctionOverview(
    (result) => {
      setOverview(result)
      setErrorMessage('')
    },
    (error) => {
      console.error('Could not load admin team details:', error)
      setErrorMessage('Team details could not be loaded. Check the connection and try again.')
    },
  ), [])

  useEffect(() => {
    let isMounted = true
    getPlayers()
      .then((result) => {
        if (!isMounted) return
        setPlayerContacts(Object.fromEntries(
          result.map((player) => [player.id, player.contact || '-']),
        ))
      })
      .catch((error) => {
        console.error('Could not load player contacts for team export:', error)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const players = overview?.players || EMPTY_LIST
  const teams = overview?.teams || EMPTY_LIST
  const team = teams.find((item) =>
    item.id === teamId || item.id === decodeURIComponent(teamId),
  )
  const playersById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players],
  )
  const ownerPlayer = team?.ownerPlayerId ? playersById.get(team.ownerPlayerId) : null
  const iconPlayer = team?.iconPlayerId ? playersById.get(team.iconPlayerId) : null
  const rosterPlayers = (team?.rosterPlayerIds || [])
    .map((playerId) => playersById.get(playerId))
    .filter(Boolean)
  const rosterCount = Number(team?.rosterCount ?? rosterPlayers.length)
  const spentPoints = Number(team?.spentPoints || 0) + Number(team?.ownerFeePoints || 0)

  const exportTeamPdf = () => {
    if (!team) return

    setIsExporting(true)
    try {
      const document = new jsPDF()
      const pageWidth = document.internal.pageSize.getWidth()
      const pageHeight = document.internal.pageSize.getHeight()
      const margin = 16
      const tableWidth = pageWidth - margin * 2
      const columns = [
        { label: 'Name', width: 45 },
        { label: 'Type', width: 25 },
        { label: 'T-Size', width: 18 },
        { label: 'Role', width: 20 },
        { label: 'Spent pts', width: 20 },
        { label: 'Contact', width: 28 },
        { label: 'Age', width: tableWidth - 45 - 25 - 18 - 20 - 20 - 28 },
      ]
      let y = 22

      const ensureSpace = (height = 8) => {
        if (y + height <= pageHeight - 16) return
        document.addPage()
        y = 22
      }

      const writeLine = (text, options = {}) => {
        const fontSize = options.fontSize || 11
        const lineHeight = fontSize * 0.45
        document.setFontSize(fontSize)
        document.setFont('helvetica', options.bold ? 'bold' : 'normal')
        const lines = document.splitTextToSize(String(text || ''), pageWidth - margin * 2)
        ensureSpace(lines.length * lineHeight + 3)
        document.text(lines, margin, y)
        y += lines.length * lineHeight + (options.gap || 3)
      }

      const drawTableRow = (values, options = {}) => {
        const fontSize = options.fontSize || 8
        const lineHeight = fontSize * 0.45
        const cellLines = values.map((value, index) =>
          document.splitTextToSize(String(value || '-'), columns[index].width - 6),
        )
        const rowHeight = Math.max(
          9,
          ...cellLines.map((lines) => lines.length * lineHeight + 6),
        )

        ensureSpace(rowHeight)
        document.setFillColor(options.header ? 242 : 255, options.header ? 236 : 255, options.header ? 226 : 255)
        document.rect(margin, y, tableWidth, rowHeight, 'FD')

        let x = margin
        columns.forEach((column, index) => {
          document.setDrawColor(225, 214, 201)
          document.line(x, y, x, y + rowHeight)
          document.setFont('helvetica', options.header ? 'bold' : 'normal')
          document.setFontSize(fontSize)
          document.setTextColor(73, 54, 38)
          document.text(cellLines[index], x + 3, y + 3, { baseline: 'top' })
          x += column.width
        })
        document.line(x, y, x, y + rowHeight)
        y += rowHeight
      }

      document.setTextColor(73, 54, 38)
      writeLine(team.teamName || 'Team details', { fontSize: 19, bold: true, gap: 5 })
      writeLine(`Team roster: ${rosterCount}/${AUCTION_MAX_ROSTER_SIZE} players (minimum ${AUCTION_MIN_ROSTER_SIZE})`, {
        fontSize: 10,
        gap: 6,
      })

      writeLine('TEAM OWNER', { fontSize: 10, bold: true, gap: 2 })
      writeLine(team.ownerName || 'Not assigned', { fontSize: 12, gap: 1 })
      writeLine(team.ownerPlays ? 'Owner is a playing member' : 'Owner is not a playing member', {
        fontSize: 9,
        gap: 5,
      })

      writeLine('ICON PLAYER', { fontSize: 10, bold: true, gap: 2 })
      writeLine(team.iconPlayerName || 'Not assigned', { fontSize: 12, gap: 6 })

      writeLine('BUDGET', { fontSize: 10, bold: true, gap: 2 })
      writeLine(
        `Points spent: ${formatPoints(spentPoints)} | Points remaining: ${formatPoints(team.remainingPoints)}`,
        { fontSize: 11, gap: 6 },
      )

      writeLine('PLAYERS', { fontSize: 10, bold: true, gap: 3 })
      if (rosterPlayers.length === 0) {
        writeLine('No players are currently listed on this team.', { fontSize: 11 })
      } else {
        drawTableRow(columns.map((column) => column.label), { header: true })
        rosterPlayers.forEach((player) => {
          const isIconPlayer = player.id === team.iconPlayerId
          const isOwnerPlayer = player.id === team.ownerPlayerId
          const role = isIconPlayer
            ? 'Icon'
            : isOwnerPlayer
              ? 'Owner'
              : 'Player'
          const pointsPaid = player.soldFor ??
            (isOwnerPlayer
              ? Number(team.ownerFeePoints || 0)
              : isIconPlayer
                ? 0
                : 0)
          const playerType = getPlayerTypePresentation(player.playerType)
          drawTableRow([
            player.name || 'Unnamed player',
            playerType.label,
            player.tshirtSize || '-',
            role,
            Number(pointsPaid || 0).toLocaleString(),
            playerContacts[player.id] || '-',
            player.age ?? '-',
          ])
        })
      }

      document.setTextColor(129, 113, 93)
      document.setFontSize(8)
      document.text(
        `Generated by Cricket Auction Admin`,
        pageWidth / 2,
        pageHeight - 8,
        { align: 'center' },
      )
      document.save(safePdfFilename(team.teamName))
    } catch (error) {
      console.error('Could not export team PDF:', error)
      setErrorMessage('The team PDF could not be exported. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <AdminShell>
      <main className="live-auction-content live-team-details-content">
        <div className="admin-team-details-actions">
          <Link className="live-team-back-link" to="/admin/teams">
            <ArrowLeft size={15} aria-hidden="true" />
            Back to teams
          </Link>
          {team && (
            <button
              className="admin-team-export-button"
              type="button"
              onClick={exportTeamPdf}
              disabled={isExporting}
            >
              <Download size={15} aria-hidden="true" />
              {isExporting ? 'Exporting...' : 'Download PDF'}
            </button>
          )}
        </div>

        {!overview && !errorMessage && <p className="live-auction-empty">Loading team details...</p>}
        {errorMessage && <p className="live-auction-error" role="alert">{errorMessage}</p>}
        {overview && !team && <p className="live-auction-empty">This team could not be found.</p>}

        {team && (
          <>
            <section className="live-team-profile">
              {team.photoUrl
                ? <img src={resolvePhotoUrl(team.photoUrl)} alt={`${team.teamName} profile`} />
                : <span className="live-team-profile-placeholder">{team.teamName?.slice(0, 1).toUpperCase()}</span>}
              <div>
                <p className="live-auction-eyebrow">AUCTION TEAM</p>
                <h1>{team.teamName}</h1>
                <p>{rosterCount}/{AUCTION_MAX_ROSTER_SIZE} players · Minimum {AUCTION_MIN_ROSTER_SIZE}</p>
              </div>
            </section>

            <section className="live-team-people" aria-label="Team owner and icon player">
              <article>
                {ownerPlayer?.photoUrl
                  ? <img src={resolvePhotoUrl(ownerPlayer.photoUrl)} alt={`${ownerPlayer.name} profile`} />
                  : <span>{(team.ownerName || 'Team owner')?.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <p className="live-auction-eyebrow">TEAM OWNER</p>
                  <strong>{team.ownerName || 'Not assigned'}</strong>
                  {team.ownerPlays && <small>Owner is a playing member</small>}
                </div>
              </article>
              <article>
                {iconPlayer?.photoUrl
                  ? <img src={resolvePhotoUrl(iconPlayer.photoUrl)} alt={`${iconPlayer.name} profile`} />
                  : <span>{(team.iconPlayerName || 'Icon player')?.slice(0, 1).toUpperCase()}</span>}
                <div>
                  <p className="live-auction-eyebrow">ICON PLAYER</p>
                  <strong>{team.iconPlayerName || 'Not assigned'}</strong>
                  <small>Free icon player</small>
                </div>
              </article>
            </section>

            <section className="live-team-summary" aria-label="Team budget summary">
              <article>
                <CircleDollarSign size={20} aria-hidden="true" />
                <span>Points spent</span>
                <strong>{formatPoints(spentPoints)}</strong>
              </article>
              <article>
                <CircleDollarSign size={20} aria-hidden="true" />
                <span>Points remaining</span>
                <strong>{formatPoints(team.remainingPoints)}</strong>
              </article>
              <article>
                <UsersRound size={20} aria-hidden="true" />
                <span>Roster</span>
                <strong>{rosterCount}/{AUCTION_MAX_ROSTER_SIZE}</strong>
              </article>
            </section>

            <section className="live-team-roster-panel" aria-labelledby="admin-team-roster-heading">
              <div className="live-team-roster-heading">
                <div>
                  <p className="live-auction-eyebrow">TEAM SQUAD</p>
                  <h2 id="admin-team-roster-heading">Players and points</h2>
                </div>
                <span>{rosterPlayers.length} players</span>
              </div>
              {rosterPlayers.length > 0 ? (
                <div className="live-team-roster-list">
                  {rosterPlayers.map((player) => {
                    const isIconPlayer = player.id === team.iconPlayerId
                    const isOwnerPlayer = player.id === team.ownerPlayerId
                    const pointsPaid = player.soldFor ??
                      (isOwnerPlayer
                        ? Number(team.ownerFeePoints || 0)
                        : isIconPlayer
                          ? Number(team.iconPlayerCost || 0)
                          : null)
                    const playerType = getPlayerTypePresentation(player.playerType)
                    return (
                      <article className="live-team-player" key={player.id}>
                        {player.photoUrl
                          ? <img src={resolvePhotoUrl(player.photoUrl)} alt={`${player.name} profile`} />
                          : <span className="live-team-player-placeholder">{player.name?.slice(0, 1).toUpperCase()}</span>}
                        <div className="live-team-player-copy">
                          <strong>{player.name}</strong>
                          <span>{playerType.label} · Age {player.age ?? '—'}</span>
                          <small>{isIconPlayer ? 'Icon player' : isOwnerPlayer ? 'Owner player' : 'Auction player'}</small>
                        </div>
                        <strong className="live-team-player-points">
                          {pointsPaid === null ? 'Base / —' : formatPoints(pointsPaid)}
                        </strong>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <p className="live-auction-empty-roster">No players are currently listed on this team.</p>
              )}
            </section>
          </>
        )}
      </main>
    </AdminShell>
  )
}
