process.env.JWT_SECRET = 'test_secret';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');

const TEST_DB = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/udhaar-tracker-test';

// Local calendar date offset by n days, as YYYY-MM-DD
const ymd = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

let headers;
let rameshId;

const addParty = async (body) =>
  (await request(app).post('/api/customers').set(headers).send(body)).body.customer._id;
const addEntry = (id, body) =>
  request(app).post(`/api/customers/${id}/transactions`).set(headers).send(body);
const getReminders = (days) => request(app).get(`/api/reminders?days=${days}`).set(headers);

beforeAll(async () => {
  await mongoose.connect(TEST_DB, { serverSelectionTimeoutMS: 10000 });
  await mongoose.connection.dropDatabase();

  const reg = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Reminder User', email: 'r@test.com', password: 'secret123' });
  headers = { Authorization: `Bearer ${reg.body.token}` };

  // Ramesh: 1000 due yesterday + 500 due in 3 days, paid 700 (clears the oldest first -> 300 left)
  rameshId = await addParty({ name: 'Ramesh' });
  await addEntry(rameshId, { type: 'credit', amount: 1000, dueDate: ymd(-1) });
  await addEntry(rameshId, { type: 'credit', amount: 500, dueDate: ymd(3) });
  await addEntry(rameshId, { type: 'payment', amount: 700 });

  // Supplier the user has to pay today
  const wholesaler = await addParty({ name: 'Wholesaler', kind: 'supplier' });
  await addEntry(wholesaler, { type: 'credit', amount: 2000, dueDate: ymd(0) });

  // Fully paid, must never appear
  const sita = await addParty({ name: 'Sita' });
  await addEntry(sita, { type: 'credit', amount: 100, dueDate: ymd(-1) });
  await addEntry(sita, { type: 'payment', amount: 100 });

  // Due far in the future
  const far = await addParty({ name: 'Far Away' });
  await addEntry(far, { type: 'credit', amount: 400, dueDate: ymd(30) });
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('Reminders', () => {
  it('applies payments to the oldest credit first and sorts by due date', async () => {
    const res = await getReminders(7);
    expect(res.status).toBe(200);
    expect(res.body.reminders.map((r) => [r.name, r.amount, r.status, r.action])).toEqual([
      ['Ramesh', 300, 'overdue', 'collect'],
      ['Wholesaler', 2000, 'today', 'pay'],
      ['Ramesh', 500, 'upcoming', 'collect'],
    ]);
  });

  it('excludes fully paid entries and entries outside the window', async () => {
    const names = (await getReminders(7)).body.reminders.map((r) => r.name);
    expect(names).not.toContain('Sita');
    expect(names).not.toContain('Far Away');
  });

  it('days=0 returns only overdue and due-today entries', async () => {
    const res = await getReminders(0);
    expect(res.body.reminders.map((r) => r.status)).toEqual(['overdue', 'today']);
  });

  it('a longer window includes later due dates', async () => {
    const names = (await getReminders(60)).body.reminders.map((r) => r.name);
    expect(names).toContain('Far Away');
  });

  it('rejects an invalid days value', async () => {
    expect((await getReminders('abc')).status).toBe(400);
  });

  it('rejects an invalid due date and an invalid kind', async () => {
    const badDate = await addEntry(rameshId, { type: 'credit', amount: 10, dueDate: 'not-a-date' });
    expect(badDate.status).toBe(400);

    const badKind = await request(app).post('/api/customers').set(headers).send({ name: 'X', kind: 'vendor' });
    expect(badKind.status).toBe(400);
  });

  it('stores the reminder time and returns it in reminders', async () => {
    const id = await addParty({ name: 'Time Test' });
    const res = await addEntry(id, { type: 'credit', amount: 10, dueDate: ymd(0), dueTime: '18:30' });
    expect(res.status).toBe(201);
    expect(res.body.transaction.dueTime).toBe('18:30');

    const reminder = (await getReminders(0)).body.reminders.find((r) => r.name === 'Time Test');
    expect(reminder.dueTime).toBe('18:30');
    expect(reminder.transactionId).toBe(res.body.transaction._id);

    await request(app).delete(`/api/transactions/${res.body.transaction._id}`).set(headers);
  });

  it('rejects an invalid reminder time', async () => {
    const res = await addEntry(rameshId, { type: 'credit', amount: 10, dueDate: ymd(1), dueTime: '25:99' });
    expect(res.status).toBe(400);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/reminders')).status).toBe(401);
  });

  it('dashboard separates money to collect from money to pay', async () => {
    const res = await request(app).get('/api/dashboard').set(headers);
    expect(res.body.totalOutstanding).toBe(1200); // Ramesh 800 + Far Away 400
    expect(res.body.totalPayable).toBe(2000);
    expect(res.body.reminders).toEqual({ overdue: 1, today: 1 });
  });
});