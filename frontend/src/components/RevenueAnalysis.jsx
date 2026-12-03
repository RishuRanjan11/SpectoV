import { formatMoney } from "../utils/formatters.js";
import { getDailyRevenueTrend } from "../utils/revenueTrend.js";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "Asia/Kolkata"
});

export default function RevenueAnalysis({ records }) {
  const trend = getDailyRevenueTrend(records);
  if (!trend.length) return <p className="empty-state">No successful revenue in this view.</p>;

  const largestByCurrency = new Map();
  for (const item of trend) largestByCurrency.set(item.currency, Math.max(1, largestByCurrency.get(item.currency) || 0, item.amount));
  return <>
    <p className="revenue-caption">Successful revenue · latest 7 active days (IST)</p>
    <div className="revenue-chart">
      {trend.map((item) => <div key={`${item.date}-${item.currency}`} className="revenue-row">
        <span className="revenue-day">
          <time dateTime={item.date}>{dateFormatter.format(new Date(`${item.date}T12:00:00.000Z`))}</time>
          <small>{item.count} successful</small>
        </span>
        <div className="bar-track"><span className="bar-successful" style={{ width: `${Math.max(3, item.amount / largestByCurrency.get(item.currency) * 100)}%` }} /></div>
        <b>{formatMoney(item.amount, item.currency)}</b>
      </div>)}
    </div>
  </>;
}
