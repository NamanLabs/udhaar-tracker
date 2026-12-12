const { settleCredits, dayOf } = require('../src/ml/settlement');
const { buildFeatures } = require('../src/ml/features');
const { fit, predict, evaluate } = require('../src/ml/logistic');
const { trainRiskModel, predictWithReasons } = require('../src/ml/risk');

let seq = 0;
const tx = (type, amount, date, dueDate) => {
  seq += 1;
  return {
    _id: `t${seq}`,
    type,
    amount,
    date: new Date(date),
    dueDate: dueDate ? new Date(dueDate) : undefined,
    createdAt: new Date(new Date(date).getTime() + seq),
  };
};

// Small deterministic random generator so the tests never flake
const makeRng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('FIFO settlement', () => {
  it('applies payments to the oldest credit first and records the settlement day', () => {
    const credits = settleCredits([
      tx('credit', 1000, '2026-01-01', '2026-01-11'),
      tx('credit', 500, '2026-01-06', '2026-01-21'),
      tx('payment', 700, '2026-01-09'),
      tx('payment', 800, '2026-01-16'),
    ]);
    expect(credits).toHaveLength(2);
    expect(credits[0].settledDay - credits[0].dueDay).toBe(5); // 5 days late
    expect(credits[1].settledDay - credits[1].dueDay).toBe(-5); // 5 days early
  });

  it('keeps an unpaid credit open', () => {
    const [credit] = settleCredits([tx('credit', 100, '2026-01-01', '2026-01-11')]);
    expect(credit.settledDay).toBeNull();
  });

  it('uses an advance payment for a later credit', () => {
    const [credit] = settleCredits([
      tx('payment', 300, '2026-02-01'),
      tx('credit', 200, '2026-02-10', '2026-03-01'),
    ]);
    expect(credit.settledDay).toBe(dayOf('2026-02-10'));
  });

  it('lets a same-day payment settle a same-day credit', () => {
    const [credit] = settleCredits([
      tx('payment', 100, '2026-02-01'),
      tx('credit', 100, '2026-02-01', '2026-02-20'),
    ]);
    expect(credit.settledDay).toBe(dayOf('2026-02-01'));
  });
});

describe('Feature engineering', () => {
  it('only uses information that was known on the day the credit was given', () => {
    const [a, b] = settleCredits([
      tx('credit', 100, '2026-01-01', '2026-01-11'),
      tx('credit', 100, '2026-01-06', '2026-01-26'),
      tx('payment', 100, '2026-01-31'),
    ]);

    // On Jan 6 the first credit is neither paid nor overdue yet, so its outcome is unknown
    const atB = buildFeatures(b, [a], b.creditDay);
    expect(atB[0]).toBeCloseTo(0.5);
    expect(atB[2]).toBe(0);
    expect(atB[5]).toBe(1);

    // On Jan 20 the first credit is overdue and still unpaid, which counts as a known late payment
    const day = dayOf('2026-01-20');
    const later = buildFeatures({ amount: 100, creditDay: day, dueDay: dayOf('2026-02-19') }, [a, b], day);
    expect(later[0]).toBeCloseTo(1 / 3);
    expect(later[1]).toBeCloseTo(9);
    expect(later[5]).toBe(2);
  });
});

describe('Logistic regression', () => {
  it('learns a clearly separable problem', () => {
    const X = [];
    const y = [];
    for (let i = -50; i <= 50; i += 1) {
      const x = i / 10;
      if (Math.abs(x) < 0.5) continue;
      X.push([x]);
      y.push(x > 0 ? 1 : 0);
    }
    const model = fit(X, y);
    expect(predict(model, [3])).toBeGreaterThan(0.9);
    expect(predict(model, [-3])).toBeLessThan(0.1);
    expect(evaluate(y, X.map((row) => predict(model, row))).accuracy).toBeGreaterThanOrEqual(0.98);
  });

  it('computes accuracy, precision, recall, F1, AUC and the confusion matrix', () => {
    const m = evaluate([1, 1, 0, 0, 1], [0.9, 0.4, 0.2, 0.8, 0.7]);
    expect(m.confusion).toEqual({ tp: 2, fp: 1, tn: 1, fn: 1 });
    expect(m.accuracy).toBeCloseTo(0.6);
    expect(m.precision).toBeCloseTo(2 / 3);
    expect(m.recall).toBeCloseTo(2 / 3);
    expect(m.f1).toBeCloseTo(2 / 3);
    expect(m.auc).toBeCloseTo(2 / 3);
  });
});

describe('Risk model', () => {
  const rand = makeRng(42);
  // Late payment is driven by a low on-time rate (feature 0); the other columns are noise
  const rows = Array.from({ length: 400 }, (_, i) => {
    const rate = rand();
    const late = rand() < (rate < 0.5 ? 0.85 : 0.1) ? 1 : 0;
    return { customerId: 'c', day: i, x: [rate, rand() * 30, rand() * 3, rand() * 8, rand() * 60, Math.floor(rand() * 4)], y: late };
  });
  const trained = trainRiskModel(rows);

  it('refuses to train on too little data', () => {
    const result = trainRiskModel(rows.slice(0, 10));
    expect(result.ready).toBe(false);
    expect(result.reason).toMatch(/at least/);
  });

  it('learns the real driver and generalises to later data', () => {
    expect(trained.ready).toBe(true);
    expect(trained.samples.total).toBe(400);
    expect(trained.model.weights[0]).toBeLessThan(-0.5); // higher on-time rate means lower risk
    expect(trained.metrics.test.auc).toBeGreaterThan(0.75);
  });

  it('scores a risky customer higher than a safe one and explains why', () => {
    const risky = predictWithReasons([0.1, 10, 1, 5, 30, 0], trained);
    const safe = predictWithReasons([0.9, 0, 1, 5, 30, 0], trained);
    expect(risky.source).toBe('model');
    expect(risky.probability).toBeGreaterThan(safe.probability);
    expect(risky.reasons.length).toBeGreaterThan(0);
  });

  it('falls back to a rule-based score when no model is available', () => {
    const bad = predictWithReasons([0.2, 20, 1, 5, 30, 0], { ready: false });
    const good = predictWithReasons([0.95, 0, 2, 5, 30, 0], { ready: false });
    expect(bad.source).toBe('heuristic');
    expect(bad.band).toBe('high');
    expect(bad.reasons.length).toBeGreaterThan(0);
    expect(good.band).toBe('low');
  });
});