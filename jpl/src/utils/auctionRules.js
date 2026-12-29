export const AUCTION_OPENING_BID_POINTS = 500
export const AUCTION_BID_INCREMENT_POINTS = 100
export const AUCTION_TEAM_BUDGET_POINTS = 50000
export const AUCTION_OWNER_FEE_POINTS = 5000

export function getNextAuctionBid(auction) {
  return auction.currentTeamId
    ? Number(auction.currentBidPoints) + AUCTION_BID_INCREMENT_POINTS
    : AUCTION_OPENING_BID_POINTS
}

export function canTeamPlaceAuctionBid(team, bidPoints) {
  const rosterCount = Number(team.rosterCount)
  const maxRosterSize = Number(team.maxRosterSize ?? 10)
  const remainingPoints = Number(team.remainingPoints)

  return Number.isFinite(rosterCount) &&
    Number.isFinite(maxRosterSize) &&
    Number.isFinite(remainingPoints) &&
    rosterCount < maxRosterSize &&
    remainingPoints >= bidPoints
}

export function isAvailableAuctionPlayer(player) {
  return player.status === 'available' &&
    !player.teamId &&
    !player.iconTeamId &&
    !player.ownerTeamId &&
    player.isIconPlayer !== true &&
    player.isTeamOwner !== true
}

export function getTeamAuctionResetState(team) {
  const budgetPoints = Number(team.budgetPoints ?? AUCTION_TEAM_BUDGET_POINTS)
  const ownerFeePoints = Number(
    team.ownerFeePoints ?? (team.ownerPlays ? AUCTION_OWNER_FEE_POINTS : 0),
  )

  if (!team.iconPlayerId) {
    throw new Error('Cannot reset auction: a team is missing its icon player.')
  }
  if (
    !Number.isFinite(budgetPoints) ||
    !Number.isFinite(ownerFeePoints) ||
    ownerFeePoints < 0 ||
    ownerFeePoints > budgetPoints
  ) {
    throw new Error('Cannot reset auction: a team has invalid budget data.')
  }

  const rosterPlayerIds = [team.iconPlayerId]
  if (team.ownerPlays && team.ownerPlayerId) rosterPlayerIds.push(team.ownerPlayerId)

  return {
    spentPoints: 0,
    remainingPoints: budgetPoints - ownerFeePoints,
    rosterPlayerIds,
    rosterCount: rosterPlayerIds.length + (team.ownerPlays && !team.ownerPlayerId ? 1 : 0),
  }
}
