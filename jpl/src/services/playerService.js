import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { nameDocumentId, normalizeName } from '../utils/importValidation'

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

export async function getPlayers() {
  const [playersSnapshot, privatePlayersSnapshot] = await Promise.all([
    getDocs(playersCollection),
    getDocs(privatePlayersCollection),
  ])
  const contactsByPlayerId = new Map(
    privatePlayersSnapshot.docs.map((snapshot) => [snapshot.id, snapshot.data().contact]),
  )

  return playersSnapshot.docs
    .map((playerSnapshot) => ({
      id: playerSnapshot.id,
      ...playerSnapshot.data(),
      contact: contactsByPlayerId.get(playerSnapshot.id) || '',
    }))
    .sort((left, right) => left.name.localeCompare(right.name))
}

export async function addPlayer(player) {
  const playerReference = doc(playersCollection, nameDocumentId(player.normalizedName))
  const privatePlayerReference = doc(privatePlayersCollection, playerReference.id)

  try {
    const existingPlayers = await getDocs(playersCollection)
    const duplicate = existingPlayers.docs.find((snapshot) => {
      const existingPlayer = snapshot.data()
      const existingName =
        existingPlayer.normalizedName || normalizeName(existingPlayer.name || '')
      return existingName === player.normalizedName
    })

    if (duplicate) {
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
        basePoints: 500,
        status: 'available',
        isIconPlayer: false,
        iconTeamId: null,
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
