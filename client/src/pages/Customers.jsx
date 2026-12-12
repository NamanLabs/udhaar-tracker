import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import Avatar from '../components/Avatar.jsx';
import Balance from '../components/Balance.jsx';
import Icon from '../components/Icon.jsx';
import RiskChip from '../components/RiskChip.jsx';

const FILTERS = [
  ['', 'All'],
  ['due', 'Has dues'],
  ['clear', 'Cleared'],
];
const EMPTY_FORM = { name: '', phone: '', kind: 'customer' };

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [risk, setRisk] = useState(new Map());
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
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

  useEffect(() => {
    api.insights
      .risk()
      .then((d) => setRisk(new Map(d.customers.map((c) => [String(c.customerId), c]))))
      .catch(() => {});
  }, []);

  const onAdd = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.customers.create(form);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Customers</h1>
          <p className="muted">People who owe you, and suppliers you owe.</p>
        </div>
      </div>

      <form className="card" onSubmit={onAdd}>
        <h2 className="card-title">Add new</h2>
        <div className="form-grid add-party">
          <label className="field">
            <span>Name</span>
            <input placeholder="e.g. Ramesh Kumar" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label className="field">
            <span>Phone (optional)</span>
            <input placeholder="10-digit number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label className="field">
            <span>Type</span>
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <option value="customer">Customer (owes me)</option>
              <option value="supplier">Supplier (I owe)</option>
            </select>
          </label>
          <button className="btn" disabled={saving}>{saving ? 'Adding...' : 'Add'}</button>
        </div>
        {formError && <p className="error">{formError}</p>}
      </form>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={16} />
          <input placeholder="Search by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="segmented">
          {FILTERS.map(([value, label]) => (
            <button key={label} type="button" className={status === value ? 'active' : ''} onClick={() => setStatus(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading...</p>
      ) : customers.length === 0 ? (
        <div className="card empty">
          <p className="muted">{search || status ? 'No customers match your filters.' : 'No customers yet. Add one above.'}</p>
        </div>
      ) : (
        <section className="card flush">
          {customers.map((c) => {
            const r = c.kind !== 'supplier' && c.balance > 0 ? risk.get(String(c._id)) : null;
            return (
              <Link key={c._id} to={`/customers/${c._id}`} className="row">
                <Avatar name={c.name} />
                <div className="row-main">
                  <div className="row-title">{c.name}</div>
                  <div className="muted small">
                    {c.kind === 'supplier' ? 'Supplier' : 'Customer'}
                    {c.phone ? ` \u00b7 ${c.phone}` : ''}
                  </div>
                </div>
                <div className="risk-meta">
                  {r && <RiskChip band={r.band} probability={r.probability} />}
                  <Balance value={c.balance} kind={c.kind} />
                </div>
              </Link>
            );
          })}
        </section>
      )}
    </>
  );
}