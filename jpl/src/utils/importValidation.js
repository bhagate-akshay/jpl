import { AUCTION_OPENING_BID_POINTS } from './auctionRules.js'

export const normalizeName = (name) =>
  String(name).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

export const nameDocumentId = (normalizedName) => `name_${encodeURIComponent(normalizedName)}`

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

export function resolvePhotoUrl(photoUrl) {
  if (typeof photoUrl !== 'string' || !photoUrl.startsWith('/assets/')) return photoUrl
  return `${import.meta.env?.BASE_URL || '/'}${photoUrl.slice(1)}`
}

export function normalizePhotoPath(value, assetFolder) {
  let path = String(value).trim().replace(/\\/g, '/').replace(/^\/+/, '')
  path = path.replace(/^public\//, '')
  const prefix = `assets/${assetFolder}/`

  if (path.startsWith(prefix)) {
    path = path.slice(prefix.length)
  } else if (path.includes('/')) {
    return { error: `Use a file in public/${prefix}, or enter only its filename.` }
  }

  if (
    !path ||
    path === '.' ||
    path === '..' ||
    path.includes('..') ||
    !/^[A-Za-z0-9 _.-]+\.(jpe?g|png|webp|avif)$/i.test(path)
  ) {
    return { error: 'Photo must be a JPG, PNG, WebP, or AVIF file in the assets folder.' }
  }

  return { value: `/${prefix}${path}` }
}

export function validatePlayerForm(values) {
  const errors = {}
  const name = values.name.trim()
  const age = Number(values.age)
  const contact = values.contact.trim()
  const playerType = values.playerType
  const tshirtSize = values.tshirtSize
  const digits = contact.replace(/\D/g, '')
  const photo = normalizePhotoPath(values.photoPath, 'players')

  if (!name) errors.name = 'Player name is required.'
  else if (name.length > 100) errors.name = 'Player name must be 100 characters or fewer.'

  if (!/^\d+$/.test(values.age) || age < 1 || age > 100) {
    errors.age = 'Age must be a whole number from 1 to 100.'
  }

  if (!/^\+?[\d\s().-]+$/.test(contact) || digits.length < 7 || digits.length > 15) {
    errors.contact = 'Enter a valid contact number with 7 to 15 digits.'
  }

  if (!['batsman', 'bowler', 'allrounder'].includes(playerType)) {
    errors.playerType = 'Choose batsman, bowler, or allrounder.'
  }

  if (!['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'].includes(tshirtSize)) {
    errors.tshirtSize = 'Choose a valid T-shirt size.'
  }

  if (photo.error) errors.photoPath = photo.error

  if (Object.keys(errors).length > 0) return { errors, value: null }

  return {
    errors,
    value: {
      name,
      normalizedName: normalizeName(name),
      age,
      contact,
      playerType,
      tshirtSize,
      photoUrl: photo.value,
      basePoints: AUCTION_OPENING_BID_POINTS,
    },
  }
}

export function validateTeamForm(values, availablePlayers) {
  const errors = {}
  const teamName = values.teamName.trim()
  const ownerEmail = values.ownerEmail.trim()
  const ownerPlayer = availablePlayers.find((player) => player.id === values.ownerPlayerId)
  const iconPlayer = availablePlayers.find((player) => player.id === values.iconPlayerId)
  const photo = normalizePhotoPath(values.photoPath, 'teams')

  if (!teamName) errors.teamName = 'Team name is required.'
  else if (teamName.length > 100) errors.teamName = 'Team name must be 100 characters or fewer.'

  if (values.ownerPlays && !ownerPlayer) {
    errors.ownerPlayerId = 'Choose an available player as the team owner.'
  }
  if (ownerEmail && !isValidEmail(ownerEmail)) errors.ownerEmail = 'Enter a valid email address.'
  if (!iconPlayer) errors.iconPlayerId = 'Choose an available icon player.'
  else if (values.ownerPlays && ownerPlayer && ownerPlayer.id === iconPlayer.id) {
    errors.iconPlayerId = 'The owner and icon player must be different players.'
  }
  if (photo.error) errors.photoPath = photo.error

  if (Object.keys(errors).length > 0) return { errors, value: null }

  return {
    errors,
    value: {
      teamName,
      normalizedName: normalizeName(teamName),
      ownerPlayerId: values.ownerPlays ? ownerPlayer.id : null,
      ownerName: values.ownerPlays ? ownerPlayer.name : '',
      ownerEmail,
      ownerPlays: values.ownerPlays,
      iconPlayerId: iconPlayer.id,
      iconPlayerName: iconPlayer.name,
      photoUrl: photo.value,
    },
  }
}
