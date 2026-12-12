const { FEATURE_NAMES } = require('./features');
const { fit, predict, evaluate, transform } = require('./logistic');

const MIN_ROWS = 40; // fewer labelled credits than this: fall back to a rule-based score
const MIN_PER_CLASS = 5;

const band = (p) => (p < 0.33 ? 'low' : p < 0.6 ? 'medium' : 'high');
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

// Rule-based score used while there is not enough history to train a model
const heuristicProbability = (x) => clamp(0.8 * (1 - x[0]) + 0.2 * Math.min(x[1] / 30, 1), 0.05, 0.95);

const describe = (j, x) => {
  switch (j) {
    case 0: return `Paid ${Math.round(x[0] * 100)}% of past credits on time`;
    case 1: return `Pays about ${Math.round(x[1])} days late on average`;
    case 2: return 'Limited payment history';
    case 3: return 'Large credit amount';
    case 4: return `Long credit term (${Math.round(x[4])} days)`;
    default: return `${x[5]} other unpaid credit${x[5] === 1 ? '' : 's'}`;
  }
};

const modelReasons = (x, model) => {
  const z = transform(x, model.scaler);
  return model.weights
    .map((w, j) => ({ j, contribution: w * z[j] }))
    .filter((c) => c.contribution > 0.05)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 2)
    .map((c) => describe(c.j, x));
};

const heuristicReasons = (x) => {
  const reasons = [];
  if (x[0] < 0.6) reasons.push(describe(0, x));
  if (x[1] > 5) reasons.push(describe(1, x));
  if (x[5] >= 2) reasons.push(describe(5, x));
  if (!reasons.length) reasons.push(x[2] === 0 ? 'No payment history yet' : 'No late payments on record');
  return reasons.slice(0, 2);
};

/**
 * Trains on rows sorted by time: the first 80% train, the latest 20% test (no future data in training).
 * The model that is kept for scoring is refitted on all rows after the holdout evaluation.
 */
const trainRiskModel = (rows) => {
  const sorted = [...rows].sort((a, b) => a.day - b.day);
  if (sorted.length < MIN_ROWS) {
    return { ready: false, samples: sorted.length, reason: `Needs at least ${MIN_ROWS} labelled credit entries (found ${sorted.length}).` };
  }

  const cut = Math.floor(sorted.length * 0.8);
  const train = sorted.slice(0, cut);
  const test = sorted.slice(cut);
  const lateCount = (set) => set.reduce((sum, r) => sum + r.y, 0);
  const trainLate = lateCount(train);
  if (trainLate < MIN_PER_CLASS || train.length - trainLate < MIN_PER_CLASS) {
    return { ready: false, samples: sorted.length, reason: 'Not enough on-time and late examples to learn from yet.' };
  }

  const holdout = fit(train.map((r) => r.x), train.map((r) => r.y));
  const trainProbs = train.map((r) => predict(holdout, r.x));
  const testProbs = test.map((r) => predict(holdout, r.x));

  const majority = trainLate * 2 >= train.length ? 1 : 0;
  const baselineAccuracy = test.filter((r) => r.y === majority).length / test.length;

  const model = fit(sorted.map((r) => r.x), sorted.map((r) => r.y));

  return {
    ready: true,
    model: { ...model, featureNames: FEATURE_NAMES },
    samples: { total: sorted.length, train: train.length, test: test.length, lateRate: lateCount(sorted) / sorted.length },
    metrics: {
      train: evaluate(train.map((r) => r.y), trainProbs),
      test: evaluate(test.map((r) => r.y), testProbs),
      baselineAccuracy,
    },
  };
};

const predictWithReasons = (x, trained) => {
  if (trained && trained.ready) {
    const probability = predict(trained.model, x);
    return { probability, band: band(probability), reasons: modelReasons(x, trained.model), source: 'model' };
  }
  const probability = heuristicProbability(x);
  return { probability, band: band(probability), reasons: heuristicReasons(x), source: 'heuristic' };
};

module.exports = { MIN_ROWS, band, heuristicProbability, trainRiskModel, predictWithReasons };