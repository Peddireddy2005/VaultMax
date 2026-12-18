import { useState } from "react";
import { api } from "../../lib/api.js";
import { INCOME_CATEGORIES, SELECTABLE_CATEGORIES } from "../../lib/config.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { Button, Field } from "../ui.jsx";

export default function EditTransactionModal({ txn }) {
  const modal = useModal();
  const toast = useToast();
  const { refresh } = useData();
  const [busy, run] = useSubmit();
  const [category, setCategory] = useState(txn.category);
  const [details, setDetails] = useState(txn.details || "");

  // An expense can't turn into income
  const options = SELECTABLE_CATEGORIES.filter((c) => txn.ledgerType === "CREDIT" || !INCOME_CATEGORIES.includes(c.id));

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => api.updateTransaction(txn.id, { category, details }));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title="Edit note and category" subtitle="Amount, source and payment method are part of the ledger and can't change. To fix them, delete this entry and record it again.">
      <form onSubmit={submit}>
        <Field label="Category" htmlFor="edit-cat">
          <select id="edit-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
            {options.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Note" htmlFor="edit-note">
          <input id="edit-note" type="text" maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        <Button type="submit" block loading={busy}>Save changes</Button>
      </form>
    </Sheet>
  );
}
