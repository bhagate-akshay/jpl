export const PLAYER_TYPE_LABELS = Object.freeze({
  batsman: 'Batsman',
  bowler: 'Bowler',
  allrounder: 'All-rounder',
})

export function getPlayerTypePresentation(playerType) {
  const value = typeof playerType === 'string' ? playerType.trim() : ''
  const key = value.toLowerCase()
  const hasKnownType = Object.prototype.hasOwnProperty.call(PLAYER_TYPE_LABELS, key)

  return {
    label: hasKnownType ? PLAYER_TYPE_LABELS[key] : value || 'Player',
    variant: hasKnownType ? key : 'default',
  }
}
