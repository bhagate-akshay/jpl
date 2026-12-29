import { collection, getDocs } from 'firebase/firestore'
import { db } from './firebase'

export const testFirebaseConnection = async () => {
  try {
    const snapshot = await getDocs(collection(db, 'players'))

    console.log('Firebase connected successfully!')
    console.log('Players found:', snapshot.size)

    return true
  } catch (error) {
    console.error('Firebase connection failed:', error)
    return false
  }
}
