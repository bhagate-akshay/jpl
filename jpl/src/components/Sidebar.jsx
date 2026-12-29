import {
  BarChart3,
  Gavel,
  LayoutDashboard,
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

export default function Sidebar() {
  return (
    <aside className="admin-sidebar">
      <Link className="admin-sidebar-brand" to="/admin/dashboard">
        <span className="admin-sidebar-mark" aria-hidden="true">C</span>
        <span className="admin-sidebar-brand-copy">
          <strong>CRICKET AUCTION</strong>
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
        <div className="admin-sidebar-season-mark" aria-hidden="true">CA</div>
        <strong>Auction workspace</strong>
        <p>Manage your players and teams in one place.</p>
      </div>
    </aside>
  )
}
