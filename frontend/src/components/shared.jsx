import { Target } from "lucide-react";
import { formatCurrency, formatTimelineTime, getCategoryMeta } from "../lib/config.js";
import { useData } from "../context/DataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { CategoryIcon, Progress } from "./ui.jsx";
import TransactionDetailModal from "./modals/TransactionDetailModal.jsx";

export const allowedMethods = (account) => (account?.source === "CASH" ? ["CASH"] : ["UPI", "CARD"]);

export const accountLabel = (a) => `${a.name} · ${a.source === "CASH" ? "Cash" : "Bank"} · ${formatCurrency(a.balance)}`;

export function AccountSelect({ id, value, onChange, accounts, exclude }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {accounts.map((a) => (
        <option key={a.id} value={a.id} disabled={a.id === exclude}>
          {accountLabel(a)}
        </option>
      ))}
    </select>
  );
}

/** One transaction line; opens the detail sheet on click. */
export function TxnRow({ txn }) {
  const { accountName } = useData();
  const modal = useModal();
  const meta = getCategoryMeta(txn.category);
  const isSelf = txn.ledgerType === "SELF";
  const isCredit = txn.ledgerType === "CREDIT";
  const kind = isSelf ? "neutral" : isCredit ? "credit" : "debit";
  const sign = isSelf ? (txn.ledgerDirection === "IN" ? "+" : "−") : isCredit ? "+" : "−";
  return (
    <button type="button" className="row" onClick={() => modal.open(<TransactionDetailModal transactionId={txn.id} />)}>
      <CategoryIcon category={txn.category} />
      <div className="row-main">
        <div className="row-title">{txn.details || meta.label}</div>
        <div className="row-sub">
          <span>{accountName(txn.accountId)}</span>
          <span className="dot" />
          <span>{txn.paymentMethod === "UPI" ? "UPI" : txn.paymentMethod === "CARD" ? "Card" : "Cash"}</span>
          <span className="dot" />
          <span>{formatTimelineTime(txn.timeline)}</span>
        </div>
      </div>
      <div className={`row-amount money money-${kind}`}>
        {sign}
        {formatCurrency(txn.amount)}
      </div>
    </button>
  );
}

export function BudgetRow({ budget: b, children }) {
  const over = b.status === "EXCEEDED";
  const tone = over ? "over" : b.status === "WARNING" ? "warn" : "ok";
  const label = b.category === "ALL" ? "Overall spending" : getCategoryMeta(b.category).label;
  return (
    <div className="budget-row">
      <div className="budget-top">
        <span>
          {b.category === "ALL" ? (
            <span className="cat-icon" style={{ "--cat": "#2B4BFF", width: 28, height: 28, borderRadius: 9 }}>
              <Target size={15} />
            </span>
          ) : (
            <CategoryIcon category={b.category} size={28} />
          )}
          {label}
        </span>
        <span className="num">
          {formatCurrency(b.spent)} <span className="muted">/ {formatCurrency(b.amount)}</span>
        </span>
      </div>
      <Progress percent={b.percentUsed} tone={tone} label={`${label} budget used`} />
      <span className={`budget-note ${over ? "over" : ""}`}>
        {over ? `Over by ${formatCurrency(Math.abs(b.remaining))}` : `${formatCurrency(b.remaining)} left · ${b.percentUsed}% used`}
      </span>
      {children}
    </div>
  );
}
