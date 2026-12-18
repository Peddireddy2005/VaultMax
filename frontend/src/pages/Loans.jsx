import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Gift, Handshake, HeartHandshake, History, Plus, ScrollText } from "lucide-react";
import { useData } from "../context/DataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { formatCurrency, formatISTDateTime } from "../lib/config.js";
import { Avatar, Button, EmptyState, Money, Segmented } from "../components/ui.jsx";
import BorrowLendModal from "../components/modals/BorrowLendModal.jsx";
import FreeModal, { FREE_LIMIT } from "../components/modals/FreeModal.jsx";
import PersonHistoryModal from "../components/modals/PersonHistoryModal.jsx";
import SettleModal from "../components/modals/SettleModal.jsx";

const RECORD_META = {
  LEND: { label: "Lent", icon: ArrowUpRight, color: "#0a8a5e", kind: "credit" },
  BORROW: { label: "Borrowed", icon: ArrowDownLeft, color: "#d63a41", kind: "debit" },
  PARTIAL_SETTLED: { label: "Partly settled", icon: Handshake, color: "#2b4bff", kind: "neutral" },
  SETTLED: { label: "Settled", icon: Handshake, color: "#b98a0a", kind: "neutral" }
};

export default function Loans() {
  const d = useData();
  const modal = useModal();
  const [view, setView] = useState("people");
  const { loanOverall: o } = d;

  return (
    <>
      <div className="page-head">
        <div><h1>Loans</h1><p>Who owes whom, after every settlement.</p></div>
        <div className="page-head-actions">
          <Button size="sm" icon={Plus} onClick={() => modal.open(<BorrowLendModal />)}>Lend or borrow</Button>
        </div>
      </div>

      <div className="loan-strip">
        <div className="loan-stat"><small>You'll receive</small><strong className="num money-credit">{formatCurrency(o.totalLend)}</strong></div>
        <div className="loan-stat"><small>You'll pay</small><strong className="num money-debit">{formatCurrency(o.totalBorrow)}</strong></div>
        <div className="loan-stat"><small>Net</small><strong className="num">{formatCurrency(o.balance)}</strong></div>
      </div>

      <Segmented
        label="Loans view"
        value={view}
        onChange={setView}
        className="segmented-inline"
        options={[{ value: "people", label: "By person", icon: <HeartHandshake size={16} /> }, { value: "history", label: "All records", icon: <History size={16} /> }]}
      />
      <div style={{ height: 16 }} />

      {view === "people" ? (
        d.personBalances.length === 0 ? (
          <div className="card"><EmptyState icon={Handshake} title="No loans yet" action={<Button icon={Plus} onClick={() => modal.open(<BorrowLendModal />)}>Lend or borrow</Button>}>Record money you lent or borrowed. VaultMax keeps every entry and each person's running balance.</EmptyState></div>
        ) : (
          <div className="people">
            {d.personBalances.map((p) => {
              const pos = p.balance > 0;
              const neg = p.balance < 0;
              const unsettled = p.totalLend > 0 || p.totalBorrow > 0 || p.balance !== 0;
              const canFree = pos && p.balance < FREE_LIMIT;
              const partial = Math.abs(p.partialSettled || 0);
              return (
                <article key={p.name} className="person">
                  <div className="person-head">
                    <Avatar name={p.name} size={44} />
                    <div>
                      <h3>{p.name}</h3>
                      <span className={`tag ${pos ? "tag-credit" : neg ? "tag-debit" : "tag-amber"}`}>{pos ? "Owes you" : neg ? "You owe" : "Settled"}</span>
                    </div>
                    <Money value={p.balance} kind={pos ? "credit" : neg ? "debit" : "neutral"} />
                  </div>
                  <div className="person-split">
                    <div>Lent<strong className="num">{formatCurrency(p.totalLend)}</strong></div>
                    <div>Borrowed<strong className="num">{formatCurrency(p.totalBorrow)}</strong></div>
                  </div>
                  {partial > 0 && <div className="person-note">Partly settled: {formatCurrency(partial)}</div>}
                  <div className="person-foot">
                    <Button variant="secondary" size="sm" onClick={() => modal.open(<PersonHistoryModal personName={p.name} />)}>History</Button>
                    {canFree && <Button variant="soft" size="sm" icon={Gift} onClick={() => modal.open(<FreeModal personName={p.name} />)}>Waive</Button>}
                    {unsettled && <Button size="sm" onClick={() => modal.open(<SettleModal personName={p.name} />)}>Settle up</Button>}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : d.loanRecords.length === 0 ? (
        <div className="card"><EmptyState icon={ScrollText} title="No loan history">Every loan, borrowing and settlement is logged here.</EmptyState></div>
      ) : (
        <div className="rows">
          {d.loanRecords.map((r) => {
            const m = RECORD_META[r.type] || RECORD_META.SETTLED;
            return (
              <button key={r.id} type="button" className="row" onClick={() => modal.open(<PersonHistoryModal personName={r.name} />)}>
                <span className="cat-icon" style={{ "--cat": m.color, width: 40, height: 40, borderRadius: 12 }}><m.icon size={20} /></span>
                <div className="row-main">
                  <div className="row-title" style={{ textTransform: "capitalize" }}>{r.name}</div>
                  <div className="row-sub">
                    <span className="tag">{m.label}</span>
                    {r.paymentMethod && <span className="tag">{r.paymentMethod === "UPI" ? "UPI" : r.paymentMethod === "CARD" ? "Card" : "Cash"}</span>}
                    {r.accountId && <span>{d.accountName(r.accountId)}</span>}
                    <span className="dot" />
                    <span>{formatISTDateTime(r.createdAt)}</span>
                  </div>
                  {r.details && <div className="row-sub" style={{ marginTop: 4 }}>{r.details}</div>}
                </div>
                <div className={`row-amount money money-${m.kind}`}>{formatCurrency(r.amount)}</div>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
