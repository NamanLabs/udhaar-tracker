import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { DEFAULT_REMINDER_TIME, formatTime, money } from '../utils/format.js';

const STORE_KEY = 'udhaar_alerts';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const loadSent = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch {
    return {};
  }
};

// The moment a reminder should fire: its due date (stored as UTC midnight) plus its reminder time
const dueMoment = (r) => {
  const d = new Date(r.dueDate);
  const [h, m] = (r.dueTime || DEFAULT_REMINDER_TIME).split(':').map(Number);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);
};

/**
 * Polls overdue / due-today reminders every minute, returns how many there are,
 * and shows one browser notification per entry per day once its reminder time has passed.
 */
export function useReminderAlerts(user, refreshKey) {
  const [urgent, setUrgent] = useState(0);

  useEffect(() => {
    if (!user) {
      setUrgent(0);
      return undefined;
    }
    let cancelled = false;

    const check = async () => {
      try {
        const { reminders } = await api.reminders(0);
        if (cancelled) return;
        setUrgent(reminders.length);

        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

        const now = new Date();
        const todayKey = dayKey(now);
        const stored = loadSent();
        // Keep only today's records, so each entry can alert again tomorrow while still unpaid
        const sent = Object.fromEntries(Object.entries(stored).filter(([, day]) => day === todayKey));
        let changed = Object.keys(sent).length !== Object.keys(stored).length;

        for (const r of reminders) {
          if (sent[r.transactionId] || dueMoment(r) > now) continue;
          const action = r.action === 'collect' ? `Collect ${money(r.amount)} from` : `Pay ${money(r.amount)} to`;
          const when = r.status === 'overdue' ? 'Overdue' : `Due at ${formatTime(r.dueTime || DEFAULT_REMINDER_TIME)}`;
          try {
            new Notification('Payment reminder', { body: `${action} ${r.name}. ${when}.`, tag: r.transactionId });
          } catch {
            /* some browsers block constructing notifications; the in-app badge still works */
          }
          sent[r.transactionId] = todayKey;
          changed = true;
        }

        if (changed) localStorage.setItem(STORE_KEY, JSON.stringify(sent));
      } catch {
        /* network errors are ignored; the next tick tries again */
      }
    };

    check();
    const timer = setInterval(check, 60000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user, refreshKey]);

  return urgent;
}