import { useState } from "react";
import { Gift } from "lucide-react";
import { api } from "../../lib/api.js";
import { formatCurrency, titleCase } from "../../lib/config.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { Button, Field, KV, Money } from "../ui.jsx";

export const FREE_LIMIT = 40;

export default function FreeModal({ personName }) {
  const modal = useModal();
  const toast = useToast();
  const { personBalances, refresh } = useData();
  const [busy, run] = useSubmit();
  const person = personBalances.find((p) => p.name === personName);
  const [details, setDetails] = useState(`Waived with ${titleCase(personName)}`);

  if (!person || !(person.balance > 0 && person.balance < FREE_LIMIT)) {
    return (
      <Sheet title="Waive a small balance">
        <p className="muted">Waiving is only available when someone owes you less than ₹{FREE_LIMIT}.</p>
      </Sheet>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => api.freeBorrowLend({ name: personName, details: details.trim() }));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title={`Waive ${formatCurrency(person.balance)}`} subtitle={`${titleCase(personName)} owes you less than ₹${FREE_LIMIT}.`}>
      <div className="kv-list">
        <KV label="Total lent"><Money value={person.totalLend} kind="credit" /></KV>
        <KV label="Total borrowed"><Money value={person.totalBorrow} kind="debit" /></KV>
        <KV label="Amount waived"><Money value={person.balance} /></KV>
      </div>
      <p className="muted" style={{ marginBottom: 16 }}>This closes the balance without crediting any of your bank or cash sources.</p>
      <form onSubmit={submit}>
        <Field label="Note (optional)" htmlFor="free-note">
          <input id="free-note" type="text" value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        <Button type="submit" variant="credit" block size="lg" icon={Gift} loading={busy}>Waive balance</Button>
      </form>
    </Sheet>
  );
}
