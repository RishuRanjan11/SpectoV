import { GROUP_LABELS, summarizeGroups } from '../engine/queryPlan.js';
import { formatMoney, formatStatus } from '../utils/formatters.js';

export default function QueryAnalysis({ records, intent }) {
  const analysis = intent?.analysis || {};
  const explicit = Boolean(analysis.groupBy || analysis.aggregate || intent?.objectives?.includes('compare'));
  const groupBy = analysis.groupBy || (analysis.aggregate && !intent?.objectives?.includes('compare') ? 'all' : 'status');
  const metric = analysis.metric || 'count';
  const revenue = intent?.objectives?.includes('revenue');
  const scope = revenue && explicit ? records.filter(record => record.status === 'successful').map(record=>({...record, amount:record.netRevenue ?? record.amount})) : records;
  const rows = summarizeGroups(scope, { ...analysis, groupBy, metric });
  const max = Math.max(1, ...rows.map(row => row[metric]));
  const format = (n, currency) => metric === 'count' ? n.toLocaleString('en-US') : formatMoney(n, currency);
  const metricLabel = metric === 'count' ? 'Transaction count' : metric === 'average' ? 'Average transaction amount' : revenue ? 'Successful revenue' : 'Transaction amount';
  if (!rows.length) return <p className="empty-state">No records match this analysis.</p>;
  return <div className="query-analysis">
    <p className="revenue-caption">{explicit ? `${metricLabel}${groupBy !== 'all' ? ` by ${GROUP_LABELS[groupBy]}` : ''}` : 'Share of matching transactions by outcome'}{revenue && explicit ? ' · successful only' : ''}{analysis.limit && analysis.groupBy ? ` · up to ${analysis.limit} groups` : ''}</p>
    {rows.map(row => <div className="query-analysis-row" key={row.key}>
      <span>{groupBy === 'status' ? formatStatus(row.key) : row.key}</span>
      <div className="bar-track" role="presentation"><span className="bar-successful" style={{ width: `${row[metric] / max * 100}%` }} /></div>
      <b>{explicit ? format(row[metric], row.currency) : `${(row.count / Math.max(1,scope.length) * 100).toFixed(1)}%`}</b>
    </div>)}
  </div>;
}
