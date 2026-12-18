import { useState } from "react";
import { api } from "../../lib/api.js";
import { BUDGETABLE_CATEGORIES, formatISTMonthLabel } from "../../lib/config.js";
import { Sheet } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { BudgetRow } from "../shared.jsx";
import { Button, Field } from "../ui.jsx";

export default function BudgetsModal() {
  const toast = useToast();
  const { budgets, budgetMonth, reloadBudgets } = useData();
  const [busy, run] = useSubmit();
  const [category, setCategory] = useState("ALL");
  const [amount, setAmount] = useState("");

  const pick = (cat) => {
    setCategory(cat);
    const existing = budgets.find((b) => b.category === cat);
    setAmount(existing ? String(existing.amount) : "");
  };

  const save = async (e) => {
    e.preventDefault();
    const res = await run(async () => {
      const r = await api.setBudget({ category, amount: Number(amount) });
      await reloadBudgets();
      return r;
    });
    if (res) {
      toast.success(res.message);
      setAmount("");
    }
  };

  const remove = async (id) => {
    const res = await run(async () => {
      const r = await api.deleteBudget(id);
      await reloadBudgets();
      return r;
    });
    if (res) toast.success(res.message);
  };

  return (
    <Sheet title="Monthly budgets" subtitle={`Limits repeat every month. Progress shown for ${formatISTMonthLabel(budgetMonth)}.`}>
      {budgets.length === 0 ? (
        <p className="muted" style={{ marginBottom: 18 }}>No budgets yet. Set one below to get a warning before you overspend.</p>
      ) : (
        <div style={{ marginBottom: 22 }}>
          {budgets.map((b) => (
            <BudgetRow key={b.id} budget={b}>
              <div className="budget-actions">
                <Button variant="secondary" size="sm" onClick={() => pick(b.category)}>Edit</Button>
                <Button variant="danger-soft" size="sm" disabled={busy} onClick={() => remove(b.id)}>Remove</Button>
              </div>
            </BudgetRow>
          ))}
        </div>
      )}
      <form onSubmit={save}>
        <Field label="Applies to" htmlFor="bud-cat">
          <select id="bud-cat" value={category} onChange={(e) => pick(e.target.value)}>
            <option value="ALL">Overall spending</option>
            {BUDGETABLE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Monthly limit" htmlFor="bud-amount">
          <div className="input-lead">
            <span>₹</span>
            <input id="bud-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="e.g. 5000" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
        </Field>
        <Button type="submit" block loading={busy}>Save budget</Button>
      </form>
    </Sheet>
  );
}
