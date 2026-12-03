export default function WidgetCard({
  component,
  index,
  total,
  customizing,
  pinned,
  onMove,
  onTogglePin,
  onHide,
  children
}) {
  return <section
    id={`component-${component.id}`}
    className={`workspace-card ${component.span === "wide" ? "widget-wide" : ""}`}
    tabIndex="-1"
    aria-labelledby={`title-${component.id}`}
  >
    <header className="card-header">
      <h3 id={`title-${component.id}`}>{component.title}</h3>
      {customizing && <div className="card-tools" aria-label={`${component.title} layout controls`}>
        <button className="button button-secondary" disabled={index === 0} onClick={() => onMove(component.id, -1)}>Move up</button>
        <button className="button button-secondary" disabled={index === total - 1} onClick={() => onMove(component.id, 1)}>Move down</button>
        <button className="button button-secondary" aria-pressed={pinned} onClick={() => onTogglePin(component.id)}>{pinned ? "Unpin" : "Pin"}</button>
        {!component.essential && <button className="button button-secondary" disabled={pinned} title={pinned ? "Unpin before hiding this component" : "Hide this component"} onClick={() => onHide(component.id)}>Hide</button>}
      </div>}
    </header>
    <div className="card-body">{children}</div>
  </section>;
}
