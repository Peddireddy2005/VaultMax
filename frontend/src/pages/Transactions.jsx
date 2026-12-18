import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Receipt, Search, SlidersHorizontal } from "lucide-react";
import { api } from "../lib/api.js";
import { CATEGORIES, formatCurrency, formatDayHeading, formatISTMonthLabel, getCategoryMeta, parseTimeline, pluralize } from "../lib/config.js";
import { useData } from "../context/DataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { TxnRow } from "../components/shared.jsx";
import { Button, EmptyState, Pagination } from "../components/ui.jsx";
import MonthlyReportModal from "../components/modals/MonthlyReportModal.jsx";

export default function Transactions() {
  const d = useData();
  const modal = useModal();
  const toast = useToast();
  const { txnFilters: f } = d;
  const [list, setList] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState(f.q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const reqId = useRef(0);

  // Debounced note search
  useEffect(() => {
    if (search.trim() === f.q) return undefined;
    const t = setTimeout(() => d.setTxnFilters({ q: search.trim() }), 350);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    api.getTransactions(f)
      .then((res) => {
        if (id !== reqId.current) return;
        setList(res.transactions || []);
        setTotal(res.totalCount || 0);
        setError("");
      })
      .catch((err) => {
        if (id === reqId.current && err.status !== 401) setError(err.message);
      })
      .finally(() => id === reqId.current && setLoading(false));
  }, [f, d.version]);

  const groups = useMemo(() => {
    const out = [];
    list.forEach((t) => {
      const key = parseTimeline(t.timeline)?.dateKey || "unknown";
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(t);
      else out.push({ key, items: [t] });
    });
    return out;
  }, [list]);

  const boxMonth = f.month || d.currentMonth;
  const report = d.monthlyHistory.find((m) => m.month === boxMonth) || d.monthlyHistory[0];
  const catStat = f.category && report ? (report.categoryWiseSpendings || []).find((c) => c.category === f.category) : null;
  const activeFilters = [f.accountId, f.paymentMethod, f.category, f.month].filter(Boolean).length;

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { page: _p, limit: _l, ...filters } = f;
      const { blob, filename } = await api.exportTransactions(filters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Saved ${filename}`, "Exported");
    } catch (err) {
      if (err.status !== 401) toast.error(err.message);
    } finally {
      setExporting(false);
    }
  };

  const reset = () => {
    setSearch("");
    d.resetTxnFilters();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Activity</h1>
          <p>{pluralize(total, "record")}{f.month ? ` · ${formatISTMonthLabel(f.month)}` : ""}</p>
        </div>
        <div className="page-head-actions">
          <Button variant="secondary" size="sm" icon={Download} loading={exporting} onClick={exportCsv}>Export CSV</Button>
        </div>
      </div>

      {report && (
        <section className="month-card">
          <div className="month-card-head">
            <div><h2>{report.label}</h2><p>{pluralize(report.transactionCount || 0, "entry", "entries")}{report.month === d.currentMonth ? " · current month" : ""}</p></div>
            <Button variant="soft" size="sm" onClick={() => modal.open(<MonthlyReportModal monthKey={report.month} />)}>Full report</Button>
          </div>
          <div className="stat-trio">
            <div><small>Spent</small><strong className="num money-debit">{formatCurrency(report.totalSpendings)}</strong></div>
            <div><small>Income</small><strong className="num money-credit">{formatCurrency(report.totalIncome)}</strong></div>
            <div><small>Saved</small><strong className="num">{formatCurrency(report.totalSavings)}</strong></div>
          </div>
          {f.category && (
            <div className="cat-callout">
              <span>{getCategoryMeta(f.category).label} in {report.label}</span>
              <span className="num">{formatCurrency(catStat?.totalAmount || 0)} · {pluralize(catStat?.count || 0, "payment")}</span>
            </div>
          )}
        </section>
      )}

      <div className="toolbar">
        <div className="search">
          <Search size={18} />
          <input type="search" placeholder="Search notes" aria-label="Search transactions by note" maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Button variant="secondary" className="filter-toggle" icon={SlidersHorizontal} onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
          Filters {activeFilters > 0 && <span className="badge">{activeFilters}</span>}
        </Button>
        <div className={`filters ${filtersOpen ? "is-open" : ""}`}>
          <select aria-label="Source" value={f.accountId} onChange={(e) => d.setTxnFilters({ accountId: e.target.value })}>
            <option value="">All sources</option>
            {d.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select aria-label="Payment method" value={f.paymentMethod} onChange={(e) => d.setTxnFilters({ paymentMethod: e.target.value })}>
            <option value="">All methods</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="CASH">Cash</option>
          </select>
          <select aria-label="Category" value={f.category} onChange={(e) => d.setTxnFilters({ category: e.target.value })}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select aria-label="Month" value={f.month} onChange={(e) => d.setTxnFilters({ month: e.target.value })}>
            <option value="">All months</option>
            {d.monthlyHistory.map((m) => <option key={m.month} value={m.month}>{m.label}</option>)}
          </select>
          {(activeFilters > 0 || search) && <Button variant="ghost" onClick={reset}>Reset</Button>}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading && list.length === 0 ? (
        <div className="rows" aria-busy="true">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="row-skeleton"><span className="skeleton" style={{ width: 40, height: 40, borderRadius: 12 }} /><span className="skeleton" style={{ flex: 1, height: 14 }} /></div>)}
        </div>
      ) : list.length === 0 ? (
        <div className="card">
          <EmptyState icon={Receipt} title="No matching transactions" action={(activeFilters > 0 || search) ? <Button variant="secondary" onClick={reset}>Clear filters</Button> : null}>
            {activeFilters > 0 || search ? "Nothing matches these filters." : "Use the + button to record your first transaction."}
          </EmptyState>
        </div>
      ) : (
        <div style={{ opacity: loading ? 0.6 : 1, transition: "opacity 0.15s" }}>
          {groups.map((g) => (
            <section key={g.key} className="day-group">
              <h2 className="day-heading">{g.key === "unknown" ? "Earlier" : formatDayHeading(g.key)}</h2>
              <div className="rows">{g.items.map((t) => <TxnRow key={t.id} txn={t} />)}</div>
            </section>
          ))}
        </div>
      )}
      <Pagination page={f.page} total={total} limit={f.limit} onPage={d.setTxnPage} />
    </>
  );
}
