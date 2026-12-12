const LABEL = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' };
const TONE = { high: 'chip-red', medium: 'chip-amber', low: 'chip-green' };

export default function RiskChip({ band, probability }) {
  return (
    <span className={`chip ${TONE[band]}`} title="Predicted chance of a late payment">
      {LABEL[band]}
      {probability !== null && probability !== undefined ? ` \u00b7 ${Math.round(probability * 100)}%` : ''}
    </span>
  );
}