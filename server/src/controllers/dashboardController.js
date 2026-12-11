const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { getBalances, round2 } = require('../utils/balance');

exports.summary = async (req, res, next) => {
  try {
    const ownerId = req.user._id;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [customers, balances, monthRows] = await Promise.all([
      Customer.find({ owner: ownerId }).select('name phone').lean(),
      getBalances(ownerId),
      Transaction.aggregate([
        { $match: { owner: new mongoose.Types.ObjectId(String(ownerId)), date: { $gte: monthStart } } },
        { $group: { _id: '$type', total: { $sum: '$amount' } } },
      ]),
    ]);

    const withBalance = customers.map((c) => ({ ...c, balance: balances.get(String(c._id)) || 0 }));
    const debtors = withBalance.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance);
    const month = Object.fromEntries(monthRows.map((r) => [r._id, round2(r.total)]));

    res.json({
      totalCustomers: customers.length,
      customersWithDue: debtors.length,
      totalOutstanding: round2(debtors.reduce((sum, c) => sum + c.balance, 0)),
      topDebtors: debtors.slice(0, 5),
      thisMonth: { creditGiven: month.credit || 0, paymentsReceived: month.payment || 0 },
    });
  } catch (err) {
    next(err);
  }
};