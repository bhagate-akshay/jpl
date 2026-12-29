import { useState } from 'react'
import { signOut } from 'firebase/auth'
import { Link, useNavigate } from 'react-router-dom'
import { auth } from '../../services/firebase'
import './AdminDashboard.css'

export default function AdminDashboard() {
  const navigate = useNavigate()
  const user = auth.currentUser
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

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
    <main className="admin-page">
      <header className="admin-header">
        <Link className="admin-brand" to="/admin/dashboard">
          <span className="admin-brand-mark" aria-hidden="true">C</span>
          <span>CRICKET AUCTION</span>
        </Link>
        <div className="admin-account">
          <span>{user?.email}</span>
          <button
            type="button"
            className="admin-signout"
            onClick={handleSignOut}
            disabled={isSigningOut}
          >
            {isSigningOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </header>

      <section className="admin-content">
        <p className="admin-eyebrow">CONTROL ROOM</p>
        <h1>Admin dashboard</h1>
        <p className="admin-intro">
          You’re signed in and ready to manage your cricket auction.
        </p>

        {errorMessage && (
          <p className="admin-error" role="alert">
            {errorMessage}
          </p>
        )}

        <div className="admin-welcome-card">
          <span className="admin-card-icon" aria-hidden="true">C</span>
          <div>
            <h2>Welcome to the auction control room</h2>
            <p>
              Signed in as <strong>{user?.email}</strong>. Use the links below
              to manage players and teams. Auction controls are coming in a
              later step.
            </p>
          </div>
        </div>

        <nav className="admin-actions" aria-label="Admin tools">
          <Link to="/admin/players">Add player</Link>
          <Link to="/admin/teams">Add team</Link>
        </nav>
      </section>
    </main>
  )
}
