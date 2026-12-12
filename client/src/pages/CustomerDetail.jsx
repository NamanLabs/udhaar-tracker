import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import Avatar from '../components/Avatar.jsx';
import Balance from '../components/Balance.jsx';
import Icon from '../components/Icon.jsx';
import RiskChip from '../components/RiskChip.jsx';
import { DEFAULT_REMINDER_TIME, formatDate, formatTime, money, today } from '../utils/format.js';
import { balanceMessage, whatsappLink } from '../utils/whatsapp.js';
import { buildStatementCsv, downloadFile, statementFileName } from '../utils/statement.js';

const blankEntry = () => ({ type: 'credit', amount: '', note: '', date: today(), dueDate: '', dueTime: '' });

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [risk, setRisk] = useState(null);
  const [error, setError] = useState('');
  const [tx, setTx] = useState(blankEntry());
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
      if (data.customer.kind !== 'supplier') {
        api.insights
          .risk()
          .then((r) => setRisk(r.customers.find((c) => String(c.customerId) === String(id)) || null))
          .catch(() => {});
      }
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
      const payload = { type: tx.type, amount: Number(tx.amount), note: tx.note, date: tx.date };
      if (tx.type === 'credit' && tx.dueDate) {
        payload.dueDate = tx.dueDate;
        payload.dueTime = tx.dueTime || DEFAULT_REMINDER_TIME;
      }
      await api.customers.addTransaction(id, payload);
      setTx({ ...blankEntry(), type: tx.type, date: tx.date });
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

  const supplier = customer.kind === 'supplier';
  const labels = supplier
    ? { credit: 'Bought on credit', payment: 'Paid supplier', given: 'Total bought', received: 'Total paid' }
    : { credit: 'Gave udhaar', payment: 'Received payment', given: 'Total given', received: 'Total received' };
  const sumOf = (type) => transactions.filter((t) => t.type === type).reduce((total, t) => total + t.amount, 0);
  const waLink =
    !supplier && customer.balance > 0
      ? whatsappLink(customer.phone, balanceMessage({ name: customer.name, balance: customer.balance }))
      : null;

  const onExport = () =>
    downloadFile(statementFileName(customer.name), buildStatementCsv(transactions), 'text/csv;charset=utf-8');

  return (
    <>
      <Link to="/customers" className="back-link">&larr; All customers</Link>

      <div className="print-only statement-head">
        <h1>Statement: {customer.name}</h1>
        <p>
          {customer.phone ? `${customer.phone} \u00b7 ` : ''}Generated {formatDate(new Date())} {'\u00b7'} Balance {money(customer.balance)}
        </p>
      </div>

      <section className="card profile">
        {editing ? (
          <form className="form-grid edit-party" onSubmit={onSaveEdit}>
            <label className="field">
              <span>Name</span>
              <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required />
            </label>
            <label className="field">
              <span>Phone</span>
              <input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
            </label>
            <div className="btn-row">
              <button className="btn">Save</button>
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <div className="profile-main">
              <Avatar name={customer.name} size={56} />
              <div>
                <h1>{customer.name}</h1>
                <div className="muted small">
                  <span className="chip chip-gray">{supplier ? 'Supplier' : 'Customer'}</span>
                  {customer.phone && (
                    <a className="inline-link" href={`tel:${customer.phone}`}>
                      <Icon name="phone" size={13} /> {customer.phone}
                    </a>
                  )}
                </div>
              </div>
            </div>
            <div className="profile-side">
              <Balance value={customer.balance} kind={customer.kind} large />
              <div className="btn-row no-print">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setEditForm({ name: customer.name, phone: customer.phone || '' });
                    setEditing(true);
                  }}
                >
                  Edit
                </button>
                <button className="btn btn-danger btn-sm" onClick={onDeleteCustomer}>Delete</button>
              </div>
            </div>
          </>
        )}
      </section>

      {risk && !supplier && (
        <section className="card risk-card">
          <div className="risk-head">
            <RiskChip band={risk.band} probability={risk.probability} />
            <span className="muted small">
              Chance of a late payment on a new credit
              {risk.source === 'model' ? ', predicted by the risk model' : ' (rule-based estimate)'}
              {risk.confidence === 'low' ? ', limited history' : ''}
            </span>
          </div>
          <p className="small">{risk.reasons.join(' \u00b7 ')}</p>
        </section>
      )}

      <div className="mini-stats">
        <div className="card mini">
          <span className="muted small">{labels.given}</span>
          <strong>{money(sumOf('credit'))}</strong>
        </div>
        <div className="card mini">
          <span className="muted small">{labels.received}</span>
          <strong className="amount-green">{money(sumOf('payment'))}</strong>
        </div>
        <div className="card mini">
          <span className="muted small">Entries</span>
          <strong>{transactions.length}</strong>
        </div>
      </div>

      <div className="action-bar no-print">
        {waLink && (
          <a className="btn btn-whatsapp btn-sm" href={waLink} target="_blank" rel="noreferrer">Remind on WhatsApp</a>
        )}
        <button className="btn btn-secondary btn-sm" onClick={onExport} disabled={!transactions.length}>Export CSV</button>
        <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>Print statement</button>
      </div>

      {error && <p className="error">{error}</p>}

      <form className="card no-print" onSubmit={onAddTransaction}>
        <h2 className="card-title">Add entry</h2>

        <div className="segmented full">
          <button type="button" className={tx.type === 'credit' ? 'active' : ''} onClick={() => setTx({ ...tx, type: 'credit' })}>
            {labels.credit}
          </button>
          <button type="button" className={tx.type === 'payment' ? 'active' : ''} onClick={() => setTx({ ...tx, type: 'payment', dueDate: '', dueTime: '' })}>
            {labels.payment}
          </button>
        </div>

        <div className="form-grid tx-grid">
          <label className="field">
            <span>Amount (INR)</span>
            <input type="number" min="0.01" step="0.01" placeholder="0.00" value={tx.amount} onChange={(e) => setTx({ ...tx, amount: e.target.value })} required />
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" value={tx.date} max={today()} onChange={(e) => setTx({ ...tx, date: e.target.value })} required />
          </label>
          {tx.type === 'credit' && (
            <>
              <label className="field">
                <span>Due date (optional)</span>
                <input type="date" value={tx.dueDate} min={tx.date} onChange={(e) => setTx({ ...tx, dueDate: e.target.value })} />
              </label>
              <label className="field">
                <span>Remind me at</span>
                <input type="time" value={tx.dueTime} disabled={!tx.dueDate} onChange={(e) => setTx({ ...tx, dueTime: e.target.value })} />
              </label>
            </>
          )}
          <label className="field wide">
            <span>Note (optional)</span>
            <input placeholder="What was it for?" maxLength={200} value={tx.note} onChange={(e) => setTx({ ...tx, note: e.target.value })} />
          </label>
        </div>

        {tx.type === 'credit' && (
          <p className="muted small hint">
            Set a due date to get a reminder. If you skip the time, the reminder is at {formatTime(DEFAULT_REMINDER_TIME)}.
          </p>
        )}
        {txError && <p className="error">{txError}</p>}
        <button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Add entry'}</button>
      </form>

      <section className="card flush">
        <div className="card-head"><h2>History</h2></div>
        {transactions.length === 0 ? (
          <p className="muted pad">No entries yet.</p>
        ) : (
          transactions.map((t) => {
            const isCredit = t.type === 'credit';
            return (
              <div className="row" key={t._id}>
                <span className={`tx-icon ${isCredit ? 'tone-red' : 'tone-green'}`}>
                  <Icon name={isCredit ? 'pay' : 'collect'} size={16} />
                </span>
                <div className="row-main">
                  <div className="row-title">{labels[t.type]}</div>
                  <div className="muted small">
                    {formatDate(t.date)}
                    {t.note ? ` \u00b7 ${t.note}` : ''}
                  </div>
                  {t.dueDate && (
                    <span className="chip chip-amber chip-sm">
                      <Icon name="clock" size={12} /> Due {formatDate(t.dueDate)}
                      {t.dueTime ? ` \u00b7 ${formatTime(t.dueTime)}` : ''}
                    </span>
                  )}
                </div>
                <strong className={isCredit ? 'amount-red' : 'amount-green'}>
                  {isCredit ? '+' : '-'} {money(t.amount)}
                </strong>
                <button className="btn btn-secondary btn-sm no-print" onClick={() => onDeleteTransaction(t._id)}>Delete</button>
              </div>
            );
          })
        )}
      </section>
    </>
  );
}