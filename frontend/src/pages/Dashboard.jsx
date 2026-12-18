import { ArrowLeftRight, HandCoins, Landmark, Plus, Receipt, Wallet, TrendingDown, TrendingUp, PiggyBank } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { formatCurrency, formatISTMonthLabel } from "../lib/config.js";
import { CategoryBreakdown, MethodBars } from "../components/Charts.jsx";
import { BudgetRow, TxnRow } from "../components/shared.jsx";
import { Button, EmptyState, Skeleton } from "../components/ui.jsx";
import AddFundsModal from "../components/modals/AddFundsModal.jsx";
import BudgetsModal from "../components/modals/BudgetsModal.jsx";
import CreateAccountModal from "../components/modals/CreateAccountModal.jsx";
import ManageAccountsModal from "../components/modals/ManageAccountsModal.jsx";
import TransactionModal from "../components/modals/TransactionModal.jsx";
import TransferModal from "../components/modals/TransferModal.jsx";

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

function DashboardSkeleton() {
  return (
    <div className="dash-grid dash-top" style={{ marginTop: 16 }}>
      <Skeleton height={260} radius={28} />
      <Skeleton height={260} radius={22} />
    </div>
  );
}

export default function Dashboard() {
  const d = useData();
  const modal = useModal();
  const { user } = useAuth();
  const first = (user?.name || "").trim().split(/\s+/)[0];

  if (!d.ready) return <DashboardSkeleton />;

  const sum = d.summary || { totalCredit: 0, totalDebit: 0, totalSpendings: 0, totalSavings: 0, categoryWiseSpendings: [], paymentMethodWiseSpendings: [] };
  const months = d.monthlyHistory.length ? d.monthlyHistory : [{ month: d.currentMonth, label: formatISTMonthLabel(d.currentMonth) }];
  const flowTotal = sum.totalCredit + sum.totalDebit;
  const periodLabel = d.selectedMonth === "all" ? "All time" : formatISTMonthLabel(d.selectedMonth);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{greeting()}{first ? `, ${first}` : ""}</h1>
          <p>Here's where your money stands.</p>
        </div>
      </div>

      {d.loadError && (
        <div className="error-banner">
          <span>{d.loadError}</span>
          <Button size="sm" variant="secondary" onClick={() => d.refresh({ silent: false })}>Retry</Button>
        </div>
      )}

      <div className="dash-grid dash-top">
        <section className="passbook" aria-label="Total balance">
          <div className="passbook-top">
            <span>Total balance</span>
            <Button variant="ghost" size="sm" icon={Plus} onClick={() => modal.open(<CreateAccountModal />)}>Add source</Button>
          </div>
          <div className={`passbook-amount ${d.totalBalance < 0 ? "is-negative" : ""}`}>{formatCurrency(d.totalBalance)}</div>
          <div className="passbook-sub">Across {d.accounts.length} {d.accounts.length === 1 ? "source" : "sources"}</div>
          <div className="passbook-actions">
            <button type="button" onClick={() => modal.open(<AddFundsModal />)}><HandCoins size={22} />Add money</button>
            <button type="button" onClick={() => modal.open(<TransactionModal />)}><Receipt size={22} />Spend</button>
            <button type="button" onClick={() => modal.open(<TransferModal />)}><ArrowLeftRight size={22} />Transfer</button>
          </div>
        </section>

        <section className="card" aria-label="Money pulse">
          <div className="pulse-head">
            <div className="card-head" style={{ margin: 0 }}><div><h2>Money pulse</h2></div></div>
            <select aria-label="Month" value={d.selectedMonth} onChange={(e) => d.selectMonth(e.target.value)}>
              {months.map((m) => <option key={m.month} value={m.month}>{m.label}</option>)}
              <option value="all">All time</option>
            </select>
          </div>
          <div className="pulse-figure">
            <small>Spent in {periodLabel}</small>
            <strong className="num">{formatCurrency(sum.totalSpendings)}</strong>
          </div>
          <div className="pulse-split">
            <div><small><PiggyBank size={14} />Saved</small><strong className={`num ${sum.totalSavings < 0 ? "money-debit" : "money-credit"}`}>{formatCurrency(sum.totalSavings)}</strong></div>
            <div><small><TrendingUp size={14} />Money in</small><strong className="num">{formatCurrency(sum.totalCredit)}</strong></div>
          </div>
          <div className="pulse-flow" aria-hidden="true">
            <div style={{ width: flowTotal ? `${(sum.totalCredit / flowTotal) * 100}%` : "50%", background: "var(--credit)" }} />
            <div style={{ flex: 1, background: "var(--debit)" }} />
          </div>
          <div className="pulse-legend"><span>In {formatCurrency(sum.totalCredit)}</span><span>Out {formatCurrency(sum.totalDebit)}</span></div>
        </section>
      </div>

      <div className="section-title">
        <div><h2>Sources</h2><p>Your cash and bank accounts</p></div>
        <Button variant="ghost" size="sm" onClick={() => modal.open(<ManageAccountsModal />)}>Manage</Button>
      </div>
      {d.accounts.length === 0 ? (
        <div className="card">
          <EmptyState icon={Landmark} title="No sources yet" action={<Button icon={Plus} onClick={() => modal.open(<CreateAccountModal />)}>Add a source</Button>}>
            Add a bank account or your cash to start tracking balances.
          </EmptyState>
        </div>
      ) : (
        <div className="accounts">
          {d.accounts.map((a) => {
            const cash = a.source === "CASH";
            return (
              <article key={a.id} className={`account ${cash ? "is-cash" : "is-bank"}`}>
                <div className="account-top">{cash ? <Wallet size={16} /> : <Landmark size={16} />}{cash ? "Cash" : "Bank account"}</div>
                <div className="account-name">{a.name}</div>
                <div className="account-balance num">{formatCurrency(a.balance)}</div>
                <div className="account-actions">
                  <Button variant="soft" size="sm" onClick={() => modal.open(<AddFundsModal accountId={a.id} />)}>Add money</Button>
                  <Button variant="secondary" size="sm" onClick={() => modal.open(<TransactionModal accountId={a.id} />)}>Spend</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="section-title"><div><h2>{periodLabel}</h2><p>Spending and limits</p></div></div>
      <div className="dash-grid dash-mid">
        <section className="card">
          <div className="card-head"><div><h3>Spending by category</h3><p>{sum.categoryWiseSpendings.length} {sum.categoryWiseSpendings.length === 1 ? "category" : "categories"}</p></div></div>
          {sum.categoryWiseSpendings.length ? (
            <CategoryBreakdown categories={sum.categoryWiseSpendings} total={sum.totalSpendings} />
          ) : (
            <EmptyState icon={TrendingDown} title="No spending yet">Record an expense and your category chart shows up here.</EmptyState>
          )}
        </section>
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <div><h3>Budgets</h3><p>{formatISTMonthLabel(d.budgetMonth)}</p></div>
              <Button variant="secondary" size="sm" onClick={() => modal.open(<BudgetsModal />)}>{d.budgets.length ? "Edit" : "Set a budget"}</Button>
            </div>
            {d.budgets.length ? d.budgets.map((b) => <BudgetRow key={b.id} budget={b} />) : <p className="muted">No budgets yet. Set a monthly limit to get warned before you overspend.</p>}
          </section>
          <section className="card">
            <div className="card-head"><div><h3>How you paid</h3></div></div>
            <MethodBars methods={sum.paymentMethodWiseSpendings} />
          </section>
        </div>
      </div>

      <div className="section-title">
        <div><h2>Recent activity</h2><p>Latest movements</p></div>
        <Link to="/transactions" className="btn btn-ghost btn-sm" style={{ textDecoration: "none" }}>View all</Link>
      </div>
      {d.recent.length ? (
        <div className="rows">{d.recent.map((t) => <TxnRow key={t.id} txn={t} />)}</div>
      ) : (
        <div className="card"><EmptyState icon={Receipt} title="Nothing recorded yet">Tap the + button to record an expense or add money.</EmptyState></div>
      )}
    </>
  );
}
