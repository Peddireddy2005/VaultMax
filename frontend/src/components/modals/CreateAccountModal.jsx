import { useState } from "react";
import { Landmark, Wallet } from "lucide-react";
import { api } from "../../lib/api.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { Button, Field, Segmented } from "../ui.jsx";

export default function CreateAccountModal() {
  const modal = useModal();
  const toast = useToast();
  const { refresh } = useData();
  const [busy, run] = useSubmit();
  const [source, setSource] = useState("BANK ACCOUNT");
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("0");

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => api.createAccount({ source, name: name.trim(), initialBalance: Number(balance || 0) }));
    if (res) {
      toast.success(res.message);
      modal.close();
      refresh();
    }
  };

  return (
    <Sheet title="Add a source" subtitle="A bank account or your cash in hand.">
      <form onSubmit={submit}>
        <Segmented
          label="Source type"
          value={source}
          onChange={setSource}
          options={[
            { value: "BANK ACCOUNT", label: "Bank account", icon: <Landmark size={16} /> },
            { value: "CASH", label: "Cash", icon: <Wallet size={16} /> }
          ]}
        />
        <Field label="Name" htmlFor="acc-name">
          <input id="acc-name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={source === "CASH" ? "e.g. Wallet cash" : "e.g. HDFC savings"} required autoFocus />
        </Field>
        <Field label="Opening balance" htmlFor="acc-bal">
          <div className="input-lead">
            <span>₹</span>
            <input id="acc-bal" type="number" inputMode="decimal" min="0" step="0.01" value={balance} onChange={(e) => setBalance(e.target.value)} />
          </div>
        </Field>
        <Button type="submit" block loading={busy}>Add source</Button>
      </form>
    </Sheet>
  );
}
