import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CircleCheck, TriangleAlert, Info, OctagonAlert, X } from "lucide-react";

const ToastContext = createContext(null);
const ICONS = { success: CircleCheck, error: OctagonAlert, warning: TriangleAlert, info: Info };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (type, message, title) => {
      if (!message) return;
      const id = ++idRef.current;
      setToasts((t) => [...t.slice(-2), { id, type, message, title }]);
      setTimeout(() => dismiss(id), type === "error" ? 6000 : 3800);
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      success: (m, t) => push("success", m, t),
      error: (m, t) => push("error", m, t),
      warning: (m, t) => push("warning", m, t),
      info: (m, t) => push("info", m, t)
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.type];
          return (
            <div key={t.id} className={`toast toast-${t.type}`}>
              <Icon size={20} aria-hidden="true" className="toast-icon" />
              <div className="toast-body">
                {t.title && <strong>{t.title}</strong>}
                <span>{t.message}</span>
              </div>
              <button type="button" className="icon-btn icon-btn-sm" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
