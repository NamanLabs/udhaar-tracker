import { formatDate, money } from './format.js';

// Builds a click-to-chat link. Ten digit Indian numbers get the 91 country code.
export const whatsappLink = (phone, text) => {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length < 11 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

export const reminderMessage = ({ name, amount, dueDate, status }) => {
  const when = dueDate ? ` which ${status === 'overdue' ? 'was' : 'is'} due on ${formatDate(dueDate)}` : '';
  return `Hello ${name}, a gentle reminder about the payment of ${money(amount)}${when}. Please arrange it at your earliest convenience. Thank you.`;
};

export const balanceMessage = ({ name, balance }) =>
  `Hello ${name}, your outstanding balance with us is ${money(balance)}. Please arrange the payment at your earliest convenience. Thank you.`;