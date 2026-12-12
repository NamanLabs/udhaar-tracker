export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth-wrap">
      <aside className="auth-brand">
        <div className="brand-mark large">{'\u20b9'}</div>
        <h2>Never lose track of udhaar again</h2>
        <ul>
          <li>Customer-wise ledger with automatic balances</li>
          <li>Due dates and reminders at the time you choose</li>
          <li>Know what to collect and what to pay</li>
        </ul>
      </aside>
      <section className="auth-form">
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
        <p className="muted small auth-footer">{footer}</p>
      </section>
    </div>
  );
}