import { formatDateTime, formatStatus } from "../utils/formatters.js";

function CaseRow({ record, archived, selected, onSelect }) {
  const latestNote = record.investigation.notes?.at(-1)?.text || record.failureReason || "No investigation note recorded";
  return <div className={`history-record ${selected ? "selected-history-record" : ""}`}>
    <button
      className="history-select"
      aria-pressed={selected}
      aria-label={`Select investigation ${record.transactionId}`}
      onClick={() => onSelect(record)}
    >
      <span>
        <strong>{record.transactionId}</strong>
        <span>{latestNote}</span>
      </span>
      <span className={`status-badge investigation-${record.investigation.status}`}>{formatStatus(record.investigation.status)}</span>
    </button>
    {archived && <small className="archive-date">Archived {formatDateTime(record.investigation.archivedAt)}</small>}
  </div>;
}

export default function InvestigationHistory({ activeRecords, archivedRecords, selectedId, onSelect }) {
  return <div className="investigation-history">
    <section aria-label="Active investigations">
      <h4>Active investigations</h4>
      {activeRecords.length
        ? <div className="history-list">{activeRecords.map((record) => <CaseRow
          key={record._id}
          record={record}
          selected={selectedId === record._id}
          onSelect={onSelect}
        />)}</div>
        : <p className="empty-state">No active investigations.</p>}
    </section>
    <section aria-label="Archived investigations">
      <h4>Archive</h4>
      {archivedRecords.length
        ? <div className="history-list">{archivedRecords.map((record) => <CaseRow
          key={record._id}
          record={record}
          archived
          selected={selectedId === record._id}
          onSelect={onSelect}
        />)}</div>
        : <p className="empty-state">Resolved investigations you archive will appear here.</p>}
    </section>
  </div>;
}
