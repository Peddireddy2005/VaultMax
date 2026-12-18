import { useState } from "react";
import { Pencil, Plus, Trash2, Landmark } from "lucide-react";
import { api } from "../../lib/api.js";
import { formatCurrency } from "../../lib/config.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useData } from "../../context/DataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { Button, EmptyState, IconButton } from "../ui.jsx";
import CreateAccountModal from "./CreateAccountModal.jsx";

export default function ManageAccountsModal() {
  const modal = useModal();
  const toast = useToast();
  const { accounts, refresh } = useData();
  const [busy, run] = useSubmit();
  const [renaming, setRenaming] = useState(null); // { id, name }
  const [deleting, setDeleting] = useState(null); // account id

  const saveName = async (e) => {
    e.preventDefault();
    const res = await run(() => api.renameAccount(renaming.id, renaming.name.trim()));
    if (res) {
      toast.success(res.message);
      setRenaming(null);
      refresh();
    }
  };

  const remove = async (acc) => {
    const res = await run(() => api.deleteAccount(acc.id));
    if (res) {
      toast.success(res.message);
      setDeleting(null);
      refresh();
    }
  };

  return (
    <Sheet title="Your sources" subtitle="Rename a source, or delete one you created by mistake.">
      {accounts.length === 0 ? (
        <EmptyState icon={Landmark} title="No sources yet">Add a bank account or cash to start tracking.</EmptyState>
      ) : (
        <div className="kv-list" style={{ background: "var(--surface)" }}>
          {accounts.map((a) => (
            <div key={a.id}>
              <div className="manage-row">
                {renaming?.id === a.id ? (
                  <form onSubmit={saveName} style={{ display: "flex", gap: 8, flex: 1 }}>
                    <input type="text" aria-label="New name" value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} autoFocus required />
                    <Button type="submit" size="sm" loading={busy}>Save</Button>
                    <Button variant="ghost" size="sm" onClick={() => setRenaming(null)}>Cancel</Button>
                  </form>
                ) : (
                  <>
                    <div>
                      <strong>{a.name}</strong>
                      <small>{a.source === "CASH" ? "Cash" : "Bank account"} · <span className="num">{formatCurrency(a.balance)}</span></small>
                    </div>
                    <IconButton label={`Rename ${a.name}`} size="sm" onClick={() => setRenaming({ id: a.id, name: a.name })}><Pencil size={16} /></IconButton>
                    <IconButton label={`Delete ${a.name}`} size="sm" onClick={() => setDeleting(a.id)}><Trash2 size={16} /></IconButton>
                  </>
                )}
              </div>
              {deleting === a.id && (
                <div className="confirm-box" style={{ margin: "0 12px 12px" }}>
                  <p>Delete “{a.name}”? Only sources with no history can be removed.</p>
                  <div>
                    <Button variant="danger" size="sm" loading={busy} onClick={() => remove(a)}>Delete source</Button>
                    <Button variant="secondary" size="sm" onClick={() => setDeleting(null)}>Keep it</Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <Button variant="soft" block icon={Plus} onClick={() => modal.open(<CreateAccountModal />)}>Add a source</Button>
    </Sheet>
  );
}
