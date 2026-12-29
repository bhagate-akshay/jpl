import AdminShell from './AdminShell'
import './AdminForms.css'

export default function AdminFormLayout({ eyebrow, title, description, children }) {
  return (
    <AdminShell>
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
    </AdminShell>
  )
}
