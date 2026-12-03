import { formatDateTime, formatMoney, formatStatus } from "../utils/formatters.js";
import { getInvestigationStatusLabel } from "../engine/investigation.js";

function Detail({ label, value }) {
  return <div className="detail-item"><span>{label}</span><b>{value}</b></div>;
}

export default function TransactionDetails({ record }) {
  if (!record) return <p className="empty-state">Select a transaction to review its details.</p>;
  return <>
    <p className="selected-transaction">Selected transaction: {record.transactionId}</p>
    <div className="detail-grid">
      <Detail label="Customer reference" value={record.customerReference || "Not recorded"} />
      <Detail label="Amount" value={formatMoney(record.amount, record.currency)} />
      {record.providerId && <Detail label="Stripe payment ID" value={record.providerId} />}
      {record.providerId && <Detail label="Refunded amount" value={formatMoney(record.refundedAmount, record.currency)} />}
      <Detail label="Created (IST)" value={formatDateTime(record.occurredAt)} />
      <Detail label="Payment status" value={formatStatus(record.status)} />
      <Detail label="Stripe status" value={record.providerStatus || "Not recorded"} />
      <Detail label="Payment method" value={record.paymentMethod} />
      <Detail label="Payment gateway" value={record.gateway} />
      <Detail label="Recorded failure reason" value={record.failureReason || "None"} />
      <Detail label="Investigation status" value={getInvestigationStatusLabel(record)} />
      <Detail label="Risk indicators" value={record.riskIndicators?.join(", ") || "None"} />
      {record.stripe?.refundIds?.length > 0 && <Detail label="Stripe refund IDs" value={record.stripe.refundIds.join(", ")} />}
    </div>
  </>;
}
