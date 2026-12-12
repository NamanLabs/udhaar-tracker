const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const inrCompact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });
const pad = (n) => String(n).padStart(2, '0');

export const DEFAULT_REMINDER_TIME = '09:00';

export const money = (n) => inr.format(n || 0);
export const compactMoney = (n) => inrCompact.format(n || 0);

export const percent = (v, digits = 1) => (v === null || v === undefined ? '\u2014' : `${(v * 100).toFixed(digits)}%`);
export const fixed3 = (v) => (v === null || v === undefined ? '\u2014' : v.toFixed(3));

// Dates are stored as UTC midnight of the calendar day the user picked
export const formatDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

// "18:30" -> "6:30 PM"
export const formatTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
};

// Today's date in the user's local timezone as YYYY-MM-DD
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};