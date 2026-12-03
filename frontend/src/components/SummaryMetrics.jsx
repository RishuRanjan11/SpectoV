import { formatMoneyTotals } from "../utils/formatters.js";

export default function SummaryMetrics({ total, counts, records }) {
  const failed = records.filter((record) => record.status === "failed");
  const successful = records.filter((record) => record.status === "successful");
  const pending = records.filter((record) => record.status === "pending");
  const refunded = records.filter((record) => record.status === "refunded");
  const metrics = [
    ["Transactions", total.toLocaleString("en-US"), "In this view"],
    ["Failed amount", formatMoneyTotals(failed), `${counts.failed} failed`, "failure"],
    ["Successful amount", formatMoneyTotals(successful, (record) => record.netRevenue ?? record.amount), `${counts.successful} successful`, "success"],
    ["Pending amount", formatMoneyTotals(pending), `${counts.pending} pending`, "warning"],
    ["Refunded amount", formatMoneyTotals(refunded, (record) => record.refundedAmount ?? record.amount), `${counts.refunded} refunded`, "refunded"]
  ];

  return <div className="metric-grid">
    {metrics.map(([label, value, detail, tone = ""]) => <div className={`metric-card ${tone ? `metric-${tone}` : ""}`} key={label}>
      <span>{label}</span><strong>{value}</strong><small>{detail}</small>
    </div>)}
  </div>;
}
