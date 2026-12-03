export default function LayoutInspector({ intent, layout, transactionCount, densityOverride, onDensityChange, onClose }) {
  if (!layout) return null;
  return <aside className="inspector-panel" aria-label="Layout inspector">
    <div className="inspector-heading">
      <h2>Layout details</h2>
      <button className="button button-secondary" onClick={onClose}>Close</button>
    </div>
    <p>Request: <b>{intent?.label || "Overview"}</b></p>
    <p>{transactionCount} matching transaction(s)</p>
    {intent?.objectives?.length > 0 && <p><b>Objectives:</b> {intent.objectives.join(', ')}</p>}
    {intent?.queryDescription?.length > 0 && <ul>{intent.queryDescription.map(item => <li key={item}>{item}</li>)}</ul>}
    <label className="inspector-density">
      Information density
      <select
        aria-label="Information density preference"
        value={densityOverride}
        onChange={(event) => onDensityChange(event.target.value === "auto" ? null : event.target.value)}
      >
        <option value="auto">Automatic ({layout.density})</option>
        <option value="standard">Standard</option>
        <option value="comfortable">Comfortable</option>
      </select>
    </label>
    <h3>Visible component priorities</h3>
    <ol>{layout.components.map((component) => <li className="score-row" key={component.id}>
      <b>{component.title}</b><strong>{component.priority}</strong>
      <small>{component.reasons.join(" · ") || "Base priority"}</small>
    </li>)}</ol>
  </aside>;
}
