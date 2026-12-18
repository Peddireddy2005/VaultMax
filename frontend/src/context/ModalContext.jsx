import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";

const ModalContext = createContext(null);

export function ModalProvider({ children }) {
  const [entry, setEntry] = useState(null); // { key, element }
  const keyRef = useRef(0);
  const lastFocus = useRef(null);
  const sheetRef = useRef(null);

  const open = useCallback((element) => {
    setEntry((prev) => {
      if (!prev) lastFocus.current = document.activeElement;
      return { key: ++keyRef.current, element };
    });
  }, []);

  const close = useCallback(() => {
    setEntry(null);
    const el = lastFocus.current;
    lastFocus.current = null;
    if (el && typeof el.focus === "function") setTimeout(() => el.focus(), 0);
  }, []);

  useEffect(() => {
    if (!entry) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [entry, close]);

  // Move focus into the sheet whenever its content changes
  useEffect(() => {
    if (entry) sheetRef.current?.focus();
  }, [entry?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(() => ({ open, close, isOpen: Boolean(entry) }), [open, close, entry]);

  return (
    <ModalContext.Provider value={value}>
      {children}
      {entry && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="sheet" role="dialog" aria-modal="true" tabIndex={-1} ref={sheetRef} key={entry.key}>
            <div className="sheet-grip" aria-hidden="true" />
            {entry.element}
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
}

export const useModal = () => useContext(ModalContext);

/** Standard header + scrolling body for modal content. */
export function Sheet({ title, subtitle, children, wide = false }) {
  const { close } = useModal();
  return (
    <>
      <header className="sheet-head">
        <div>
          <h2 className="sheet-title">{title}</h2>
          {subtitle && <p className="sheet-sub">{subtitle}</p>}
        </div>
        <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </header>
      <div className={`sheet-body ${wide ? "sheet-body-wide" : ""}`}>{children}</div>
    </>
  );
}
