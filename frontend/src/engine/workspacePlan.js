// Translate independent objectives + evidence into widget demands. The same widget
// can satisfy multiple objectives; order and visibility are calculated centrally.
export function planWorkspace(intent, records) {
  const objectives = new Set(intent.objectives || []);
  const e = intent.entities || {};
  const a = intent.analysis || {};
  const has = (...names) => names.some(name => objectives.has(name));
  const demands = new Map();
  const sequence = [];
  const add = (id, weight, reason, required = false, step = false) => {
    const existing = demands.get(id) || { weight: 0, reasons: [], required: false };
    existing.weight += weight;
    existing.reasons.push(reason);
    existing.required ||= required;
    demands.set(id, existing);
    if (step && !sequence.includes(id)) sequence.push(id);
  };
  const onlyFailed = e.statuses?.length === 1 && e.statuses[0] === 'failed';
  const onlyPending = e.statuses?.length === 1 && e.statuses[0] === 'pending';
  const specific = Boolean(e.transactionId);
  const failureScope = onlyFailed || e.statuses?.includes('failed') || Boolean(e.errorCodes?.length || e.unresolvedOnly || e.gatewayErrors);
  const investigation = has('investigate', 'resolution') || e.unresolvedOnly;
  const showCauses = has('causes') || (investigation && failureScope);
  const showEvents = has('events') || investigation || (failureScope && records.length === 1);
  const showResolution = investigation && (failureScope || records.some(r => r.status === 'failed'));
  const group = Boolean(a.groupBy || a.aggregate || has('compare'));
  const revenue = has('revenue');
  const risk = e.riskOnly || has('risk');
  const simple = has('simplify');
  const table = specific ? 'details' : onlyFailed ? 'failed' : onlyPending ? 'pending' : 'transaction_table';
  const tableNeeded = !group || investigation || has('details', 'events', 'causes', 'risk') || (!a.groupBy && a.sort) || specific || (has('browse') && !a.groupBy && !a.aggregate);

  add('overview', 15, 'Summary of matching records', true);
  if (!simple && !specific && tableNeeded) add('filters', 20, 'Refine this query');
  if (revenue && !a.groupBy) add('revenue', 100, 'Revenue trend requested', true, true);
  if (group) add('status_summary', 100, a.groupBy ? `Grouped by ${a.groupBy}` : 'Comparison or aggregate requested', true, true);
  if (risk) add('suspicious', 90, 'Risk signals requested', true, true);
  if (tableNeeded || simple) add(table, 85, 'Records matching the query', true, true);
  if (showCauses) add('root_causes', 80, 'Recorded failure evidence requested', true, true);
  if (!specific && !investigation && !simple && (tableNeeded && (onlyFailed || a.sort || has('details')))) add('details', 55, 'Inspect individual matching records', true, true);
  if (specific && !has('simplify')) add('events', 45, 'Timeline for selected transaction', true, true);
  if (showEvents || onlyPending) add('events', 70, 'Related event evidence requested', true, true);
  if (showResolution) add('resolution', 75, 'Resolve the investigation, not the payment', true, true);
  // Data-driven optional widget: useful only when multiple outcomes occur in a broad view.
  if (!group && !simple && !investigation && !revenue && !specific && !risk && new Set(records.map(r => r.status)).size > 1) {
    add('status_summary', 35, 'Multiple payment outcomes in matching records');
  }
  if (risk && !investigation) add('details', 35, 'Inspect flagged transaction');
  return { demands, sequence: simple && !investigation && !group && !revenue ? [] : sequence, simple, table };
}
