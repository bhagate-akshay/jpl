import { useEffect, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { Navigate } from 'react-router-dom'
import { auth, db } from '../services/firebase'
import './AdminRoute.css'

export default function AdminRoute({ children }) {
  const [access, setAccess] = useState({
    status: 'checking',
    uid: '',
    errorCode: '',
  })
  const [signOutError, setSignOutError] = useState('')
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)

  useEffect(() => {
    let isMounted = true
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (!isMounted) return
        if (!user) {
          setAccess({ status: 'signed-out', uid: '', errorCode: '' })
          return
        }

        setAccess({ status: 'checking', uid: user.uid, errorCode: '' })
        void getDoc(doc(db, 'users', user.uid))
          .then((adminSnapshot) => {
            if (!isMounted) return
            const userProfile = adminSnapshot.data()
            setAccess({
              status: adminSnapshot.exists() &&
                userProfile.active === true &&
                ['admin', 'super_admin'].includes(userProfile.role)
                ? 'allowed'
                : 'denied',
              uid: user.uid,
              errorCode: '',
            })
          })
          .catch((error) => {
            console.error('Could not check admin access:', error)
            if (isMounted) {
              setAccess({
                status: 'error',
                uid: user.uid,
                errorCode: error.code || 'unknown',
              })
            }
          })
      },
      (error) => {
        console.error('Could not verify the signed-in user:', error)
        if (isMounted) {
          setAccess({ status: 'error', uid: '', errorCode: error.code || 'unknown' })
        }
      },
    )

    return () => {
      isMounted = false
      unsubscribe()
    }
  }, [])

  const retryAdminCheck = async () => {
    if (!access.uid) return

    setIsRetrying(true)
    try {
      const adminSnapshot = await getDoc(doc(db, 'users', access.uid))
      const userProfile = adminSnapshot.data()
      setAccess({
        status: adminSnapshot.exists() &&
          userProfile.active === true &&
          ['admin', 'super_admin'].includes(userProfile.role)
          ? 'allowed'
          : 'denied',
        uid: access.uid,
        errorCode: '',
      })
    } catch (error) {
      console.error('Could not check admin access:', error)
      setAccess({
        status: 'error',
        uid: access.uid,
        errorCode: error.code || 'unknown',
      })
    } finally {
      setIsRetrying(false)
    }
  }

  const handleSignOut = async () => {
    setSignOutError('')
    setIsSigningOut(true)
    try {
      await signOut(auth)
    } catch (error) {
      console.error('Sign-out failed:', error)
      setSignOutError('Could not sign out. Please try again.')
      setIsSigningOut(false)
    }
  }

  if (access.status === 'checking') {
    return (
      <main className="admin-access-loading" aria-live="polite">
        Verifying admin access...
      </main>
    )
  }

  if (access.status === 'signed-out') {
    return <Navigate to="/login" replace />
  }

  if (access.status !== 'allowed') {
    return (
      <main className="admin-access-page">
        <section className="admin-access-card">
          <p className="admin-access-eyebrow">CRICKET AUCTION</p>
          <h1>Admin access required</h1>
          {access.status === 'denied' ? (
            <>
              <p>
                This account is not enabled for admin tools. A Firebase project
                administrator can activate its Firestore user document:
              </p>
              <code>users/{access.uid}</code>
              <p className="admin-access-data">
                Set <strong>active</strong> to <strong>true</strong> and
                <strong> role</strong> to <strong>admin</strong> or{' '}
                <strong>super_admin</strong>.
              </p>
            </>
          ) : access.errorCode === 'permission-denied' ? (
            <>
              <p>
                Firestore denied the                 user-record lookup. Deploy the project
                rules; they allow each signed-in user to read only their own
                user record and only active admins to write auction data. Do not
                make the users collection public.
              </p>
              <code>firebase deploy --only firestore:rules --project cricket-auction-app-fbe99</code>
              <p className="admin-access-data">
                Your existing <code>users/{access.uid}</code> record should have
                <strong> active: true</strong> and{' '}
                <strong>role: "super_admin"</strong>.
              </p>
              <button
                className="admin-access-retry"
                type="button"
                onClick={retryAdminCheck}
                disabled={isRetrying}
              >
                {isRetrying ? 'Checking...' : 'Retry access check'}
              </button>
            </>
          ) : (
            <p>
              We could not verify your admin access
              {access.errorCode ? ` (${access.errorCode})` : ''}. Check your
              connection and try again.
            </p>
          )}
          {signOutError && <p className="admin-access-error" role="alert">{signOutError}</p>}
          <button
            className="admin-access-signout"
            type="button"
            onClick={handleSignOut}
            disabled={isSigningOut}
          >
            {isSigningOut ? 'Signing out...' : 'Sign out'}
          </button>
        </section>
      </main>
    )
  }

  return children
}
