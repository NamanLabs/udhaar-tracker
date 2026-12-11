const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { getBalances, round2 } = require('../utils/balance');
const { getReminders } = require('../utils/reminders');

const withDues = (list) => list.filter((p) => p.balance > 0).sort((a, b) => b.balance - a.balance);
const total = (list) => round2(list.reduce((sum, p) => sum + p.balance, 0));

exports.summary = async (req, res, next) => {
  try {
    const ownerId = req.user._id;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [parties, balances, urgent] = await Promise.all([
      Customer.find({ owner: ownerId }).select('name phone kind').lean(),
      getBalances(ownerId),
      getReminders(ownerId, 0),
    ]);

    const all = parties.map((p) => ({ ...p, balance: balances.get(String(p._id)) || 0 }));
    const customers = all.filter((p) => p.kind !== 'supplier');
    const suppliers = all.filter((p) => p.kind === 'supplier');
    const receivable = withDues(customers); // customers who owe you
    const payable = withDues(suppliers); // suppliers you owe

    const monthRows = await Transaction.aggregate([
      {
        $match: {
          owner: new mongoose.Types.ObjectId(String(ownerId)),
          customer: { $in: customers.map((c) => c._id) },
          date: { $gte: monthStart },
        },
      },
      { $group: { _id: '$type', total: { $sum: '$amount' } } },
    ]);
    const month = Object.fromEntries(monthRows.map((r) => [r._id, round2(r.total)]));

    res.json({
      totalParties: all.length,
      totalCustomers: customers.length,
      customersWithDue: receivable.length,
      totalOutstanding: total(receivable),
      topDebtors: receivable.slice(0, 5),
      totalPayable: total(payable),
      suppliersWithDue: payable.length,
      topPayables: payable.slice(0, 5),
      reminders: {
        overdue: urgent.filter((r) => r.status === 'overdue').length,
        today: urgent.filter((r) => r.status === 'today').length,
      },
      thisMonth: { creditGiven: month.credit || 0, paymentsReceived: month.payment || 0 },
    });
  } catch (err) {
    next(err);
  }
};