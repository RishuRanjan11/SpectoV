import { useEffect, useState } from "react";
import { getInvestigationStatusLabel, resolutionSteps } from "../engine/investigation.js";
import { formatDateTime, formatStatus } from "../utils/formatters.js";
import InvestigationHistory from "./InvestigationHistory.jsx";

export default function ResolutionPanel({
  record,
  activeRecords,
  archivedRecords,
  selectedId,
  onSelect,
  onSave,
  onArchive,
  onReopen
}) {
  const [status, setStatus] = useState(record?.investigation?.status || "open");
  const [note, setNote] = useState("");
  const [activeTab, setActiveTab] = useState("resolution");

  useEffect(() => {
    setStatus(record?.investigation?.status || "open");
    setNote("");
    setActiveTab("resolution");
  }, [record?._id, record?.investigation?.status]);

  const isArchived = Boolean(record?.investigation?.archivedAt);
  const hasSavedInvestigation = Boolean(record?.investigation);
  const paymentStatusClass = ["successful", "failed"].includes(record?.status)
    ? `status-${record.status}`
    : "";

  function submit(event) {
    event.preventDefault();
    if (onSave(record, status, note)) setNote("");
  }

  function selectHistoryRecord(historyRecord) {
    setActiveTab("resolution");
    onSelect(historyRecord);
  }

  function handleTabKeyDown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextTab = activeTab === "resolution" ? "history" : "resolution";
    setActiveTab(nextTab);
    document.getElementById(`investigation-tab-${nextTab}`)?.focus();
  }

  return <div className="case-management">
    <div className="investigation-tabs" role="tablist" aria-label="Investigation navigation" onKeyDown={handleTabKeyDown}>
      <button
        id="investigation-tab-resolution"
        role="tab"
        tabIndex={activeTab === "resolution" ? 0 : -1}
        aria-selected={activeTab === "resolution"}
        aria-controls="investigation-panel-resolution"
        onClick={() => setActiveTab("resolution")}
      >Resolution</button>
      <button
        id="investigation-tab-history"
        role="tab"
        tabIndex={activeTab === "history" ? 0 : -1}
        aria-selected={activeTab === "history"}
        aria-controls="investigation-panel-history"
        onClick={() => setActiveTab("history")}
      >History &amp; archive</button>
    </div>

    {activeTab === "resolution"
      ? <section id="investigation-panel-resolution" role="tabpanel" aria-labelledby="investigation-tab-resolution" className="resolution-content">
        {!record
          ? <p className="empty-state">Select a transaction to review its investigation.</p>
          : <>
              <p className="selected-transaction">Selected transaction: {record.transactionId} · {record.errorCode || "Unknown error"}</p>
              <div className="case-status">
                <span>Payment outcome <b className={`status-badge ${paymentStatusClass}`}>{formatStatus(record.status)}</b></span>
                <span>Investigation <b className={`status-badge ${hasSavedInvestigation ? `investigation-${record.investigation.status}` : "investigation-not-started"}`}>{getInvestigationStatusLabel(record)}</b></span>
              </div>
              <ul className="resolution-steps">{resolutionSteps(record.errorCode).map((step) => <li key={step}>{step}</li>)}</ul>
              {isArchived
                ? <div className="archived-notice">
                  <p>Archived {formatDateTime(record.investigation.archivedAt)}.</p>
                  <button className="button button-secondary" onClick={() => onReopen(record)}>Reopen as Open</button>
                </div>
                : <form className="resolution-form" onSubmit={submit}>
                  <label>{hasSavedInvestigation ? "Investigation status" : "Start investigation as"}
                    <select value={status} onChange={(event) => setStatus(event.target.value)}>
                      <option value="open">Open</option>
                      <option value="investigating">Investigating</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </label>
                  <label>Investigation note
                    <textarea rows="3" maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Record evidence or next steps" />
                  </label>
                  <div className="resolution-actions">
                    <button className="button button-primary" type="submit">{hasSavedInvestigation ? "Save investigation" : "Start investigation"}</button>
                    {record.investigation?.status === "resolved" && <button className="button button-secondary" type="button" onClick={() => onArchive(record)}>Archive case</button>}
                  </div>
                </form>}
              {record.investigation?.notes?.length > 0 && <div className="saved-notes">
                <strong>Notes for {record.transactionId}</strong>
                {record.investigation.notes.map((item, index) => <p key={item._id || index}>
                  {item.text}<small>{item.createdAt ? formatDateTime(item.createdAt) : ""}</small>
                </p>)}
              </div>}
            </>}
      </section>
      : <section id="investigation-panel-history" role="tabpanel" aria-labelledby="investigation-tab-history">
        <p className="history-hint">Select a case to review it. Archived cases can be reopened from Resolution.</p>
        <InvestigationHistory
          activeRecords={activeRecords}
          archivedRecords={archivedRecords}
          selectedId={selectedId}
          onSelect={selectHistoryRecord}
        />
      </section>}
  </div>;
}
