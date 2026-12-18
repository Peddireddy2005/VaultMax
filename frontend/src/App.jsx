import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { DataProvider } from "./context/DataContext.jsx";
import { InstallProvider } from "./context/InstallContext.jsx";
import { ModalProvider } from "./context/ModalContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import AppShell from "./components/AppShell.jsx";
import { Button, Spinner } from "./components/ui.jsx";
import Auth from "./pages/Auth.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Ledger from "./pages/Ledger.jsx";
import Loans from "./pages/Loans.jsx";
import Ping from "./pages/Ping.jsx";
import Transactions from "./pages/Transactions.jsx";

function Splash({ children }) {
  return (
    <div className="splash">
      <img src="./assets/logo.svg" alt="" />
      {children}
    </div>
  );
}

function Gate() {
  const { status, user, retry, signOut } = useAuth();

  if (status === "checking") return <Splash><Spinner size={22} /><span>Opening your vault…</span></Splash>;
  if (status === "offline") {
    return (
      <Splash>
        <strong style={{ color: "var(--ink)" }}>Can't reach the server</strong>
        <span style={{ maxWidth: 320 }}>Your connection may be down, or the free server is still waking up. You're still signed in.</span>
        <Button onClick={retry}>Try again</Button>
        <Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button>
      </Splash>
    );
  }
  if (status !== "authed") return <ModalProvider><Auth /></ModalProvider>;

  // key={user.id}: a different login never sees the previous user's data
  return (
    <DataProvider key={user.id}>
      <ModalProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="loans" element={<Loans />} />
          <Route path="ledger" element={<Ledger />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </ModalProvider>
    </DataProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <HashRouter>
          <Routes>
            <Route path="/ping" element={<Ping />} />
            <Route
              path="*"
              element={
                <AuthProvider>
                  <InstallProvider>
                    <Gate />
                  </InstallProvider>
                </AuthProvider>
              }
            />
          </Routes>
        </HashRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}
