import WidgetCard from "./WidgetCard.jsx";

export default function Dashboard({
  layout,
  customizing,
  workspaceShowAll,
  preferences,
  renderContent,
  onNavigate,
  onMove,
  onTogglePin,
  onHide,
  onRestore,
  onToggleShowAll
}) {
  return <section className="dashboard-section" aria-label="Transaction dashboard">
    {layout.sequence.length > 0 && <nav className="workflow-strip" aria-label="Recommended workflow">
      <h2>Recommended workflow</h2>
      <ol>{layout.sequence.map((step, index) => <li key={step.id}>
        <button onClick={() => onNavigate(step.id)}><span>{index + 1}</span>{step.title}</button>
      </li>)}</ol>
    </nav>}

    {customizing && <div className="layout-options">
      <button className="button button-secondary" aria-pressed={workspaceShowAll} onClick={onToggleShowAll}>
        {workspaceShowAll ? "Show prioritized layout" : "Show all unhidden components"}
      </button>
    </div>}

    <div className={`dashboard-grid density-${layout.density}`}>
      {layout.components.map((component, index) => <WidgetCard
        key={component.id}
        component={component}
        index={index}
        total={layout.components.length}
        customizing={customizing}
        pinned={preferences.pinned?.includes(component.id) || false}
        onMove={onMove}
        onTogglePin={onTogglePin}
        onHide={onHide}
      >
        {renderContent(component.id)}
      </WidgetCard>)}
    </div>

    {customizing && layout.hiddenComponents.length > 0 && <section className="hidden-components" aria-label="Available components">
      <h3>Available components</h3>
      <ul>{layout.hiddenComponents.map((component) => <li key={component.id}>
        <span>{component.title}</span>
        <button className="button button-secondary" onClick={() => onRestore(component.id)}>Show</button>
      </li>)}</ul>
    </section>}
  </section>;
}
