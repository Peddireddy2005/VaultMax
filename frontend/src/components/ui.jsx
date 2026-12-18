import {
  Utensils, Coffee, Salad, Soup, ShoppingBasket, Car, Fuel, ShoppingBag, Shirt, Clapperboard, ReceiptText,
  Wrench, Hammer, Sparkles, GraduationCap, Send, ArrowLeftRight, Banknote, HandCoins, BriefcaseBusiness,
  Handshake, ArrowUpRight, Package, Shapes, Loader2, ChevronLeft, ChevronRight, Eye, EyeOff
} from "lucide-react";
import { useState } from "react";
import { formatCurrency, getCategoryMeta } from "../lib/config.js";

const ICONS = {
  Utensils, Coffee, Salad, Soup, ShoppingBasket, Car, Fuel, ShoppingBag, Shirt, Clapperboard, ReceiptText,
  Wrench, Hammer, Sparkles, GraduationCap, Send, ArrowLeftRight, Banknote, HandCoins, BriefcaseBusiness,
  Handshake, ArrowUpRight, Package, Shapes
};

export function CategoryIcon({ category, size = 40 }) {
  const meta = getCategoryMeta(category);
  const Icon = ICONS[meta.icon] || Shapes;
  return (
    <span
      className="cat-icon"
      style={{ "--cat": meta.color, width: size, height: size, borderRadius: size * 0.3 }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2} />
    </span>
  );
}

export function Button({ variant = "primary", size = "md", block = false, loading = false, icon: Icon, children, className = "", ...rest }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={`btn btn-${variant} btn-${size} ${block ? "btn-block" : ""} ${className}`}
    >
      {loading ? <Loader2 size={18} className="spin" aria-hidden="true" /> : Icon ? <Icon size={size === "sm" ? 16 : 18} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ label, children, size = "md", ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} className={`icon-btn ${size === "sm" ? "icon-btn-sm" : ""}`} {...rest}>
      {children}
    </button>
  );
}

export function Field({ label, hint, htmlFor, children }) {
  return (
    <div className="field">
      {label && <label htmlFor={htmlFor}>{label}</label>}
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

export function PasswordInput({ id, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input id={id} type={show ? "text" : "password"} {...rest} />
      <button type="button" className="input-action" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function Segmented({ options, value, onChange, label, className = "" }) {
  return (
    <div className={`segmented ${className}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          className={value === o.value ? "is-active" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function MethodPills({ value, onChange, allowed = ["UPI", "CARD", "CASH"] }) {
  return (
    <div className="pills" role="radiogroup" aria-label="Payment method">
      {["UPI", "CARD", "CASH"].map((m) => {
        const ok = allowed.includes(m);
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={value === m}
            disabled={!ok}
            className={`pill ${value === m ? "is-active" : ""}`}
            onClick={() => onChange(m)}
          >
            {m === "UPI" ? "UPI" : m === "CARD" ? "Card" : "Cash"}
          </button>
        );
      })}
    </div>
  );
}

/** Amount with sign + colour. kind: credit | debit | neutral */
export function Money({ value, kind = "neutral", sign = false, className = "" }) {
  const prefix = sign ? (kind === "credit" ? "+" : kind === "debit" ? "−" : "") : "";
  return <span className={`money money-${kind} ${className}`}>{prefix}{formatCurrency(value)}</span>;
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="empty">
      {Icon && (
        <span className="empty-icon">
          <Icon size={26} aria-hidden="true" />
        </span>
      )}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Progress({ percent, tone = "ok", label }) {
  const width = Math.min(100, Math.max(percent > 0 ? 2 : 0, percent));
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-label={label}>
      <div className={`progress-fill tone-${tone}`} style={{ width: `${width}%` }} />
    </div>
  );
}

export function Avatar({ name, size = 40 }) {
  const initial = (name || "?").trim().charAt(0).toUpperCase() || "?";
  let hash = 0;
  for (const ch of name || "") hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span className="avatar" style={{ width: size, height: size, "--hue": hash, fontSize: size * 0.42 }} aria-hidden="true">
      {initial}
    </span>
  );
}

export function Pagination({ page, total, limit, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <Button variant="ghost" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span>
        Page {page} of {pages}
      </span>
      <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </nav>
  );
}

export function KV({ label, children, strong = true }) {
  return (
    <div className="kv">
      <span>{label}</span>
      {strong ? <strong>{children}</strong> : children}
    </div>
  );
}

export function Skeleton({ height = 16, width = "100%", radius = 8, className = "" }) {
  return <span className={`skeleton ${className}`} style={{ height, width, borderRadius: radius }} />;
}

export function Spinner({ size = 20 }) {
  return <Loader2 size={size} className="spin" aria-label="Loading" />;
}
