const componentIdPattern = /^[a-z][a-z0-9_]{0,40}$/;
const contextKeyPattern = /^[a-z0-9_-]+(?::[a-z0-9_-]+){3}$/;
const densities = new Set(["comfortable", "standard"]);

function componentIds(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id) => typeof id === "string" && componentIdPattern.test(id)))].slice(0, 20);
}

function contextPreferences(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries = Object.entries(value).slice(0, 100).filter(([key, setting]) =>
    contextKeyPattern.test(key) && setting && typeof setting === "object" && !Array.isArray(setting));
  return Object.fromEntries(entries.map(([key, setting]) => {
    const pinned = componentIds(setting.pinned);
    const normalized = {
      order: componentIds(setting.order),
      pinned,
      hidden: componentIds(setting.hidden).filter((id) => !pinned.includes(id))
    };
    if (densities.has(setting.density)) normalized.density = setting.density;
    return [key, normalized];
  }));
}

export function normalizeLayoutPreferences(value) {
  const saved = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const pinned = componentIds(saved.pinned);
  return {
    mode: saved.mode === "fixed" ? "fixed" : "adaptive",
    pinned,
    hidden: componentIds(saved.hidden).filter((id) => !pinned.includes(id)),
    contexts: contextPreferences(saved.contexts)
  };
}

export function getLayoutContextKey(intent) {
  if (!intent?.intent || intent.unsupported || intent.ambiguous) return "overview:all:none:normal";
  const rawStatuses = Array.isArray(intent.entities?.statuses) ? intent.entities.statuses : [];
  const statuses = [...new Set(rawStatuses
    .filter((status) => typeof status === "string" && /^[a-z_]+$/i.test(status))
    .map((status) => status.toLowerCase()))].sort().join("-") || "all";
  const group = typeof intent.analysis?.groupBy === "string"
    ? intent.analysis.groupBy.toLowerCase().replace(/[^a-z0-9_-]/g, "-")
    : "none";
  const urgency = ["low", "normal", "high"].includes(intent.urgency) ? intent.urgency : "normal";
  const intentName = intent.intent.toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  return `${intentName}:${statuses}:${group}:${urgency}`;
}

export function getEffectiveLayoutPreferences(preferences, contextKey) {
  const context = preferences.contexts?.[contextKey] || {};
  const pinned = [...new Set([...preferences.pinned, ...(context.pinned || [])])];
  const hidden = [...new Set([...preferences.hidden, ...(context.hidden || [])])]
    .filter((id) => !pinned.includes(id));
  return { ...preferences, pinned, hidden };
}
