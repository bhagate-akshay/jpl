import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { nameDocumentId, normalizeName } from '../utils/importValidation'
import {
  AUCTION_OWNER_FEE_POINTS,
  AUCTION_TEAM_BUDGET_POINTS,
  getTeamBudgetUpdateState,
} from '../utils/auctionRules'
import { isTeamDeletable } from '../utils/teamRules'

const playersCollection = collection(db, 'players')
const teamsCollection = collection(db, 'teams')
const privateTeamsCollection = collection(db, 'teamPrivate')
const auctionReference = doc(db, 'auctions', 'current')
function ensureAuctionIsNotRunning(auctionSnapshot) {
  if (auctionSnapshot.exists() && auctionSnapshot.data().status === 'running') {
    throw new Error('Teams cannot be changed while the auction is running.')
  }
}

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

export async function getAvailableTeamPlayers() {
  const snapshot = await getDocs(playersCollection)
  return snapshot.docs
    .map((playerSnapshot) => ({
      id: playerSnapshot.id,
      ...playerSnapshot.data(),
    }))
    .filter((player) =>
      player.status === 'available' &&
      player.isIconPlayer !== true &&
      !player.iconTeamId &&
      player.isTeamOwner !== true &&
      !player.ownerTeamId &&
      !player.teamId,
    )
    .sort((left, right) => left.name.localeCompare(right.name))
}

export async function getTeams({ includePrivate = false } = {}) {
  const [snapshot, privateSnapshot] = await Promise.all([
    getDocs(teamsCollection),
    includePrivate ? getDocs(privateTeamsCollection) : Promise.resolve(null),
  ])
  const ownerEmails = new Map(
    privateSnapshot?.docs.map((teamSnapshot) => [
      teamSnapshot.id,
      teamSnapshot.data().ownerEmail || '',
    ]) || [],
  )

  return snapshot.docs
    .map((teamSnapshot) => ({
      id: teamSnapshot.id,
      ...teamSnapshot.data(),
      ...(includePrivate ? { ownerEmail: ownerEmails.get(teamSnapshot.id) || '' } : {}),
    }))
    .sort((left, right) => left.teamName.localeCompare(right.teamName))
}

export async function updateExistingTeamBudgets() {
  try {
    const snapshot = await getDocs(teamsCollection)
    return await runTransaction(db, async (transaction) => {
      const currentTeams = await Promise.all(snapshot.docs.map(async (teamSnapshot) => {
        const reference = doc(teamsCollection, teamSnapshot.id)
        const currentSnapshot = await transaction.get(reference)
        return { reference, currentSnapshot }
      }))
      const existingTeams = currentTeams.filter(({ currentSnapshot }) => currentSnapshot.exists())

      existingTeams.forEach(({ reference, currentSnapshot }) => {
        transaction.update(reference, getTeamBudgetUpdateState(currentSnapshot.data()))
      })

      return existingTeams.length
    })
  } catch (error) {
    throw formatWriteError(error)
  }
}

export async function addTeam(team) {
  const teamReference = doc(teamsCollection, nameDocumentId(team.normalizedName))
  const iconPlayerReference = doc(playersCollection, team.iconPlayerId)
  const ownerPlayerId = team.ownerPlays ? team.ownerPlayerId : null
  const ownerPlayerReference = ownerPlayerId
    ? doc(playersCollection, ownerPlayerId)
    : null
  const privateTeamReference = doc(privateTeamsCollection, teamReference.id)

  try {
    if (team.ownerPlays && (!ownerPlayerId || ownerPlayerId === team.iconPlayerId)) {
      throw new Error('Choose different players for the team owner and icon player.')
    }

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
      const [existingTeamSnapshot, iconPlayerSnapshot, ownerPlayerSnapshot, auctionSnapshot] = await Promise.all([
        transaction.get(teamReference),
        transaction.get(iconPlayerReference),
        ownerPlayerReference
          ? transaction.get(ownerPlayerReference)
          : Promise.resolve(null),
        transaction.get(auctionReference),
      ])

      ensureAuctionIsNotRunning(auctionSnapshot)
      if (existingTeamSnapshot.exists()) {
        throw new Error(`A team named "${team.teamName}" already exists.`)
      }
      if (!iconPlayerSnapshot.exists()) {
        throw new Error('The selected icon player no longer exists. Refresh the form.')
      }
      if (ownerPlayerReference && !ownerPlayerSnapshot?.exists()) {
        throw new Error('The selected team owner no longer exists. Refresh the form.')
      }

      const iconPlayer = iconPlayerSnapshot.data()
      const ownerPlayer = ownerPlayerSnapshot?.data()
      if (
        iconPlayer.status !== 'available' ||
        iconPlayer.isIconPlayer === true ||
        iconPlayer.iconTeamId ||
        iconPlayer.isTeamOwner === true ||
        iconPlayer.ownerTeamId ||
        iconPlayer.teamId
      ) {
        throw new Error('The selected icon player is no longer available. Refresh the form.')
      }
      if (ownerPlayer && (
        ownerPlayer.status !== 'available' ||
        ownerPlayer.isIconPlayer === true ||
        ownerPlayer.iconTeamId ||
        ownerPlayer.isTeamOwner === true ||
        ownerPlayer.ownerTeamId ||
        ownerPlayer.teamId
      )) {
        throw new Error('The selected team owner is no longer available. Refresh the form.')
      }

      const ownerFeePoints = team.ownerPlays ? AUCTION_OWNER_FEE_POINTS : 0
      transaction.set(teamReference, {
        teamName: team.teamName,
        normalizedName: team.normalizedName,
        ownerName: ownerPlayer?.name || '',
        ownerPlayerId,
        ownerPlayerName: ownerPlayer?.name || '',
        ownerPlays: team.ownerPlays,
        ownerFeePoints,
        iconPlayerId: team.iconPlayerId,
        iconPlayerName: iconPlayer.name,
        iconPlayerCost: 0,
        photoUrl: team.photoUrl,
        budgetPoints: AUCTION_TEAM_BUDGET_POINTS,
        spentPoints: 0,
        remainingPoints: AUCTION_TEAM_BUDGET_POINTS - ownerFeePoints,
        rosterPlayerIds: ownerPlayerId
          ? [team.iconPlayerId, ownerPlayerId]
          : [team.iconPlayerId],
        rosterCount: 1 + (team.ownerPlays ? 1 : 0),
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
        isTeamOwner: false,
        ownerTeamId: null,
        status: 'icon',
        teamId: teamReference.id,
      })
      if (ownerPlayerReference) {
        transaction.update(ownerPlayerReference, {
          isIconPlayer: false,
          iconTeamId: null,
          isTeamOwner: true,
          ownerTeamId: teamReference.id,
          status: 'owner',
          teamId: teamReference.id,
        })
      }
    })
  } catch (error) {
    throw formatWriteError(error)
  }

  return teamReference.id
}

export async function updateTeam(teamId, team) {
  const teamReference = doc(teamsCollection, teamId)
  const privateTeamReference = doc(privateTeamsCollection, teamId)
  const ownerPlayerId = team.ownerPlays ? team.ownerPlayerId : null

  try {
    if (team.ownerPlays && !ownerPlayerId) {
      throw new Error('Choose a player as the team owner when the owner participates.')
    }
    if (ownerPlayerId && ownerPlayerId === team.iconPlayerId) {
      throw new Error('Choose different players for the team owner and icon player.')
    }

    const existingTeams = await getDocs(teamsCollection)
    const duplicate = existingTeams.docs.find((snapshot) => {
      if (snapshot.id === teamId) return false

      const existingTeam = snapshot.data()
      const existingName =
        existingTeam.normalizedName || normalizeName(existingTeam.teamName || '')
      return existingName === team.normalizedName
    })
    if (duplicate) {
      throw new Error(`A team named "${team.teamName}" already exists.`)
    }

    await runTransaction(db, async (transaction) => {
      const [teamSnapshot, auctionSnapshot] = await Promise.all([
        transaction.get(teamReference),
        transaction.get(auctionReference),
      ])
      ensureAuctionIsNotRunning(auctionSnapshot)
      if (!teamSnapshot.exists()) {
        throw new Error('This team no longer exists. Refresh the list and try again.')
      }

      const currentTeam = teamSnapshot.data()
      const currentIconPlayerId = currentTeam.iconPlayerId
      if (!currentIconPlayerId) {
        throw new Error('This team has no assigned icon player and cannot be updated.')
      }
      const currentOwnerPlayerId = currentTeam.ownerPlayerId || null
      const isChangingIconPlayer = team.iconPlayerId !== currentIconPlayerId
      const isChangingOwnerPlayer = ownerPlayerId !== currentOwnerPlayerId

      const currentIconPlayerReference = doc(playersCollection, currentIconPlayerId)
      const selectedIconPlayerReference = doc(playersCollection, team.iconPlayerId)
      const currentOwnerPlayerReference = currentOwnerPlayerId
        ? doc(playersCollection, currentOwnerPlayerId)
        : null
      const selectedOwnerPlayerReference = ownerPlayerId
        ? doc(playersCollection, ownerPlayerId)
        : null
      const [
        currentIconSnapshot,
        selectedIconSnapshot,
        currentOwnerSnapshot,
        selectedOwnerSnapshot,
      ] = await Promise.all([
        transaction.get(currentIconPlayerReference),
        !isChangingIconPlayer
          ? Promise.resolve(null)
          : transaction.get(selectedIconPlayerReference),
        currentOwnerPlayerReference
          ? transaction.get(currentOwnerPlayerReference)
          : Promise.resolve(null),
        !isChangingOwnerPlayer || !selectedOwnerPlayerReference
          ? Promise.resolve(null)
          : transaction.get(selectedOwnerPlayerReference),
      ])
      await transaction.get(privateTeamReference)

      if (!currentIconSnapshot.exists()) {
        throw new Error('The team’s current icon player could not be found. Update was cancelled.')
      }

      const currentIconPlayer = currentIconSnapshot.data()
      if (currentIconPlayer.iconTeamId !== teamId || currentIconPlayer.isIconPlayer !== true) {
        throw new Error('The team’s current icon player assignment has changed. Refresh and try again.')
      }

      let selectedIconPlayer = currentIconPlayer
      if (isChangingIconPlayer) {
        if (!selectedIconSnapshot?.exists()) {
          throw new Error('The selected icon player no longer exists. Refresh the form.')
        }
        selectedIconPlayer = selectedIconSnapshot.data()
        if (
          selectedIconPlayer.status !== 'available' ||
          selectedIconPlayer.isIconPlayer === true ||
          selectedIconPlayer.iconTeamId ||
          selectedIconPlayer.isTeamOwner === true ||
          selectedIconPlayer.ownerTeamId ||
          selectedIconPlayer.teamId
        ) {
          throw new Error('The selected icon player is no longer available. Refresh the form.')
        }
      }

      let currentOwnerPlayer = null
      if (currentOwnerPlayerId) {
        if (!currentOwnerSnapshot?.exists()) {
          throw new Error('The team’s current owner player could not be found. Update was cancelled.')
        }
        currentOwnerPlayer = currentOwnerSnapshot.data()
        if (
          currentOwnerPlayer.ownerTeamId !== teamId ||
          currentOwnerPlayer.isTeamOwner !== true
        ) {
          throw new Error('The team’s owner player assignment has changed. Refresh and try again.')
        }
      }

      let selectedOwnerPlayer = currentOwnerPlayer
      if (isChangingOwnerPlayer) {
        selectedOwnerPlayer = null
        if (selectedOwnerPlayerReference && !selectedOwnerSnapshot?.exists()) {
          throw new Error('The selected team owner no longer exists. Refresh the form.')
        }
        if (selectedOwnerSnapshot?.exists()) {
          selectedOwnerPlayer = selectedOwnerSnapshot.data()
        }
        if (selectedOwnerPlayer && (
          selectedOwnerPlayer.status !== 'available' ||
          selectedOwnerPlayer.isIconPlayer === true ||
          selectedOwnerPlayer.iconTeamId ||
          selectedOwnerPlayer.isTeamOwner === true ||
          selectedOwnerPlayer.ownerTeamId ||
          selectedOwnerPlayer.teamId
        )) {
          throw new Error('The selected team owner is no longer available. Refresh the form.')
        }
      }

      if (team.ownerPlays && !selectedOwnerPlayer) {
        throw new Error('Choose an available player as the team owner.')
      }

      const budgetPoints = AUCTION_TEAM_BUDGET_POINTS
      const spentPoints = currentTeam.spentPoints ?? 0
      const ownerFeePoints = team.ownerPlays ? AUCTION_OWNER_FEE_POINTS : 0
      const remainingPoints = budgetPoints - spentPoints - ownerFeePoints
      if (remainingPoints < 0) {
        throw new Error(`This team cannot afford the ${AUCTION_OWNER_FEE_POINTS.toLocaleString()}-point owner participation fee.`)
      }

      if (!Array.isArray(currentTeam.rosterPlayerIds) ||
        !currentTeam.rosterPlayerIds.includes(currentIconPlayerId)) {
        throw new Error('The team roster does not contain its icon player. Update was cancelled.')
      }

      const rosterPlayerIds = [...currentTeam.rosterPlayerIds]
      const hasAuctionActivity = spentPoints > 0 ||
        rosterPlayerIds.some((playerId) =>
          playerId !== currentIconPlayerId && playerId !== currentOwnerPlayerId,
        )
      const changesOwnerRoster =
        currentTeam.ownerPlays !== team.ownerPlays ||
        (isChangingOwnerPlayer && (currentTeam.ownerPlays || team.ownerPlays))
      if (
        hasAuctionActivity &&
        changesOwnerRoster
      ) {
        throw new Error('The owner and owner participation cannot be changed after auction activity.')
      }

      if (isChangingIconPlayer) {
        const iconPlayerIndex = rosterPlayerIds.indexOf(currentIconPlayerId)
        rosterPlayerIds[iconPlayerIndex] = team.iconPlayerId
      }
      if (currentOwnerPlayerId) {
        const currentOwnerIndex = rosterPlayerIds.indexOf(currentOwnerPlayerId)
        if (currentOwnerIndex !== -1) rosterPlayerIds.splice(currentOwnerIndex, 1)
      }
      if (ownerPlayerId) rosterPlayerIds.push(ownerPlayerId)

      transaction.update(teamReference, {
        teamName: team.teamName,
        normalizedName: team.normalizedName,
        ownerName: selectedOwnerPlayer?.name || '',
        ownerPlayerId,
        ownerPlayerName: selectedOwnerPlayer?.name || '',
        ownerPlays: team.ownerPlays,
        ownerFeePoints,
        iconPlayerId: team.iconPlayerId,
        iconPlayerName: selectedIconPlayer.name,
        iconPlayerCost: isChangingIconPlayer ? 0 : (currentTeam.iconPlayerCost ?? 0),
        photoUrl: team.photoUrl,
        budgetPoints,
        remainingPoints,
        rosterPlayerIds,
        rosterCount: rosterPlayerIds.length,
        updatedAt: serverTimestamp(),
      })

      if (team.ownerEmail) {
        transaction.set(
          privateTeamReference,
          { ownerEmail: team.ownerEmail, updatedAt: serverTimestamp() },
          { merge: true },
        )
      } else {
        transaction.delete(privateTeamReference)
      }

      if (isChangingIconPlayer) {
        transaction.update(currentIconPlayerReference, {
          isIconPlayer: false,
          iconTeamId: null,
          isTeamOwner: false,
          ownerTeamId: null,
          teamId: null,
          status: 'available',
          updatedAt: serverTimestamp(),
        })
        transaction.update(selectedIconPlayerReference, {
          isIconPlayer: true,
          iconTeamId: teamId,
          isTeamOwner: false,
          ownerTeamId: null,
          teamId,
          status: 'icon',
          updatedAt: serverTimestamp(),
        })
      }

      if (isChangingOwnerPlayer) {
        if (currentOwnerPlayerReference) {
          transaction.update(currentOwnerPlayerReference, {
            isIconPlayer: false,
            iconTeamId: null,
            isTeamOwner: false,
            ownerTeamId: null,
            teamId: null,
            status: 'available',
            updatedAt: serverTimestamp(),
          })
        }
        if (selectedOwnerPlayerReference) {
          transaction.update(selectedOwnerPlayerReference, {
            isIconPlayer: false,
            iconTeamId: null,
            isTeamOwner: true,
            ownerTeamId: teamId,
            teamId,
            status: 'owner',
            updatedAt: serverTimestamp(),
          })
        }
      }
    })
  } catch (error) {
    throw formatWriteError(error)
  }
}

export async function deleteTeam(teamId) {
  const teamReference = doc(teamsCollection, teamId)
  const privateTeamReference = doc(privateTeamsCollection, teamId)

  try {
    await runTransaction(db, async (transaction) => {
      const [teamSnapshot, auctionSnapshot] = await Promise.all([
        transaction.get(teamReference),
        transaction.get(auctionReference),
      ])
      ensureAuctionIsNotRunning(auctionSnapshot)
      if (!teamSnapshot.exists()) {
        throw new Error('This team no longer exists. Refresh the list and try again.')
      }

      const team = teamSnapshot.data()
      if (!isTeamDeletable(team)) {
        throw new Error('Teams with auction players or spending cannot be deleted.')
      }

      const iconPlayerReference = doc(playersCollection, team.iconPlayerId)
      const ownerPlayerReference = team.ownerPlayerId
        ? doc(playersCollection, team.ownerPlayerId)
        : null
      if (team.ownerPlayerId === team.iconPlayerId) {
        throw new Error('The team owner and icon player assignments are invalid. Deletion was cancelled.')
      }

      const [iconPlayerSnapshot, ownerPlayerSnapshot] = await Promise.all([
        transaction.get(iconPlayerReference),
        ownerPlayerReference
          ? transaction.get(ownerPlayerReference)
          : Promise.resolve(null),
        transaction.get(privateTeamReference),
      ])
      if (!iconPlayerSnapshot.exists()) {
        throw new Error('The team’s icon player could not be found. Deletion was cancelled.')
      }

      const iconPlayer = iconPlayerSnapshot.data()
      if (iconPlayer.iconTeamId !== teamId || iconPlayer.isIconPlayer !== true) {
        throw new Error('The team’s icon player assignment has changed. Refresh and try again.')
      }

      if (ownerPlayerReference) {
        if (!ownerPlayerSnapshot?.exists()) {
          throw new Error('The team’s owner player could not be found. Deletion was cancelled.')
        }
        const ownerPlayer = ownerPlayerSnapshot.data()
        if (ownerPlayer.ownerTeamId !== teamId || ownerPlayer.isTeamOwner !== true) {
          throw new Error('The team’s owner player assignment has changed. Refresh and try again.')
        }
      }

      transaction.update(iconPlayerReference, {
        isIconPlayer: false,
        iconTeamId: null,
        isTeamOwner: false,
        ownerTeamId: null,
        teamId: null,
        status: 'available',
        updatedAt: serverTimestamp(),
      })
      if (ownerPlayerReference) {
        transaction.update(ownerPlayerReference, {
          isIconPlayer: false,
          iconTeamId: null,
          isTeamOwner: false,
          ownerTeamId: null,
          teamId: null,
          status: 'available',
          updatedAt: serverTimestamp(),
        })
      }
      transaction.delete(teamReference)
      transaction.delete(privateTeamReference)
    })
  } catch (error) {
    throw formatWriteError(error)
  }
}
