import { analyzeRootCauses } from "../engine/investigation.js";
import { formatMoneyTotals } from "../utils/formatters.js";

export default function RootCauseAnalysis({ records, selectedRecord }) {
  const causes = analyzeRootCauses(records);
  if (!causes.length) return <p className="empty-state">No recorded failure causes in this view.</p>;
  const largest = Math.max(1, ...causes.map((cause) => cause.count));

  return <div className="cause-list">
    {selectedRecord?.status === "failed" && <p className="selected-transaction">Selected: {selectedRecord.transactionId} · {selectedRecord.failureReason || "Unknown — further investigation required"}</p>}
    {causes.map((cause) => <article className="cause-row" key={cause.code}>
      <div className="cause-heading">
        <div><strong>{cause.title}</strong><span>{cause.code}</span></div>
        <b>{cause.count} · {formatMoneyTotals(records.filter((record) => record.status === "failed" && (record.errorCode || "UNKNOWN_ERROR") === cause.code))}</b>
      </div>
      <div className="bar-track"><span style={{ width: `${Math.max(4, cause.count / largest * 100)}%` }} /></div>
      <p>{cause.explanation}</p>
    </article>)}
  </div>;
}
