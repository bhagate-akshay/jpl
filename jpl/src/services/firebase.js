import { getAnalytics } from 'firebase/analytics'
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyBTFWPQn2GpEOzue0WawkbXiEF8M91Rq0I',
  authDomain: 'cricket-auction-app-fbe99.firebaseapp.com',
  projectId: 'cricket-auction-app-fbe99',
  storageBucket: 'cricket-auction-app-fbe99.firebasestorage.app',
  messagingSenderId: '657027003273',
  appId: '1:657027003273:web:b8182e93a80063fafde758',
  measurementId: 'G-1VFB5CWQHP',
}

export const app = initializeApp(firebaseConfig)
export const analytics = getAnalytics(app)
export const auth = getAuth(app)
export const db = getFirestore(app)
