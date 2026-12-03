import { analyzeRootCauses, scopeRootCausesToSelection } from "../engine/investigation.js";
import { formatMoneyTotals } from "../utils/formatters.js";

export default function RootCauseAnalysis({ records, selectedRecord }) {
  const analysisRecords = scopeRootCausesToSelection(records, selectedRecord);
  const causes = analyzeRootCauses(analysisRecords);
  if (!causes.length) {
    return <p className="empty-state">
      {selectedRecord && selectedRecord.status !== "failed"
        ? "The selected transaction has no failure cause to analyze."
        : "No recorded failure causes in this view."}
    </p>;
  }
  const largest = Math.max(1, ...causes.map((cause) => cause.count));

  return <div className="cause-list">
    {selectedRecord?.status === "failed" && <p className="selected-transaction">
      Selected: {selectedRecord.transactionId} · {selectedRecord.failureReason || "Unknown — further investigation required"}.
      Showing this transaction only.
    </p>}
    {causes.map((cause) => <article className="cause-row" key={cause.code}>
      <div className="cause-heading">
        <div><strong>{cause.title}</strong><span>{cause.code}</span></div>
        <b>{cause.count} · {formatMoneyTotals(analysisRecords.filter((record) => record.status === "failed" && (record.errorCode || "UNKNOWN_ERROR") === cause.code))}</b>
      </div>
      <div className="bar-track"><span style={{ width: `${Math.max(4, cause.count / largest * 100)}%` }} /></div>
      <p>{cause.explanation}</p>
    </article>)}
  </div>;
}
