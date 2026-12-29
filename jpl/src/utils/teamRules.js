export function isTeamDeletable(team) {
  const rosterPlayerIds = team.rosterPlayerIds
  const expectedRosterPlayerIds = [team.iconPlayerId]
  if (team.ownerPlays && team.ownerPlayerId) {
    expectedRosterPlayerIds.push(team.ownerPlayerId)
  }

  return Array.isArray(rosterPlayerIds) &&
    rosterPlayerIds.length === expectedRosterPlayerIds.length &&
    expectedRosterPlayerIds.every((playerId) => rosterPlayerIds.includes(playerId)) &&
    typeof team.rosterCount === 'number' &&
    team.rosterCount >= expectedRosterPlayerIds.length &&
    team.rosterCount <= 2 &&
    Number(team.spentPoints ?? 0) === 0
}
