import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import { money } from '../utils/format.js';

function Stat({ label, value, icon, tone, to, hint }) {
  const body = (
    <>
      <span className={`stat-icon ${tone}`}><Icon name={icon} size={20} /></span>
      <div>
        <div className="muted small">{label}</div>
        <div className="stat-value">{value}</div>
        {hint && <div className="muted small">{hint}</div>}
      </div>
    </>
  );
  return to ? (
    <Link to={to} className="card stat stat-link">{body}</Link>
  ) : (
    <div className="card stat">{body}</div>
  );
}

function PartyList({ title, items, amountClass, emptyText }) {
  return (
    <section className="card flush">
      <div className="card-head"><h2>{title}</h2></div>
      {items.length === 0 ? (
        <p className="muted pad">{emptyText}</p>
      ) : (
        items.map((p) => (
          <Link key={p._id} to={`/customers/${p._id}`} className="row">
            <Avatar name={p.name} />
            <div className="row-main"><div className="row-title">{p.name}</div></div>
            <strong className={amountClass}>{money(p.balance)}</strong>
          </Link>
        ))
      )}
    </section>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.dashboard().then(setData).catch((err) => setError(err.message));
    api.insights.forecast(30).then(setForecast).catch(() => {});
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
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">A quick look at your money in and out.</p>
        </div>
      </div>

      <div className="stats">
        <Stat label="To collect" value={money(data.totalOutstanding)} icon="collect" tone="tone-red" hint={`${data.customersWithDue} customers`} />
        <Stat label="To pay" value={money(data.totalPayable)} icon="pay" tone="tone-blue" hint={`${data.suppliersWithDue} suppliers`} />
        <Stat
          label="Needs attention"
          value={urgent}
          icon="bell"
          tone={urgent ? 'tone-amber' : 'tone-green'}
          to="/reminders"
          hint={`${data.reminders.overdue} overdue, ${data.reminders.today} due today`}
        />
        <Stat label="Received this month" value={money(data.thisMonth.paymentsReceived)} icon="collect" tone="tone-green" hint={`${money(data.thisMonth.creditGiven)} given as credit`} />
      </div>

      {forecast && (
        <section className="card">
          <div className="inline-head">
            <h2>Next 30 days</h2>
            <Link to="/insights">Full insights &rarr;</Link>
          </div>
          <div className="forecast-strip">
            <div>
              <span className="muted small">Likely on time</span>
              <strong className="amount-green">{money(forecast.totals.expectedIn)}</strong>
            </div>
            <div>
              <span className="muted small">Likely late</span>
              <strong className="amount-red">{money(forecast.totals.atRisk)}</strong>
            </div>
            <div>
              <span className="muted small">To pay suppliers</span>
              <strong className="amount-blue">{money(forecast.totals.payables)}</strong>
            </div>
          </div>
          <p className="muted small">
            {forecast.source === 'model'
              ? 'Predicted by the late-payment risk model.'
              : 'Rule-based estimate until there is enough payment history to train the model.'}
          </p>
        </section>
      )}

      <div className="two-col">
        <PartyList title="Collect from" items={data.topDebtors} amountClass="amount-red" emptyText="Nobody owes you anything right now." />
        <PartyList title="Pay to" items={data.topPayables} amountClass="amount-blue" emptyText="You do not owe any supplier right now." />
      </div>
    </>
  );
}