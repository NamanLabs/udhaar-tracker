const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { round2 } = require('./balance');

const DAY = 24 * 60 * 60 * 1000;

// Today's calendar date as UTC midnight, so it compares cleanly with due dates (stored as UTC midnight)
const startOfToday = () => {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
};

const statusOf = (due, today) => (due < today ? 'overdue' : due < today + DAY ? 'today' : 'upcoming');

/**
 * Unpaid credit entries that have a due date and are overdue or due within `days` from today.
 * Payments are applied to the oldest credit first (FIFO), so each entry shows only what is still unpaid.
 */
const getReminders = async (ownerId, days = 7) => {
  const [parties, transactions] = await Promise.all([
    Customer.find({ owner: ownerId }).select('name phone kind').lean(),
    Transaction.find({ owner: ownerId }).sort({ date: 1, createdAt: 1 }).lean(),
  ]);

  const partyById = new Map(parties.map((p) => [String(p._id), p]));
  const entriesByParty = new Map();
  for (const t of transactions) {
    const key = String(t.customer);
    if (!entriesByParty.has(key)) entriesByParty.set(key, []);
    entriesByParty.get(key).push(t);
  }

  const today = startOfToday();
  const horizon = today + (days + 1) * DAY;
  const reminders = [];

  for (const [key, entries] of entriesByParty) {
    const party = partyById.get(key);
    if (!party) continue;

    let unallocated = round2(
      entries.filter((t) => t.type === 'payment').reduce((sum, t) => sum + t.amount, 0)
    );

    for (const t of entries) {
      if (t.type !== 'credit') continue;

      const covered = Math.min(unallocated, t.amount);
      unallocated = round2(unallocated - covered);
      const remaining = round2(t.amount - covered);
      if (remaining <= 0 || !t.dueDate) continue;

      const due = new Date(t.dueDate).getTime();
      if (due >= horizon) continue;

      reminders.push({
        customerId: party._id,
        name: party.name,
        phone: party.phone,
        kind: party.kind,
        action: party.kind === 'supplier' ? 'pay' : 'collect',
        amount: remaining,
        transactionId: t._id,
        dueDate: t.dueDate,
        dueTime: t.dueTime || null,
        note: t.note,
        status: statusOf(due, today),
      });
    }
  }

  return reminders.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
};

module.exports = { getReminders };