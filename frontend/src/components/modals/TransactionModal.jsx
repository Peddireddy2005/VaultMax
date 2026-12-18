import { useState } from "react";
import { api } from "../../lib/api.js";
import { INCOME_CATEGORIES, SELECTABLE_CATEGORIES, getCategoryMeta } from "../../lib/config.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { AccountSelect, allowedMethods } from "../shared.jsx";
import { Button, CategoryIcon, Field, MethodPills, Segmented } from "../ui.jsx";
import NoSourcePrompt from "./NoSourcePrompt.jsx";

export default function TransactionModal({ accountId = "" }) {
  const modal = useModal();
  const toast = useToast();
  const { accounts, refresh } = useData();
  const [busy, run] = useSubmit();
  const [type, setType] = useState("DEBIT");
  const [amount, setAmount] = useState("");
  const [acc, setAcc] = useState(accountId || accounts[0]?.id || "");
  const [method, setMethod] = useState("UPI");
  const [category, setCategory] = useState("FOOD");
  const [details, setDetails] = useState("");

  if (!accounts.length) {
    return <NoSourcePrompt title="Record a transaction" message="Add a bank account or cash source, then you can record spending and income against it." />;
  }

  const account = accounts.find((a) => a.id === acc) || accounts[0];
  const allowed = allowedMethods(account);
  const effectiveMethod = allowed.includes(method) ? method : allowed[0];

  const changeType = (next) => {
    setType(next);
    if (next === "CREDIT" && !INCOME_CATEGORIES.includes(category)) setCategory("MONEY RECEIVED");
    if (next === "DEBIT" && INCOME_CATEGORIES.includes(category)) setCategory("FOOD");
  };
  const pickCategory = (id) => {
    setCategory(id);
    if (INCOME_CATEGORIES.includes(id)) setType("CREDIT");
  };

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() =>
      api.createTransaction({ accountId: account.id, amount: Number(amount), category, paymentMethod: effectiveMethod, details: details.trim(), type })
    );
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title={type === "DEBIT" ? "Record spending" : "Record income"}>
      <form onSubmit={submit}>
        <Segmented
          label="Transaction type"
          value={type}
          onChange={changeType}
          options={[{ value: "DEBIT", label: "Expense" }, { value: "CREDIT", label: "Income" }]}
        />
        <Field label="Amount" htmlFor="txn-amount">
          <div className="input-lead input-amount">
            <span>₹</span>
            <input id="txn-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </div>
        </Field>
        <Field label="Paid from" htmlFor="txn-acc">
          <AccountSelect id="txn-acc" value={account.id} onChange={setAcc} accounts={accounts} />
        </Field>
        <Field label="Payment method">
          <MethodPills value={effectiveMethod} onChange={setMethod} allowed={allowed} />
        </Field>
        <div className="field">
          <span className="field-label">Category</span>
          <div className="cat-grid" role="radiogroup" aria-label="Category">
            {SELECTABLE_CATEGORIES.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={category === c.id} className={`cat-option ${category === c.id ? "is-active" : ""}`} style={{ "--cat": c.color }} onClick={() => pickCategory(c.id)}>
                <CategoryIcon category={c.id} size={34} />
                {getCategoryMeta(c.id).label}
              </button>
            ))}
          </div>
        </div>
        <Field label="Note (optional)" htmlFor="txn-note">
          <input id="txn-note" type="text" maxLength={500} placeholder="What was this for?" value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        <Button type="submit" block size="lg" loading={busy}>{type === "DEBIT" ? "Save expense" : "Save income"}</Button>
      </form>
    </Sheet>
  );
}
