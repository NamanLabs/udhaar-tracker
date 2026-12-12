const { outcomeAt } = require('./settlement');

const FEATURE_NAMES = ['onTimeRate', 'avgDelayDays', 'priorCount', 'amountLog', 'termDays', 'openCount'];

/**
 * Features for one credit, using ONLY what was known on `day` (the day the credit was given).
 * Past outcomes that were not yet known on that day are ignored, which prevents label leakage.
 */
const buildFeatures = (credit, priorCredits, day) => {
  let known = 0;
  let onTime = 0;
  let delaySum = 0;
  let open = 0;

  for (const prior of priorCredits) {
    const outcome = outcomeAt(prior, day);
    if (outcome) {
      known += 1;
      if (!outcome.late) onTime += 1;
      delaySum += outcome.delay;
    }
    if (prior.settledDay === null || prior.settledDay > day) open += 1;
  }

  return [
    (onTime + 1) / (known + 2), // smoothed on-time rate, 0.5 when there is no history
    known ? Math.min(delaySum / known, 60) : 0, // average delay in days
    Math.log1p(known),
    Math.log1p(credit.amount),
    Math.min(Math.max(credit.dueDay - credit.creditDay, 0), 90), // credit term in days
    open,
  ];
};

/** Labelled training rows from every party's credits, as of `asOfDay`, oldest first. */
const buildRows = (creditsByCustomer, asOfDay) => {
  const rows = [];
  for (const [customerId, credits] of creditsByCustomer) {
    credits.forEach((credit, i) => {
      const outcome = outcomeAt(credit, asOfDay);
      if (!outcome) return; // not due yet and still unpaid: no label
      rows.push({
        customerId,
        day: credit.creditDay,
        x: buildFeatures(credit, credits.slice(0, i), credit.creditDay),
        y: outcome.late ? 1 : 0,
      });
    });
  }
  return rows.sort((a, b) => a.day - b.day);
};

module.exports = { FEATURE_NAMES, buildFeatures, buildRows };