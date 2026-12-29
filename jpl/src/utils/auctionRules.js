export const AUCTION_OPENING_BID_POINTS = 1000
export const AUCTION_BID_INCREMENT_POINTS = 1000
export const AUCTION_TEAM_BUDGET_POINTS = 70000
export const AUCTION_OWNER_FEE_POINTS = 10000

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

export function getTeamBudgetUpdateState(team) {
  if (team.spentPoints == null && team.ownerPlays && team.ownerFeePoints == null) {
    throw new Error('Cannot update team budget: existing owner-fee data is missing.')
  }

  const spentPoints = team.spentPoints == null
    ? Number(team.budgetPoints) - Number(team.remainingPoints) - Number(team.ownerFeePoints ?? 0)
    : Number(team.spentPoints)
  const ownerFeePoints = team.ownerPlays ? AUCTION_OWNER_FEE_POINTS : 0
  const remainingPoints = AUCTION_TEAM_BUDGET_POINTS - spentPoints - ownerFeePoints

  if (!Number.isFinite(spentPoints) || spentPoints < 0 || remainingPoints < 0) {
    throw new Error('Cannot update team budget: existing spending exceeds the new budget.')
  }

  return {
    budgetPoints: AUCTION_TEAM_BUDGET_POINTS,
    ownerFeePoints,
    remainingPoints,
  }
}
