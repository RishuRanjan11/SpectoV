import QueryAnalysis from "./QueryAnalysis.jsx";
import { formatMoneyTotals, formatStatus } from "../utils/formatters.js";
import RelatedEvents from "./RelatedEvents.jsx";
import ResolutionPanel from "./ResolutionPanel.jsx";
import RiskIndicators from "./RiskIndicators.jsx";
import RootCauseAnalysis from "./RootCauseAnalysis.jsx";
import RevenueAnalysis from "./RevenueAnalysis.jsx";
import SummaryMetrics from "./SummaryMetrics.jsx";
import TransactionDetails from "./TransactionDetails.jsx";
import TransactionTable from "./TransactionTable.jsx";

function EmptyState({ children }) {
  return <p className="empty-state">{children}</p>;
}

export default function DashboardContent({
  id,
  intent,
  records,
  allRecords,
  failedRecords,
  showGeneralTable,
  pendingRecords,
  historyRecords,
  archivedRecords,
  selectedRecord,
  selectedId,
  counts,
  filters,
  onFiltersChange,
  onSelect,
  onSaveInvestigation,
  onArchiveInvestigation,
  onReopenInvestigation
}) {
  if (id === "overview") {
    return <SummaryMetrics total={records.length} counts={counts} records={records} />;
  }
  if (id === "transaction_table") {
    return <TransactionTable records={records} onSelect={onSelect} selectedId={selectedRecord?._id} />;
  }
  if (id === "failed") {
    if (showGeneralTable) {
      return <div className="failure-summary">
        <strong>{failedRecords.length}</strong>
        <span>failed transaction(s) · {formatMoneyTotals(failedRecords)} affected</span>
      </div>;
    }
    return failedRecords.length
      ? <TransactionTable records={failedRecords} compact onSelect={onSelect} selectedId={selectedRecord?._id} />
      : <EmptyState>No failed transactions match this request.</EmptyState>;
  }
  if (id === "root_causes") return <RootCauseAnalysis records={failedRecords} selectedRecord={selectedRecord} />;
  if (id === "events") return <RelatedEvents record={selectedRecord} />;
  if (id === "resolution") return <ResolutionPanel
    record={selectedRecord}
    activeRecords={historyRecords}
    archivedRecords={archivedRecords}
    selectedId={selectedId}
    onSelect={onSelect}
    onSave={onSaveInvestigation}
    onArchive={onArchiveInvestigation}
    onReopen={onReopenInvestigation}
  />;
  if (id === "details") return <TransactionDetails record={selectedRecord} />;
  if (id === "suspicious") return <RiskIndicators records={records} onSelect={onSelect} />;
  if (id === "pending") {
    return pendingRecords.length
      ? <TransactionTable records={pendingRecords} compact onSelect={onSelect} selectedId={selectedRecord?._id} />
      : <EmptyState>No pending transactions match this request.</EmptyState>;
  }
  if (id === "revenue") return <RevenueAnalysis records={records} />;
  if (id === "status_summary") return <QueryAnalysis records={records} intent={intent} />;
  if (id === "filters") {
    const methods = [...new Set(allRecords.map((record) => record.paymentMethod).filter(Boolean))].sort();
    const change = (key, value) => onFiltersChange((current) => ({ ...current, [key]: value }));
    return <div className="filter-panel">
      <div className="filter-grid">
        <label>Search<input value={filters.search} onChange={(event) => change("search", event.target.value)} placeholder="ID, customer, gateway" /></label>
        <label>Status<select value={filters.status} onChange={(event) => change("status", event.target.value)}><option value="">All statuses</option>{Object.keys(counts).map((status) => <option key={status} value={status}>{formatStatus(status)}</option>)}</select></label>
        <label>Payment method<select value={filters.method} onChange={(event) => change("method", event.target.value)}><option value="">All methods</option>{methods.map((method) => <option key={method}>{method}</option>)}</select></label>
        <label>From (IST)<input type="date" value={filters.from} onChange={(event) => change("from", event.target.value)} /></label>
        <label>To (IST)<input type="date" value={filters.to} onChange={(event) => change("to", event.target.value)} /></label>
        <label>Min amount<input type="number" min="0" value={filters.minAmount} onChange={(event) => change("minAmount", event.target.value)} /></label>
        <label>Max amount<input type="number" min="0" value={filters.maxAmount} onChange={(event) => change("maxAmount", event.target.value)} /></label>
        <button
          type="button"
          className="filter-reset"
          onClick={() => onFiltersChange({ status: "", method: "", from: "", to: "", minAmount: "", maxAmount: "", search: "" })}
        >
          Clear filters
        </button>
      </div>
    </div>;
  }
  return null;
}
