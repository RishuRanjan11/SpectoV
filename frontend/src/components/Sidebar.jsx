export default function Sidebar({ navigation, onNavigate, onResetDemo, mode }) {
  return <aside className="sidebar">
    <div className="brand-lockup"><span className="brand-symbol">W</span><span>WebMorph<small>Payment intelligence</small></span></div>
    <p className="sidebar-caption">{mode === "adaptive" ? "Current workspace" : "All sections"}</p>
    <nav className="sidebar-nav" aria-label="Dashboard navigation">
      {navigation.map(({ title, id }) => <button key={id} onClick={() => onNavigate(id)}>{title}</button>)}
    </nav>
    <button
      className="button button-secondary sidebar-reset"
      onClick={onResetDemo}
      title="Clear saved layout, theme, trial, and investigation data"
    >
      Reset
    </button>
  </aside>;
}
