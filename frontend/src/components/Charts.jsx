import { useState } from "react";
import { Ellipsis } from "lucide-react";
import { formatCurrency, getCategoryMeta, PAYMENT_METHOD_COLORS } from "../lib/config.js";
import { CategoryIcon } from "./ui.jsx";

const OTHER_COLOR = "#94a3b8";

/** Donut + ranked list. Hover or focus a row (or slice) to read its exact share in the centre. */
export function CategoryBreakdown({ categories = [], total = 0, compact = false }) {
  const [active, setActive] = useState(null);
  const sum = total || categories.reduce((s, c) => s + c.totalAmount, 0);
  const top = categories.slice(0, 6);
  const restAmount = categories.slice(6).reduce((s, c) => s + c.totalAmount, 0);
  const rows = [
    ...top.map((c) => ({ key: c.category, category: c.category, amount: c.totalAmount, count: c.count, color: getCategoryMeta(c.category).color })),
    ...(restAmount > 0 ? [{ key: "__rest", category: null, label: "Everything else", amount: restAmount, color: OTHER_COLOR }] : [])
  ];

  const R = 54;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const slices = rows.map((r) => {
    const frac = sum > 0 ? r.amount / sum : 0;
    const dash = Math.max(0, frac * C - (rows.length > 1 ? 2.2 : 0));
    const el = { ...r, dash, offset, frac };
    offset += frac * C;
    return el;
  });
  const focus = active != null ? slices.find((s) => s.key === active) : null;

  return (
    <div className={`breakdown ${compact ? "breakdown-compact" : ""}`}>
      <div className="donut">
        <svg viewBox="0 0 140 140" role="img" aria-label="Spending by category">
          <circle cx="70" cy="70" r={R} fill="none" stroke="var(--line)" strokeWidth="16" />
          <g transform="rotate(-90 70 70)">
            {slices.map((s) => (
              <circle
                key={s.key}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth={active === s.key ? 20 : 16}
                strokeDasharray={`${s.dash} ${C - s.dash}`}
                strokeDashoffset={-s.offset}
                className="donut-slice"
                style={{ opacity: active && active !== s.key ? 0.35 : 1 }}
                onMouseEnter={() => setActive(s.key)}
                onMouseLeave={() => setActive(null)}
              />
            ))}
          </g>
        </svg>
        <div className="donut-center">
          <span>{focus ? (focus.category ? getCategoryMeta(focus.category).label : focus.label) : "Spent"}</span>
          <strong>{formatCurrency(focus ? focus.amount : sum)}</strong>
          {focus && <small>{Math.round(focus.frac * 100)}%</small>}
        </div>
      </div>
      <ul className="breakdown-list">
        {slices.map((s) => {
          const meta = s.category ? getCategoryMeta(s.category) : null;
          return (
            <li
              key={s.key}
              tabIndex={0}
              className={active === s.key ? "is-active" : ""}
              onMouseEnter={() => setActive(s.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(s.key)}
              onBlur={() => setActive(null)}
            >
              {meta ? <CategoryIcon category={s.category} size={32} /> : <span className="cat-icon" style={{ "--cat": OTHER_COLOR, width: 32, height: 32, borderRadius: 10 }}><Ellipsis size={16} /></span>}
              <div className="breakdown-meta">
                <div className="breakdown-top">
                  <span>{meta ? meta.label : s.label}</span>
                  <strong className="num">{formatCurrency(s.amount)}</strong>
                </div>
                <div className="bar">
                  <div style={{ width: `${Math.max(3, Math.round(s.frac * 100))}%`, background: s.color }} />
                </div>
              </div>
              <span className="breakdown-pct num">{Math.round(s.frac * 100)}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MethodBars({ methods = [] }) {
  if (!methods.length) return <p className="muted">No UPI, card or cash spending in this period.</p>;
  const total = methods.reduce((s, m) => s + m.totalAmount, 0);
  const label = { UPI: "UPI", CARD: "Card", CASH: "Cash" };
  return (
    <ul className="method-bars">
      {methods.map((m) => {
        const pct = total > 0 ? Math.round((m.totalAmount / total) * 100) : 0;
        return (
          <li key={m.paymentMethod}>
            <div className="breakdown-top">
              <span>
                {label[m.paymentMethod] || m.paymentMethod} <small className="muted">{m.count} {m.count === 1 ? "payment" : "payments"} · {pct}%</small>
              </span>
              <strong className="num">{formatCurrency(m.totalAmount)}</strong>
            </div>
            <div className="bar">
              <div style={{ width: `${Math.max(3, pct)}%`, background: PAYMENT_METHOD_COLORS[m.paymentMethod] || "var(--brand)" }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
