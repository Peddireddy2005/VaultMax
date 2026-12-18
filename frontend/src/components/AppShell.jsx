import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import { ArrowLeftRight, BookOpen, Download, HandCoins, LayoutDashboard, ListOrdered, Moon, Plus, RefreshCw, Settings, Sun, X } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { useInstall } from "../context/InstallContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { Avatar, Button, IconButton } from "./ui.jsx";
import InstallGuideModal from "./modals/InstallGuideModal.jsx";
import QuickActionsModal from "./modals/QuickActionsModal.jsx";
import SettingsModal from "./modals/SettingsModal.jsx";

const TITLES = { "/": "Home", "/transactions": "Transactions", "/loans": "Loans", "/ledger": "Ledger" };

export default function AppShell() {
  const { user } = useAuth();
  const { refresh, syncing } = useData();
  const { resolved, toggle } = useTheme();
  const install = useInstall();
  const modal = useModal();
  const { pathname } = useLocation();

  const openQuick = () => modal.open(<QuickActionsModal />);
  const openSettings = () => modal.open(<SettingsModal />);
  const doInstall = async () => {
    const shown = await install.install();
    if (!shown) modal.open(<InstallGuideModal />);
  };

  const nav = [
    { to: "/", label: "Home", icon: LayoutDashboard },
    { to: "/transactions", label: "Activity", icon: ListOrdered },
    { to: "/loans", label: "Loans", icon: HandCoins },
    { to: "/ledger", label: "Ledger", icon: BookOpen }
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <Link to="/" className="sidebar-brand"><img src="./assets/logo.svg" alt="" />VaultMax</Link>
        <nav aria-label="Main">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"}><n.icon size={20} />{n.label}</NavLink>
          ))}
        </nav>
        <Button icon={Plus} onClick={openQuick}>New entry</Button>
        <button type="button" className="sidebar-foot" onClick={openSettings} aria-label="Open settings">
          <Avatar name={user?.name} size={36} />
          <div><strong>{user?.name}</strong><span>{user?.email}</span></div>
          <Settings size={18} color="var(--ink-3)" />
        </button>
      </aside>

      <div className="main">
        <header className="topbar">
          <Link to="/" className="topbar-brand"><img src="./assets/logo.svg" alt="" />VaultMax</Link>
          <span className="topbar-title">{TITLES[pathname] || ""}</span>
          <div className="topbar-actions">
            {install.canInstall && <IconButton label="Add to home screen" onClick={doInstall}><Download size={20} /></IconButton>}
            <IconButton label="Sync data" onClick={() => refresh({ silent: false })}><RefreshCw size={20} className={syncing ? "spin" : ""} /></IconButton>
            <IconButton label={resolved === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={toggle}>{resolved === "dark" ? <Sun size={20} /> : <Moon size={20} />}</IconButton>
            <IconButton label="Settings" onClick={openSettings}><Settings size={20} /></IconButton>
          </div>
        </header>

        {install.showBanner && (
          <div className="install-banner" role="region" aria-label="Install app">
            <img src="./assets/icon-192.png" alt="" />
            <div><strong>Add VaultMax to your home screen</strong><span>{install.ios ? "Tap Share, then Add to Home Screen." : "Opens full screen, like an app."}</span></div>
            <Button size="sm" onClick={doInstall}>Install</Button>
            <IconButton label="Dismiss" size="sm" onClick={install.dismiss}><X size={18} /></IconButton>
          </div>
        )}

        <main className="page">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Main">
        <NavLink to="/" end><LayoutDashboard size={22} />Home</NavLink>
        <NavLink to="/transactions"><ListOrdered size={22} />Activity</NavLink>
        <button type="button" className="fab" aria-label="New entry" onClick={openQuick}><Plus size={28} /></button>
        <NavLink to="/loans"><HandCoins size={22} />Loans</NavLink>
        <NavLink to="/ledger"><BookOpen size={22} />Ledger</NavLink>
      </nav>
    </div>
  );
}
