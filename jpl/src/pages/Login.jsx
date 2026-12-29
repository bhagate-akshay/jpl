import { useState } from 'react'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { useNavigate } from 'react-router-dom'
import { auth } from '../services/firebase'
import './Login.css'

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      await signInWithEmailAndPassword(auth, email, password)
      navigate('/admin/dashboard', { replace: true })
    } catch (error) {
      console.error('Sign-in failed:', error)

      switch (error.code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
          setErrorMessage('That email and password combination was not recognized.')
          break
        case 'auth/user-disabled':
          setErrorMessage('This account has been disabled. Contact your administrator.')
          break
        case 'auth/too-many-requests':
          setErrorMessage('Too many attempts. Please wait a while and try again.')
          break
        case 'auth/network-request-failed':
          setErrorMessage('Unable to connect. Check your internet connection and try again.')
          break
        default:
          setErrorMessage('We could not sign you in. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-showcase" aria-label="Cricket auction">
        <div className="showcase-content">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">C</span>
            <span>CRICKET AUCTION</span>
          </div>

          <div className="showcase-copy">
            <p className="eyebrow">THE SEASON STARTS HERE</p>
            <h1>Build your team.<br />Own the game.</h1>
            <p className="showcase-description">
              One smart bid at a time. Sign in to take your place in the
              cricket auction.
            </p>
          </div>

          <div className="showcase-footer">
            <span className="live-indicator" aria-hidden="true" />
            <span>YOUR NEXT CHAMPION IS OUT THERE</span>
          </div>
        </div>
        <div className="stadium-art" aria-hidden="true">
          <span className="stadium-ring stadium-ring-one" />
          <span className="stadium-ring stadium-ring-two" />
          <span className="stadium-ball" />
        </div>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <p className="form-kicker">WELCOME BACK</p>
          <h2>Sign in to Cricket Auction</h2>
          <p className="form-intro">Enter your account details to continue.</p>

          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <div className="password-label-row">
              <label htmlFor="password">Password</label>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />

            {errorMessage && (
              <p className="form-message form-error" role="alert">
                {errorMessage}
              </p>
            )}
            <button className="sign-in-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="login-help">
            Need access? Contact your league administrator.
          </p>
        </div>
        <p className="panel-footer">© Cricket Auction</p>
      </section>
    </main>
  )
}
