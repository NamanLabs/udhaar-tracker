process.env.JWT_SECRET = 'test_secret';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');

const TEST_DB = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/udhaar-tracker-test';
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

let tokenA;
let tokenB;
let customerId;
let transactionId;

beforeAll(async () => {
  try {
    await mongoose.connect(TEST_DB, { serverSelectionTimeoutMS: 10000 });
    await mongoose.connection.dropDatabase();
  } catch (err) {
    console.error('TEST DB SETUP FAILED:', err);
    throw err;
  }
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

describe('Health', () => {
  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('Auth', () => {
  it('registers a user and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'User A', email: 'a@test.com', password: 'secret123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.password).toBeUndefined();
    tokenA = res.body.token;
  });

  it('rejects duplicate email with 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'User A', email: 'a@test.com', password: 'secret123' });
    expect(res.status).toBe(409);
  });

  it('rejects invalid input with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBe(3);
  });

  it('rejects wrong password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@test.com', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@test.com', password: 'secret123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  it('blocks protected routes without a token', async () => {
    const res = await request(app).get('/api/customers');
    expect(res.status).toBe(401);
  });
});

describe('Customers and transactions', () => {
  it('creates a customer', async () => {
    const res = await request(app)
      .post('/api/customers')
      .set(bearer(tokenA))
      .send({ name: 'Ramesh', phone: '9876543210' });
    expect(res.status).toBe(201);
    expect(res.body.customer.balance).toBe(0);
    customerId = res.body.customer._id;
  });

  it('rejects a customer without a name', async () => {
    const res = await request(app).post('/api/customers').set(bearer(tokenA)).send({ name: '' });
    expect(res.status).toBe(400);
  });

  it('calculates balance from credit and payment', async () => {
    await request(app)
      .post(`/api/customers/${customerId}/transactions`)
      .set(bearer(tokenA))
      .send({ type: 'credit', amount: 1500, note: 'Groceries' });

    const res = await request(app)
      .post(`/api/customers/${customerId}/transactions`)
      .set(bearer(tokenA))
      .send({ type: 'payment', amount: 500 });

    expect(res.status).toBe(201);
    expect(res.body.balance).toBe(1000);
    transactionId = res.body.transaction._id;
  });

  it('rejects negative amount and invalid type', async () => {
    const bad = await request(app)
      .post(`/api/customers/${customerId}/transactions`)
      .set(bearer(tokenA))
      .send({ type: 'credit', amount: -5 });
    expect(bad.status).toBe(400);

    const badType = await request(app)
      .post(`/api/customers/${customerId}/transactions`)
      .set(bearer(tokenA))
      .send({ type: 'gift', amount: 10 });
    expect(badType.status).toBe(400);
  });

  it('lists customers with search and due filter', async () => {
    const search = await request(app).get('/api/customers?search=ram').set(bearer(tokenA));
    expect(search.body.customers.length).toBe(1);

    const due = await request(app).get('/api/customers?status=due').set(bearer(tokenA));
    expect(due.body.customers[0].balance).toBe(1000);

    const none = await request(app).get('/api/customers?search=zzz').set(bearer(tokenA));
    expect(none.body.customers.length).toBe(0);
  });

  it('returns customer detail with transaction history', async () => {
    const res = await request(app).get(`/api/customers/${customerId}`).set(bearer(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.customer.balance).toBe(1000);
    expect(res.body.transactions.length).toBe(2);
  });

  it('returns 400 for a malformed ID and 404 for a missing one', async () => {
    const bad = await request(app).get('/api/customers/not-an-id').set(bearer(tokenA));
    expect(bad.status).toBe(400);

    const missing = await request(app)
      .get(`/api/customers/${new mongoose.Types.ObjectId()}`)
      .set(bearer(tokenA));
    expect(missing.status).toBe(404);
  });
});

describe('Data isolation between users', () => {
  it('does not let another user read, edit or delete a customer', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'User B', email: 'b@test.com', password: 'secret123' });
    tokenB = reg.body.token;

    const get = await request(app).get(`/api/customers/${customerId}`).set(bearer(tokenB));
    expect(get.status).toBe(404);

    const put = await request(app)
      .put(`/api/customers/${customerId}`)
      .set(bearer(tokenB))
      .send({ name: 'Hacked' });
    expect(put.status).toBe(404);

    const del = await request(app).delete(`/api/customers/${customerId}`).set(bearer(tokenB));
    expect(del.status).toBe(404);

    const addTx = await request(app)
      .post(`/api/customers/${customerId}/transactions`)
      .set(bearer(tokenB))
      .send({ type: 'credit', amount: 100 });
    expect(addTx.status).toBe(404);

    const delTx = await request(app).delete(`/api/transactions/${transactionId}`).set(bearer(tokenB));
    expect(delTx.status).toBe(404);

    const list = await request(app).get('/api/customers').set(bearer(tokenB));
    expect(list.body.customers.length).toBe(0);
  });
});

describe('Dashboard', () => {
  it('returns correct totals for the logged-in user only', async () => {
    const a = await request(app).get('/api/dashboard').set(bearer(tokenA));
    expect(a.status).toBe(200);
    expect(a.body.totalOutstanding).toBe(1000);
    expect(a.body.customersWithDue).toBe(1);
    expect(a.body.thisMonth.creditGiven).toBe(1500);
    expect(a.body.thisMonth.paymentsReceived).toBe(500);

    const b = await request(app).get('/api/dashboard').set(bearer(tokenB));
    expect(b.body.totalOutstanding).toBe(0);
  });
});

describe('Deleting', () => {
  it('deleting a transaction updates the balance', async () => {
    const res = await request(app).delete(`/api/transactions/${transactionId}`).set(bearer(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.balance).toBe(1500);
  });

  it('deleting a customer removes their transactions too', async () => {
    const res = await request(app).delete(`/api/customers/${customerId}`).set(bearer(tokenA));
    expect(res.status).toBe(200);

    const Transaction = require('../src/models/Transaction');
    const left = await Transaction.countDocuments({ customer: customerId });
    expect(left).toBe(0);
  });
});