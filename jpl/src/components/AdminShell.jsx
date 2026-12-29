import { useState } from 'react'
import { signOut } from 'firebase/auth'
import { useLocation, useNavigate } from 'react-router-dom'
import { auth } from '../services/firebase'
import Sidebar from './Sidebar'
import './AdminShell.css'

const PAGE_LABELS = {
  '/admin/dashboard': 'Overview',
  '/admin/players': 'Players',
  '/admin/teams': 'Teams',
  '/admin/auction': 'Auction control',
}

export default function AdminShell({ children, auctionStatus }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const user = auth.currentUser
  const userLabel = user?.displayName || 'Administrator'
  const userEmail = user?.email || 'Admin account'

  const handleSignOut = async () => {
    setErrorMessage('')
    setIsSigningOut(true)

    try {
      await signOut(auth)
      navigate('/login', { replace: true })
    } catch (error) {
      console.error('Sign-out failed:', error)
      setErrorMessage('We could not sign you out. Please try again.')
      setIsSigningOut(false)
    }
  }

  return (
    <div className="admin-shell">
      <Sidebar
        userLabel={userLabel}
        userEmail={userEmail}
        onSignOut={handleSignOut}
        isSigningOut={isSigningOut}
      />
      <div className="admin-shell-main">
        <header className="admin-topbar">
          <nav className="admin-topbar-breadcrumbs" aria-label="Breadcrumb">
            <span>Admin workspace</span>
            <span aria-hidden="true">›</span>
            <strong>{PAGE_LABELS[pathname] || 'Admin workspace'}</strong>
          </nav>
          {auctionStatus && (
            <span className={`admin-topbar-status is-${auctionStatus}`}>
              <span aria-hidden="true" />
              {auctionStatus === 'running'
                ? 'Auction live'
                : auctionStatus === 'paused'
                  ? 'Auction paused'
                  : auctionStatus === 'completed'
                    ? 'Auction complete'
                    : 'Auction waiting'}
            </span>
          )}
        </header>
        {errorMessage && <p className="admin-shell-error" role="alert">{errorMessage}</p>}
        <div className="admin-shell-content">{children}</div>
      </div>
    </div>
  )
}
