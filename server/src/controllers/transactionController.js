const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { getBalances } = require('../utils/balance');

exports.add = async (req, res, next) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, owner: req.user._id });
    if (!customer) return res.status(404).json({ message: 'Customer not found' });

    const { type, amount, note, date, dueDate, dueTime } = req.body;
    const transaction = await Transaction.create({
      type,
      amount,
      note,
      date,
      dueDate,
      dueTime,
      customer: customer._id,
      owner: req.user._id,
    });

    const balances = await getBalances(req.user._id, customer._id);
    res.status(201).json({ transaction, balance: balances.get(String(customer._id)) || 0 });
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const transaction = await Transaction.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!transaction) return res.status(404).json({ message: 'Transaction not found' });

    const balances = await getBalances(req.user._id, transaction.customer);
    res.json({ message: 'Transaction deleted', balance: balances.get(String(transaction.customer)) || 0 });
  } catch (err) {
    next(err);
  }
};