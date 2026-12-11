import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { money } from '../utils/format.js';

function Stat({ label, value, tone, to }) {
  const body = (
    <>
      <span className="muted">{label}</span>
      <strong className={tone}>{value}</strong>
    </>
  );
  return to ? (
    <Link to={to} className="card stat stat-link">{body}</Link>
  ) : (
    <div className="card stat">{body}</div>
  );
}

function PartyList({ title, items, tone, emptyText }) {
  return (
    <div className="card">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="muted">{emptyText}</p>
      ) : (
        <ul className="list">
          {items.map((p) => (
            <li key={p._id}>
              <Link to={`/customers/${p._id}`}>{p.name}</Link>
              <strong className={tone}>{money(p.balance)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.dashboard().then(setData).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  if (data.totalParties === 0) {
    return (
      <div className="card empty">
        <h2>No customers yet</h2>
        <p className="muted">Add your first customer to start recording udhaar.</p>
        <Link className="btn" to="/customers">Add customer</Link>
      </div>
    );
  }

  const urgent = data.reminders.overdue + data.reminders.today;

  return (
    <>
      <h1>Dashboard</h1>
      <div className="stats">
        <Stat label="To collect" value={money(data.totalOutstanding)} tone="due-text" />
        <Stat label="To pay" value={money(data.totalPayable)} tone="payable-text" />
        <Stat label="Overdue / due today" value={urgent} tone={urgent ? 'due-text' : 'clear-text'} to="/reminders" />
        <Stat label="Credit given this month" value={money(data.thisMonth.creditGiven)} />
        <Stat label="Payments received this month" value={money(data.thisMonth.paymentsReceived)} tone="clear-text" />
      </div>

      <PartyList title="Collect from" items={data.topDebtors} tone="due-text" emptyText="Nobody owes you anything right now." />
      <PartyList title="Pay to" items={data.topPayables} tone="payable-text" emptyText="You do not owe any supplier right now." />
    </>
  );
}