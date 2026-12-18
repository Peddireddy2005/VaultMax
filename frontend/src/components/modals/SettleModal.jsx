import { useState } from "react";
import { Gift } from "lucide-react";
import { api } from "../../lib/api.js";
import { formatCurrency, round2, titleCase } from "../../lib/config.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { AccountSelect, allowedMethods } from "../shared.jsx";
import { Button, Field, KV, MethodPills, Money } from "../ui.jsx";
import FreeModal, { FREE_LIMIT } from "./FreeModal.jsx";
import NoSourcePrompt from "./NoSourcePrompt.jsx";

export default function SettleModal({ personName }) {
  const modal = useModal();
  const toast = useToast();
  const { accounts, personBalances, refresh } = useData();
  const [busy, run] = useSubmit();

  const person = personBalances.find((p) => p.name === personName) || { name: personName, totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 };
  const shown = titleCase(personName);
  const absBalance = round2(Math.abs(person.balance));
  const partialAbs = Math.abs(person.partialSettled || 0);
  const canFree = person.balance > 0 && person.balance < FREE_LIMIT;

  const fullMsg = `Settled balance with ${shown}`;
  const partialMsg = `Partial settlement with ${shown}`;
  const [amount, setAmount] = useState(String(absBalance));
  const [acc, setAcc] = useState(accounts[0]?.id || "");
  const [method, setMethod] = useState("UPI");
  const [details, setDetails] = useState(fullMsg);

  if (!accounts.length) return <NoSourcePrompt title={`Settle with ${shown}`} message="Settling moves money in or out of a source. Add a bank account or cash first." />;

  const account = accounts.find((a) => a.id === acc) || accounts[0];
  const allowed = allowedMethods(account);
  const effectiveMethod = allowed.includes(method) ? method : allowed[0];

  const val = round2(Number(amount));
  const remaining = round2(absBalance - val);
  const invalid = !val || val <= 0;
  const tooMuch = val > absBalance + 0.0001;

  let hint = "Full settlement — this closes the balance at ₹0.";
  let hintTone = "credit";
  if (invalid) { hint = "Enter an amount greater than ₹0."; hintTone = "danger"; }
  else if (tooMuch) { hint = `You can settle at most ${formatCurrency(absBalance)}.`; hintTone = "danger"; }
  else if (remaining > 0) { hint = `Partial settlement — ${formatCurrency(remaining)} stays open.`; hintTone = ""; }

  const onAmount = (v) => {
    setAmount(v);
    const n = round2(Number(v));
    const rem = round2(absBalance - n);
    if (n > 0 && n <= absBalance + 0.0001) {
      if (rem > 0 && details === fullMsg) setDetails(partialMsg);
      if (rem <= 0 && details === partialMsg) setDetails(fullMsg);
    }
  };

  const direction =
    person.balance > 0 ? `${shown} owes you ${formatCurrency(person.balance)}. The settled amount is credited to the source you pick.`
    : person.balance < 0 ? `You owe ${shown} ${formatCurrency(absBalance)}. The settled amount is debited from the source you pick.`
    : "Lent and borrowed amounts cancel out. Settling closes the records without moving any money.";

  const submit = async (e) => {
    e.preventDefault();
    const payload = { name: personName, accountId: account.id, paymentMethod: effectiveMethod, details: details.trim() };
    if (absBalance > 0) {
      if (invalid || tooMuch) { toast.warning(hint); return; }
      payload.amount = val;
    }
    const res = await run(() => api.settleBorrowLend(payload));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title={`Settle with ${shown}`}>
      <div className="kv-list">
        <KV label="Total lent"><Money value={person.totalLend} kind="credit" /></KV>
        <KV label="Total borrowed"><Money value={person.totalBorrow} kind="debit" /></KV>
        {partialAbs > 0 && <KV label="Already settled in part"><Money value={partialAbs} /></KV>}
        <KV label="Net balance"><Money value={person.balance} kind={person.balance > 0 ? "credit" : person.balance < 0 ? "debit" : "neutral"} /></KV>
      </div>
      {canFree && (
        <Button variant="soft" block icon={Gift} onClick={() => modal.open(<FreeModal personName={personName} />)} style={{ marginBottom: 16 }}>
          Waive {formatCurrency(person.balance)} instead
        </Button>
      )}
      <p className="muted" style={{ marginBottom: 16 }}>{direction}</p>
      <form onSubmit={submit}>
        {absBalance > 0 && (
          <Field label="Amount to settle" htmlFor="settle-amount">
            <div className="input-lead input-amount">
              <span>₹</span>
              <input id="settle-amount" type="number" inputMode="decimal" min="0.01" max={absBalance} step="0.01" value={amount} onChange={(e) => onAmount(e.target.value)} required />
            </div>
            <p className={`field-hint ${hintTone === "danger" ? "money-debit" : hintTone === "credit" ? "money-credit" : ""}`} style={{ fontWeight: 700 }}>{hint}</p>
          </Field>
        )}
        <Field label="Settle through" htmlFor="settle-acc">
          <AccountSelect id="settle-acc" value={account.id} onChange={setAcc} accounts={accounts} />
        </Field>
        <Field label="Payment method">
          <MethodPills value={effectiveMethod} onChange={setMethod} allowed={allowed} />
        </Field>
        <Field label="Note (optional)" htmlFor="settle-note">
          <input id="settle-note" type="text" value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        <Button type="submit" block size="lg" loading={busy}>Confirm settlement</Button>
      </form>
    </Sheet>
  );
}
