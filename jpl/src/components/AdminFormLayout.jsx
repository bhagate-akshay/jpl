import { Link } from 'react-router-dom'
import '../pages/admin/AdminDashboard.css'
import './AdminForms.css'

export default function AdminFormLayout({ eyebrow, title, description, children }) {
  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link className="admin-brand" to="/admin/dashboard">
          <span className="admin-brand-mark" aria-hidden="true">C</span>
          <span>CRICKET AUCTION</span>
        </Link>
        <Link className="admin-back-link" to="/admin/dashboard">Back to dashboard</Link>
      </header>

      <section className="admin-form-content">
        <div className="admin-page-heading">
          <div className="admin-page-heading-copy">
            <p className="admin-eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="admin-form-intro">{description}</p>
          </div>
          <span className="admin-page-badge">Admin workspace</span>
        </div>
        {children}
      </section>
    </main>
  )
}
