import { useData } from "../../context/DataContext.jsx";
import { Sheet } from "../../context/ModalContext.jsx";
import { formatISTMonthLabel } from "../../lib/config.js";
import { CategoryBreakdown, MethodBars } from "../Charts.jsx";
import { Money } from "../ui.jsx";

export function buildAllMonthsReport(months) {
  const cat = new Map();
  const met = new Map();
  const t = { totalCredit: 0, totalDebit: 0, totalIncome: 0, totalSpendings: 0, transactionCount: 0 };
  months.forEach((m) => {
    t.totalCredit += m.totalCredit || 0;
    t.totalDebit += m.totalDebit || 0;
    t.totalIncome += m.totalIncome || 0;
    t.totalSpendings += m.totalSpendings || 0;
    t.transactionCount += m.transactionCount || 0;
    (m.categoryWiseSpendings || []).forEach((c) => {
      const p = cat.get(c.category) || { category: c.category, totalAmount: 0, count: 0 };
      p.totalAmount += c.totalAmount || 0;
      p.count += c.count || 0;
      cat.set(c.category, p);
    });
    (m.paymentMethodWiseSpendings || []).forEach((c) => {
      const p = met.get(c.paymentMethod) || { paymentMethod: c.paymentMethod, totalAmount: 0, count: 0 };
      p.totalAmount += c.totalAmount || 0;
      p.count += c.count || 0;
      met.set(c.paymentMethod, p);
    });
  });
  return {
    month: "all",
    label: "All months",
    ...t,
    totalSavings: t.totalIncome - t.totalSpendings,
    categoryWiseSpendings: [...cat.values()].sort((a, b) => b.totalAmount - a.totalAmount),
    paymentMethodWiseSpendings: [...met.values()].sort((a, b) => b.totalAmount - a.totalAmount)
  };
}

export default function MonthlyReportModal({ monthKey }) {
  const { monthlyHistory } = useData();
  const report = monthKey === "all" ? buildAllMonthsReport(monthlyHistory) : monthlyHistory.find((m) => m.month === monthKey);
  if (!report) return <Sheet title="Report"><p className="muted">No data for {formatISTMonthLabel(monthKey)}.</p></Sheet>;

  return (
    <Sheet title={report.label} subtitle={`${report.transactionCount} entries · all times in IST`}>
      <div className="kv-list">
        <div className="kv"><span>Spent</span><Money value={report.totalSpendings} kind="debit" className="row-amount" /></div>
        <div className="kv"><span>Saved (income − spent)</span><Money value={report.totalSavings} kind={report.totalSavings >= 0 ? "credit" : "debit"} className="row-amount" /></div>
        <div className="kv"><span>Money in</span><Money value={report.totalCredit} className="row-amount" /></div>
        <div className="kv"><span>Money out</span><Money value={report.totalDebit} className="row-amount" /></div>
      </div>
      <h3 style={{ fontSize: 15, margin: "20px 0 14px" }}>Where it went</h3>
      {report.categoryWiseSpendings.length ? <CategoryBreakdown categories={report.categoryWiseSpendings} total={report.totalSpendings} compact /> : <p className="muted">No spending recorded.</p>}
      <h3 style={{ fontSize: 15, margin: "24px 0 14px" }}>How you paid</h3>
      <MethodBars methods={report.paymentMethodWiseSpendings} />
    </Sheet>
  );
}
