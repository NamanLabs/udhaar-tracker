import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { money } from '../utils/format.js';

const NOTIFIED_KEY = 'udhaar_notified';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [urgent, setUrgent] = useState(0);

  // Count of reminders that are overdue or due today; refreshed on every page change
  useEffect(() => {
    if (!user) {
      setUrgent(0);
      return;
    }
    api
      .reminders(0)
      .then(({ reminders }) => {
        setUrgent(reminders.length);

        const canNotify = typeof Notification !== 'undefined' && Notification.permission === 'granted';
        if (reminders.length && canNotify && !sessionStorage.getItem(NOTIFIED_KEY)) {
          sessionStorage.setItem(NOTIFIED_KEY, '1');
          const sum = (action) =>
            reminders.filter((r) => r.action === action).reduce((total, r) => total + r.amount, 0);
          new Notification('Udhaar Tracker', {
            body: `Due today or overdue: collect ${money(sum('collect'))}, pay ${money(sum('pay'))}`,
          });
        }
      })
      .catch(() => {});
  }, [user, location.pathname]);

  const onLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">Udhaar Tracker</Link>
        {user && (
          <nav className="nav-links">
            <NavLink to="/" end>Dashboard</NavLink>
            <NavLink to="/customers">Customers</NavLink>
            <NavLink to="/reminders">
              Reminders{urgent > 0 && <span className="badge">{urgent}</span>}
            </NavLink>
            <span className="muted nav-user">{user.name}</span>
            <button className="btn btn-ghost" onClick={onLogout}>Log out</button>
          </nav>
        )}
      </div>
    </header>
  );
}