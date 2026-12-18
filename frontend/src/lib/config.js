const PRODUCTION_API_BASE = "https://expense-tracker-iyev.onrender.com/";
const LOCAL_API_BASE = "http://localhost:3000/";

// Running from localhost talks to a local backend; every other host uses production.
// Override with VITE_API_BASE at build time or window.VAULT_API_BASE at runtime.
const isLocalHost =
  typeof window !== "undefined" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

export const API_BASE = (
  (typeof window !== "undefined" && window.VAULT_API_BASE) ||
  import.meta.env.VITE_API_BASE ||
  (isLocalHost ? LOCAL_API_BASE : PRODUCTION_API_BASE)
).replace(/\/+$/, "");

export const STORAGE_KEYS = {
  TOKEN: "vaultmax_token",
  USER: "vaultmax_user",
  THEME: "vaultmax_theme",
  INSTALL_DISMISSED: "vaultmax_install_dismissed"
};

export const IST_TIMEZONE = "Asia/Kolkata";

// Categories the user can never pick by hand (created by transfers and loans)
export const SYSTEM_CATEGORIES = ["SELF TRANSFER", "CASH WITHDRAWAL", "SETTLEMENT", "LEND"];
export const INCOME_CATEGORIES = ["SALARY", "MONEY RECEIVED"];

// Hex values are tuned to read on both the light and dark surface
export const CATEGORIES = [
  { id: "FOOD", label: "Food", icon: "Utensils", color: "#E5534B" },
  { id: "BREAKFAST", label: "Breakfast", icon: "Coffee", color: "#D99A1E" },
  { id: "LUNCH", label: "Lunch", icon: "Salad", color: "#E8742A" },
  { id: "DINNER", label: "Dinner", icon: "Soup", color: "#C93A62" },
  { id: "GROCERIES", label: "Groceries", icon: "ShoppingBasket", color: "#5FA524" },
  { id: "TRAVEL", label: "Travel", icon: "Car", color: "#2F6FE0" },
  { id: "FUEL", label: "Fuel", icon: "Fuel", color: "#C98312" },
  { id: "SHOPPING", label: "Shopping", icon: "ShoppingBag", color: "#D9479B" },
  { id: "FASHION", label: "Fashion", icon: "Shirt", color: "#8E47DB" },
  { id: "ENTERTAINMENT", label: "Fun", icon: "Clapperboard", color: "#5A5FE6" },
  { id: "BILL PAYMENTS", label: "Bills", icon: "ReceiptText", color: "#0F86C4" },
  { id: "SERVICES", label: "Services", icon: "Wrench", color: "#64748B" },
  { id: "REPAIR", label: "Repair", icon: "Hammer", color: "#E2556E" },
  { id: "PERSONAL CARE", label: "Care", icon: "Sparkles", color: "#0E9488" },
  { id: "EDUCATION", label: "Education", icon: "GraduationCap", color: "#2C5FD6" },
  { id: "MONEY TRANSFER", label: "Transfer", icon: "Send", color: "#DB5F1B" },
  { id: "SELF TRANSFER", label: "Self transfer", icon: "ArrowLeftRight", color: "#7A4DE0" },
  { id: "CASH WITHDRAWAL", label: "ATM cash", icon: "Banknote", color: "#1B9A4B" },
  { id: "MONEY RECEIVED", label: "Received", icon: "HandCoins", color: "#6CA21A" },
  { id: "SALARY", label: "Salary", icon: "BriefcaseBusiness", color: "#15803D" },
  { id: "SETTLEMENT", label: "Settlement", icon: "Handshake", color: "#B98A0A" },
  { id: "LEND", label: "Lend", icon: "ArrowUpRight", color: "#0D9488" },
  { id: "MISCELLANEOUS", label: "Misc", icon: "Package", color: "#7C8BA1" },
  { id: "OTHERS", label: "Others", icon: "Shapes", color: "#A24FD6" }
];

const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const getCategoryMeta = (id) =>
  CATEGORY_MAP[id] || { id, label: id, icon: "Shapes", color: "#A24FD6" };

export const SELECTABLE_CATEGORIES = CATEGORIES.filter((c) => !SYSTEM_CATEGORIES.includes(c.id));
export const BUDGETABLE_CATEGORIES = CATEGORIES.filter(
  (c) => ![...SYSTEM_CATEGORIES, ...INCOME_CATEGORIES].includes(c.id)
);

export const PAYMENT_METHOD_COLORS = { UPI: "#2B4BFF", CARD: "#9333EA", CASH: "#16A34A" };

// ---------- formatting ----------
export const formatCurrency = (amount) => {
  // Round to paise first so float noise (e.g. -5.5e-17) never renders as "-₹0.00"
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  const num = rounded === 0 ? 0 : rounded;
  const abs = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  return `${num < 0 ? "-" : ""}₹${abs}`;
};

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const getCurrentISTMonthKey = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit"
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}`;
};

export const formatISTMonthLabel = (monthKey) => {
  if (!monthKey || monthKey === "all") return "All time";
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(monthKey).trim());
  if (!match) return monthKey;
  const mid = new Date(`${match[1]}-${match[2]}-01T12:00:00.000+05:30`);
  return new Intl.DateTimeFormat("en-US", { timeZone: IST_TIMEZONE, month: "long", year: "numeric" }).format(mid);
};

const fmtDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true
});
const fmtDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric"
});

const safeDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
export const formatISTDateTime = (v) => (safeDate(v) ? fmtDateTime.format(safeDate(v)) : "");
export const formatISTDate = (v) => (safeDate(v) ? fmtDate.format(safeDate(v)) : "");

// The API sends transaction times as "dd-mm-yyyy, hh:mm:ss" (already IST)
export const parseTimeline = (timeline) => {
  const m = /^(\d{2})-(\d{2})-(\d{4}),\s*(\d{2}):(\d{2})/.exec(String(timeline || ""));
  if (!m) return null;
  const [, dd, mm, yyyy, hh, min] = m;
  return { day: dd, month: mm, year: yyyy, hour: Number(hh), minute: min, dateKey: `${yyyy}-${mm}-${dd}` };
};

export const formatTimelineTime = (timeline) => {
  const p = parseTimeline(timeline);
  if (!p) return "";
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  return `${h12}:${p.minute} ${p.hour >= 12 ? "pm" : "am"}`;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const formatDayHeading = (dateKey) => {
  const [y, m, d] = dateKey.split("-").map(Number);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIMEZONE }).format(new Date());
  const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIMEZONE }).format(new Date(Date.now() - 86400000));
  if (dateKey === today) return "Today";
  if (dateKey === yesterday) return "Yesterday";
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

export const pluralize = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The API stores person names in lower case; show them with capitals
export const titleCase = (s) => String(s || "").replace(/\b\p{L}/gu, (c) => c.toUpperCase());
