const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { DAY, DEFAULT_TERM_DAYS, GRACE_DAYS, round2, settleCredits, outcomeAt } = require('../ml/settlement');
const { FEATURE_NAMES, buildFeatures, buildRows } = require('../ml/features');
const { MIN_ROWS, trainRiskModel, predictWithReasons } = require('../ml/risk');

const FEATURE_LABELS = {
  onTimeRate: 'Past on-time rate',
  avgDelayDays: 'Average delay (days)',
  priorCount: 'Length of payment history',
  amountLog: 'Credit amount',
  termDays: 'Credit term (days)',
  openCount: 'Other unpaid credits',
};

const r3 = (n) => (n === null || n === undefined ? null : Math.round(n * 1000) / 1000);
const mean = (list) => (list.length ? list.reduce((sum, v) => sum + v, 0) / list.length : null);

// Today's calendar date (server local time) as a day number, matching how due dates are stored
const todayDay = () => {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY);
};

/** Loads one user's ledger, settles every credit (FIFO) and trains the risk model on customers only. */
const analyse = async (ownerId, asOfDay = todayDay()) => {
  const [parties, transactions] = await Promise.all([
    Customer.find({ owner: ownerId }).select('name phone kind').lean(),
    Transaction.find({ owner: ownerId }).lean(),
  ]);

  const byParty = new Map();
  for (const t of transactions) {
    const key = String(t.customer);
    if (!byParty.has(key)) byParty.set(key, []);
    byParty.get(key).push(t);
  }

  const customers = parties.filter((p) => p.kind !== 'supplier');
  const suppliers = parties.filter((p) => p.kind === 'supplier');
  const creditsMap = (list) => new Map(list.map((p) => [String(p._id), settleCredits(byParty.get(String(p._id)) || [])]));

  const customerCredits = creditsMap(customers);
  const supplierCredits = creditsMap(suppliers);
  const rows = buildRows(customerCredits, asOfDay);
  const trained = trainRiskModel(rows);

  return { asOfDay, customers, suppliers, customerCredits, supplierCredits, rows, trained };
};

/** Risk of a late payment for a typical new credit to each customer, most urgent first. */
const buildRiskList = ({ asOfDay, customers, customerCredits, trained }) =>
  customers
    .map((party) => {
      const credits = customerCredits.get(String(party._id));
      const amount = mean(credits.map((c) => c.amount)) || 1000;
      const term = mean(credits.map((c) => c.dueDay - c.creditDay)) || DEFAULT_TERM_DAYS;
      const x = buildFeatures({ amount, creditDay: asOfDay, dueDay: Math.round(asOfDay + term) }, credits, asOfDay);
      const result = predictWithReasons(x, trained);

      const known = credits.map((c) => outcomeAt(c, asOfDay)).filter(Boolean);
      const settled = credits.filter((c) => c.settledDay !== null);
      const outstanding = round2(credits.reduce((sum, c) => sum + c.remaining, 0));
      const avgDaysToPay = settled.length ? mean(settled.map((c) => c.settledDay - c.creditDay)) : null;

      return {
        customerId: party._id,
        name: party.name,
        phone: party.phone,
        probability: r3(result.probability),
        band: result.band,
        reasons: result.reasons,
        source: result.source,
        confidence: known.length >= 3 ? 'normal' : 'low',
        onTimeRate: known.length ? r3(known.filter((o) => !o.late).length / known.length) : null,
        avgDaysToPay: avgDaysToPay === null ? null : Math.round(avgDaysToPay * 10) / 10,
        creditCount: credits.length,
        outstanding,
        priority: round2(outstanding * result.probability),
      };
    })
    .sort((a, b) => b.priority - a.priority || b.probability - a.probability);

const buildModelReport = ({ trained, rows }) => {
  const notes = {
    label: `A credit counts as late when it is paid more than ${GRACE_DAYS} days after its due date, or is still unpaid past that point.`,
    missingDueDate: `Entries without a due date are modelled with a ${DEFAULT_TERM_DAYS} day term.`,
    split: 'Time-based split: the earliest 80% of credits train the model, the latest 20% test it. The scoring model is refitted on all data afterwards.',
    algorithm: 'Logistic regression implemented from scratch (gradient descent, L2 regularisation, balanced class weights).',
  };

  if (!trained.ready) {
    return { ready: false, reason: trained.reason, samples: rows.length, minRows: MIN_ROWS, notes };
  }

  const clean = (m) => ({
    n: m.n,
    accuracy: r3(m.accuracy),
    precision: r3(m.precision),
    recall: r3(m.recall),
    f1: r3(m.f1),
    auc: r3(m.auc),
    confusion: m.confusion,
  });

  return {
    ready: true,
    samples: { ...trained.samples, lateRate: r3(trained.samples.lateRate) },
    metrics: {
      train: clean(trained.metrics.train),
      test: clean(trained.metrics.test),
      baselineAccuracy: r3(trained.metrics.baselineAccuracy),
    },
    featureImportance: trained.model.weights
      .map((w, j) => ({
        feature: FEATURE_NAMES[j],
        label: FEATURE_LABELS[FEATURE_NAMES[j]],
        weight: r3(w),
        effect: w > 0 ? 'increases risk' : 'reduces risk',
      }))
      .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)),
    notes,
  };
};

/**
 * Expected cash flow by week. For each unpaid customer credit, the model's probability of a late payment
 * splits the amount into "expected on time" and "at risk". Overdue credits are fully at risk.
 * Unpaid supplier credits are payables, assumed to be paid on their due date.
 */
const buildForecast = ({ asOfDay, customerCredits, supplierCredits, trained }, days = 30) => {
  const weeks = Math.ceil(days / 7);
  const buckets = [{ key: 'overdue', label: 'Overdue' }];
  for (let w = 1; w <= weeks; w += 1) buckets.push({ key: `week${w}`, label: `Week ${w}` });
  buckets.forEach((b) => Object.assign(b, { expected: 0, atRisk: 0, payables: 0, count: 0 }));

  const bucketFor = (dueDay) => {
    const offset = dueDay - asOfDay;
    if (offset < 0) return 0;
    if (offset >= days) return null;
    return 1 + Math.floor(offset / 7);
  };

  for (const credits of customerCredits.values()) {
    credits.forEach((credit, i) => {
      if (credit.remaining <= 0) return;
      const idx = bucketFor(credit.dueDay);
      if (idx === null) return;
      const bucket = buckets[idx];
      bucket.count += 1;
      if (idx === 0) {
        bucket.atRisk += credit.remaining;
        return;
      }
      const x = buildFeatures(credit, credits.slice(0, i), asOfDay);
      const p = predictWithReasons(x, trained).probability;
      bucket.expected += credit.remaining * (1 - p);
      bucket.atRisk += credit.remaining * p;
    });
  }

  for (const credits of supplierCredits.values()) {
    for (const credit of credits) {
      if (credit.remaining <= 0) continue;
      const idx = bucketFor(credit.dueDay);
      if (idx !== null) buckets[idx].payables += credit.remaining;
    }
  }

  buckets.forEach((b) => {
    b.expected = round2(b.expected);
    b.atRisk = round2(b.atRisk);
    b.payables = round2(b.payables);
  });
  const sum = (key) => round2(buckets.reduce((total, b) => total + b[key], 0));
  const totals = { expectedIn: sum('expected'), atRisk: sum('atRisk'), payables: sum('payables') };
  totals.net = round2(totals.expectedIn - totals.payables);

  return {
    asOf: new Date(asOfDay * DAY).toISOString().slice(0, 10),
    days,
    source: trained.ready ? 'model' : 'heuristic',
    totals,
    buckets,
  };
};

module.exports = { analyse, buildRiskList, buildModelReport, buildForecast, todayDay };