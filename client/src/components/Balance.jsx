import { money } from '../utils/format.js';

export default function Balance({ value, kind = 'customer', large = false }) {
  const supplier = kind === 'supplier';
  const tone = value > 0 ? (supplier ? 'chip-blue' : 'chip-red') : value < 0 ? 'chip-amber' : 'chip-green';
  const label = value > 0 ? (supplier ? 'You owe' : 'Owes you') : value < 0 ? 'Advance paid' : 'All clear';
  const text = value === 0 ? label : `${label} ${money(Math.abs(value))}`;
  return <span className={`chip ${tone}${large ? ' chip-lg' : ''}`}>{text}</span>;
}