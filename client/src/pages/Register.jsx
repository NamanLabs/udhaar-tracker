import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import AuthShell from '../components/AuthShell.jsx';

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(form);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="It takes a minute. Your ledger stays private to you."
      footer={<>Already registered? <Link to="/login">Log in</Link></>}
    >
      <form onSubmit={onSubmit} className="stack">
        <label className="field">
          <span>Name</span>
          <input name="name" value={form.name} onChange={onChange} required autoFocus />
        </label>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" value={form.email} onChange={onChange} required />
        </label>
        <label className="field">
          <span>Password (min 6 characters)</span>
          <input name="password" type="password" value={form.password} onChange={onChange} required minLength={6} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-block" disabled={busy}>{busy ? 'Creating...' : 'Create account'}</button>
      </form>
    </AuthShell>
  );
}