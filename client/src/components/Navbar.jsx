import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useReminderAlerts } from '../hooks/useReminderAlerts.js';
import Avatar from './Avatar.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const urgent = useReminderAlerts(user, location.pathname);

  const onLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-mark">{'\u20b9'}</span>
          <span>Udhaar Tracker</span>
        </Link>
        <nav className="nav-links">
          {user && (
            <>
              <NavLink to="/" end className="nav-link">Dashboard</NavLink>
              <NavLink to="/customers" className="nav-link">Customers</NavLink>
              <NavLink to="/reminders" className="nav-link">
                Reminders{urgent > 0 && <span className="badge">{urgent}</span>}
              </NavLink>
              <NavLink to="/insights" className="nav-link">Insights</NavLink>
            </>
          )}
          <ThemeToggle />
          {user && (
            <div className="user-chip">
              <Avatar name={user.name} size={28} />
              <span className="nav-user">{user.name}</span>
              <button className="btn btn-secondary btn-sm" onClick={onLogout}>Log out</button>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}