import { useEffect, useState } from "react";
import { Gift, Handshake } from "lucide-react";
import { api } from "../../lib/api.js";
import { formatCurrency, formatISTDate, titleCase } from "../../lib/config.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { Button, Money, Segmented, Skeleton } from "../ui.jsx";
import FreeModal, { FREE_LIMIT } from "./FreeModal.jsx";
import SettleModal from "./SettleModal.jsx";

const typeLabel = (t) => (t === "PARTIAL_SETTLED" ? "Partly settled" : t === "LEND" ? "Lent" : t === "BORROW" ? "Borrowed" : "Settled");

export default function PersonHistoryModal({ personName }) {
  const modal = useModal();
  const toast = useToast();
  const { refresh } = useData();
  const [busy, run] = useSubmit();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState("active");
  const [confirmId, setConfirmId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.getPersonBalance(personName)
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && setError(err.message));
    return () => { cancelled = true; };
  }, [personName]);

  const remove = async (id) => {
    const res = await run(() => api.deleteBorrowLendRecord(id));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  if (error) return <Sheet title={titleCase(personName)}><div className="error-banner">{error}</div></Sheet>;
  if (!data) {
    return (
      <Sheet title={titleCase(personName)}>
        <Skeleton height={64} radius={14} />
        <div style={{ height: 12 }} />
        <Skeleton height={140} radius={14} />
      </Sheet>
    );
  }

  const bal = data.balance || { totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 };
  const all = data.records || [];
  const active = Array.isArray(data.activeRecords) ? data.activeRecords : [];
  const list = view === "all" ? all : active;
  const unsettled = bal.totalLend > 0 || bal.totalBorrow > 0 || bal.balance !== 0;
  const partialAbs = Math.abs(bal.partialSettled || 0);

  return (
    <Sheet title={titleCase(personName)} subtitle="Everything lent, borrowed and settled with this person.">
      <div className="loan-strip" style={{ marginBottom: 14 }}>
        <div className="loan-stat"><small>Lent</small><strong className="money-credit">{formatCurrency(bal.totalLend)}</strong></div>
        <div className="loan-stat"><small>Borrowed</small><strong className="money-debit">{formatCurrency(bal.totalBorrow)}</strong></div>
        <div className="loan-stat"><small>Net</small><strong>{formatCurrency(bal.balance)}</strong></div>
      </div>
      {partialAbs > 0 && <div className="callout">Partly settled so far: <strong>{formatCurrency(partialAbs)}</strong>. Remaining: <strong>{formatCurrency(bal.balance)}</strong>.</div>}
      <Segmented
        label="Records"
        value={view}
        onChange={setView}
        options={[{ value: "active", label: `Open (${active.length})` }, { value: "all", label: `All (${all.length})` }]}
      />
      <div className="record-list">
        {list.length === 0 ? (
          <p className="muted" style={{ padding: 16, textAlign: "center" }}>{view === "all" ? "No records yet." : "Nothing open since the last full settlement."}</p>
        ) : (
          list.map((r) => (
            <div key={r.id}>
              <div className="kv">
                <div>
                  <small>{typeLabel(r.type)} · {r.createdAt ? formatISTDate(r.createdAt) : ""}</small>
                  {r.details && <p>{r.details}</p>}
                </div>
                <div style={{ textAlign: "right" }}>
                  <Money value={r.amount} kind={r.type === "LEND" ? "credit" : r.type === "BORROW" ? "debit" : "neutral"} className="row-amount" />
                  {r.type === "BORROW" && confirmId !== r.id && (
                    <div><Button variant="ghost" size="sm" onClick={() => setConfirmId(r.id)}>Delete</Button></div>
                  )}
                </div>
              </div>
              {confirmId === r.id && (
                <div className="confirm-box" style={{ margin: "0 12px 12px" }}>
                  <p>Delete this borrowing? Do this only if you recorded it by mistake.</p>
                  <div>
                    <Button variant="danger" size="sm" loading={busy} onClick={() => remove(r.id)}>Delete entry</Button>
                    <Button variant="secondary" size="sm" onClick={() => setConfirmId(null)}>Keep it</Button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
      <div className="btn-stack">
        {bal.balance > 0 && bal.balance < FREE_LIMIT && (
          <Button variant="soft" block icon={Gift} onClick={() => modal.open(<FreeModal personName={personName} />)}>Waive {formatCurrency(bal.balance)}</Button>
        )}
        {unsettled && <Button block icon={Handshake} onClick={() => modal.open(<SettleModal personName={personName} />)}>Settle up</Button>}
      </div>
    </Sheet>
  );
}
