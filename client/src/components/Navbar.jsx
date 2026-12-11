import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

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
            <span className="muted nav-user">{user.name}</span>
            <button className="btn btn-ghost" onClick={onLogout}>Log out</button>
          </nav>
        )}
      </div>
    </header>
  );
}