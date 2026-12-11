import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import Balance from '../components/Balance.jsx';

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', phone: '', kind: 'customer' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setError('');
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (status) params.status = status;
      const data = await api.customers.list(params);
      setCustomers(data.customers);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  // Debounce so we do not call the API on every keystroke
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const onAdd = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.customers.create(form);
      setForm({ name: '', phone: '', kind: 'customer' });
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <h1>Customers</h1>

      <form className="card inline-form" onSubmit={onAdd}>
        <input placeholder="Customer name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="customer">Customer (owes me)</option><option value="supplier">Supplier (I owe)</option></select>
        <button className="btn" disabled={saving}>{saving ? 'Adding...' : 'Add customer'}</button>
        {formError && <p className="error full">{formError}</p>}
      </form>

      <div className="toolbar">
        <input placeholder="Search by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          <option value="due">Has dues</option>
          <option value="clear">Cleared</option>
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading...</p>
      ) : customers.length === 0 ? (
        <p className="muted">{search || status ? 'No customers match your filters.' : 'No customers yet. Add one above.'}</p>
      ) : (
        <div className="card">
          <ul className="list">
            {customers.map((c) => (
              <li key={c._id}>
                <div>
                  <Link to={`/customers/${c._id}`}>{c.name}</Link>
                  <div className="muted small">{c.kind === "supplier" ? "Supplier" : "Customer"}{c.phone ? " \u00b7 " + c.phone : ""}</div>
                </div>
                <Balance value={c.balance} kind={c.kind} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}