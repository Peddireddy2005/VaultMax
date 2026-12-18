import { useState } from "react";
import { ArrowRight, Download } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useInstall } from "../context/InstallContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useSubmit } from "../hooks/useSubmit.js";
import { Button, Field, PasswordInput } from "../components/ui.jsx";
import InstallGuideModal from "../components/modals/InstallGuideModal.jsx";

export default function Auth() {
  const { signIn, signUp } = useAuth();
  const toast = useToast();
  const install = useInstall();
  const modal = useModal();
  const [mode, setMode] = useState("login");
  const [busy, run] = useSubmit();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const isLogin = mode === "login";

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => (isLogin ? signIn({ email: email.trim(), password }) : signUp({ name: name.trim(), email: email.trim(), password })));
    if (res) toast.success(res.message, isLogin ? "Welcome back" : "Account created");
  };

  const doInstall = async () => {
    const shown = await install.install();
    if (!shown) modal.open(<InstallGuideModal />);
  };

  return (
    <div className="auth">
      <aside className="auth-aside" aria-hidden="true">
        <div className="auth-logo"><img src="./assets/logo.svg" alt="" />VaultMax</div>
        <div>
          <h2>Every rupee, accounted for.</h2>
          <p>Cash and bank balances, spending by category, budgets, and the money you've lent to friends, all in one place.</p>
        </div>
        <div className="auth-entries">
          <div><span>Salary</span><strong className="in">+₹48,000</strong></div>
          <div><span>Groceries</span><strong className="out">−₹2,340</strong></div>
          <div><span>Lent to Rahul</span><strong className="out">−₹500</strong></div>
          <div><span>Rahul settled up</span><strong className="in">+₹500</strong></div>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-logo"><img src="./assets/logo.svg" alt="" />VaultMax</div>
        <h1>{isLogin ? "Sign in" : "Create your account"}</h1>
        <p className="lede">{isLogin ? "Welcome back. Pick up where you left off." : "It takes a minute. You can add your first source right after."}</p>

        <form onSubmit={submit}>
          {!isLogin && (
            <Field label="Full name" htmlFor="auth-name">
              <input id="auth-name" type="text" autoComplete="name" placeholder="Eswar" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
          )}
          <Field label="Email" htmlFor="auth-email">
            <input id="auth-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Password" htmlFor="auth-pass" hint={isLogin ? undefined : "At least 8 characters."}>
            <PasswordInput id="auth-pass" autoComplete={isLogin ? "current-password" : "new-password"} placeholder={isLogin ? "Your password" : "Create a password"} minLength={isLogin ? undefined : 8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Button type="submit" block size="lg" loading={busy}>
            {isLogin ? "Sign in" : "Create account"}
            <ArrowRight size={18} aria-hidden="true" />
          </Button>
        </form>

        <p className="auth-switch">
          {isLogin ? "New to VaultMax?" : "Already have an account?"}{" "}
          <button type="button" onClick={() => setMode(isLogin ? "register" : "login")}>{isLogin ? "Create an account" : "Sign in"}</button>
        </p>

        {install.canInstall && (
          <Button variant="ghost" block icon={Download} onClick={doInstall} style={{ marginTop: 14 }}>Add VaultMax to your home screen</Button>
        )}
      </main>
    </div>
  );
}
