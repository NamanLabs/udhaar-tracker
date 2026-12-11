const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');

const round2 = (n) => Math.round(n * 100) / 100;

// Returns Map<customerId, balance>. balance = credit - payment (positive = customer owes you)
const getBalances = async (ownerId, customerId) => {
  const match = { owner: new mongoose.Types.ObjectId(String(ownerId)) };
  if (customerId) match.customer = new mongoose.Types.ObjectId(String(customerId));

  const rows = await Transaction.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$customer',
        balance: {
          $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', { $multiply: ['$amount', -1] }] },
        },
      },
    },
  ]);

  return new Map(rows.map((r) => [String(r._id), round2(r.balance)]));
};

module.exports = { getBalances, round2 };