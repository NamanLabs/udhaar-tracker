// Logistic regression written from scratch: standardised features, batch gradient descent,
// L2 regularisation and balanced class weights.

const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

const fitScaler = (X) => {
  const n = X.length;
  const d = X[0].length;
  const means = new Array(d).fill(0);
  const vars = new Array(d).fill(0);
  for (const x of X) x.forEach((v, j) => { means[j] += v / n; });
  for (const x of X) x.forEach((v, j) => { vars[j] += (v - means[j]) ** 2 / n; });
  return { means, stds: vars.map((v) => Math.sqrt(v) || 1) };
};

const transform = (x, scaler) => x.map((v, j) => (v - scaler.means[j]) / scaler.stds[j]);

const fit = (X, y, { lr = 0.2, epochs = 800, l2 = 0.01, balanced = true } = {}) => {
  const scaler = fitScaler(X);
  const Z = X.map((x) => transform(x, scaler));
  const n = Z.length;
  const d = Z[0].length;
  const positives = y.reduce((sum, v) => sum + v, 0);
  const negatives = n - positives;
  const weightPos = balanced && positives ? n / (2 * positives) : 1;
  const weightNeg = balanced && negatives ? n / (2 * negatives) : 1;

  const weights = new Array(d).fill(0);
  let bias = 0;

  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const grad = new Array(d).fill(0);
    let gradBias = 0;
    for (let i = 0; i < n; i += 1) {
      const p = sigmoid(dot(weights, Z[i]) + bias);
      const err = (p - y[i]) * (y[i] ? weightPos : weightNeg);
      for (let j = 0; j < d; j += 1) grad[j] += err * Z[i][j];
      gradBias += err;
    }
    for (let j = 0; j < d; j += 1) weights[j] -= lr * (grad[j] / n + l2 * weights[j]);
    bias -= (lr * gradBias) / n;
  }
  return { weights, bias, scaler };
};

const predict = (model, x) => sigmoid(dot(model.weights, transform(x, model.scaler)) + model.bias);

// ROC AUC from ranks (ties share the average rank)
const auc = (yTrue, probs) => {
  const pos = yTrue.reduce((sum, v) => sum + v, 0);
  const neg = yTrue.length - pos;
  if (!pos || !neg) return null;
  const order = probs.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  let rankSum = 0;
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j < order.length && order[j][0] === order[i][0]) j += 1;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k += 1) if (yTrue[order[k][1]] === 1) rankSum += avgRank;
    i = j;
  }
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
};

const evaluate = (yTrue, probs, threshold = 0.5) => {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  yTrue.forEach((y, i) => {
    const predicted = probs[i] >= threshold ? 1 : 0;
    if (predicted && y) tp += 1;
    else if (predicted && !y) fp += 1;
    else if (!predicted && !y) tn += 1;
    else fn += 1;
  });
  const n = yTrue.length;
  const precision = tp + fp ? tp / (tp + fp) : null;
  const recall = tp + fn ? tp / (tp + fn) : null;
  const f1 = precision !== null && recall !== null && precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : null;
  return {
    n,
    accuracy: n ? (tp + tn) / n : null,
    precision,
    recall,
    f1,
    auc: auc(yTrue, probs),
    confusion: { tp, fp, tn, fn },
  };
};

module.exports = { sigmoid, transform, fit, predict, auc, evaluate };