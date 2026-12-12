import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import Avatar from '../components/Avatar.jsx';
import RiskChip from '../components/RiskChip.jsx';
import { compactMoney, fixed3, money, percent } from '../utils/format.js';

const BANDS = [
  ['', 'All'],
  ['high', 'High'],
  ['medium', 'Medium'],
  ['low', 'Low'],
];

const barHeight = (value, max) => (value > 0 ? `max(3px, ${(value / max) * 100}%)` : '0');

function ForecastChart({ buckets }) {
  const max = Math.max(1, ...buckets.flatMap((b) => [b.expected, b.atRisk, b.payables]));
  return (
    <>
      <div className="chart" role="img" aria-label="Expected cash flow by week">
        {buckets.map((b) => (
          <div className="chart-col" key={b.key}>
            <div className="chart-bars">
              <span className="bar bar-green" style={{ height: barHeight(b.expected, max) }} title={`Likely on time: ${money(b.expected)}`} />
              <span className="bar bar-red" style={{ height: barHeight(b.atRisk, max) }} title={`Likely late: ${money(b.atRisk)}`} />
              <span className="bar bar-blue" style={{ height: barHeight(b.payables, max) }} title={`To pay: ${money(b.payables)}`} />
            </div>
            <div className="chart-label">{b.label}</div>
            <div className="muted small">{compactMoney(b.expected + b.atRisk)}</div>
          </div>
        ))}
      </div>
      <div className="legend">
        <span className="lg-green">Likely on time</span>
        <span className="lg-red">Likely late</span>
        <span className="lg-blue">To pay (suppliers)</span>
      </div>
    </>
  );
}

function Metric({ label, value, hint }) {
  return (
    <div className="metric">
      <span className="muted small">{label}</span>
      <strong>{value}</strong>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}

function ModelReport({ model }) {
  if (!model.ready) {
    const pct = Math.min(100, Math.round((model.samples / model.minRows) * 100));
    return (
      <section className="card">
        <h2 className="card-title">Model report</h2>
        <p>{model.reason}</p>
        <div className="progress"><span style={{ width: `${pct}%` }} /></div>
        <p className="muted small">Until then, risk is estimated with simple rules and marked as rule-based.</p>
      </section>
    );
  }

  const { metrics, samples, featureImportance, notes } = model;
  const t = metrics.test;
  const lift = (t.accuracy - metrics.baselineAccuracy) * 100;
  const maxWeight = Math.max(0.0001, ...featureImportance.map((f) => Math.abs(f.weight)));
  const c = t.confusion;

  return (
    <section className="card">
      <h2 className="card-title">Model report</h2>
      <p className="muted small">
        Logistic regression, {samples.total} labelled credits ({samples.train} train, {samples.test} test), {percent(samples.lateRate, 0)} of them paid late.
        Metrics below come from the held-out latest {samples.test} credits.
      </p>

      <div className="metric-grid">
        <Metric label="AUC (test)" value={fixed3(t.auc)} hint="1.0 is perfect, 0.5 is guessing" />
        <Metric
          label="Accuracy (test)"
          value={percent(t.accuracy)}
          hint={`Baseline ${percent(metrics.baselineAccuracy)} (${lift >= 0 ? '+' : ''}${lift.toFixed(1)} pts)`}
        />
        <Metric label="Precision" value={percent(t.precision)} hint="Flagged late, really late" />
        <Metric label="Recall" value={percent(t.recall)} hint="Late payers caught" />
        <Metric label="F1 score" value={percent(t.f1)} />
      </div>

      <p className="muted small">
        Overfitting check: train AUC {fixed3(metrics.train.auc)} vs test AUC {fixed3(t.auc)}. A small gap means the model generalises.
      </p>

      <div className="two-col report-cols">
        <div>
          <h3 className="sub-title">Confusion matrix (test)</h3>
          <div className="matrix">
            <span />
            <span className="head">Predicted late</span>
            <span className="head">Predicted on time</span>
            <span className="side">Actually late</span>
            <span className="cell cell-good">{c.tp}</span>
            <span className="cell cell-bad">{c.fn}</span>
            <span className="side">Actually on time</span>
            <span className="cell cell-bad">{c.fp}</span>
            <span className="cell cell-good">{c.tn}</span>
          </div>
        </div>
        <div>
          <h3 className="sub-title">What drives late payments</h3>
          {featureImportance.map((f) => (
            <div className="fi-row" key={f.feature}>
              <span>{f.label}</span>
              <div className="fi-track">
                <span className={`fi-bar ${f.weight > 0 ? 'up' : 'down'}`} style={{ width: `${(Math.abs(f.weight) / maxWeight) * 50}%` }} />
              </div>
              <span className="muted small">{f.weight > 0 ? 'more risk' : 'less risk'}</span>
            </div>
          ))}
        </div>
      </div>

      <ul className="notes">
        {Object.values(notes).map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </section>
  );
}

export default function Insights() {
  const [days, setDays] = useState(30);
  const [forecast, setForecast] = useState(null);
  const [risk, setRisk] = useState(null);
  const [model, setModel] = useState(null);
  const [band, setBand] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.insights.risk(), api.insights.model()])
      .then(([r, m]) => {
        setRisk(r);
        setModel(m);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    api.insights.forecast(days).then(setForecast).catch((err) => setError(err.message));
  }, [days]);

  if (error) return <p className="error">{error}</p>;
  if (!risk || !model || !forecast) return <p className="muted">Loading...</p>;

  const customers = band ? risk.customers.filter((c) => c.band === band) : risk.customers;
  const t = forecast.totals;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Insights</h1>
          <p className="muted">Who is likely to pay late, and what cash to expect.</p>
        </div>
        <span className={`chip ${risk.source === 'model' ? 'chip-green' : 'chip-gray'}`}>
          {risk.source === 'model' ? 'Predicted by trained model' : 'Rule-based estimate'}
        </span>
      </div>

      <section className="card">
        <div className="inline-head">
          <div>
            <h2>Cash-flow forecast</h2>
            <p className="muted small">Each unpaid credit is split by its predicted chance of being paid late.</p>
          </div>
          <select className="select-inline" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={14}>Next 14 days</option>
            <option value={30}>Next 30 days</option>
            <option value={60}>Next 60 days</option>
            <option value={90}>Next 90 days</option>
          </select>
        </div>

        <div className="metric-grid">
          <Metric label="Likely on time" value={money(t.expectedIn)} />
          <Metric label="Likely late" value={money(t.atRisk)} hint="Late, not necessarily lost" />
          <Metric label="To pay suppliers" value={money(t.payables)} />
          <Metric label="Net (on time in, minus payables)" value={money(t.net)} />
        </div>
        <ForecastChart buckets={forecast.buckets} />
      </section>

      <section className="card flush section">
        <div className="card-head inline-head">
          <div>
            <h2>Customer risk</h2>
            <p className="muted small">Chance of a late payment on a typical new credit, ranked by amount unpaid times risk.</p>
          </div>
          <div className="segmented">
            {BANDS.map(([value, label]) => (
              <button key={label} type="button" className={band === value ? 'active' : ''} onClick={() => setBand(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {customers.length === 0 ? (
          <p className="muted pad">
            {risk.customers.length === 0
              ? 'Add customers and credit entries with due dates to see their risk.'
              : 'No customers in this risk band.'}
          </p>
        ) : (
          customers.map((c) => (
            <Link key={c.customerId} to={`/customers/${c.customerId}`} className="row">
              <Avatar name={c.name} />
              <div className="row-main">
                <div className="row-title">{c.name}</div>
                <div className="muted small">{c.reasons.join(' \u00b7 ')}</div>
                <div className="muted small">
                  {[
                    c.onTimeRate !== null ? `On time ${percent(c.onTimeRate, 0)}` : null,
                    c.avgDaysToPay !== null ? `Pays in about ${Math.round(c.avgDaysToPay)} days` : null,
                    `${c.creditCount} credits`,
                  ].filter(Boolean).join(' \u00b7 ')}
                </div>
              </div>
              <div className="risk-meta">
                <RiskChip band={c.band} probability={c.probability} />
                {c.confidence === 'low' && <span className="muted small">Limited history</span>}
                <span className="muted small">{c.outstanding > 0 ? `${money(c.outstanding)} unpaid` : 'Nothing unpaid'}</span>
              </div>
            </Link>
          ))
        )}
      </section>

      <div className="section">
        <ModelReport model={model} />
      </div>
    </>
  );
}