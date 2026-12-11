import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { formatDate, money } from '../utils/format.js';

const GROUPS = [
  { key: 'overdue', title: 'Overdue', tone: 'due-text' },
  { key: 'today', title: 'Due today', tone: 'advance-text' },
  { key: 'upcoming', title: 'Upcoming', tone: 'muted' },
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

  const enableNotifications = async () => setPermission(await Notification.requestPermission());

  if (error) return <p className="error">{error}</p>;
  if (!reminders) return <p className="muted">Loading...</p>;

  const sum = (action) =>
    reminders.filter((r) => r.action === action).reduce((total, r) => total + r.amount, 0);

  return (
    <>
      <h1>Reminders</h1>

      <div className="card reminder-summary">
        <div>
          <span className="muted">To collect</span>
          <strong className="due-text">{money(sum('collect'))}</strong>
        </div>
        <div>
          <span className="muted">To pay</span>
          <strong className="payable-text">{money(sum('pay'))}</strong>
        </div>
        <div className="reminder-controls">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Next 7 days</option>
            <option value={15}>Next 15 days</option>
            <option value={30}>Next 30 days</option>
          </select>
          {permission === 'default' && (
            <button className="btn btn-ghost" onClick={enableNotifications}>Enable browser notifications</button>
          )}
          {permission === 'granted' && <span className="muted small">Browser notifications are on</span>}
          {permission === 'denied' && <span className="muted small">Notifications are blocked in browser settings</span>}
        </div>
      </div>

      {reminders.length === 0 ? (
        <div className="card empty">
          <h2>Nothing due</h2>
          <p className="muted">Add a due date when you record udhaar and it will show up here.</p>
        </div>
      ) : (
        GROUPS.map(({ key, title, tone }) => {
          const items = reminders.filter((r) => r.status === key);
          if (items.length === 0) return null;
          return (
            <div className="card" key={key}>
              <h2 className={tone}>{title} ({items.length})</h2>
              <ul className="list">
                {items.map((r, i) => (
                  <li key={`${r.customerId}-${r.dueDate}-${i}`}>
                    <div>
                      <strong>{r.action === 'collect' ? 'Collect' : 'Pay'} {money(r.amount)}</strong>{' '}
                      {r.action === 'collect' ? 'from' : 'to'}{' '}
                      <Link to={`/customers/${r.customerId}`}>{r.name}</Link>
                      <div className="muted small">
                        Due {formatDate(r.dueDate)}{r.note ? ` \u00b7 ${r.note}` : ''}
                      </div>
                    </div>
                    {r.phone && <a className="btn btn-ghost" href={`tel:${r.phone}`}>Call</a>}
                  </li>
                ))}
              </ul>
            </div>
          );
        })
      )}
    </>
  );
}