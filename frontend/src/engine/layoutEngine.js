import { planWorkspace } from "./workspacePlan.js";
import { GROUP_LABELS } from "./queryPlan.js";
export const COMPONENTS = [
  { id: "overview", title: "Summary metrics", base: 100, intents: ["investigate", "failed", "gateway_errors", "unresolved", "transaction", "pending", "suspicious", "revenue", "compare", "large_amount", "all_transactions", "simplify"], essential: true, data: "Counts and amounts in the current view" },
  { id: "transaction_table", title: "Transactions", base: 72, intents: ["all_transactions", "revenue", "compare", "large_amount", "simplify"], data: "Synchronized Stripe Sandbox payments" },
  { id: "failed", title: "Failed transactions", base: 68, intents: ["investigate", "failed", "gateway_errors", "unresolved"], data: "Failed records and affected amounts" },
  { id: "root_causes", title: "Root cause analysis", base: 62, intents: ["investigate", "gateway_errors", "unresolved"], data: "Recorded errors only; unknown causes remain unknown" },
  { id: "events", title: "Related events", base: 56, intents: ["investigate", "gateway_errors", "unresolved", "transaction", "suspicious", "pending"], data: "Events for the selected transaction" },
  { id: "resolution", title: "Resolution", base: 52, intents: ["investigate", "gateway_errors", "unresolved", "transaction"], data: "Investigation status, notes, and next steps" },
  { id: "details", title: "Transaction details", base: 54, intents: ["failed", "suspicious", "large_amount", "transaction"], data: "Selected transaction details" },
  { id: "suspicious", title: "Risk indicators", base: 46, intents: ["suspicious"], data: "Stripe Radar risk indicators when available" },
  { id: "pending", title: "Pending transactions", base: 46, intents: ["pending"], data: "Transactions awaiting an outcome" },
  { id: "revenue", title: "Revenue analysis", base: 44, intents: ["revenue", "compare"], data: "Successful revenue by day in IST" },
  { id: "status_summary", title: "Status summary", base: 40, intents: ["compare", "all_transactions"], data: "Counts and amounts by transaction status" },
  { id: "filters", title: "Filters", base: 24, intents: ["investigate", "failed", "gateway_errors", "unresolved", "all_transactions", "pending", "suspicious", "large_amount"], data: "Manual transaction filters" }
];

const investigationWorkflow = ["failed", "root_causes", "events", "resolution"];
const defaultComponents = new Set(["overview", "transaction_table", "status_summary", "revenue", "filters"]);
const defaultOrder = ["overview", "filters", "transaction_table", "status_summary", "revenue"];
const conventionalOrder = [
  "filters",
  "overview",
  "status_summary",
  "revenue",
  "transaction_table",
  "details",
  "events",
  "root_causes",
  "resolution",
  "suspicious"
];
const conventionalComponents = conventionalOrder
  .map((id) => COMPONENTS.find((component) => component.id === id))
  .filter(Boolean);
const workflows = {
  investigate: investigationWorkflow,
  failed: ["failed", "details", "events"],
  gateway_errors: investigationWorkflow,
  unresolved: ["failed", "root_causes", "events", "resolution"],
  transaction: ["details", "events", "resolution"],
  pending: ["pending", "events"],
  suspicious: ["suspicious", "details", "events"],
  revenue: ["revenue", "transaction_table"],
  compare: ["status_summary", "revenue", "transaction_table"],
  large_amount: ["transaction_table", "details"],
  all_transactions: ["filters", "transaction_table"],
  simplify: ["overview", "transaction_table"]
};

const requiredByIntent = {
  investigate: investigationWorkflow,
  failed: ["failed", "details", "events"],
  gateway_errors: investigationWorkflow,
  unresolved: ["failed", "root_causes", "events", "resolution"],
  transaction: ["details", "events"],
  pending: ["pending", "events"],
  suspicious: ["suspicious", "details", "events"],
  revenue: ["revenue", "transaction_table"],
  compare: ["status_summary", "revenue"],
  large_amount: ["transaction_table", "details"],
  all_transactions: ["transaction_table", "filters"],
  simplify: ["overview", "transaction_table"]
};

function contextBoost(component, records) {
  const checks = {
    failed: records.some((record) => record.status === "failed"),
    root_causes: records.some((record) => record.status === "failed"),
    events: records.some((record) => record.events?.length > 0),
    resolution: records.some((record) => record.status === "failed"),
    suspicious: records.some((record) => record.riskIndicators?.length > 0),
    pending: records.some((record) => record.status === "pending"),
    revenue: records.some((record) => record.status === "successful" || record.status === "failed")
  };
  return checks[component.id] ? 8 : 0;
}

function requiredComponentsFor(intent, records) {
  const required = new Set(requiredByIntent[intent] || []);
  if (intent === "transaction" && records[0]?.status === "failed") required.add("resolution");
  return required;
}

export function generateLayout({
  intent,
  records = [],
  preferences = {},
  mode = "adaptive",
  manualOrder = [],
  workspaceShowAll = false,
  forcedVisible = [],
  densityOverride = null
} = {}) {
  const targetIntent = intent?.intent && !intent.unsupported && !intent.ambiguous ? intent.intent : null;
  const pinned = new Set(preferences.pinned || []);
  const hidden = new Set(preferences.hidden || []);
  const plan = targetIntent && Array.isArray(intent.objectives) ? planWorkspace(intent, records) : null;
  const required = plan ? new Set([...plan.demands].filter(([, demand]) => demand.required).map(([id]) => id)) : requiredComponentsFor(targetIntent, records);
  const steps = plan ? plan.sequence : workflows[targetIntent] || [];
  const forced = new Set(forcedVisible);
  const componentDefinitions = mode === "fixed" ? conventionalComponents : COMPONENTS;
  const hasInvestigation = records.some((record) => record.investigation);
  const urgencyBoosts = { transaction_table: 20, failed: 18, pending: 14, root_causes: 12, events: 10, resolution: 8 };
  const scored = componentDefinitions.map((component) => {
    const reasons = [];
    let priority = component.base;
    const demand = plan?.demands.get(component.id);
    const relevant = plan ? Boolean(demand) : targetIntent
      ? component.intents.includes(targetIntent) || (component.id === "resolution" && hasInvestigation)
      : defaultComponents.has(component.id) || (component.id === "resolution" && hasInvestigation);
    if (relevant) {
      priority += demand?.weight || 40;
      reasons.push(...(demand ? demand.reasons : [`Relevant to ${intent?.label?.toLowerCase() || "the current view"} (+40)`]));
    }
    const context = contextBoost(component, records);
    if (context) {
      priority += context;
      reasons.push(`Matching transaction evidence is available (+${context})`);
    }
    const urgencyBoost = intent?.urgency === "high" ? urgencyBoosts[component.id] || 0 : 0;
    if (urgencyBoost) {
      priority += urgencyBoost;
      reasons.push(`Promoted for high urgency (+${urgencyBoost})`);
    }
    if (pinned.has(component.id)) {
      priority += 60;
      reasons.push("Pinned by you (+60)");
    }
    const hiddenByPreference = hidden.has(component.id) && !pinned.has(component.id)
      && !required.has(component.id) && !component.essential;
    if (hiddenByPreference) reasons.push("Hidden by saved preference");
    const essential = component.essential || required.has(component.id);
    const visible = mode === "fixed"
      ? true
      : (workspaceShowAll && !hidden.has(component.id))
        || forced.has(component.id)
        || pinned.has(component.id)
        || essential
        || (!hidden.has(component.id) && relevant);
    return { ...component, priority, reasons, visible, essential, relevant, hiddenByPreference };
  });

  const candidates = scored.filter((component) => component.visible);
  const placeSelectionPanelsNearTable = () => {
    if (mode === "fixed" || (!forced.has("details") && !forced.has("events"))) return;
    const tableIds = new Set(["transaction_table", "failed", "pending"]);
    const sourceIndex = candidates.findIndex((component) => tableIds.has(component.id));
    if (sourceIndex < 0) return;

    const panels = ["details", ...(steps.includes("events") ? [] : ["events"])];
    const moved = panels
      .map((id) => candidates.find((component) => component.id === id))
      .filter(Boolean);
    if (!moved.length) return;
    const movedIds = new Set(moved.map((component) => component.id));
    const remaining = candidates.filter((component) => !movedIds.has(component.id));
    const remainingSourceIndex = remaining.findIndex((component) => tableIds.has(component.id));
    remaining.splice(remainingSourceIndex + 1, 0, ...moved);
    candidates.splice(0, candidates.length, ...remaining);
  };
  const autoCompare = (left, right) => {
    const filterFirst = plan ? plan.demands.has("filters") : ["investigate", "failed", "gateway_errors", "unresolved"].includes(targetIntent);
    if (filterFirst && (left.id === "filters" || right.id === "filters") && left.id !== right.id) {
      return left.id === "filters" ? -1 : 1;
    }
    if (!targetIntent) {
      const leftDefault = defaultOrder.indexOf(left.id);
      const rightDefault = defaultOrder.indexOf(right.id);
      if (leftDefault >= 0 && rightDefault >= 0 && leftDefault !== rightDefault) return leftDefault - rightDefault;
    }
    const leftWorkflow = steps.indexOf(left.id);
    const rightWorkflow = steps.indexOf(right.id);
    if (leftWorkflow >= 0 || rightWorkflow >= 0) {
      if (leftWorkflow < 0) return 1;
      if (rightWorkflow < 0) return -1;
      if (leftWorkflow !== rightWorkflow) return leftWorkflow - rightWorkflow;
    }
    if (right.priority !== left.priority) return right.priority - left.priority;
    return COMPONENTS.findIndex((entry) => entry.id === left.id) - COMPONENTS.findIndex((entry) => entry.id === right.id);
  };

  // First decide which widgets belong to this workspace, then apply manual order.
  // Moving a widget must never change which widgets are visible.
  if (mode !== "fixed") {
    candidates.sort(autoCompare);
    placeSelectionPanelsNearTable();
  }
  const defaultMaxVisible = plan?.simple || targetIntent === "simplify" ? 2 : 7;
  const maxVisible = defaultMaxVisible;
  const requiredIds = new Set([
    ...required,
    ...candidates.filter((component) => component.essential || pinned.has(component.id) || forced.has(component.id)).map((component) => component.id)
  ]);
  const shownIds = new Set(candidates.slice(0, mode === "fixed" || workspaceShowAll ? candidates.length : maxVisible).map((component) => component.id));
  if (mode !== "fixed") for (const id of requiredIds) shownIds.add(id);
  const visible = candidates.filter((component) => shownIds.has(component.id));
  if (mode !== "fixed" && manualOrder.length) {
    const positions = new Map(manualOrder.map((id, index) => [id, index]));
    // Existing visible widgets keep the user's order; newly revealed widgets append.
    visible.sort((left, right) => (positions.get(left.id) ?? Infinity) - (positions.get(right.id) ?? Infinity));
  }
  const wideWidgets = new Set(["overview", "filters", "transaction_table", "failed", "pending"]);
  const components = visible.map((component, order) => {
    const wide = wideWidgets.has(component.id)
      || (mode === "adaptive" && (plan?.simple || targetIntent === "simplify" || (component.id === "status_summary" && Boolean(intent?.analysis?.groupBy)) || (component.id === "resolution" && (required.has("resolution") || hasInvestigation)) || (component.id === "revenue" && targetIntent === "revenue")));
    const title = mode === "adaptive" && component.id === "status_summary" && plan && intent.analysis?.groupBy ? `Breakdown by ${GROUP_LABELS[intent.analysis.groupBy]}` : mode === "adaptive" && component.id === "status_summary" && plan && intent.objectives.includes("aggregate") ? "Query analysis" : component.title;
    return { ...component, title, order, span: wide ? "wide" : "normal" };
  });
  const shown = new Set(components.map((component) => component.id));
  const hiddenComponents = scored.filter((component) => !shown.has(component.id)).map((component) => ({
    ...component,
    hiddenReason: component.hiddenByPreference
      ? "Hidden by saved preference"
      : component.relevant
        ? `Below the ${maxVisible}-component priority limit`
        : "Not selected for this intent"
  }));
  const sequenceIds = mode === "fixed" ? [] : steps.filter((id) => shown.has(id));
  const sequence = sequenceIds
    .map((id) => components.find((component) => component.id === id))
    .filter(Boolean)
    .map(({ id, title }) => ({ id, title }));
  const navigation = components.map(({ id, title }) => ({ id, title }));

  return {
    mode,
    components,
    hiddenComponents,
    hiddenCount: componentDefinitions.length - shown.size,
    sequence,
    navigation,
    density: ["comfortable", "standard"].includes(densityOverride)
      ? densityOverride
      : mode === "adaptive" && (plan?.simple || targetIntent === "simplify")
        ? "comfortable" : "standard"
  };
}

export function moveComponent(order, id, direction) {
  const next = [...order];
  const currentIndex = next.indexOf(id);
  if (currentIndex < 0) return next;
  const targetIndex = Math.max(0, Math.min(next.length - 1, currentIndex + direction));
  if (targetIndex === currentIndex) return next;
  next.splice(currentIndex, 1);
  next.splice(targetIndex, 0, id);
  return next;
}
