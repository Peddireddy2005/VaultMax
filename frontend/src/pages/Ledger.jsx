import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BookOpen, Landmark } from "lucide-react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/config.js";
import { useData } from "../context/DataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { Button, EmptyState, Pagination } from "../components/ui.jsx";
import ManageAccountsModal from "../components/modals/ManageAccountsModal.jsx";
import TransactionDetailModal from "../components/modals/TransactionDetailModal.jsx";

export default function Ledger() {
  const d = useData();
  const modal = useModal();
  const f = d.ledgerFilters;
  const [list, setList] = useState([]);
  const [totals, setTotals] = useState({ totalCredit: 0, totalDebit: 0, netBalance: 0 });
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    api.getLedgers(f)
      .then((res) => {
        if (id !== reqId.current) return;
        setList(res.ledgers || []);
        setTotals(res.totals || { totalCredit: 0, totalDebit: 0, netBalance: 0 });
        setCount(res.totalCount || 0);
        setError("");
      })
      .catch((err) => id === reqId.current && err.status !== 401 && setError(err.message))
      .finally(() => id === reqId.current && setLoading(false));
  }, [f, d.version]);

  return (
    <>
      <div className="page-head">
        <div><h1>Ledger</h1><p>Every balance change, recorded once and never edited.</p></div>
        <div className="page-head-actions">
          <Button variant="secondary" size="sm" icon={Landmark} onClick={() => modal.open(<ManageAccountsModal />)}>Sources</Button>
        </div>
      </div>

      <div className="loan-strip">
        <div className="loan-stat"><small>Credited</small><strong className="num money-credit">{formatCurrency(totals.totalCredit)}</strong></div>
        <div className="loan-stat"><small>Debited</small><strong className="num money-debit">{formatCurrency(totals.totalDebit)}</strong></div>
        <div className="loan-stat"><small>Net</small><strong className="num">{formatCurrency(totals.netBalance)}</strong></div>
      </div>

      <div className="toolbar">
        <select aria-label="Source" value={f.accountId} onChange={(e) => d.setLedgerFilters({ accountId: e.target.value })}>
          <option value="">All sources</option>
          {d.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select aria-label="Entry type" value={f.type} onChange={(e) => d.setLedgerFilters({ type: e.target.value })}>
          <option value="">All types</option>
          <option value="CREDIT">Credits</option>
          <option value="DEBIT">Debits</option>
          <option value="SELF">Self transfers</option>
        </select>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading && list.length === 0 ? (
        <div className="rows" aria-busy="true">
          {[0, 1, 2, 3].map((i) => <div key={i} className="row-skeleton"><span className="skeleton" style={{ width: 40, height: 40, borderRadius: 12 }} /><span className="skeleton" style={{ flex: 1, height: 14 }} /></div>)}
        </div>
      ) : list.length === 0 ? (
        <div className="card"><EmptyState icon={BookOpen} title="No ledger entries yet">Credit and debit entries appear here whenever money moves.</EmptyState></div>
      ) : (
        <div className="rows" style={{ opacity: loading ? 0.6 : 1, transition: "opacity 0.15s" }}>
          {list.map((l) => {
            const isSelf = l.type === "SELF";
            const isCredit = l.type === "CREDIT";
            const kind = isSelf ? "neutral" : isCredit ? "credit" : "debit";
            const sign = isSelf ? (l.direction === "IN" ? "+" : "−") : isCredit ? "+" : "−";
            const Icon = isSelf ? ArrowLeftRight : isCredit ? ArrowDownLeft : ArrowUpRight;
            const color = isSelf ? "#7a4de0" : isCredit ? "#0a8a5e" : "#d63a41";
            const sub = isSelf ? (l.direction === "IN" ? "Self transfer in" : "Self transfer or withdrawal out") : isCredit ? "Credited" : "Debited";
            return (
              <button key={l.id} type="button" className="row" onClick={() => modal.open(<TransactionDetailModal transactionId={l.transactionId} />)}>
                <span className="cat-icon" style={{ "--cat": color, width: 40, height: 40, borderRadius: 12 }}><Icon size={20} /></span>
                <div className="row-main">
                  <div className="row-title">{d.accountName(l.accountId)}</div>
                  <div className="row-sub"><span>{sub}</span><span className="dot" /><span>Tap for details</span></div>
                </div>
                <div className={`row-amount money money-${kind}`}>{sign}{formatCurrency(l.amount)}</div>
              </button>
            );
          })}
        </div>
      )}
      <Pagination page={f.page} total={count} limit={f.limit} onPage={d.setLedgerPage} />
    </>
  );
}
