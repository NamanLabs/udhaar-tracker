const isoDay = (d) => new Date(d).toISOString().slice(0, 10);

// Quote cells that need it, and defuse values a spreadsheet would run as a formula
const textCell = (value) => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const buildStatementCsv = (transactions) => {
  const ordered = [...transactions].sort(
    (a, b) => new Date(a.date) - new Date(b.date) || new Date(a.createdAt) - new Date(b.createdAt)
  );
  let balance = 0;
  const lines = [['Date', 'Type', 'Amount', 'Due date', 'Note', 'Balance'].join(',')];
  for (const t of ordered) {
    balance += t.type === 'credit' ? t.amount : -t.amount;
    lines.push(
      [
        isoDay(t.date),
        t.type === 'credit' ? 'Credit' : 'Payment',
        t.amount.toFixed(2),
        t.dueDate ? isoDay(t.dueDate) : '',
        textCell(t.note),
        (Math.round(balance * 100) / 100).toFixed(2),
      ].join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`; // BOM so Excel reads it as UTF-8
};

export const statementFileName = (name) =>
  `statement-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'customer'}-${isoDay(new Date())}.csv`;

export const downloadFile = (fileName, text, mime) => {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};