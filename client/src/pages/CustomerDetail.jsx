import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import Balance from '../components/Balance.jsx';
import { formatDate, money, today } from '../utils/format.js';

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState('');
  const [txForm, setTxForm] = useState({ type: 'credit', amount: '', note: '', date: today(), dueDate: '' });
  const [txError, setTxError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', phone: '' });

  const load = useCallback(async () => {
    try {
      setError('');
      const data = await api.customers.get(id);
      setCustomer(data.customer);
      setTransactions(data.transactions);
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const onAddTransaction = async (e) => {
    e.preventDefault();
    setTxError('');
    setSaving(true);
    try {
      await api.customers.addTransaction(id, {
        type: txForm.type,
        amount: Number(txForm.amount),
        note: txForm.note,
        date: txForm.date,
        dueDate: txForm.type === 'credit' && txForm.dueDate ? txForm.dueDate : undefined,
      });
      setTxForm({ ...txForm, amount: '', note: '', dueDate: '' });
      await load();
    } catch (err) {
      setTxError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const onDeleteTransaction = async (txId) => {
    if (!window.confirm('Delete this entry?')) return;
    try {
      await api.deleteTransaction(txId);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const onSaveEdit = async (e) => {
    e.preventDefault();
    try {
      await api.customers.update(id, editForm);
      setEditing(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const onDeleteCustomer = async () => {
    if (!window.confirm(`Delete ${customer.name} and all their entries? This cannot be undone.`)) return;
    try {
      await api.customers.remove(id);
      navigate('/customers');
    } catch (err) {
      setError(err.message);
    }
  };

  if (error && !customer) {
    return (
      <>
        <p className="error">{error}</p>
        <Link to="/customers">Back to customers</Link>
      </>
    );
  }
  if (!customer) return <p className="muted">Loading...</p>;

  return (
    <>
      <Link to="/customers" className="muted">&larr; All customers</Link>

      <div className="card header-card">
        {editing ? (
          <form className="inline-form" onSubmit={onSaveEdit}>
            <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required />
            <input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} placeholder="Phone" />
            <button className="btn">Save</button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
          </form>
        ) : (
          <>
            <div>
              <h1>{customer.name}</h1>
              {customer.phone && <p className="muted">{customer.phone}</p>}
            </div>
            <div className="header-actions">
              <Balance value={customer.balance} kind={customer.kind} large />
              <div>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setEditForm({ name: customer.name, phone: customer.phone || '' });
                    setEditing(true);
                  }}
                >
                  Edit
                </button>
                <button className="btn btn-danger" onClick={onDeleteCustomer}>Delete</button>
              </div>
            </div>
          </>
        )}
      </div>

      {error && <p className="error">{error}</p>}

      <form className="card tx-form" onSubmit={onAddTransaction}>
        <h2>Add entry</h2>
        <div className="tx-grid">
          <select value={txForm.type} onChange={(e) => setTxForm({ ...txForm, type: e.target.value })}>
            <option value="credit">{customer.kind === "supplier" ? "Bought on credit" : "Gave udhaar (credit)"}</option>
            <option value="payment">{customer.kind === "supplier" ? "Paid supplier" : "Received payment"}</option>
          </select>
          <input type="number" min="0.01" step="0.01" placeholder="Amount (INR)" value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} required />
          <input type="date" value={txForm.date} max={today()} onChange={(e) => setTxForm({ ...txForm, date: e.target.value })} required />
          {txForm.type === "credit" && (<label>Due date (optional)<input type="date" value={txForm.dueDate} min={txForm.date} onChange={(e) => setTxForm({ ...txForm, dueDate: e.target.value })} /></label>)}
          <input placeholder="Note (optional)" maxLength={200} value={txForm.note} onChange={(e) => setTxForm({ ...txForm, note: e.target.value })} />
        </div>
        {txError && <p className="error">{txError}</p>}
        <button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Add entry'}</button>
      </form>

      <div className="card">
        <h2>History</h2>
        {transactions.length === 0 ? (
          <p className="muted">No entries yet.</p>
        ) : (
          <ul className="list">
            {transactions.map((t) => (
              <li key={t._id}>
                <div>
                  <strong className={t.type === 'credit' ? 'due-text' : 'clear-text'}>
                    {t.type === 'credit' ? '+ Udhaar' : '- Payment'} {money(t.amount)}
                  </strong>
                  <div className="muted small">{formatDate(t.date)}{t.dueDate ? " \u00b7 due " + formatDate(t.dueDate) : ""}{t.note ? ` · ${t.note}` : ''}</div>
                </div>
                <button className="btn btn-ghost" onClick={() => onDeleteTransaction(t._id)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}