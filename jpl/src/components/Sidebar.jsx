import {
  BarChart3,
  Gavel,
  LayoutDashboard,
  LogOut,
  Shield,
  UsersRound,
} from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'

const navigation = [
  { label: 'Overview', to: '/admin/dashboard', Icon: LayoutDashboard },
  { label: 'Players', to: '/admin/players', Icon: UsersRound },
  { label: 'Teams', to: '/admin/teams', Icon: Shield },
  { label: 'Auction control', to: '/admin/auction', Icon: Gavel },
]

const comingSoon = [
  { label: 'Reports', Icon: BarChart3 },
]

export default function Sidebar({ userLabel, userEmail, onSignOut, isSigningOut }) {
  const initials = userLabel.slice(0, 1).toUpperCase()

  return (
    <aside className="admin-sidebar">
      <Link className="admin-sidebar-brand" to="/admin/dashboard">
        <span className="admin-sidebar-mark" aria-hidden="true"><Gavel size={17} strokeWidth={2} /></span>
        <span className="admin-sidebar-brand-copy">
          <strong>Cricket Auction</strong>
          <small>ADMIN CONSOLE</small>
        </span>
      </Link>

      <p className="admin-sidebar-section-title">WORKSPACE</p>
      <nav className="admin-sidebar-nav" aria-label="Admin navigation">
        {navigation.map(({ label, to, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/admin/dashboard'}
            className={({ isActive }) => `admin-sidebar-link${isActive ? ' is-active' : ''}`}
          >
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <p className="admin-sidebar-section-title admin-sidebar-secondary-title">MANAGEMENT</p>
      <div className="admin-sidebar-nav admin-sidebar-nav-disabled">
        {comingSoon.map(({ label, Icon }) => (
          <span key={label} className="admin-sidebar-link is-disabled" aria-disabled="true">
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
            <small>SOON</small>
          </span>
        ))}
      </div>

      <div className="admin-sidebar-footer">
        <span className="admin-sidebar-user-avatar" aria-hidden="true">{initials}</span>
        <span className="admin-sidebar-user-copy">
          <strong>{userLabel}</strong>
          <small>{userEmail}</small>
        </span>
        <button
          className="admin-sidebar-signout"
          type="button"
          onClick={onSignOut}
          disabled={isSigningOut}
          aria-label={isSigningOut ? 'Signing out' : 'Sign out'}
          title={isSigningOut ? 'Signing out...' : 'Sign out'}
        >
          <LogOut size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
