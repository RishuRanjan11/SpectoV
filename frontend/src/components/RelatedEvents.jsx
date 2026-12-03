import { formatDateTime } from "../utils/formatters.js";

export default function RelatedEvents({ record }) {
  if (!record) return <p className="empty-state">Select a transaction to review its events.</p>;
  if (!record.events?.length) return <p className="empty-state">No events recorded for {record.transactionId}.</p>;
  const statusTone = ["successful", "failed", "pending", "refunded"].includes(record.status)
    ? `event-status-${record.status}`
    : "";

  return <>
    <p className="selected-transaction">Selected transaction: {record.transactionId}</p>
    <ol className="event-list">
      {record.events.map((event, index) => <li key={event._id || `${event.kind}-${index}`}>
        <span className={`event-dot event-${event.severity || "info"} ${statusTone}`} />
        <div>
          <strong>{String(event.kind || "event").replaceAll("_", " ")}</strong>
          <p>{event.message}</p>
          <time dateTime={event.occurredAt}>{formatDateTime(event.occurredAt)}</time>
        </div>
      </li>)}
    </ol>
  </>;
}
