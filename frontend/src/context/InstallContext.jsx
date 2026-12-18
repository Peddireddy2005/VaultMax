import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { STORAGE_KEYS } from "../lib/config.js";
import { useToast } from "./ToastContext.jsx";

const InstallContext = createContext(null);

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.matchMedia("(display-mode: fullscreen)").matches ||
  window.navigator.standalone === true;

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export function InstallProvider({ children }) {
  const toast = useToast();
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEYS.INSTALL_DISMISSED) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
    };
    const onInstalled = () => {
      setDeferred(null);
      setInstalled(true);
      toast.success("VaultMax is now on your home screen.", "Installed");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [toast]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      sessionStorage.setItem(STORAGE_KEYS.INSTALL_DISMISSED, "1");
    } catch {
      /* ignore */
    }
  }, []);

  // Returns true when the native prompt was shown; false means the caller should show manual steps
  const install = useCallback(async () => {
    if (!deferred) return false;
    deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    return true;
  }, [deferred]);

  const value = useMemo(
    () => ({
      installed,
      canInstall: !installed && (Boolean(deferred) || isIOS()),
      ios: isIOS() && !deferred,
      showBanner: !installed && !dismissed && (Boolean(deferred) || isIOS()),
      install,
      dismiss
    }),
    [installed, deferred, dismissed, install, dismiss]
  );
  return <InstallContext.Provider value={value}>{children}</InstallContext.Provider>;
}

export const useInstall = () => useContext(InstallContext);
