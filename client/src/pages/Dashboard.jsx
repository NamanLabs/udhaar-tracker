import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { money } from '../utils/format.js';

function Stat({ label, value, tone }) {
  return (
    <div className="card stat">
      <span className="muted">{label}</span>
      <strong className={tone}>{value}</strong>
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

  if (data.totalCustomers === 0) {
    return (
      <div className="card empty">
        <h2>No customers yet</h2>
        <p className="muted">Add your first customer to start recording udhaar.</p>
        <Link className="btn" to="/customers">Add customer</Link>
      </div>
    );
  }

  return (
    <>
      <h1>Dashboard</h1>
      <div className="stats">
        <Stat label="Total outstanding" value={money(data.totalOutstanding)} tone="due-text" />
        <Stat label="Customers with dues" value={`${data.customersWithDue} of ${data.totalCustomers}`} />
        <Stat label="Credit given this month" value={money(data.thisMonth.creditGiven)} />
        <Stat label="Payments received this month" value={money(data.thisMonth.paymentsReceived)} tone="clear-text" />
      </div>

      <div className="card">
        <h2>Top debtors</h2>
        {data.topDebtors.length === 0 ? (
          <p className="muted">Nobody owes you anything right now.</p>
        ) : (
          <ul className="list">
            {data.topDebtors.map((c) => (
              <li key={c._id}>
                <Link to={`/customers/${c._id}`}>{c.name}</Link>
                <strong className="due-text">{money(c.balance)}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}