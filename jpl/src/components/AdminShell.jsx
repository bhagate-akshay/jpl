import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { signOut } from 'firebase/auth'
import { useNavigate } from 'react-router-dom'
import { auth } from '../services/firebase'
import Sidebar from './Sidebar'
import './AdminShell.css'

export default function AdminShell({ children }) {
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const user = auth.currentUser
  const userLabel = user?.displayName || user?.email || 'Admin'
  const initials = userLabel.slice(0, 1).toUpperCase()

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
      <Sidebar />
      <div className="admin-shell-main">
        <header className="admin-topbar">
          <div className="admin-topbar-context">
            <span className="admin-topbar-indicator" aria-hidden="true" />
            <span>CRICKET AUCTION</span>
            <span className="admin-topbar-separator">/</span>
            <span className="admin-topbar-muted">Admin workspace</span>
          </div>
          <div className="admin-topbar-account">
            <span className="admin-topbar-user">{userLabel}</span>
            <span className="admin-topbar-avatar" aria-hidden="true">{initials}</span>
            <button
              className="admin-topbar-signout"
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
            >
              <LogOut size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>{isSigningOut ? 'Signing out...' : 'Sign out'}</span>
            </button>
          </div>
        </header>
        {errorMessage && <p className="admin-shell-error" role="alert">{errorMessage}</p>}
        <div className="admin-shell-content">{children}</div>
      </div>
    </div>
  )
}
