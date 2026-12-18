import { useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { api } from "../../lib/api.js";
import { getCategoryMeta } from "../../lib/config.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { Button, KV, Money, Skeleton } from "../ui.jsx";
import EditTransactionModal from "./EditTransactionModal.jsx";

export default function TransactionDetailModal({ transactionId }) {
  const modal = useModal();
  const toast = useToast();
  const { accountName, refresh } = useData();
  const [busy, run] = useSubmit();
  const [txn, setTxn] = useState(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.getTransactionById(transactionId)
      .then((res) => !cancelled && setTxn(res.transaction))
      .catch((err) => !cancelled && setError(err.message));
    return () => { cancelled = true; };
  }, [transactionId]);

  if (error) return <Sheet title="Transaction"><div className="error-banner">{error}</div></Sheet>;
  if (!txn) return <Sheet title="Transaction"><Skeleton height={180} radius={14} /></Sheet>;

  const meta = getCategoryMeta(txn.category);
  const isSelf = txn.ledgerType === "SELF";
  const isCredit = txn.ledgerType === "CREDIT";
  const kind = isSelf ? "neutral" : isCredit ? "credit" : "debit";
  const isSettlement = txn.category === "SETTLEMENT";
  const canEdit = !isSelf && !["SETTLEMENT", "LEND"].includes(txn.category);

  const remove = async () => {
    const res = await run(() => api.deleteTransaction(txn.id));
    if (res) {
      toast.success(res.message, "Deleted");
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title={meta.label} subtitle={txn.details || undefined}>
      <div className="kv-list">
        <KV label="Amount"><Money value={txn.amount} kind={kind} sign className="row-amount" /></KV>
        <KV label="Source">{accountName(txn.accountId)}</KV>
        <KV label="Payment method">{txn.paymentMethod === "UPI" ? "UPI" : txn.paymentMethod === "CARD" ? "Card" : "Cash"}</KV>
        <KV label="Type">{isSelf ? "Self transfer" : isCredit ? "Money in" : "Money out"}</KV>
        <KV label="When (IST)"><span className="num">{txn.timeline}</span></KV>
        <KV label="Note">{txn.details || "—"}</KV>
      </div>
      {isSettlement ? (
        <p className="muted">Settlements are managed from the Loans page.</p>
      ) : confirming ? (
        <div className="confirm-box" style={{ marginTop: 0 }}>
          <p>Delete this entry? It's removed from transactions and the ledger, and the source balance is restored.</p>
          <div>
            <Button variant="danger" loading={busy} onClick={remove}>Delete entry</Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Keep it</Button>
          </div>
        </div>
      ) : (
        <div className="btn-stack">
          {canEdit && <Button variant="secondary" block icon={Pencil} onClick={() => modal.open(<EditTransactionModal txn={txn} />)}>Edit note or category</Button>}
          <Button variant="danger-soft" block icon={Trash2} onClick={() => setConfirming(true)}>Delete entry</Button>
        </div>
      )}
    </Sheet>
  );
}
