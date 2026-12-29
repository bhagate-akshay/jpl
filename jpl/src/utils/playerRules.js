export function isPlayerDeletable(player) {
  return player.status === 'available' &&
    player.isIconPlayer !== true &&
    !player.iconTeamId &&
    !player.teamId &&
    player.soldFor == null
}
