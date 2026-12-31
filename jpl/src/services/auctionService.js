import {
  collection,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import {
  AUCTION_MAX_ROSTER_SIZE,
  AUCTION_MIN_ROSTER_SIZE,
  AUCTION_MINIMUM_PLAYER_BASE_POINTS,
  AUCTION_OPENING_BID_POINTS,
  canTeamPlaceAuctionBid,
  getRosterReservePoints,
  getTeamAuctionPolicyUpdateState,
  getTeamAuctionResetState,
  getNextAuctionBid,
  isAvailableAuctionPlayer,
  shuffleAuctionPlayers,
} from '../utils/auctionRules'

const playersCollection = collection(db, 'players')
const teamsCollection = collection(db, 'teams')
const auctionReference = doc(db, 'auctions', 'current')

const idleAuction = {
  status: 'idle',
  currentPlayerId: null,
  currentTeamId: null,
  currentBidPoints: 0,
  remainingPlayerIds: [],
  soldPlayerIds: [],
  unsoldPlayerIds: [],
  unsoldRoundActive: false,
}

const sharedOverviewSubscribers = new Set()
let unsubscribeSharedOverview = null
let sharedAuction = { ...idleAuction }
let sharedPlayers = []
let sharedTeams = []
let sharedAuctionReady = false
let sharedPlayersReady = false
let sharedTeamsReady = false

const formatAuctionWriteError = (error) => {
  if (error?.code === 'permission-denied') {
    const uid = auth.currentUser?.uid
    const adminSetup = uid
      ? ` Ensure users/${uid} has active: true and role: "admin" or "super_admin".`
      : ' Sign in with an active admin account.'
    return new Error(`Firestore denied this auction change.${adminSetup}`)
  }

  return error instanceof Error ? error : new Error('Could not update the auction.')
}

function readRecords(snapshot) {
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((left, right) => (left.name || left.teamName || '').localeCompare(right.name || right.teamName || ''))
}

export function subscribeAuctionOverview(onData, onError) {
  const subscriber = { onData, onError }
  sharedOverviewSubscribers.add(subscriber)

  const publish = () => {
    if (!sharedAuctionReady || !sharedPlayersReady || !sharedTeamsReady) return
    const overview = {
      auction: sharedAuction,
      players: sharedPlayers,
      teams: sharedTeams,
    }
    sharedOverviewSubscribers.forEach((item) => item.onData(overview))
  }

  const publishError = (error) => {
    sharedOverviewSubscribers.forEach((item) => item.onError?.(error))
  }

  if (unsubscribeSharedOverview) {
    if (sharedAuctionReady && sharedPlayersReady && sharedTeamsReady) {
      onData({
        auction: sharedAuction,
        players: sharedPlayers,
        teams: sharedTeams,
      })
    }
  } else {
    sharedAuction = { ...idleAuction }
    sharedPlayers = []
    sharedTeams = []
    sharedAuctionReady = false
    sharedPlayersReady = false
    sharedTeamsReady = false

    const unsubscribeAuction = onSnapshot(
      auctionReference,
      (snapshot) => {
        sharedAuction = snapshot.exists() ? snapshot.data() : { ...idleAuction }
        sharedAuctionReady = true
        publish()
      },
      publishError,
    )
    const unsubscribePlayers = onSnapshot(
      playersCollection,
      (snapshot) => {
        sharedPlayers = readRecords(snapshot)
        sharedPlayersReady = true
        publish()
      },
      publishError,
    )
    const unsubscribeTeams = onSnapshot(
      teamsCollection,
      (snapshot) => {
        sharedTeams = readRecords(snapshot)
        sharedTeamsReady = true
        publish()
      },
      publishError,
    )

    unsubscribeSharedOverview = () => {
      unsubscribeAuction()
      unsubscribePlayers()
      unsubscribeTeams()
    }
  }

  return () => {
    sharedOverviewSubscribers.delete(subscriber)
    if (sharedOverviewSubscribers.size === 0 && unsubscribeSharedOverview) {
      unsubscribeSharedOverview()
      unsubscribeSharedOverview = null
    }
  }
}

export async function applyAuctionPointUpdates() {
  try {
    const [playersSnapshot, teamsSnapshot] = await Promise.all([
      getDocs(playersCollection),
      getDocs(teamsCollection),
    ])
    const playerReferences = playersSnapshot.docs.map((snapshot) => snapshot.ref)
    const teamReferences = teamsSnapshot.docs.map((snapshot) => snapshot.ref)

    return await runTransaction(db, async (transaction) => {
      const [auctionSnapshot, playerSnapshots, teamSnapshots] = await Promise.all([
        transaction.get(auctionReference),
        Promise.all(playerReferences.map((reference) => transaction.get(reference))),
        Promise.all(teamReferences.map((reference) => transaction.get(reference))),
      ])
      const playerUpdates = playerSnapshots
        .map((snapshot, index) => ({ reference: playerReferences[index], snapshot }))
        .filter(({ snapshot }) =>
          snapshot.exists() && snapshot.data().basePoints !== AUCTION_OPENING_BID_POINTS,
        )
      const teamUpdates = teamSnapshots
        .map((snapshot, index) => ({
          reference: teamReferences[index],
          state: getTeamAuctionPolicyUpdateState(snapshot.data()),
          currentTeam: snapshot.data(),
        }))
        .filter(({ state, currentTeam }) =>
          Object.entries(state).some(([field, value]) => currentTeam[field] !== value),
        )
      const auction = auctionSnapshot.exists() ? auctionSnapshot.data() : null
      const updateCurrentOpeningBid = auction &&
        ['running', 'paused'].includes(auction.status) &&
        auction.currentPlayerId &&
        !auction.currentTeamId &&
        auction.currentBidPoints !== AUCTION_OPENING_BID_POINTS

      playerUpdates.forEach(({ reference }) => {
        transaction.update(reference, { basePoints: AUCTION_OPENING_BID_POINTS })
      })
      teamUpdates.forEach(({ reference, state }) => {
        transaction.update(reference, state)
      })
      if (updateCurrentOpeningBid) {
        transaction.update(auctionReference, { currentBidPoints: AUCTION_OPENING_BID_POINTS })
      }

      return {
        playersUpdated: playerUpdates.length,
        teamsUpdated: teamUpdates.length,
        currentBidUpdated: Boolean(updateCurrentOpeningBid),
      }
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

async function findNextQueuedPlayer(transaction, playerIds, isEligiblePlayer = isAvailableAuctionPlayer) {
  const pendingPlayerIds = [...(playerIds || [])]
  while (pendingPlayerIds.length > 0) {
    const playerId = pendingPlayerIds.shift()
    const playerReference = doc(playersCollection, playerId)
    const playerSnapshot = await transaction.get(playerReference)
    if (!playerSnapshot.exists()) continue
    const player = playerSnapshot.data()
    if (isEligiblePlayer(player)) {
      return {
        playerId,
        playerReference,
        remainingPlayerIds: pendingPlayerIds,
      }
    }
  }

  return {
    playerId: null,
    playerReference: null,
    remainingPlayerIds: [],
  }
}

async function findNextUnsoldPlayer(transaction, playerIds, currentPlayerId, currentWillBeUnsold) {
  const pendingPlayerIds = [...new Set(playerIds || [])]
  if (currentWillBeUnsold && currentPlayerId && !pendingPlayerIds.includes(currentPlayerId)) {
    pendingPlayerIds.push(currentPlayerId)
  }

  const unsoldPlayerIds = []
  for (const playerId of pendingPlayerIds) {
    if (playerId === currentPlayerId && currentWillBeUnsold) {
      unsoldPlayerIds.push(playerId)
      continue
    }

    const playerSnapshot = await transaction.get(doc(playersCollection, playerId))
    if (playerSnapshot.exists() && playerSnapshot.data().status === 'unsold') {
      unsoldPlayerIds.push(playerId)
    }
  }

  const [nextPlayerId, ...remainingPlayerIds] = unsoldPlayerIds
  return {
    playerId: nextPlayerId || null,
    playerReference: nextPlayerId ? doc(playersCollection, nextPlayerId) : null,
    remainingPlayerIds,
  }
}

async function hasEligibleTeamForReauction(transaction, teamReferences) {
  const teamSnapshots = await Promise.all(
    teamReferences.map((teamReference) => transaction.get(teamReference)),
  )
  return teamSnapshots.some((teamSnapshot) =>
    teamSnapshot.exists() &&
    canTeamPlaceAuctionBid(teamSnapshot.data(), AUCTION_OPENING_BID_POINTS),
  )
}

async function findNextAuctionPlayer(
  transaction,
  auction,
  teamReferences,
  currentPlayerId,
  currentWillBeUnsold,
) {
  if (!auction.unsoldRoundActive) {
    const nextAvailablePlayer = await findNextQueuedPlayer(
      transaction,
      auction.remainingPlayerIds,
    )
    if (nextAvailablePlayer.playerId) {
      return { ...nextAvailablePlayer, unsoldRoundActive: false }
    }
  } else {
    const nextUnsoldPlayer = await findNextQueuedPlayer(
      transaction,
      auction.remainingPlayerIds,
      (player) => player.status === 'unsold',
    )
    if (nextUnsoldPlayer.playerId) {
      if (!await hasEligibleTeamForReauction(transaction, teamReferences)) {
        return { playerId: null, playerReference: null, remainingPlayerIds: [], unsoldRoundActive: false }
      }
      return { ...nextUnsoldPlayer, unsoldRoundActive: true }
    }
  }

  const nextUnsoldPlayer = await findNextUnsoldPlayer(
    transaction,
    auction.unsoldPlayerIds,
    currentPlayerId,
    currentWillBeUnsold,
  )
  if (
    !nextUnsoldPlayer.playerId ||
    !await hasEligibleTeamForReauction(transaction, teamReferences)
  ) {
    return { playerId: null, playerReference: null, remainingPlayerIds: [], unsoldRoundActive: false }
  }

  return { ...nextUnsoldPlayer, unsoldRoundActive: true }
}

async function readRunningAuction(transaction) {
  const auctionSnapshot = await transaction.get(auctionReference)
  if (!auctionSnapshot.exists() || auctionSnapshot.data().status !== 'running') {
    throw new Error('The auction is not running.')
  }

  const auction = auctionSnapshot.data()
  if (!auction.currentPlayerId) {
    throw new Error('There is no current player. Refresh the auction control.')
  }

  return auction
}

async function advanceAuction(transaction, auction, nextPlayer, auctionFields = {}) {
  if (nextPlayer.playerReference) {
    transaction.update(nextPlayer.playerReference, {
      status: 'auctioning',
      updatedAt: serverTimestamp(),
    })
  }

  transaction.update(auctionReference, {
    status: nextPlayer.playerId ? 'running' : 'completed',
    currentPlayerId: nextPlayer.playerId,
    currentTeamId: null,
    currentBidPoints: nextPlayer.playerId ? AUCTION_OPENING_BID_POINTS : 0,
    remainingPlayerIds: nextPlayer.remainingPlayerIds,
    unsoldRoundActive: nextPlayer.unsoldRoundActive,
    previousBidTeamId: null,
    previousBidPoints: null,
    updatedAt: serverTimestamp(),
    ...(nextPlayer.playerId ? {} : { completedAt: serverTimestamp() }),
    ...auctionFields,
  })
}

export async function startAuction() {
  try {
    const [playersSnapshot, teamsSnapshot] = await Promise.all([
      getDocs(playersCollection),
      getDocs(teamsCollection),
    ])
    const availablePlayers = shuffleAuctionPlayers(
      readRecords(playersSnapshot).filter(isAvailableAuctionPlayer),
    )

    if (teamsSnapshot.empty) {
      throw new Error('Add at least one team before starting the auction.')
    }
    if (availablePlayers.length === 0) {
      throw new Error('There are no available players to auction.')
    }

    const [firstPlayer, ...remainingPlayers] = availablePlayers
    const currentPlayerReference = doc(playersCollection, firstPlayer.id)
    const teamReferences = teamsSnapshot.docs.map((teamSnapshot) =>
      doc(teamsCollection, teamSnapshot.id),
    )

    await runTransaction(db, async (transaction) => {
      const [auctionSnapshot, currentTeamSnapshots] = await Promise.all([
        transaction.get(auctionReference),
        Promise.all(teamReferences.map((teamReference) => transaction.get(teamReference))),
      ])
      if (auctionSnapshot.exists() && auctionSnapshot.data().status !== 'idle') {
        throw new Error('An auction has already been started.')
      }
      if (!currentTeamSnapshots.some((teamSnapshot) => teamSnapshot.exists())) {
        throw new Error('Add at least one team before starting the auction.')
      }

      const currentPlayerSnapshot = await transaction.get(currentPlayerReference)
      if (
        !currentPlayerSnapshot.exists() ||
        currentPlayerSnapshot.data().status !== 'available' ||
        currentPlayerSnapshot.data().teamId ||
        currentPlayerSnapshot.data().iconTeamId ||
        currentPlayerSnapshot.data().ownerTeamId ||
        currentPlayerSnapshot.data().isIconPlayer === true ||
        currentPlayerSnapshot.data().isTeamOwner === true
      ) {
        throw new Error('The first player is no longer available. Refresh and try again.')
      }

      transaction.update(currentPlayerReference, {
        status: 'auctioning',
        updatedAt: serverTimestamp(),
      })
      transaction.set(auctionReference, {
        status: 'running',
        currentPlayerId: firstPlayer.id,
        currentTeamId: null,
        currentBidPoints: AUCTION_OPENING_BID_POINTS,
        remainingPlayerIds: remainingPlayers.map((player) => player.id),
        soldPlayerIds: [],
        unsoldPlayerIds: [],
        unsoldRoundActive: false,
        startedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function pauseAuction() {
  try {
    await runTransaction(db, async (transaction) => {
      await readRunningAuction(transaction)
      transaction.update(auctionReference, {
        status: 'paused',
        updatedAt: serverTimestamp(),
      })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function resumeAuction() {
  try {
    await runTransaction(db, async (transaction) => {
      const auctionSnapshot = await transaction.get(auctionReference)
      if (!auctionSnapshot.exists() || auctionSnapshot.data().status !== 'paused') {
        throw new Error('The auction is not paused.')
      }

      const auction = auctionSnapshot.data()
      if (!auction.currentPlayerId) {
        throw new Error('There is no current player to resume.')
      }
      const playerReference = doc(playersCollection, auction.currentPlayerId)
      const playerSnapshot = await transaction.get(playerReference)
      if (!playerSnapshot.exists() || playerSnapshot.data().status !== 'auctioning') {
        throw new Error('The current player is no longer available. Refresh the auction control.')
      }

      transaction.update(auctionReference, {
        status: 'running',
        updatedAt: serverTimestamp(),
      })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function finishAuction() {
  try {
    await runTransaction(db, async (transaction) => {
      const auctionSnapshot = await transaction.get(auctionReference)
      if (
        !auctionSnapshot.exists() ||
        !['running', 'paused'].includes(auctionSnapshot.data().status)
      ) {
        throw new Error('Only a running or paused auction can be finished.')
      }

      const auction = auctionSnapshot.data()
      const queuedPlayerIds = [...new Set([
        auction.currentPlayerId,
        ...(auction.remainingPlayerIds || []),
      ].filter(Boolean))]
      const playerReferences = queuedPlayerIds.map((playerId) =>
        doc(playersCollection, playerId),
      )
      const playerSnapshots = await Promise.all(
        playerReferences.map((playerReference) => transaction.get(playerReference)),
      )
      const unsoldPlayerIds = new Set(auction.unsoldPlayerIds || [])

      playerSnapshots.forEach((playerSnapshot, index) => {
        if (!playerSnapshot.exists()) return

        const playerId = queuedPlayerIds[index]
        const player = playerSnapshot.data()
        const isCurrentPlayer = playerId === auction.currentPlayerId
        const canMarkUnsold = isCurrentPlayer
          ? player.status === 'auctioning'
          : isAvailableAuctionPlayer(player)
        if (!canMarkUnsold) return

        transaction.update(playerReferences[index], {
          status: 'unsold',
          teamId: null,
          soldFor: null,
          unsoldAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
        unsoldPlayerIds.add(playerId)
      })

      transaction.update(auctionReference, {
        status: 'completed',
        currentPlayerId: null,
        currentTeamId: null,
        currentBidPoints: 0,
        remainingPlayerIds: [],
        unsoldPlayerIds: [...unsoldPlayerIds],
        unsoldRoundActive: false,
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function clearAuctionData() {
  try {
    const [playersSnapshot, teamsSnapshot] = await Promise.all([
      getDocs(playersCollection),
      getDocs(teamsCollection),
    ])
    const playerReferences = playersSnapshot.docs.map((playerSnapshot) =>
      doc(playersCollection, playerSnapshot.id),
    )
    const teamReferences = teamsSnapshot.docs.map((teamSnapshot) =>
      doc(teamsCollection, teamSnapshot.id),
    )

    await runTransaction(db, async (transaction) => {
      const [auctionSnapshot, playerSnapshots, teamSnapshots] = await Promise.all([
        transaction.get(auctionReference),
        Promise.all(playerReferences.map((playerReference) => transaction.get(playerReference))),
        Promise.all(teamReferences.map((teamReference) => transaction.get(teamReference))),
      ])
      const teamResetStates = teamSnapshots.map((teamSnapshot) =>
        teamSnapshot.exists() ? getTeamAuctionResetState(teamSnapshot.data()) : null,
      )

      playerSnapshots.forEach((playerSnapshot, index) => {
        if (!playerSnapshot.exists()) return

        const player = playerSnapshot.data()
        if (
          !['auctioning', 'sold', 'unsold'].includes(player.status) ||
          player.isIconPlayer === true ||
          player.isTeamOwner === true ||
          player.iconTeamId ||
          player.ownerTeamId
        ) {
          return
        }

        transaction.update(playerReferences[index], {
          status: 'available',
          teamId: null,
          soldFor: deleteField(),
          soldAt: deleteField(),
          unsoldAt: deleteField(),
          updatedAt: serverTimestamp(),
        })
      })

      teamSnapshots.forEach((teamSnapshot, index) => {
        if (!teamSnapshot.exists()) return
        transaction.update(teamReferences[index], {
          ...teamResetStates[index],
          updatedAt: serverTimestamp(),
        })
      })

      if (auctionSnapshot.exists()) transaction.delete(auctionReference)
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function placeAuctionBid(teamId) {
  try {
    await runTransaction(db, async (transaction) => {
      const auction = await readRunningAuction(transaction)
      const teamReference = doc(teamsCollection, teamId)
      const playerReference = doc(playersCollection, auction.currentPlayerId)
      const [teamSnapshot, playerSnapshot] = await Promise.all([
        transaction.get(teamReference),
        transaction.get(playerReference),
      ])

      if (!teamSnapshot.exists()) {
        throw new Error('The selected team no longer exists. Refresh and try again.')
      }
      if (!playerSnapshot.exists() || playerSnapshot.data().status !== 'auctioning') {
        throw new Error('The current player is no longer available for bidding.')
      }
      if (auction.currentTeamId === teamId) {
        throw new Error('Choose another team to raise the current bid.')
      }

      const team = teamSnapshot.data()
      const nextBidPoints = getNextAuctionBid(auction)
      if (!canTeamPlaceAuctionBid(team, nextBidPoints)) {
        if (Number(team.rosterCount) >= AUCTION_MAX_ROSTER_SIZE) {
          throw new Error(`This team has reached its ${AUCTION_MAX_ROSTER_SIZE}-player roster limit.`)
        }
        const reservePoints = getRosterReservePoints(team)
        if (
          reservePoints > 0 &&
          Number(team.remainingPoints) < nextBidPoints + reservePoints
        ) {
          throw new Error(
            `This bid requires ${(nextBidPoints + reservePoints).toLocaleString()} points: the bid plus ${reservePoints.toLocaleString()} reserved at ${AUCTION_MINIMUM_PLAYER_BASE_POINTS.toLocaleString()} per player to reach the ${AUCTION_MIN_ROSTER_SIZE}-player minimum.`,
          )
        }
        throw new Error('This team does not have enough points for the next bid.')
      }

      transaction.update(auctionReference, {
        currentTeamId: teamId,
        currentBidPoints: nextBidPoints,
        previousBidTeamId: auction.currentTeamId || null,
        previousBidPoints: auction.currentBidPoints,
        updatedAt: serverTimestamp(),
      })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function undoLastAuctionBid() {
  try {
    await runTransaction(db, async (transaction) => {
      const auction = await readRunningAuction(transaction)

      if (!auction.previousBidTeamId && !auction.previousBidPoints) {
        throw new Error('There is no previous bid to undo.')
      }

      const previousTeamId = auction.previousBidTeamId || null
      const previousBidPoints = auction.previousBidPoints || AUCTION_OPENING_BID_POINTS

      transaction.update(auctionReference, {
        currentTeamId: previousTeamId,
        currentBidPoints: previousBidPoints,
        previousBidTeamId: deleteField(),
        previousBidPoints: deleteField(),
        updatedAt: serverTimestamp(),
      })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function sellCurrentPlayer(expectedAuction) {
  try {
    const teamsSnapshot = await getDocs(teamsCollection)
    const teamReferences = teamsSnapshot.docs.map((teamSnapshot) =>
      doc(teamsCollection, teamSnapshot.id),
    )
    await runTransaction(db, async (transaction) => {
      const auction = await readRunningAuction(transaction)
      if (!auction.currentTeamId) {
        throw new Error('Place at least one bid before selling this player.')
      }
      if (
        expectedAuction &&
        (auction.currentPlayerId !== expectedAuction.playerId ||
          auction.currentTeamId !== expectedAuction.teamId ||
          auction.currentBidPoints !== expectedAuction.bidPoints)
      ) {
        throw new Error('The bid changed before the player could be sold. Refresh and confirm the sale again.')
      }

      const playerReference = doc(playersCollection, auction.currentPlayerId)
      const teamReference = doc(teamsCollection, auction.currentTeamId)
      const [playerSnapshot, teamSnapshot] = await Promise.all([
        transaction.get(playerReference),
        transaction.get(teamReference),
      ])
      if (!playerSnapshot.exists() || playerSnapshot.data().status !== 'auctioning') {
        throw new Error('The current player is no longer available for sale.')
      }
      if (!teamSnapshot.exists()) {
        throw new Error('The highest-bidding team no longer exists.')
      }

      const team = teamSnapshot.data()
      if (!canTeamPlaceAuctionBid(team, auction.currentBidPoints)) {
        throw new Error('The highest-bidding team no longer has enough points or roster space.')
      }

      const rosterPlayerIds = Array.isArray(team.rosterPlayerIds)
        ? [...team.rosterPlayerIds]
        : []
      if (rosterPlayerIds.includes(auction.currentPlayerId)) {
        throw new Error('This player is already on the team roster.')
      }

      const nextPlayer = await findNextAuctionPlayer(
        transaction,
        auction,
        teamReferences,
        auction.currentPlayerId,
        false,
      )
      const soldPlayerIds = [...new Set([...(auction.soldPlayerIds || []), auction.currentPlayerId])]
      transaction.update(playerReference, {
        status: 'sold',
        teamId: auction.currentTeamId,
        soldFor: auction.currentBidPoints,
        soldAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      transaction.update(teamReference, {
        rosterPlayerIds: [...rosterPlayerIds, auction.currentPlayerId],
        rosterCount: rosterPlayerIds.length + 1,
        spentPoints: Number(team.spentPoints || 0) + auction.currentBidPoints,
        remainingPoints: Number(team.remainingPoints) - auction.currentBidPoints,
        updatedAt: serverTimestamp(),
      })
      await advanceAuction(transaction, auction, nextPlayer, {
        soldPlayerIds,
        unsoldPlayerIds: auction.unsoldPlayerIds || [],
      })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}

export async function markCurrentPlayerUnsold(expectedPlayerId) {
  try {
    const teamsSnapshot = await getDocs(teamsCollection)
    const teamReferences = teamsSnapshot.docs.map((teamSnapshot) =>
      doc(teamsCollection, teamSnapshot.id),
    )
    await runTransaction(db, async (transaction) => {
      const auction = await readRunningAuction(transaction)
      if (expectedPlayerId && auction.currentPlayerId !== expectedPlayerId) {
        throw new Error('The current player changed. Refresh before marking a player unsold.')
      }
      const playerReference = doc(playersCollection, auction.currentPlayerId)
      const playerSnapshot = await transaction.get(playerReference)
      if (!playerSnapshot.exists() || playerSnapshot.data().status !== 'auctioning') {
        throw new Error('The current player is no longer available.')
      }

      const unsoldPlayerIds = [...new Set([...(auction.unsoldPlayerIds || []), auction.currentPlayerId])]
      const nextPlayer = await findNextAuctionPlayer(
        transaction,
        auction,
        teamReferences,
        auction.currentPlayerId,
        true,
      )
      transaction.update(playerReference, {
        status: 'unsold',
        teamId: null,
        soldFor: null,
        unsoldAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      await advanceAuction(transaction, auction, nextPlayer, { unsoldPlayerIds })
    })
  } catch (error) {
    throw formatAuctionWriteError(error)
  }
}
