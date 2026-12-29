import {
  collection,
  deleteField,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { AUCTION_OPENING_BID_POINTS } from '../utils/auctionRules'
import { nameDocumentId, normalizeName } from '../utils/importValidation'
import { isPlayerDeletable } from '../utils/playerRules'

const playersCollection = collection(db, 'players')
const privatePlayersCollection = collection(db, 'playerPrivate')

const formatWriteError = (error) => {
  if (error?.code === 'permission-denied') {
    const uid = auth.currentUser?.uid
    const adminSetup = uid
      ? ` Ensure users/${uid} has active: true and role: "admin" or "super_admin".`
      : ' Sign in with an active admin account.'
    return new Error(`Firestore denied this change.${adminSetup}`)
  }

  return error instanceof Error ? error : new Error('Could not save the player.')
}

async function ensureUniquePlayerName(normalizedName, excludedPlayerId = null) {
  const existingPlayers = await getDocs(playersCollection)
  const duplicate = existingPlayers.docs.find((snapshot) => {
    if (snapshot.id === excludedPlayerId) return false

    const existingPlayer = snapshot.data()
    const existingName =
      existingPlayer.normalizedName || normalizeName(existingPlayer.name || '')
    return existingName === normalizedName
  })

  if (duplicate) return duplicate.id
  return null
}

export async function getPublicPlayers() {
  const playersSnapshot = await getDocs(playersCollection)

  return playersSnapshot.docs
    .map((playerSnapshot) => ({
      id: playerSnapshot.id,
      ...playerSnapshot.data(),
    }))
    .sort((left, right) => left.name.localeCompare(right.name))
}

export async function getPlayers() {
  const [players, privatePlayersSnapshot] = await Promise.all([
    getPublicPlayers(),
    getDocs(privatePlayersCollection),
  ])
  const contactsByPlayerId = new Map(
    privatePlayersSnapshot.docs.map((snapshot) => [snapshot.id, snapshot.data().contact]),
  )

  return players.map((player) => ({
    ...player,
    contact: contactsByPlayerId.get(player.id) || '',
  }))
}

export async function addPlayer(player) {
  const playerReference = doc(playersCollection, nameDocumentId(player.normalizedName))
  const privatePlayerReference = doc(privatePlayersCollection, playerReference.id)

  try {
    if (await ensureUniquePlayerName(player.normalizedName)) {
      throw new Error(`A player named "${player.name}" already exists.`)
    }

    await runTransaction(db, async (transaction) => {
      const existingPlayer = await transaction.get(playerReference)
      if (existingPlayer.exists()) {
        throw new Error(`A player named "${player.name}" already exists.`)
      }
      transaction.set(playerReference, {
        name: player.name,
        normalizedName: player.normalizedName,
        age: player.age,
        playerType: player.playerType,
        tshirtSize: player.tshirtSize,
        photoUrl: player.photoUrl,
        basePoints: AUCTION_OPENING_BID_POINTS,
        status: 'available',
        isIconPlayer: false,
        iconTeamId: null,
        isTeamOwner: false,
        ownerTeamId: null,
        teamId: null,
        soldFor: null,
        createdAt: serverTimestamp(),
      })
      transaction.set(privatePlayerReference, {
        contact: player.contact,
        createdAt: serverTimestamp(),
      })
    })
  } catch (error) {
    throw formatWriteError(error)
  }

  return playerReference.id
}

export async function updatePlayer(playerId, player) {
  const playerReference = doc(playersCollection, playerId)
  const privatePlayerReference = doc(privatePlayersCollection, playerId)

  try {
    if (await ensureUniquePlayerName(player.normalizedName, playerId)) {
      throw new Error(`A player named "${player.name}" already exists.`)
    }

    await runTransaction(db, async (transaction) => {
      const playerSnapshot = await transaction.get(playerReference)
      if (!playerSnapshot.exists()) {
        throw new Error('This player no longer exists. Refresh the list and try again.')
      }

      const currentPlayer = playerSnapshot.data()
      const iconTeamReference = currentPlayer.iconTeamId
        ? doc(db, 'teams', currentPlayer.iconTeamId)
        : null
      const ownerTeamReference = currentPlayer.ownerTeamId
        ? doc(db, 'teams', currentPlayer.ownerTeamId)
        : null

      const [, iconTeamSnapshot, ownerTeamSnapshot] = await Promise.all([
        transaction.get(privatePlayerReference),
        iconTeamReference ? transaction.get(iconTeamReference) : Promise.resolve(null),
        ownerTeamReference ? transaction.get(ownerTeamReference) : Promise.resolve(null),
      ])
      if (
        (iconTeamSnapshot && !iconTeamSnapshot.exists()) ||
        (ownerTeamSnapshot && !ownerTeamSnapshot.exists())
      ) {
        throw new Error('The player’s assigned team could not be found. Update was cancelled.')
      }

      transaction.update(playerReference, {
        name: player.name,
        normalizedName: player.normalizedName,
        age: player.age,
        playerType: player.playerType,
        tshirtSize: player.tshirtSize,
        photoUrl: player.photoUrl,
        basePoints: AUCTION_OPENING_BID_POINTS,
        contact: deleteField(),
        updatedAt: serverTimestamp(),
      })
      transaction.set(
        privatePlayerReference,
        { contact: player.contact, updatedAt: serverTimestamp() },
        { merge: true },
      )

      if (iconTeamReference) {
        transaction.update(iconTeamReference, {
          iconPlayerName: player.name,
          updatedAt: serverTimestamp(),
        })
      }
      if (ownerTeamReference) {
        transaction.update(ownerTeamReference, {
          ownerName: player.name,
          ownerPlayerName: player.name,
          updatedAt: serverTimestamp(),
        })
      }
    })
  } catch (error) {
    throw formatWriteError(error)
  }
}

export async function deletePlayer(playerId) {
  const playerReference = doc(playersCollection, playerId)
  const privatePlayerReference = doc(privatePlayersCollection, playerId)

  try {
    await runTransaction(db, async (transaction) => {
      const playerSnapshot = await transaction.get(playerReference)
      if (!playerSnapshot.exists()) {
        throw new Error('This player no longer exists. Refresh the list and try again.')
      }

      const player = playerSnapshot.data()
      if (!isPlayerDeletable(player)) {
        throw new Error('Only unassigned players can be deleted. Players assigned to a team or auction are protected.')
      }

      await transaction.get(privatePlayerReference)
      transaction.delete(playerReference)
      transaction.delete(privatePlayerReference)
    })
  } catch (error) {
    throw formatWriteError(error)
  }
}
