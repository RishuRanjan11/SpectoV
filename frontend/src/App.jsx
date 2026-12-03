import { useEffect, useMemo, useState } from "react";
import Dashboard from "./components/Dashboard.jsx";
import DashboardContent from "./components/DashboardContent.jsx";
import IntentInput from "./components/IntentInput.jsx";
import LayoutInspector from "./components/LayoutInspector.jsx";
import Sidebar from "./components/Sidebar.jsx";
import {
  applyInvestigationState,
  archiveInvestigationState,
  reopenInvestigationState,
  resetDemoStorage,
  updateInvestigationState
} from "./engine/demoState.js";
import { generateLayout, moveComponent } from "./engine/layoutEngine.js";
import {
  getEffectiveLayoutPreferences,
  getLayoutContextKey,
  normalizeLayoutPreferences
} from "./engine/layoutPreferences.js";
import { describeQuery } from "./engine/queryPlan.js";
import { filterTransactions } from "./engine/transactionFilters.js";
import { formatDateTime } from "./utils/formatters.js";
import { isIntentRequestLengthValid } from "./utils/intentRequest.js";

const API_URL = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:4000" : "")).replace(/\/$/, "");
const PREFERENCES_KEY = "webmorph-layout-preferences";
const TRIALS_KEY = "webmorph-task-comparison-trials-v2";
const INVESTIGATIONS_KEY = "webmorph-investigations";
const THEME_KEY = "webmorph-theme-preference";
const EMPTY_FILTERS = { status: "", method: "", from: "", to: "", minAmount: "", maxAmount: "", search: "" };

function readLocalJson(storage, key, fallback) {
  try {
    const value = JSON.parse(storage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function readPreferences() {
  const saved = readLocalJson(localStorage, PREFERENCES_KEY, {}) || {};
  return normalizeLayoutPreferences({
    ...saved,
    hidden: Array.isArray(saved.hidden) ? saved.hidden : Array.isArray(saved.dismissed) ? saved.dismissed : []
  });
}

function readThemePreference() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : null;
  } catch {
    return null;
  }
}

function readSystemTheme() {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches || false;
}

function readTrials() {
  const saved = readLocalJson(localStorage, TRIALS_KEY, []);
  if (!Array.isArray(saved)) return [];
  return saved.filter((result) => result
    && ["adaptive", "fixed"].includes(result.mode)
    && ["completed", "unsuccessful"].includes(result.outcome)
    && Number.isFinite(result.elapsedMs)
    && Number.isFinite(result.navigationActions));
}

function formatDuration(milliseconds) {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function App() {
  const [preferences, setPreferences] = useState(readPreferences);
  const mode = preferences.mode;
  const [themePreference, setThemePreference] = useState(readThemePreference);
  const [systemDark, setSystemDark] = useState(readSystemTheme);
  const theme = themePreference || (systemDark ? "dark" : "light");
  const [investigations, setInvestigations] = useState(() => readLocalJson(sessionStorage, INVESTIGATIONS_KEY, {}));
  const [transactions, setTransactions] = useState([]);
  const [syncedAt, setSyncedAt] = useState(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [loadingData, setLoadingData] = useState(true);
  const [staleData, setStaleData] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState("");
  const [apiMessage, setApiMessage] = useState("");
  const [activeIntent, setActiveIntent] = useState(null);
  const [interpretation, setInterpretation] = useState(null);
  const [interpretationRequest, setInterpretationRequest] = useState("");
  const [isInterpreting, setIsInterpreting] = useState(false);
  const [input, setInput] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [customizing, setCustomizing] = useState(false);
  const [workspaceShowAll, setWorkspaceShowAll] = useState(false);
  const [manualOrder, setManualOrder] = useState([]);
  const [forcedVisible, setForcedVisible] = useState([]);
  const [pendingNavigation, setPendingNavigation] = useState("");
  const [showInspector, setShowInspector] = useState(false);
  const [trial, setTrial] = useState(null);
  const [trialNow, setTrialNow] = useState(Date.now());
  const [trialResults, setTrialResults] = useState(readTrials);
  const layoutContextKey = getLayoutContextKey(activeIntent);
  const contextPreferences = preferences.contexts[layoutContextKey] || {};
  const effectivePreferences = getEffectiveLayoutPreferences(preferences, layoutContextKey);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = (event) => setSystemDark(event.matches);
    media.addEventListener("change", updateSystemTheme);
    return () => media.removeEventListener("change", updateSystemTheme);
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingData(true);
    const controller = new AbortController();
    fetch(`${API_URL}/api/transactions`, {signal:controller.signal})
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
        if (!Array.isArray(result.transactions) || typeof result.source !== "string") {
          throw new Error("The transaction API returned an invalid response.");
        }
        return result;
      })
      .then((result) => {
        if (!active) return;
        const saved = readLocalJson(sessionStorage, INVESTIGATIONS_KEY, {});
        const loaded = applyInvestigationState(result.transactions, saved);
        setInvestigations(saved);
        setTransactions(loaded);
        setSyncedAt(result.syncedAt || null);
        setStaleData(Boolean(result.stale));
        setApiMessage(result.notice || "");
      })
      .catch((error) => {
        if (active) {
          setTransactions([]);
          setStaleData(true);
          setApiMessage(`Unable to load Stripe Sandbox data. ${error.message}`);
        }
      }).finally(() => { if (active) setLoadingData(false); });
    return () => { active = false; controller.abort(); };
  }, [refreshCount]);

  useEffect(() => {
    const timer = window.setInterval(() => setRefreshCount((count) => count + 1), 5 * 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredTransactions = useMemo(() => filterTransactions(transactions, {
    intent: activeIntent,
    filters,
    now: new Date()
  }), [transactions, activeIntent, filters]);
  const resolvedSelection = activeIntent?.intent === "unresolved"
    ? transactions.find((record) => record._id === selectedId && record.investigation?.status === "resolved")
    : null;
  const selectedRecord = filteredTransactions.find((record) => record._id === selectedId) || resolvedSelection || filteredTransactions[0] || null;
  const failedRecords = useMemo(() => filteredTransactions.filter((record) => record.status === "failed"), [filteredTransactions]);
  const pendingRecords = useMemo(() => filteredTransactions.filter((record) => record.status === "pending"), [filteredTransactions]);
  const historyRecords = useMemo(() => transactions.filter((record) => record.investigation && !record.investigation.archivedAt), [transactions]);
  const archivedRecords = useMemo(() => transactions.filter((record) => record.investigation?.archivedAt), [transactions]);
  const counts = useMemo(() => filteredTransactions.reduce((totals, record) => {
    totals[record.status] = (totals[record.status] || 0) + 1;
    return totals;
  }, { successful: 0, failed: 0, pending: 0, refunded: 0 }), [filteredTransactions]);
  const layout = useMemo(() => generateLayout({
    intent: activeIntent,
    records: filteredTransactions,
    preferences: effectivePreferences,
    mode,
    manualOrder: manualOrder.length ? manualOrder : contextPreferences.order || [],
    workspaceShowAll,
    forcedVisible,
    densityOverride: contextPreferences.density || null
  }), [activeIntent, filteredTransactions, effectivePreferences, mode, manualOrder, contextPreferences, workspaceShowAll, forcedVisible]);

  useEffect(() => {
    if (!trial) return undefined;
    const interval = window.setInterval(() => setTrialNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [Boolean(trial)]);

  useEffect(() => {
    if (!pendingNavigation || !layout.components.some((component) => component.id === pendingNavigation)) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(`component-${pendingNavigation}`);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
      target?.focus({ preventScroll: true });
      setPendingNavigation("");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pendingNavigation, layout.components]);

  useEffect(() => {
    const selectedIsResolvedCase = activeIntent?.intent === "unresolved"
      && transactions.some((record) => record._id === selectedId && record.investigation?.status === "resolved");
    if (filteredTransactions.length && !filteredTransactions.some((record) => record._id === selectedId) && !selectedIsResolvedCase) {
      setSelectedId(filteredTransactions[0]._id);
    } else if (!filteredTransactions.length && selectedId && !selectedIsResolvedCase) {
      setSelectedId("");
    }
  }, [filteredTransactions, selectedId, activeIntent, transactions]);

  function persistPreferences(next) {
    const saved = normalizeLayoutPreferences({ ...next, mode: next.mode || mode });
    setPreferences(saved);
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(saved));
    } catch (error) {
      setErrorMessage(`Could not save layout preferences: ${error.message}`);
    }
  }

  function changeMode(nextMode) {
    if (trial) setTrial(null);
    setCustomizing(false);
    setPendingNavigation("");
    persistPreferences({ ...preferences, mode: nextMode });
  }

  function saveContextPreference(update) {
    const current = preferences.contexts[layoutContextKey] || { order: [], pinned: [], hidden: [] };
    const next = { ...current, ...update };
    if (update.density === null) delete next.density;
    persistPreferences({
      ...preferences,
      contexts: { ...preferences.contexts, [layoutContextKey]: next }
    });
  }

  async function submitRequest(value) {
    const request = String(value || "").trim();
    if (!request || isInterpreting) return;
    if (!isIntentRequestLengthValid(request)) {
      setErrorMessage("Transaction requests must be 500 characters or fewer.");
      return;
    }
    setInput(request);
    setInterpretation(null);
    setInterpretationRequest(request);
    setErrorMessage("");
    setIsInterpreting(true);
    try {
      const response = await fetch(`${API_URL}/api/intent/interpret`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Interpretation failed (${response.status}).`);
      if (!result || typeof result !== "object"
        || (!result.unsupported && (typeof result.intent !== "string"
          || !result.entities || typeof result.entities !== "object"
          || !Array.isArray(result.objectives) || !result.analysis))) {
        throw new Error("The interpretation API returned an invalid response.");
      }
      const parsed = { ...result, queryDescription: describeQuery(result) };
      if (parsed.unsupported || parsed.ambiguous || !parsed.intent) {
        setInterpretation(parsed);
        return;
      }
      setInterpretation(parsed);

      setTrial(null);
      setActiveIntent(parsed);
      setSubmittedRequest(request);
      setFilters(EMPTY_FILTERS);
      setSelectedId(parsed.matchedTransaction || "");
      setManualOrder(preferences.contexts[getLayoutContextKey(parsed)]?.order || []);
      setWorkspaceShowAll(false);
      setForcedVisible([]);
      setPendingNavigation("");
      setCustomizing(false);
    } catch (error) {
      setErrorMessage(`Could not interpret this request. ${error.message}`);
    } finally {
      setIsInterpreting(false);
    }
  }

  function startTrial() {
    if (!activeIntent) return;
    const startedAt = Date.now();
    setTrialNow(startedAt);
    setTrial({ intent: activeIntent.label, mode, startedAt, navigationActions: 0 });
  }

  function recordNavigationAction() {
    setTrial((current) => current ? { ...current, navigationActions: current.navigationActions + 1 } : current);
  }

  function finishTrial(complete) {
    if (!trial) return;
    const result = {
      intent: trial.intent,
      mode: trial.mode,
      elapsedMs: Math.max(0, Date.now() - trial.startedAt),
      navigationActions: trial.navigationActions,
      outcome: complete ? "completed" : "unsuccessful"
    };
    const next = [...trialResults, result];
    setTrialResults(next);
    setTrial(null);
    try {
      localStorage.setItem(TRIALS_KEY, JSON.stringify(next));
    } catch (error) {
      setErrorMessage(`Could not save comparison results: ${error.message}`);
    }
  }

  function cancelTrial() {
    setTrial(null);
  }

  function navigateTo(id) {
    if (!layout.components.some((component) => component.id === id)) {
      setForcedVisible((current) => current.includes(id) ? current : [...current, id]);
    }
    setPendingNavigation(id);
    recordNavigationAction();
  }

  function selectTransaction(record) {
    if (!filteredTransactions.some((item) => item._id === record._id)) {
      // A history item may no longer match the current filters (e.g. resolved).
      submitRequest(`Show ${record.transactionId}`);
      return;
    }
    setSelectedId(record._id);
    if (mode === "adaptive") {
      const requested = ["details", "events", ...(record.status === "failed" ? ["resolution"] : [])];
      setForcedVisible((current) => [...new Set([...current, ...requested])]);
    }
    recordNavigationAction();
  }

  function moveWidget(id, direction) {
    const currentOrder = layout.components.map((component) => component.id);
    const nextOrder = moveComponent(currentOrder, id, direction);
    setManualOrder(nextOrder);
    saveContextPreference({ order: nextOrder });
  }

  function togglePin(id) {
    const globalPinned = new Set(preferences.pinned);
    const contextPinned = new Set(contextPreferences.pinned || []);
    if (effectivePreferences.pinned.includes(id)) {
      globalPinned.delete(id);
      contextPinned.delete(id);
    } else {
      contextPinned.add(id);
    }
    const contexts = {
      ...preferences.contexts,
      [layoutContextKey]: {
        ...contextPreferences,
        pinned: [...contextPinned],
        hidden: (contextPreferences.hidden || []).filter((item) => !contextPinned.has(item))
      }
    };
    persistPreferences({
      ...preferences,
      pinned: [...globalPinned],
      hidden: preferences.hidden.filter((item) => !globalPinned.has(item)),
      contexts
    });
  }

  function hideWidget(id) {
    const component = layout.components.find((item) => item.id === id);
    if (!component || component.essential || effectivePreferences.pinned.includes(id)) return;
    saveContextPreference({ hidden: [...new Set([...(contextPreferences.hidden || []), id])] });
    setForcedVisible((current) => current.filter((item) => item !== id));
    setManualOrder((current) => current.filter((item) => item !== id));
    setPendingNavigation((current) => current === id ? "" : current);
  }

  function restoreWidget(id) {
    persistPreferences({
      ...preferences,
      hidden: preferences.hidden.filter((item) => item !== id),
      contexts: {
        ...preferences.contexts,
        [layoutContextKey]: {
          ...contextPreferences,
          hidden: (contextPreferences.hidden || []).filter((item) => item !== id)
        }
      }
    });
    setForcedVisible((current) => current.includes(id) ? current : [...current, id]);
    setPendingNavigation(id);
  }

  function resetLayout() {
    persistPreferences({ mode, pinned: [], hidden: [], contexts: {} });
    setManualOrder([]);
    setWorkspaceShowAll(false);
    setForcedVisible([]);
    setPendingNavigation("");
    setCustomizing(false);
  }

  function resetDemo() {
    resetDemoStorage(localStorage, sessionStorage);
    window.location.reload();
  }

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, nextTheme);
      setThemePreference(nextTheme);
    } catch (error) {
      setErrorMessage(`Could not save theme preference: ${error.message}`);
    }
  }

  function persistInvestigationState(next, action) {
    try {
      sessionStorage.setItem(INVESTIGATIONS_KEY, JSON.stringify(next));
      setInvestigations(next);
      setTransactions((current) => applyInvestigationState(current, next));
      setErrorMessage("");
      return true;
    } catch (error) {
      setErrorMessage(`Could not ${action} this investigation: ${error.message}`);
      return false;
    }
  }

  function saveInvestigation(record, status, note) {
    if (!record || record.status !== "failed") return false;
    try {
      return persistInvestigationState(updateInvestigationState(investigations, record._id, status, note), "save");
    } catch (error) {
      setErrorMessage(`Could not save this investigation: ${error.message}`);
      return false;
    }
  }

  function archiveInvestigation(record) {
    if (!record) return false;
    try {
      return persistInvestigationState(archiveInvestigationState(investigations, record._id), "archive");
    } catch (error) {
      setErrorMessage(`Could not archive this investigation: ${error.message}`);
      return false;
    }
  }

  function reopenInvestigation(record) {
    if (!record) return false;
    try {
      const saved = reopenInvestigationState(investigations, record._id);
      if (!persistInvestigationState(saved, "reopen")) return false;
      if (filteredTransactions.some((item) => item._id === record._id)) setSelectedId(record._id);
      else submitRequest(`Show ${record.transactionId}`);
      if (mode === "adaptive") {
        setForcedVisible((current) => [...new Set([...current, "details", "events", "resolution"])]);
      }
      setPendingNavigation("resolution");
      return true;
    } catch (error) {
      setErrorMessage(`Could not reopen this investigation: ${error.message}`);
      return false;
    }
  }

  const renderContent = (id) => <DashboardContent
    id={id}
    intent={activeIntent}
    records={filteredTransactions}
    failedRecords={failedRecords}
    showGeneralTable={mode === "fixed" || layout.components.some((component) => component.id === "transaction_table")}
    allRecords={transactions}
    pendingRecords={pendingRecords}
    historyRecords={historyRecords}
    archivedRecords={archivedRecords}
    selectedRecord={selectedRecord}
    selectedId={selectedId}
    counts={counts}
    filters={filters}
    onFiltersChange={setFilters}
    onSelect={selectTransaction}
    onSaveInvestigation={saveInvestigation}
    onArchiveInvestigation={archiveInvestigation}
    onReopenInvestigation={reopenInvestigation}
  />;

  const currentTrialDuration = trial ? Math.max(0, trialNow - trial.startedAt) : 0;
  const trialSummary = ["adaptive", "fixed"].map((trialMode) => {
    const results = trialResults.filter((item) => item.mode === trialMode);
    if (!results.length) return { mode: trialMode, text: "No comparison trials recorded." };
    const completed = results.filter((item) => item.outcome === "completed").length;
    const averageTime = results.reduce((sum, item) => sum + item.elapsedMs, 0) / results.length;
    const averageActions = results.reduce((sum, item) => sum + item.navigationActions, 0) / results.length;
    return {
      mode: trialMode,
      text: `${results.length} trial(s) · ${completed} completed · ${formatDuration(averageTime)} average · ${averageActions.toFixed(1)} navigation actions average`
    };
  });

  async function refreshData() {
    setLoadingData(true);
    setApiMessage("");
    try {
      const response = await fetch(`${API_URL}/api/transactions/sync`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Refresh failed (${response.status}).`);
      setRefreshCount((count) => count + 1);
    } catch (error) {
      setStaleData(true);
      setApiMessage(error.message);
      setLoadingData(false);
    }
  }
  return <div className="app-shell" data-urgency={activeIntent?.urgency || "normal"}>
    <Sidebar navigation={layout.navigation} mode={mode} onNavigate={navigateTo} onResetDemo={resetDemo} />
    <main className="main-area">
      <header className="topbar">
        <div className="page-title"><span className="workspace-eyebrow">PAYMENT OPERATIONS</span><h1>{activeIntent?.label || "Transaction overview"}</h1></div>
        <div className="topbar-actions">
          <div className="mode-toggle" role="group" aria-label="Dashboard mode">
            <button className={mode === "fixed" ? "active" : ""} aria-pressed={mode === "fixed"} onClick={() => changeMode("fixed")}>Conventional</button>
            <button className={mode === "adaptive" ? "active" : ""} aria-pressed={mode === "adaptive"} onClick={() => changeMode("adaptive")}>Adaptive</button>
          </div>
          <button
            className="button button-secondary theme-toggle"
            type="button"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            aria-pressed={theme === "dark"}
            onClick={toggleTheme}
          >
            {theme === "dark" ? "Light mode" : "Night mode"}
          </button>
          <button className="button button-secondary" disabled={mode === "fixed"} aria-pressed={customizing} onClick={() => setCustomizing((value) => !value)}>
            {customizing ? "Done customizing" : "Customize Layout"}
          </button>
          <button className="button button-secondary" onClick={resetLayout}>Reset Layout</button>
          <button className="button button-secondary" aria-pressed={showInspector} onClick={() => setShowInspector((value) => !value)}>
            {showInspector ? "Close inspector" : "Inspect layout"}
          </button>
        </div>
      </header>

      <div className="page-content">
        {errorMessage && <div className="inline-error" role="alert">{errorMessage}<button onClick={() => setErrorMessage("")} aria-label="Dismiss message">×</button></div>}
        <IntentInput
          value={input}
          onChange={setInput}
          interpretation={interpretation}
          interpretationRequest={interpretationRequest}
          isInterpreting={isInterpreting}
          submittedRequest={submittedRequest}
          onSubmit={submitRequest}
          activeIntent={activeIntent}
        />
        <div className="data-context">
          <div className="source-info"><span className="source-pill source-stripe"><i aria-hidden="true"/>Stripe Sandbox</span><span>{filteredTransactions.length.toLocaleString("en-US")} matching records · original currency · IST</span><span>Last successful sync: {syncedAt ? formatDateTime(syncedAt) : "Never"}</span></div>
          <div className="source-actions"><button className="button button-secondary" disabled={loadingData} onClick={refreshData}>{loadingData ? "Syncing…" : "Refresh Data"}</button></div>
          {apiMessage && <p className={`source-notice ${staleData ? "source-notice-stale" : ""}`} role="status">{apiMessage}</p>}
        </div>

        <details className="trial-details">
          <summary>Compare layouts (optional)</summary>
          <p>Start a trial only when you want to measure this task in the selected mode. Changing the task or mode cancels an active trial without recording it.</p>
          {!trial && <button className="button button-secondary" disabled={!activeIntent} onClick={startTrial}>Start comparison trial</button>}
          {trial && <div className="task-trial">
            <div><b>{trial.intent} · {trial.mode === "adaptive" ? "Adaptive" : "Conventional"}</b><span>{formatDuration(currentTrialDuration)} elapsed · {trial.navigationActions} navigation action(s)</span></div>
            <div className="trial-actions">
              <button className="button button-primary" onClick={() => finishTrial(true)}>Task complete</button>
              <button className="button button-secondary" onClick={() => finishTrial(false)}>Not complete</button>
              <button className="button button-secondary" onClick={cancelTrial}>Cancel trial</button>
            </div>
          </div>}
          <div className="trial-summary">{trialSummary.map((item) => <p key={item.mode}><b>{item.mode === "adaptive" ? "Adaptive" : "Conventional"}:</b> {item.text}</p>)}</div>
        </details>

        {customizing && <div className="customize-notice">Reorder, pin, or hide components for similar requests. Density and layout preferences are saved per context; required task components cannot be hidden. Reset Layout clears these preferences.</div>}
        {!transactions.length && <section className="empty-data-state" aria-live="polite">
          <h2>{loadingData ? "Loading Stripe data" : "No Stripe transactions available"}</h2>
          <p>{loadingData ? "Requesting Stripe Sandbox records." : "The dashboard will show transactions after a successful Stripe Sandbox request. No sample transactions are substituted."}</p>
        </section>}
        <Dashboard
          layout={layout}
          customizing={customizing && mode === "adaptive"}
          workspaceShowAll={workspaceShowAll}
          preferences={effectivePreferences}
          renderContent={renderContent}
          onNavigate={navigateTo}
          onMove={moveWidget}
          onTogglePin={togglePin}
          onHide={hideWidget}
          onRestore={restoreWidget}
          onToggleShowAll={() => setWorkspaceShowAll((value) => !value)}
        />
        <footer className="page-footer">Stripe Sandbox · Transaction data is held in backend memory. Investigation notes remain local to this browser.</footer>
      </div>
    </main>
    {showInspector && <LayoutInspector
      intent={activeIntent}
      layout={layout}
      transactionCount={filteredTransactions.length}
      densityOverride={contextPreferences.density || "auto"}
      onDensityChange={(density) => saveContextPreference({ density })}
      onClose={() => setShowInspector(false)}
    />}
  </div>;
}

export default App;
