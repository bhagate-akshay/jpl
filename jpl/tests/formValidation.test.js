import assert from 'node:assert/strict'
import test from 'node:test'
import {
  nameDocumentId,
  normalizePhotoPath,
  normalizeName,
  validatePlayerForm,
  validateTeamForm,
} from '../src/utils/importValidation.js'
import { isPlayerDeletable } from '../src/utils/playerRules.js'
import { isTeamDeletable } from '../src/utils/teamRules.js'
import { getPlayerTypePresentation } from '../src/utils/playerTypePresentation.js'
import {
  canTeamPlaceAuctionBid,
  getNextAuctionBid,
  getTeamAuctionPolicyUpdateState,
  getTeamAuctionResetState,
  isAvailableAuctionPlayer,
  shuffleAuctionPlayers,
} from '../src/utils/auctionRules.js'

test('player types have readable labels and safe visual variants', () => {
  assert.deepEqual(getPlayerTypePresentation('allrounder'), {
    label: 'All-rounder',
    variant: 'allrounder',
  })
  assert.deepEqual(getPlayerTypePresentation(' BOWLER '), {
    label: 'Bowler',
    variant: 'bowler',
  })
  assert.deepEqual(getPlayerTypePresentation('Wicketkeeper'), {
    label: 'Wicketkeeper',
    variant: 'default',
  })
})

test('normalized names produce stable, slash-safe Firestore document IDs', () => {
  const normalizedName = normalizeName('Kolhapur/Kings')

  assert.equal(normalizedName, normalizeName('kolhapur/kings'))
  assert.ok(!nameDocumentId(normalizedName).includes('/'))
  assert.notEqual(nameDocumentId(normalizedName), nameDocumentId(normalizeName('Kolhapur Kings')))
})

test('player deletion is restricted to unassigned available players', () => {
  assert.equal(isPlayerDeletable({ status: 'available' }), true)
  assert.equal(isPlayerDeletable({ status: 'icon', isIconPlayer: true }), false)
  assert.equal(isPlayerDeletable({ status: 'owner', isTeamOwner: true, ownerTeamId: 'team-1' }), false)
  assert.equal(isPlayerDeletable({ status: 'available', teamId: 'team-1' }), false)
  assert.equal(isPlayerDeletable({ status: 'sold', soldFor: 1000 }), false)
})

test('team deletion is restricted to teams without auction roster or spending', () => {
  const initialTeam = {
    iconPlayerId: 'player-1',
    rosterPlayerIds: ['player-1'],
    rosterCount: 2,
    spentPoints: 0,
  }

  assert.equal(isTeamDeletable(initialTeam), true)
  assert.equal(isTeamDeletable({ ...initialTeam, rosterPlayerIds: ['player-1', 'player-2'] }), false)
  assert.equal(isTeamDeletable({ ...initialTeam, spentPoints: 1000 }), false)
  assert.equal(isTeamDeletable({ ...initialTeam, rosterCount: 3 }), false)
  assert.equal(isTeamDeletable({
    ...initialTeam,
    ownerPlayerId: 'player-2',
    ownerPlays: true,
    rosterPlayerIds: ['player-1', 'player-2'],
    rosterCount: 2,
  }), true)
})

const validPlayer = {
  name: 'Aarav Jain',
  age: '24',
  contact: '+91 98765 43210',
  playerType: 'batsman',
  tshirtSize: 'L',
  photoPath: 'aarav.jpg',
}

test('player form validates required profile fields and sets the base value to 1000', () => {
  const result = validatePlayerForm(validPlayer)

  assert.deepEqual(result.errors, {})
  assert.equal(result.value.name, 'Aarav Jain')
  assert.equal(result.value.age, 24)
  assert.equal(result.value.photoUrl, '/assets/players/aarav.jpg')
  assert.equal(result.value.basePoints, 1000)
})

test('player form rejects invalid age, contact, type, size, and photo path', () => {
  const result = validatePlayerForm({
    ...validPlayer,
    age: '24.5',
    contact: 'not-a-number',
    playerType: 'keeper',
    tshirtSize: 'Huge',
    photoPath: 'https://example.com/player.jpg',
  })

  assert.equal(result.value, null)
  assert.ok(result.errors.age)
  assert.ok(result.errors.contact)
  assert.ok(result.errors.playerType)
  assert.ok(result.errors.tshirtSize)
  assert.ok(result.errors.photoPath)
})

test('photo paths accept asset-rooted paths and reject traversal', () => {
  assert.deepEqual(
    normalizePhotoPath('public/assets/teams/kings.webp', 'teams'),
    { value: '/assets/teams/kings.webp' },
  )
  assert.ok(normalizePhotoPath('../private.jpg', 'players').error)
  assert.ok(normalizePhotoPath('assets/players/%2e%2e%2fprivate.jpg', 'players').error)
})

test('team form resolves an available icon player and preserves owner participation', () => {
  const availablePlayers = [{
    id: 'player-1',
    name: 'Aarav Jain',
    status: 'available',
    isIconPlayer: false,
  }, {
    id: 'player-2',
    name: 'Mehul Jain',
    status: 'available',
    isIconPlayer: false,
  }]
  const result = validateTeamForm({
    teamName: 'Kolhapur Kings',
    ownerPlayerId: 'player-2',
    ownerEmail: 'mehul@example.com',
    ownerPlays: true,
    iconPlayerId: 'player-1',
    photoPath: '/assets/teams/kings.png',
  }, availablePlayers)

  assert.deepEqual(result.errors, {})
  assert.equal(result.value.ownerPlays, true)
  assert.equal(result.value.iconPlayerId, 'player-1')
  assert.equal(result.value.ownerPlayerId, 'player-2')
  assert.equal(result.value.ownerName, 'Mehul Jain')
  assert.equal(result.value.iconPlayerName, 'Aarav Jain')
})

test('team form rejects invalid owner email and unavailable icon players', () => {
  const result = validateTeamForm({
    teamName: 'Kolhapur Kings',
    ownerName: 'Mehul',
    ownerEmail: 'not-an-email',
    ownerPlays: false,
    iconPlayerId: 'assigned-player',
    photoPath: 'kings.jpg',
  }, [])

  assert.equal(result.value, null)
  assert.ok(result.errors.ownerEmail)
  assert.ok(result.errors.iconPlayerId)
})

test('team owner and icon player must be different players', () => {
  const player = { id: 'player-1', name: 'Aarav Jain', status: 'available' }
  const result = validateTeamForm({
    teamName: 'Kolhapur Kings',
    ownerPlayerId: player.id,
    ownerEmail: '',
    ownerPlays: true,
    iconPlayerId: player.id,
    photoPath: 'kings.jpg',
  }, [player])

  assert.equal(result.value, null)
  assert.match(result.errors.iconPlayerId, /different players/)
})

test('team owner player is optional unless the owner participates', () => {
  const iconPlayer = { id: 'icon-1', name: 'Aarav Jain', status: 'available' }
  const values = {
    teamName: 'Kolhapur Kings',
    ownerPlayerId: '',
    ownerEmail: '',
    ownerPlays: false,
    iconPlayerId: iconPlayer.id,
    photoPath: 'kings.jpg',
  }

  const ownerNotPlaying = validateTeamForm(values, [iconPlayer])
  assert.deepEqual(ownerNotPlaying.errors, {})
  assert.equal(ownerNotPlaying.value.ownerPlayerId, null)
  assert.equal(ownerNotPlaying.value.ownerName, '')

  const ownerPlaying = validateTeamForm({ ...values, ownerPlays: true }, [iconPlayer])
  assert.equal(ownerPlaying.value, null)
  assert.match(ownerPlaying.errors.ownerPlayerId, /Choose an available player/)
})

test('auction bids start at 1000, increase by 1000 through 10000, and by 2000 after', () => {
  assert.equal(getNextAuctionBid({ currentTeamId: null, currentBidPoints: 1000 }), 1000)
  assert.equal(getNextAuctionBid({ currentTeamId: 'team-1', currentBidPoints: 1000 }), 2000)
  assert.equal(getNextAuctionBid({ currentTeamId: 'team-1', currentBidPoints: 9000 }), 10000)
  assert.equal(getNextAuctionBid({ currentTeamId: 'team-1', currentBidPoints: 10000 }), 12000)

  const team = { rosterCount: 8, maxRosterSize: 10, remainingPoints: 2000 }
  assert.equal(canTeamPlaceAuctionBid(team, 2000), true)
  assert.equal(canTeamPlaceAuctionBid(team, 2001), false)
  assert.equal(canTeamPlaceAuctionBid({ ...team, rosterCount: 9 }, 1000), false)
})

test('auction player order is shuffled without mutating the original list', () => {
  const players = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
  const randomValues = [0, 0, 0]

  const shuffledPlayers = shuffleAuctionPlayers(players, () => randomValues.shift())

  assert.deepEqual(shuffledPlayers.map((player) => player.id), ['b', 'c', 'd', 'a'])
  assert.deepEqual(players.map((player) => player.id), ['a', 'b', 'c', 'd'])
})

test('auction bids reserve minimum-base funds for the remaining roster slots', () => {
  const team = { rosterCount: 2, remainingPoints: 60000 }

  assert.equal(canTeamPlaceAuctionBid(team, 55000), true)
  assert.equal(canTeamPlaceAuctionBid(team, 55001), false)
  assert.equal(canTeamPlaceAuctionBid({ ...team, remainingPoints: 5999 }, 1000), false)
})

test('auction reset restores team rosters and budgets without losing owner assignments', () => {
  const resetState = getTeamAuctionResetState({
    budgetPoints: 70000,
    ownerFeePoints: 10000,
    ownerPlays: true,
    ownerPlayerId: 'owner-1',
    iconPlayerId: 'icon-1',
    spentPoints: 2500,
    remainingPoints: 42500,
    rosterPlayerIds: ['icon-1', 'owner-1', 'sold-1'],
    rosterCount: 3,
  })

  assert.deepEqual(resetState, {
    spentPoints: 0,
    remainingPoints: 60000,
    rosterPlayerIds: ['icon-1', 'owner-1'],
    rosterCount: 2,
  })
  assert.deepEqual(
    getTeamAuctionResetState({
      iconPlayerId: 'icon-2',
      ownerPlays: false,
      ownerPlayerId: null,
    }).rosterPlayerIds,
    ['icon-2'],
  )
  const legacyOwner = getTeamAuctionResetState({
    iconPlayerId: 'icon-3',
    ownerPlays: true,
  })
  assert.deepEqual(legacyOwner.rosterPlayerIds, ['icon-3'])
  assert.equal(legacyOwner.rosterCount, 2)
  assert.equal(legacyOwner.remainingPoints, 60000)
})

test('team policy update preserves spending, owner fee, and roster rules', () => {
  assert.deepEqual(getTeamAuctionPolicyUpdateState({
    ownerPlays: true,
    spentPoints: 2500,
    remainingPoints: 42500,
  }), {
    budgetPoints: 70000,
    ownerFeePoints: 10000,
    remainingPoints: 57500,
    minRosterSize: 8,
    maxRosterSize: 9,
  })

  assert.deepEqual(getTeamAuctionPolicyUpdateState({
    ownerPlays: false,
    spentPoints: 2500,
    remainingPoints: 47500,
  }), {
    budgetPoints: 70000,
    ownerFeePoints: 0,
    remainingPoints: 67500,
    minRosterSize: 8,
    maxRosterSize: 9,
  })

  assert.equal(getTeamAuctionPolicyUpdateState({
    ownerPlays: true,
    budgetPoints: 50000,
    ownerFeePoints: 5000,
    remainingPoints: 42500,
  }).remainingPoints, 57500)

  assert.throws(
    () => getTeamAuctionPolicyUpdateState({ ownerPlays: true, spentPoints: 70000 }),
    /existing spending exceeds the new budget/,
  )
})

test('auction eligibility excludes assigned and reserved players', () => {
  assert.equal(isAvailableAuctionPlayer({ status: 'available' }), true)
  assert.equal(isAvailableAuctionPlayer({ status: 'sold' }), false)
  assert.equal(isAvailableAuctionPlayer({
    status: 'available',
    isTeamOwner: true,
    ownerTeamId: 'team-1',
  }), false)
})
