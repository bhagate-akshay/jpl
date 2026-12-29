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
const teamsCollection = collection(db, 'teams')
const privateTeamsCollection = collection(db, 'teamPrivate')
const TEAM_BUDGET_POINTS = 50000
const OWNER_PLAYING_FEE = 5000

const formatWriteError = (error) => {
  if (error?.code === 'permission-denied') {
    const uid = auth.currentUser?.uid
    const adminSetup = uid
      ? ` Ensure users/${uid} has active: true and role: "admin" or "super_admin".`
      : ' Sign in with an active admin account.'
    return new Error(`Firestore denied this change.${adminSetup}`)
  }

  return error instanceof Error ? error : new Error('Could not save the team.')
}

export async function getAvailableIconPlayers() {
  const snapshot = await getDocs(playersCollection)
  return snapshot.docs
    .map((playerSnapshot) => ({
      id: playerSnapshot.id,
      ...playerSnapshot.data(),
    }))
    .filter((player) =>
      player.status === 'available' &&
      player.isIconPlayer !== true &&
      !player.iconTeamId,
    )
    .sort((left, right) => left.name.localeCompare(right.name))
}

export async function getTeams() {
  const snapshot = await getDocs(teamsCollection)
  return snapshot.docs
    .map((teamSnapshot) => ({
      id: teamSnapshot.id,
      ...teamSnapshot.data(),
    }))
    .sort((left, right) => left.teamName.localeCompare(right.teamName))
}

export async function addTeam(team) {
  const teamReference = doc(teamsCollection, nameDocumentId(team.normalizedName))
  const iconPlayerReference = doc(playersCollection, team.iconPlayerId)
  const privateTeamReference = doc(privateTeamsCollection, teamReference.id)

  try {
    const existingTeams = await getDocs(teamsCollection)
    const duplicate = existingTeams.docs.find((snapshot) => {
      const existingTeam = snapshot.data()
      const existingName =
        existingTeam.normalizedName || normalizeName(existingTeam.teamName || '')
      return existingName === team.normalizedName
    })
    if (duplicate) {
      throw new Error(`A team named "${team.teamName}" already exists.`)
    }

    await runTransaction(db, async (transaction) => {
      const [existingTeamSnapshot, iconPlayerSnapshot] = await Promise.all([
        transaction.get(teamReference),
        transaction.get(iconPlayerReference),
      ])

      if (existingTeamSnapshot.exists()) {
        throw new Error(`A team named "${team.teamName}" already exists.`)
      }
      if (!iconPlayerSnapshot.exists()) {
        throw new Error('The selected icon player no longer exists. Refresh the form.')
      }

      const iconPlayer = iconPlayerSnapshot.data()
      if (
        iconPlayer.status !== 'available' ||
        iconPlayer.isIconPlayer === true ||
        iconPlayer.iconTeamId
      ) {
        throw new Error('The selected icon player is no longer available. Refresh the form.')
      }

      const ownerFeePoints = team.ownerPlays ? OWNER_PLAYING_FEE : 0
      transaction.set(teamReference, {
        teamName: team.teamName,
        normalizedName: team.normalizedName,
        ownerName: team.ownerName,
        ownerPlays: team.ownerPlays,
        ownerFeePoints,
        iconPlayerId: team.iconPlayerId,
        iconPlayerName: iconPlayer.name,
        iconPlayerCost: 0,
        photoUrl: team.photoUrl,
        budgetPoints: TEAM_BUDGET_POINTS,
        spentPoints: 0,
        remainingPoints: TEAM_BUDGET_POINTS - ownerFeePoints,
        rosterPlayerIds: [team.iconPlayerId],
        rosterCount: 2,
        minRosterSize: 8,
        maxRosterSize: 10,
        createdAt: serverTimestamp(),
      })
      if (team.ownerEmail) {
        transaction.set(privateTeamReference, {
          ownerEmail: team.ownerEmail,
          createdAt: serverTimestamp(),
        })
      }
      transaction.update(iconPlayerReference, {
        isIconPlayer: true,
        iconTeamId: teamReference.id,
        status: 'icon',
        teamId: teamReference.id,
      })
    })
  } catch (error) {
    throw formatWriteError(error)
  }

  return teamReference.id
}
