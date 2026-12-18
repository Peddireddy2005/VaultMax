import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, clearSession, getStoredUser, getToken, setSession, UNAUTHORIZED_EVENT } from "../lib/api.js";
import { useToast } from "./ToastContext.jsx";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const toast = useToast();
  // "checking" while a stored token is verified, so the login screen never flashes for signed-in users
  const [status, setStatus] = useState(getToken() ? "checking" : "guest");
  const [user, setUser] = useState(getStoredUser);

  useEffect(() => {
    const token = getToken();
    if (!token) return undefined;
    let cancelled = false;
    api
      .me()
      .then((res) => {
        if (cancelled) return;
        setSession(token, res.user);
        setUser(res.user);
        setStatus("authed");
      })
      .catch((err) => {
        if (cancelled) return;
        // A flaky connection shouldn't log anyone out; only a rejected token does
        if (err.status === 401) {
          clearSession();
          setUser(null);
          setStatus("guest");
        } else {
          setStatus("offline");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setStatus("guest");
      toast.warning("Your session expired. Sign in again to continue.");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [toast]);

  const retry = useCallback(() => {
    setStatus("checking");
    api
      .me()
      .then((res) => {
        setSession(getToken(), res.user);
        setUser(res.user);
        setStatus("authed");
      })
      .catch((err) => {
        if (err.status === 401) {
          clearSession();
          setUser(null);
          setStatus("guest");
        } else {
          setStatus("offline");
        }
      });
  }, []);

  const signIn = useCallback(async (body) => {
    const res = await api.login(body);
    setSession(res.token, res.user);
    setUser(res.user);
    setStatus("authed");
    return res;
  }, []);

  const signUp = useCallback(async (body) => {
    const res = await api.register(body);
    setSession(res.token, res.user);
    setUser(res.user);
    setStatus("authed");
    return res;
  }, []);

  const signOut = useCallback(async () => {
    await api.logout();
    setUser(null);
    setStatus("guest");
  }, []);

  const updateUser = useCallback((nextUser, token) => {
    setSession(token || null, nextUser);
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({ user, status, signIn, signUp, signOut, updateUser, retry }),
    [user, status, signIn, signUp, signOut, updateUser, retry]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
