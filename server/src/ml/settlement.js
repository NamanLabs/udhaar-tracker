const DAY = 24 * 60 * 60 * 1000;
const DEFAULT_TERM_DAYS = 30; // modelling only: entries without a due date are assumed to have a 30 day term
const GRACE_DAYS = 2; // paying up to 2 days after the due date still counts as on time

const round2 = (n) => Math.round(n * 100) / 100;
const dayOf = (d) => Math.floor(new Date(d).getTime() / DAY);

/**
 * FIFO settlement for one party's ledger. Payments are applied to the oldest unpaid credit first
 * (an overpayment is kept as an advance for later credits). Returns every credit with the day it
 * was fully settled, or null while it is still open. Same-day credits are processed before payments.
 */
const settleCredits = (transactions) => {
  const events = transactions
    .map((t) => ({
      id: String(t._id),
      type: t.type,
      amount: t.amount,
      day: dayOf(t.date),
      due: t.dueDate,
      created: new Date(t.createdAt || t.date).getTime(),
    }))
    .sort(
      (a, b) =>
        a.day - b.day || (a.type === b.type ? 0 : a.type === 'credit' ? -1 : 1) || a.created - b.created
    );

  const credits = [];
  const open = [];
  let advance = 0;

  const allocate = (day) => {
    while (advance > 0 && open.length) {
      const credit = open[0];
      const take = Math.min(advance, credit.remaining);
      credit.remaining = round2(credit.remaining - take);
      advance = round2(advance - take);
      if (credit.remaining <= 0) {
        credit.settledDay = day;
        open.shift();
      }
    }
  };

  for (const e of events) {
    if (e.type === 'credit') {
      const credit = {
        id: e.id,
        amount: e.amount,
        creditDay: e.day,
        dueDay: e.due ? dayOf(e.due) : e.day + DEFAULT_TERM_DAYS,
        hasDueDate: Boolean(e.due),
        remaining: e.amount,
        settledDay: null,
      };
      credits.push(credit);
      open.push(credit);
    } else {
      advance = round2(advance + e.amount);
    }
    allocate(e.day);
  }
  return credits;
};

/**
 * What was known about a credit on a given day: settled (on time or late), still unpaid but already
 * past its due date (late), or not decided yet (null).
 */
const outcomeAt = (credit, day) => {
  if (credit.settledDay !== null && credit.settledDay <= day) {
    const delay = credit.settledDay - credit.dueDay;
    return { late: delay > GRACE_DAYS, delay: Math.max(delay, 0) };
  }
  if (day > credit.dueDay + GRACE_DAYS) return { late: true, delay: day - credit.dueDay };
  return null;
};

module.exports = { DAY, DEFAULT_TERM_DAYS, GRACE_DAYS, round2, dayOf, settleCredits, outcomeAt };