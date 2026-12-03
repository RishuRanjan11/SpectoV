import { useState } from "react";
import { formatMoney, formatStatus } from "../utils/formatters.js";

export default function RiskIndicators({ records, onSelect }) {
  const [showAll, setShowAll] = useState(false);
  const risky = records.filter((record) => record.riskIndicators?.length);
  const visible = showAll ? risky : risky.slice(0, 6);
  if (!risky.length) return <p className="empty-state">No recorded risk indicators in this view.</p>;
  return <>
    <p className="risk-explainer">
      {risky.length} record(s) have Stripe Radar risk indicators. These are provider signals, not a fraud determination.
    </p>
    <div className="risk-list">{visible.map((record) => <button key={record._id} className="risk-record" onClick={() => onSelect(record)}>
      <span><strong>{record.transactionId}</strong><span>{record.riskIndicators.join(" · ")}</span>
        <span className="risk-record-meta"><span className={`status-badge status-${record.status}`}>{formatStatus(record.status)}</span><span>{record.errorCode || "No failure code"}</span></span>
      </span><b>{formatMoney(record.amount, record.currency)}</b>
    </button>)}</div>
    {risky.length > 6 && <button className="text-button" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show fewer" : `Show all ${risky.length}`}</button>}
  </>;
}
