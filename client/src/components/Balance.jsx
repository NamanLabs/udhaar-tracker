import { money } from '../utils/format.js';

export default function Balance({ value, large = false }) {
  const kind = value > 0 ? 'due' : value < 0 ? 'advance' : 'clear';
  const label = value > 0 ? 'Owes you' : value < 0 ? 'Advance paid' : 'All clear';
  const text = value === 0 ? label : `${label} ${money(Math.abs(value))}`;
  return <span className={`balance ${kind}${large ? ' large' : ''}`}>{text}</span>;
}