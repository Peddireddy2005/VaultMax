import { useState } from "react";
import { LogOut, Monitor, Moon, Smartphone, Sun } from "lucide-react";
import { api } from "../../lib/api.js";
import { Sheet, useModal } from "../../context/ModalContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useInstall } from "../../context/InstallContext.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { Button, Field, KV, PasswordInput, Segmented } from "../ui.jsx";
import InstallGuideModal from "./InstallGuideModal.jsx";

export default function SettingsModal() {
  const modal = useModal();
  const toast = useToast();
  const { user, updateUser, signOut } = useAuth();
  const { pref, setTheme } = useTheme();
  const install = useInstall();
  const [nameBusy, runName] = useSubmit();
  const [pwBusy, runPw] = useSubmit();
  const [name, setName] = useState(user?.name || "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  const saveName = async (e) => {
    e.preventDefault();
    const res = await runName(() => api.updateProfile(name));
    if (res) {
      updateUser(res.user);
      toast.success(res.message);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    const res = await runPw(() => api.changePassword({ currentPassword: current, newPassword: next }));
    if (res) {
      // The server revoked every older token and issued a fresh one for this device
      updateUser(res.user, res.token);
      toast.success(res.message);
      setCurrent("");
      setNext("");
    }
  };

  const logout = async () => {
    modal.close();
    await signOut();
    toast.info("You're signed out.");
  };

  const openInstall = async () => {
    const shown = await install.install();
    if (!shown) modal.open(<InstallGuideModal />);
  };

  return (
    <Sheet title="Settings" subtitle={user?.email}>
      <form onSubmit={saveName} style={{ marginBottom: 8 }}>
        <Field label="Display name" htmlFor="set-name">
          <input id="set-name" type="text" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Button type="submit" variant="secondary" size="sm" loading={nameBusy} disabled={!name.trim() || name.trim() === user?.name}>Save name</Button>
      </form>

      <div className="field" style={{ marginTop: 22 }}>
        <span className="field-label">Appearance</span>
        <Segmented
          label="Theme"
          value={pref}
          onChange={setTheme}
          options={[
            { value: "light", label: "Light", icon: <Sun size={16} /> },
            { value: "dark", label: "Dark", icon: <Moon size={16} /> },
            { value: "system", label: "Auto", icon: <Monitor size={16} /> }
          ]}
        />
      </div>

      <form onSubmit={changePassword} style={{ marginTop: 8, paddingTop: 20, borderTop: "1px solid var(--line)" }}>
        <Field label="Current password" htmlFor="set-cur">
          <PasswordInput id="set-cur" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </Field>
        <Field label="New password" htmlFor="set-new" hint="8 to 72 characters. Other devices will be signed out.">
          <PasswordInput id="set-new" autoComplete="new-password" minLength={8} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} required />
        </Field>
        <Button type="submit" variant="secondary" size="sm" loading={pwBusy}>Change password</Button>
      </form>

      <div className="btn-stack" style={{ marginTop: 26, paddingTop: 20, borderTop: "1px solid var(--line)" }}>
        {install.canInstall && <Button variant="soft" block icon={Smartphone} onClick={openInstall}>Add to home screen</Button>}
        <Button variant="danger-soft" block icon={LogOut} onClick={logout}>Sign out</Button>
      </div>
    </Sheet>
  );
}
