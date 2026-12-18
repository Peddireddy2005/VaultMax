import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { api } from "../../lib/api.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { AccountSelect, allowedMethods } from "../shared.jsx";
import { Button, Field, MethodPills, Segmented } from "../ui.jsx";
import CreateAccountModal from "./CreateAccountModal.jsx";

export default function BorrowLendModal() {
  const modal = useModal();
  const toast = useToast();
  const { accounts, refresh } = useData();
  const [busy, run] = useSubmit();
  const [type, setType] = useState("LEND");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [acc, setAcc] = useState(accounts[0]?.id || "");
  const [method, setMethod] = useState("UPI");
  const [details, setDetails] = useState("");

  const account = accounts.find((a) => a.id === acc) || accounts[0];
  const allowed = allowedMethods(account);
  const effectiveMethod = allowed.includes(method) ? method : allowed[0];
  const lendNeedsSource = type === "LEND" && !accounts.length;

  const submit = async (e) => {
    e.preventDefault();
    if (lendNeedsSource) {
      toast.warning("Add a bank or cash source first — lending takes money out of one.");
      modal.open(<CreateAccountModal />);
      return;
    }
    const payload = { name: name.trim(), type, amount: Number(amount), details: details.trim() };
    if (type === "LEND") {
      payload.accountId = account.id;
      payload.paymentMethod = effectiveMethod;
    }
    const res = await run(() => api.createBorrowLend(payload));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title="Lend or borrow" subtitle="Keep track of money between you and a friend.">
      <form onSubmit={submit}>
        <Segmented
          label="Lend or borrow"
          value={type}
          onChange={setType}
          options={[
            { value: "LEND", label: "I lent", icon: <ArrowUpRight size={16} /> },
            { value: "BORROW", label: "I borrowed", icon: <ArrowDownLeft size={16} /> }
          ]}
        />
        <Field label="Person" htmlFor="bl-name">
          <input id="bl-name" type="text" placeholder="e.g. Rahul" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </Field>
        <Field label="Amount" htmlFor="bl-amount">
          <div className="input-lead input-amount">
            <span>₹</span>
            <input id="bl-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
        </Field>
        {type === "LEND" && accounts.length > 0 && (
          <>
            <Field label="Lend from" htmlFor="bl-acc">
              <AccountSelect id="bl-acc" value={account.id} onChange={setAcc} accounts={accounts} />
            </Field>
            <Field label="Payment method">
              <MethodPills value={effectiveMethod} onChange={setMethod} allowed={allowed} />
            </Field>
          </>
        )}
        {lendNeedsSource && <div className="callout callout-danger">Lending takes money out of a source. Add a bank or cash source to continue.</div>}
        <Field label="Reason (optional)" htmlFor="bl-note">
          <input id="bl-note" type="text" placeholder="e.g. Dinner split, cab fare" value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        <Button type="submit" block size="lg" loading={busy}>{lendNeedsSource ? "Add a source" : type === "LEND" ? "Save loan" : "Save borrowing"}</Button>
      </form>
    </Sheet>
  );
}
