import { MAX_INTENT_REQUEST_LENGTH } from "../utils/intentRequest.js";

const examples = [
  "Investigate today's failed transactions",
  "Investigate payment gateway errors",
  "Show card transactions",
  "Simplify my dashboard",
  "Show card or UPI payments between $100 and $500 from the last 3 days",
  "Which gateway has the most failed transactions this week?",
  "Compare failed transactions by gateway",
  "Show the 10 highest pending transactions"
];

export default function IntentInput({
  value,
  onChange,
  interpretation,
  interpretationRequest,
  isInterpreting,
  submittedRequest,
  activeIntent,
  onSubmit
}) {
  function submit(event) {
    event.preventDefault();
    onSubmit(value);
  }

  return <section className="intent-panel" aria-label="Transaction search">
    <label htmlFor="task-input">What do you want to investigate?</label>
    <form onSubmit={submit} aria-busy={isInterpreting}>
      <input
        id="task-input"
        value={value}
        maxLength={MAX_INTENT_REQUEST_LENGTH}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Investigate today’s failed transactions"
      />
      <button className="button button-primary" type="submit" disabled={isInterpreting}>
        {isInterpreting ? "Understanding…" : "Run request"}
      </button>
    </form>
    <p className="query-help">Describe your objective in your own words. Combine dates, amounts, payment methods, statuses and analysis.</p>
    <details className="example-requests"><summary>Example requests</summary><div className="quick-requests" aria-label="Example requests">
      {examples.map((request) => <button key={request} disabled={isInterpreting} onClick={() => onSubmit(request)}>{request}</button>)}
    </div></details>
    {isInterpreting && <div className="intent-result" role="status">Understanding your request with Gemini…</div>}
    {interpretation && interpretationRequest === value.trim() && <div className={`intent-result ${interpretation.unsupported || interpretation.ambiguous ? "intent-warning" : ""}`} role="status">
      {interpretation.unsupported || interpretation.ambiguous
        ? interpretation.clarification
        : interpretationRequest === submittedRequest ? `Active request: ${interpretation.label}.` : `Request understood: ${interpretation.label}.`}
    </div>}
    {activeIntent && <div className="active-query" aria-label="Applied query">
      <b>Applied request:</b> {submittedRequest}
      {activeIntent.queryDescription?.length > 0 && <div className="query-chips">{activeIntent.queryDescription.map(label => <span key={label}>{label}</span>)}</div>}
    </div>}
  </section>;
}
