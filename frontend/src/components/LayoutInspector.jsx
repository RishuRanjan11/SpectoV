export default function LayoutInspector({ intent, layout, transactionCount, onClose }) {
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
    <h3>Visible component priorities</h3>
    <ol>{layout.components.map((component) => <li className="score-row" key={component.id}>
      <b>{component.title}</b><strong>{component.priority}</strong>
      <small>{component.reasons.join(" · ") || "Base priority"}</small>
    </li>)}</ol>
  </aside>;
}
