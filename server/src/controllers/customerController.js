const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { getBalances } = require('../utils/balance');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.create = async (req, res, next) => {
  try {
    const { name, phone, address, kind } = req.body;
    const customer = await Customer.create({ name, phone, address, kind, owner: req.user._id });
    res.status(201).json({ customer: { ...customer.toObject(), balance: 0 } });
  } catch (err) {
    next(err);
  }
};

exports.list = async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const filter = { owner: req.user._id };

    if (search) {
      const rx = new RegExp(escapeRegex(String(search)), 'i');
      filter.$or = [{ name: rx }, { phone: rx }];
    }

    const [customers, balances] = await Promise.all([
      Customer.find(filter).sort({ name: 1 }).lean(),
      getBalances(req.user._id),
    ]);

    let result = customers.map((c) => ({ ...c, balance: balances.get(String(c._id)) || 0 }));
    if (status === 'due') result = result.filter((c) => c.balance > 0);
    if (status === 'clear') result = result.filter((c) => c.balance <= 0);

    res.json({ customers: result });
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, owner: req.user._id }).lean();
    if (!customer) return res.status(404).json({ message: 'Customer not found' });

    const [transactions, balances] = await Promise.all([
      Transaction.find({ customer: customer._id, owner: req.user._id }).sort({ date: -1, createdAt: -1 }).lean(),
      getBalances(req.user._id, customer._id),
    ]);

    res.json({
      customer: { ...customer, balance: balances.get(String(customer._id)) || 0 },
      transactions,
    });
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { name, phone, address, kind } = req.body;
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { name, phone, address, kind },
      { new: true, runValidators: true, omitUndefined: true }
    );
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    res.json({ customer });
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const customer = await Customer.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    await Transaction.deleteMany({ customer: customer._id, owner: req.user._id });
    res.json({ message: 'Customer and their transactions deleted' });
  } catch (err) {
    next(err);
  }
};