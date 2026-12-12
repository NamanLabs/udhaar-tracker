import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import { DEFAULT_REMINDER_TIME, formatDate, formatTime, money } from '../utils/format.js';

const GROUPS = [
  { key: 'overdue', title: 'Overdue', dot: 'tone-red' },
  { key: 'today', title: 'Due today', dot: 'tone-amber' },
  { key: 'upcoming', title: 'Upcoming', dot: 'tone-blue' },
];

export default function Reminders() {
  const [days, setDays] = useState(7);
  const [reminders, setReminders] = useState(null);
  const [error, setError] = useState('');
  const [permission, setPermission] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );

  useEffect(() => {
    setError('');
    api
      .reminders(days)
      .then((data) => setReminders(data.reminders))
      .catch((err) => setError(err.message));
  }, [days]);

  const enable = async () => setPermission(await Notification.requestPermission());
  const sendTest = () => new Notification('Udhaar Tracker', { body: 'Alerts are working. You will be reminded at the time you set.' });

  if (error) return <p className="error">{error}</p>;
  if (!reminders) return <p className="muted">Loading...</p>;

  const sum = (action) =>
    reminders.filter((r) => r.action === action).reduce((total, r) => total + r.amount, 0);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Reminders</h1>
          <p className="muted">Payments to collect and to make, by due date.</p>
        </div>
        <select className="select-inline" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Next 7 days</option>
          <option value={15}>Next 15 days</option>
          <option value={30}>Next 30 days</option>
        </select>
      </div>

      <div className="stats two">
        <div className="card stat">
          <span className="stat-icon tone-red"><Icon name="collect" size={20} /></span>
          <div>
            <div className="muted small">To collect</div>
            <div className="stat-value">{money(sum('collect'))}</div>
          </div>
        </div>
        <div className="card stat">
          <span className="stat-icon tone-blue"><Icon name="pay" size={20} /></span>
          <div>
            <div className="muted small">To pay</div>
            <div className="stat-value">{money(sum('pay'))}</div>
          </div>
        </div>
      </div>

      <div className="card notify">
        <div>
          <h2>Browser alerts</h2>
          <p className="muted small">
            You get an alert at each entry reminder time (default {formatTime(DEFAULT_REMINDER_TIME)}) while Udhaar Tracker is open in a browser tab.
          </p>
        </div>
        <div className="btn-row">
          {permission === 'default' && <button className="btn" onClick={enable}>Enable alerts</button>}
          {permission === 'granted' && (
            <>
              <span className="chip chip-green">On</span>
              <button className="btn btn-secondary btn-sm" onClick={sendTest}>Send test</button>
            </>
          )}
          {permission === 'denied' && <span className="chip chip-red">Blocked in browser settings</span>}
          {permission === 'unsupported' && <span className="chip chip-gray">Not supported here</span>}
        </div>
      </div>

      {reminders.length === 0 ? (
        <div className="card empty">
          <h2>Nothing due</h2>
          <p className="muted">Add a due date when you record udhaar and it will show up here.</p>
        </div>
      ) : (
        GROUPS.map(({ key, title, dot }) => {
          const items = reminders.filter((r) => r.status === key);
          if (items.length === 0) return null;
          return (
            <section className="card flush" key={key}>
              <div className="card-head group-head">
                <span className={`dot ${dot}`} />
                <h2>{title}</h2>
                <span className="muted small">{items.length}</span>
              </div>
              {items.map((r) => (
                <div className="row" key={r.transactionId}>
                  <Avatar name={r.name} />
                  <div className="row-main">
                    <div className="row-title">
                      {r.action === 'collect' ? 'Collect' : 'Pay'} {money(r.amount)} {r.action === 'collect' ? 'from' : 'to'}{' '}
                      <Link to={`/customers/${r.customerId}`}>{r.name}</Link>
                    </div>
                    <div className="muted small">
                      Due {formatDate(r.dueDate)} at {formatTime(r.dueTime || DEFAULT_REMINDER_TIME)}
                      {r.note ? ` \u00b7 ${r.note}` : ''}
                    </div>
                  </div>
                  {r.phone && (
                    <a className="btn btn-secondary btn-sm" href={`tel:${r.phone}`}>
                      <Icon name="phone" size={14} /> Call
                    </a>
                  )}
                </div>
              ))}
            </section>
          );
        })
      )}
    </>
  );
}