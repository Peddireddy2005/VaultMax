import { useState } from "react";
import { api } from "../../lib/api.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { AccountSelect, allowedMethods } from "../shared.jsx";
import { Button, Field, MethodPills } from "../ui.jsx";
import NoSourcePrompt from "./NoSourcePrompt.jsx";

export default function TransferModal() {
  const modal = useModal();
  const toast = useToast();
  const { accounts, refresh } = useData();
  const [busy, run] = useSubmit();
  const [from, setFrom] = useState(accounts[0]?.id || "");
  const [to, setTo] = useState(accounts[1]?.id || "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("UPI");
  const [details, setDetails] = useState("");

  if (accounts.length < 2) {
    return <NoSourcePrompt title="Transfer between sources" message="You need at least two sources, such as a bank account and cash, to move money between them." />;
  }

  const fromAcc = accounts.find((a) => a.id === from) || accounts[0];
  // "To" can never equal "From"
  const toId = to === fromAcc.id ? accounts.find((a) => a.id !== fromAcc.id)?.id : to;
  const allowed = allowedMethods(fromAcc);
  const effectiveMethod = allowed.includes(method) ? method : allowed[0];

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => api.transfer({ fromAccountId: fromAcc.id, toAccountId: toId, amount: Number(amount), paymentMethod: effectiveMethod, details: details.trim() }));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title="Transfer money" subtitle="Move money between your own sources, or withdraw cash from the ATM.">
      <form onSubmit={submit}>
        <Field label="From" htmlFor="xfer-from">
          <AccountSelect id="xfer-from" value={fromAcc.id} onChange={setFrom} accounts={accounts} exclude={toId} />
        </Field>
        <Field label="To" htmlFor="xfer-to">
          <AccountSelect id="xfer-to" value={toId} onChange={setTo} accounts={accounts} exclude={fromAcc.id} />
        </Field>
        <Field label="Amount" htmlFor="xfer-amount">
          <div className="input-lead input-amount">
            <span>₹</span>
            <input id="xfer-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </div>
        </Field>
        <Field label="Payment method">
          <MethodPills value={effectiveMethod} onChange={setMethod} allowed={allowed} />
        </Field>
        <Field label="Note (optional)" htmlFor="xfer-note">
          <input id="xfer-note" type="text" placeholder="e.g. ATM withdrawal" value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        <Button type="submit" block size="lg" loading={busy}>Transfer</Button>
      </form>
    </Sheet>
  );
}
