process.env.JWT_SECRET = 'test_secret';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const Customer = require('../src/models/Customer');
const Transaction = require('../src/models/Transaction');

const TEST_DB = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/udhaar-tracker-test';
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const BASE = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
const at = (offset) => new Date(BASE + offset * DAY);

let tokenA;
let tokenB;
let ownerA;
let reliable;
let chronic;

const get = (path, token) => {
  const req = request(app).get(path);
  return token ? req.set({ Authorization: `Bearer ${token}` }) : req;
};

// 20 credits, one every 30 days, each due 10 days later. The reliable customer pays on the due date,
// the chronic one pays 20 days late (on the day the next credit is given).
const ledger = (customer, owner, lateBy) => {
  const rows = [];
  for (let k = 0; k < 20; k += 1) {
    const creditDay = -630 + 30 * k;
    rows.push({ type: 'credit', amount: 1000, date: at(creditDay), dueDate: at(creditDay + 10), customer, owner });
    rows.push({ type: 'payment', amount: 1000, date: at(creditDay + 10 + lateBy), customer, owner });
  }
  return rows;
};

beforeAll(async () => {
  await mongoose.connect(TEST_DB, { serverSelectionTimeoutMS: 10000 });
  await mongoose.connection.dropDatabase();

  const a = await request(app).post('/api/auth/register').send({ name: 'User A', email: 'a@insights.test', password: 'secret123' });
  const b = await request(app).post('/api/auth/register').send({ name: 'User B', email: 'b@insights.test', password: 'secret123' });
  tokenA = a.body.token;
  tokenB = b.body.token;
  ownerA = a.body.user.id;

  reliable = await Customer.create({ name: 'Reliable', owner: ownerA });
  chronic = await Customer.create({ name: 'Chronic', owner: ownerA });
  await Transaction.insertMany([...ledger(reliable._id, ownerA, 0), ...ledger(chronic._id, ownerA, 20)]);
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('Insights API', () => {
  it('requires authentication', async () => {
    for (const path of ['/api/insights/risk', '/api/insights/model', '/api/insights/forecast']) {
      expect((await get(path)).status).toBe(401);
    }
  });

  it('reports "not ready" and an empty list for a user without data', async () => {
    const model = await get('/api/insights/model', tokenB);
    expect(model.status).toBe(200);
    expect(model.body.ready).toBe(false);
    expect(model.body.reason).toMatch(/at least/);
    expect(model.body.samples).toBe(0);

    const risk = await get('/api/insights/risk', tokenB);
    expect(risk.body.customers).toEqual([]);
    expect(risk.body.source).toBe('heuristic');
  });

  it('trains on the ledger and reports honest holdout metrics', async () => {
    const res = await get('/api/insights/model', tokenA);
    expect(res.status).toBe(200);
    expect(res.body.ready).toBe(true);
    expect(res.body.samples.total).toBe(40);
    expect(res.body.metrics.test.auc).toBeGreaterThan(0.95);
    expect(res.body.metrics.test.accuracy).toBeGreaterThanOrEqual(res.body.metrics.baselineAccuracy);
    expect(res.body.featureImportance).toHaveLength(6);
  });

  it('scores the chronic late payer as high risk and the reliable one as low risk', async () => {
    const res = await get('/api/insights/risk', tokenA);
    expect(res.body.source).toBe('model');
    const byName = Object.fromEntries(res.body.customers.map((c) => [c.name, c]));

    expect(byName.Chronic.band).toBe('high');
    expect(byName.Reliable.band).toBe('low');
    expect(byName.Chronic.probability).toBeGreaterThan(byName.Reliable.probability);
    expect(byName.Chronic.reasons.length).toBeGreaterThan(0);
    expect(byName.Chronic.onTimeRate).toBe(0);
    expect(byName.Reliable.onTimeRate).toBe(1);
    expect(byName.Reliable.avgDaysToPay).toBeCloseTo(10, 0);
    expect(byName.Chronic.avgDaysToPay).toBeCloseTo(30, 0);
  });

  it('forecasts expected, at-risk and payable amounts by week', async () => {
    await Transaction.insertMany([
      { type: 'credit', amount: 1000, date: at(-1), dueDate: at(5), customer: reliable._id, owner: ownerA },
      { type: 'credit', amount: 2000, date: at(-1), dueDate: at(5), customer: chronic._id, owner: ownerA },
    ]);
    const supplier = await Customer.create({ name: 'Supplier', kind: 'supplier', owner: ownerA });
    await Transaction.create({ type: 'credit', amount: 700, date: at(-1), dueDate: at(12), customer: supplier._id, owner: ownerA });

    const res = await get('/api/insights/forecast?days=30', tokenA);
    expect(res.status).toBe(200);
    const { totals, buckets } = res.body;

    expect(totals.payables).toBe(700);
    expect(totals.expectedIn + totals.atRisk).toBeCloseTo(3000, 0); // every receivable is split into the two
    expect(totals.atRisk).toBeGreaterThan(totals.expectedIn); // the chronic payer's 2000 is mostly at risk
    expect(totals.net).toBeCloseTo(totals.expectedIn - 700, 1);
    expect(buckets[1].count).toBe(2); // two receivables due in week 1
    expect(buckets[2].payables).toBe(700); // supplier due in week 2
  });

  it('validates the forecast window', async () => {
    expect((await get('/api/insights/forecast?days=3', tokenA)).status).toBe(400);
    expect((await get('/api/insights/forecast?days=abc', tokenA)).status).toBe(400);
  });
});