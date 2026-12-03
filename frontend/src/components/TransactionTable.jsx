import { useEffect, useState } from "react";
import { formatDateTime, formatMoney, formatStatus } from "../utils/formatters.js";

const pageSize = 10;

export default function TransactionTable({ records, compact = false, onSelect, selectedId = "" }) {
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [records]);
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleRecords = records.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  return <>
    <p className="table-hint">Select a transaction ID to load its details, events, and investigation.</p>
    <div className={`table-scroll ${compact ? "compact-table" : ""}`}>
      <table>
        <thead><tr><th>Transaction</th><th>Created (IST)</th><th>Amount</th><th>Method</th><th>Gateway</th><th>Status</th><th>Failure code</th></tr></thead>
        <tbody>{visibleRecords.length ? visibleRecords.map((record) => (
          <tr key={record._id} className={selectedId === record._id ? "selected-row" : ""}>
            <td>
              <button
                className="transaction-link"
                aria-label={`Select transaction ${record.transactionId}`}
                aria-pressed={selectedId === record._id}
                title="Select this transaction"
                onClick={() => onSelect(record)}
              >{record.transactionId}</button>
              <small>{record.providerId || "Stripe ID unavailable"}</small>
            </td>
            <td>{formatDateTime(record.occurredAt)}</td>
            <td>{formatMoney(record.amount, record.currency)}</td>
            <td>{record.paymentMethod}</td>
            <td>{record.gateway}</td>
            <td><span className={`status-badge status-${record.status}`}>{formatStatus(record.status)}</span></td>
            <td>{record.errorCode || "—"}</td>
          </tr>
        )) : <tr><td className="table-empty" colSpan="7">No transactions match these filters.</td></tr>}</tbody>
      </table>
    </div>
    {records.length > pageSize && <nav className="table-pagination" aria-label="Transaction table pages">
      <button className="button button-secondary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
      <span>Page {currentPage + 1} of {pageCount} · {records.length.toLocaleString("en-US")} records</span>
      <button className="button button-secondary" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
    </nav>}
  </>;
}
