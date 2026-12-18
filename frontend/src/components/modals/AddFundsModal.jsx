import { useState } from "react";
import { api } from "../../lib/api.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { AccountSelect, allowedMethods } from "../shared.jsx";
import { Button, Field, MethodPills } from "../ui.jsx";
import NoSourcePrompt from "./NoSourcePrompt.jsx";

const QUICK = [500, 1000, 5000, 10000];

export default function AddFundsModal({ accountId = "" }) {
  const modal = useModal();
  const toast = useToast();
  const { accounts, refresh } = useData();
  const [busy, run] = useSubmit();
  const [acc, setAcc] = useState(accountId || accounts[0]?.id || "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("UPI");
  const [category, setCategory] = useState("MONEY RECEIVED");
  const [details, setDetails] = useState("");

  if (!accounts.length) return <NoSourcePrompt title="Add money" message="Add a bank account or cash source to put money into." />;

  const account = accounts.find((a) => a.id === acc) || accounts[0];
  const allowed = allowedMethods(account);
  const effectiveMethod = allowed.includes(method) ? method : allowed[0];

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => api.addFunds(account.id, { amount: Number(amount), paymentMethod: effectiveMethod, category, details: details.trim() }));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title="Add money" subtitle="Top up a bank account or your cash.">
      <form onSubmit={submit}>
        <Field label="Add to" htmlFor="fund-acc">
          <AccountSelect id="fund-acc" value={account.id} onChange={setAcc} accounts={accounts} />
        </Field>
        <Field label="Amount" htmlFor="fund-amount">
          <div className="input-lead input-amount">
            <span>₹</span>
            <input id="fund-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </div>
        </Field>
        <div className="quick-amounts">
          {QUICK.map((q) => (
            <button key={q} type="button" className="pill" onClick={() => setAmount(String((Number(amount) || 0) + q))}>+₹{q.toLocaleString("en-IN")}</button>
          ))}
        </div>
        <Field label="Payment method">
          <MethodPills value={effectiveMethod} onChange={setMethod} allowed={allowed} />
        </Field>
        <Field label="Category" htmlFor="fund-cat">
          <select id="fund-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="MONEY RECEIVED">Money received</option>
            <option value="SALARY">Salary</option>
            <option value="OTHERS">Others</option>
          </select>
        </Field>
        <Field label="Note (optional)" htmlFor="fund-note">
          <input id="fund-note" type="text" placeholder="e.g. Monthly top-up" value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        <Button type="submit" variant="credit" block size="lg" loading={busy}>Add money</Button>
      </form>
    </Sheet>
  );
}
