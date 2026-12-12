// Demo data: `npm run seed` creates (or recreates) the demo user with a realistic ledger.
// Random numbers are seeded, so everyone gets the same data.
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const Customer = require('./models/Customer');
const Transaction = require('./models/Transaction');
const { analyse } = require('./utils/insights');

if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');

const DEMO = { name: 'Demo Shopkeeper', email: 'demo@test.com', password: 'demo1234' };
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const TODAY = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
const at = (offset) => new Date(TODAY + Math.round(offset) * DAY);

let state = 2026;
const rand = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (lo, hi) => lo + rand() * (hi - lo);
const pick = (list) => list[Math.floor(rand() * list.length)];
const chance = (p) => rand() < p;

// onTime: chance a credit is paid within the grace period; late: range of days late otherwise
const PROFILES = {
  reliable: { onTime: 0.88, late: [3, 10] },
  average: { onTime: 0.6, late: [4, 18] },
  chronic: { onTime: 0.2, late: [10, 45] },
};

const CUSTOMERS = [
  ['Ramesh Traders', 'reliable'], ['Sunita Stores', 'reliable'], ['Mohan Kirana', 'reliable'], ['Geeta Tailors', 'reliable'],
  ['Anil Electricals', 'reliable'], ['Priya Boutique', 'reliable'], ['Dinesh Hardware', 'reliable'], ['Kavita General Store', 'reliable'],
  ['Suresh Medicals', 'average'], ['Rajesh Footwear', 'average'], ['Meena Bangles', 'average'], ['Vikram Auto Parts', 'average'],
  ['Pooja Sweets', 'average'], ['Harish Cloth House', 'average'], ['Neha Stationers', 'average'], ['Sanjay Mobiles', 'average'],
  ['Bablu Contractors', 'chronic'], ['Lalit Furniture', 'chronic'], ['Rakesh Dairy', 'chronic'],
  ['Gopal Caterers', 'chronic'], ['Imran Tents', 'chronic'], ['Satish Builders', 'chronic'],
];
const SUPPLIERS = ['Sharma Wholesale', 'Gupta Distributors', 'Verma Packaging'];
const NOTES = ['Goods supplied', 'Monthly stock', 'Repair work', 'Festival order', 'Regular supplies', ''];
const MODES = ['Cash', 'UPI', 'Cheque', 'Bank transfer', ''];

// Recent short credits so the Reminders page has overdue, due-today and upcoming entries: [amount, creditDay, dueDay]
const RECENT = {
  'Ramesh Traders': [8500, -2, 0],
  'Suresh Medicals': [12000, -2, 1],
  'Bablu Contractors': [15000, -2, 3],
  'Meena Bangles': [4200, -6, -3],
  'Sharma Wholesale': [20000, -4, 2],
  'Gupta Distributors': [9000, -3, 0],
  'Verma Packaging': [6500, -10, -2],
};

const ledgerFor = (party, profile, owner, count) => {
  const rows = [];
  const term = pick([15, 30, 30, 45]);
  const days = Array.from({ length: count }, () => Math.round(between(-420, -12))).sort((a, b) => a - b);

  for (const day of days) {
    const amount = Math.round(Math.exp(between(Math.log(500), Math.log(25000))) / 50) * 50;
    rows.push({
      type: 'credit', amount, note: pick(NOTES), date: at(day),
      dueDate: chance(0.1) ? undefined : at(day + term), customer: party._id, owner,
    });

    const delay = chance(profile.onTime) ? Math.round(between(-4, 2)) : Math.round(between(...profile.late));
    const payDay = Math.max(day + term + delay, day);
    if (payDay > 0) continue; // not paid yet

    if (chance(0.2)) {
      const first = Math.round(amount / 2);
      rows.push({ type: 'payment', amount: first, note: pick(MODES), date: at(Math.max(day, payDay - 4)), customer: party._id, owner });
      rows.push({ type: 'payment', amount: amount - first, note: pick(MODES), date: at(payDay), customer: party._id, owner });
    } else {
      rows.push({ type: 'payment', amount, note: pick(MODES), date: at(payDay), customer: party._id, owner });
    }
  }

  const recent = RECENT[party.name];
  if (recent) {
    rows.push({ type: 'credit', amount: recent[0], note: 'Recent order', date: at(recent[1]), dueDate: at(recent[2]), customer: party._id, owner });
  }
  return rows;
};

const fmt = (v) => (v === null || v === undefined ? 'n/a' : v.toFixed(3));

const main = async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const old = await User.findOne({ email: DEMO.email });
  if (old) {
    await Transaction.deleteMany({ owner: old._id });
    await Customer.deleteMany({ owner: old._id });
    await User.deleteOne({ _id: old._id });
  }

  const user = await User.create({ name: DEMO.name, email: DEMO.email, password: await bcrypt.hash(DEMO.password, 10) });
  const phone = (i) => `98${String(10000000 + i * 137291).slice(0, 8)}`;

  const parties = await Customer.insertMany([
    ...CUSTOMERS.map(([name], i) => ({ name, phone: phone(i), kind: 'customer', owner: user._id })),
    ...SUPPLIERS.map((name, i) => ({ name, phone: phone(40 + i), kind: 'supplier', owner: user._id })),
  ]);

  const rows = [];
  parties.forEach((party, i) => {
    if (i < CUSTOMERS.length) rows.push(...ledgerFor(party, PROFILES[CUSTOMERS[i][1]], user._id, Math.round(between(13, 19))));
    else rows.push(...ledgerFor(party, PROFILES.reliable, user._id, Math.round(between(6, 9))));
  });
  rows.forEach((row, i) => { row.createdAt = new Date(row.date.getTime() + i); });
  await Transaction.insertMany(rows);

  console.log(`Seeded ${parties.length} parties and ${rows.length} entries for ${DEMO.email} (password: ${DEMO.password})`);

  const { trained } = await analyse(user._id);
  if (trained.ready) {
    const { samples, metrics } = trained;
    console.log(`Risk model: ${samples.total} labelled credits (${Math.round(samples.lateRate * 100)}% late)`);
    console.log(`Test set: AUC ${fmt(metrics.test.auc)}, accuracy ${fmt(metrics.test.accuracy)}, baseline accuracy ${fmt(metrics.baselineAccuracy)}`);
  } else {
    console.log('Risk model not ready:', trained.reason);
  }
  await mongoose.disconnect();
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});