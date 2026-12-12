import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import RiskChip from '../components/RiskChip.jsx';
import { DEFAULT_REMINDER_TIME, formatDate, formatTime, money } from '../utils/format.js';
import { reminderMessage, whatsappLink } from '../utils/whatsapp.js';

const GROUPS = [
  { key: 'overdue', title: 'Overdue', dot: 'tone-red' },
  { key: 'today', title: 'Due today', dot: 'tone-amber' },
  { key: 'upcoming', title: 'Upcoming', dot: 'tone-blue' },
];

export default function Reminders() {
  const [days, setDays] = useState(7);
  const [sortBy, setSortBy] = useState('due');
  const [reminders, setReminders] = useState(null);
  const [risk, setRisk] = useState(new Map());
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

  useEffect(() => {
    api.insights
      .risk()
      .then((d) => setRisk(new Map(d.customers.map((c) => [String(c.customerId), c]))))
      .catch(() => {});
  }, []);

  const enable = async () => setPermission(await Notification.requestPermission());
  const sendTest = () => new Notification('Udhaar Tracker', { body: 'Alerts are working. You will be reminded at the time you set.' });

  if (error) return <p className="error">{error}</p>;
  if (!reminders) return <p className="muted">Loading...</p>;

  const sum = (action) =>
    reminders.filter((r) => r.action === action).reduce((total, r) => total + r.amount, 0);

  // Follow-up priority = amount x predicted chance of paying late. Payables to suppliers go last.
  const priority = (r) => (r.action === 'collect' ? r.amount * (risk.get(String(r.customerId))?.probability ?? 0.5) : 0);
  const sortItems = (items) =>
    sortBy === 'priority'
      ? [...items].sort((a, b) => priority(b) - priority(a) || new Date(a.dueDate) - new Date(b.dueDate))
      : items;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Reminders</h1>
          <p className="muted">Payments to collect and to make, by due date.</p>
        </div>
        <div className="btn-row">
          <div className="segmented">
            <button type="button" className={sortBy === 'due' ? 'active' : ''} onClick={() => setSortBy('due')}>Due date</button>
            <button type="button" className={sortBy === 'priority' ? 'active' : ''} onClick={() => setSortBy('priority')} title="Amount x predicted chance of paying late">
              Priority
            </button>
          </div>
          <select className="select-inline" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Next 7 days</option>
            <option value={15}>Next 15 days</option>
            <option value={30}>Next 30 days</option>
          </select>
        </div>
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
          const items = sortItems(reminders.filter((r) => r.status === key));
          if (items.length === 0) return null;
          return (
            <section className="card flush" key={key}>
              <div className="card-head group-head">
                <span className={`dot ${dot}`} />
                <h2>{title}</h2>
                <span className="muted small">{items.length}</span>
              </div>
              {items.map((r) => {
                const r2 = r.action === 'collect' ? risk.get(String(r.customerId)) : null;
                const wa = r.action === 'collect' ? whatsappLink(r.phone, reminderMessage(r)) : null;
                return (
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
                    <div className="row-actions">
                      {r2 && <RiskChip band={r2.band} probability={r2.probability} />}
                      {wa && (
                        <a className="btn btn-whatsapp btn-sm" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
                      )}
                      {r.phone && (
                        <a className="btn btn-secondary btn-sm" href={`tel:${r.phone}`}>
                          <Icon name="phone" size={14} /> Call
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })
      )}
    </>
  );
}