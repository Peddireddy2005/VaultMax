import { API_BASE, STORAGE_KEYS } from "./config.js";

// Free-tier hosts can take ~30-50s to wake from sleep, so allow a generous timeout
const REQUEST_TIMEOUT_MS = 60000;
export const UNAUTHORIZED_EVENT = "vaultmax:unauthorized";

export const getApiBase = () => API_BASE;

const safeStorage = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* storage unavailable */
    }
  },
  remove: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* storage unavailable */
    }
  }
};
export { safeStorage };

export const getToken = () => safeStorage.get(STORAGE_KEYS.TOKEN) || "";

export const setSession = (token, user) => {
  if (token) safeStorage.set(STORAGE_KEYS.TOKEN, token);
  if (user) safeStorage.set(STORAGE_KEYS.USER, JSON.stringify(user));
};

export const clearSession = () => {
  safeStorage.remove(STORAGE_KEYS.TOKEN);
  safeStorage.remove(STORAGE_KEYS.USER);
};

export const getStoredUser = () => {
  try {
    const raw = safeStorage.get(STORAGE_KEYS.USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const request = async (path, options = {}) => {
  const token = getToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
  } catch (networkErr) {
    const err = new Error(
      networkErr?.name === "AbortError"
        ? "The server is taking too long to respond. It may be waking up — try again in a moment."
        : "Can't reach the server. Check your internet connection and try again."
    );
    err.status = 0;
    throw err;
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = { success: false, message: `HTTP ${response.status}` };
  }

  if (response.status === 401 && !options.skipAuthReset) {
    clearSession();
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  }

  if (!response.ok || payload?.success === false) {
    const err = new Error(payload?.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }
  return payload;
};

const buildQuery = (params = {}) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== "") qs.set(key, String(val));
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
};

const enc = encodeURIComponent;

export const api = {
  ping: () => request("/", { skipAuthReset: true }),
  // Auth
  register: (body) => request("/api/v1/auth/register", { method: "POST", body, skipAuthReset: true }),
  login: (body) => request("/api/v1/auth/login", { method: "POST", body, skipAuthReset: true }),
  logout: () =>
    request("/api/v1/auth/logout", { method: "POST", skipAuthReset: true })
      .catch(() => undefined)
      .finally(() => clearSession()),
  me: () => request("/api/v1/auth/me"),
  updateProfile: (name) => request("/api/v1/auth/me", { method: "PATCH", body: { name } }),
  changePassword: (body) => request("/api/v1/auth/change-password", { method: "POST", body }),
  // Accounts
  createAccount: (body) => request("/api/v1/accounts", { method: "POST", body }),
  getAccounts: () => request("/api/v1/accounts"),
  addFunds: (id, body) => request(`/api/v1/accounts/${enc(id)}/add-funds`, { method: "POST", body }),
  deleteAccount: (id) => request(`/api/v1/accounts/${enc(id)}`, { method: "DELETE" }),
  renameAccount: (id, name) => request(`/api/v1/accounts/${enc(id)}`, { method: "PATCH", body: { name } }),
  // Transactions
  createTransaction: (body) => request("/api/v1/transactions", { method: "POST", body }),
  transfer: (body) => request("/api/v1/transactions/transfer", { method: "POST", body }),
  getTransactions: (params) => request(`/api/v1/transactions${buildQuery(params)}`),
  getTransactionSummary: (params) => request(`/api/v1/transactions/summary${buildQuery(params)}`),
  getMonthlyHistory: (params) => request(`/api/v1/transactions/monthly-history${buildQuery(params)}`),
  getTransactionById: (id) => request(`/api/v1/transactions/${enc(id)}`),
  updateTransaction: (id, body) => request(`/api/v1/transactions/${enc(id)}`, { method: "PATCH", body }),
  deleteTransaction: (id) => request(`/api/v1/transactions/${enc(id)}`, { method: "DELETE" }),
  // The CSV download needs the auth header, so it can't be a plain link
  exportTransactions: async (params) => {
    const token = getToken();
    const response = await fetch(`${API_BASE}/api/v1/transactions/export${buildQuery(params)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!response.ok) {
      let message = `Export failed (${response.status})`;
      try {
        message = (await response.json())?.message || message;
      } catch {
        /* keep default */
      }
      const err = new Error(message);
      err.status = response.status;
      if (response.status === 401) {
        clearSession();
        window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
      }
      throw err;
    }
    const disposition = response.headers.get("Content-Disposition") || "";
    const match = /filename="?([^"]+)"?/.exec(disposition);
    return { blob: await response.blob(), filename: match ? match[1] : "vaultmax-transactions.csv" };
  },
  // Budgets
  getBudgets: (params) => request(`/api/v1/budgets${buildQuery(params)}`),
  setBudget: (body) => request("/api/v1/budgets", { method: "PUT", body }),
  deleteBudget: (id) => request(`/api/v1/budgets/${enc(id)}`, { method: "DELETE" }),
  // Ledger
  getLedgers: (params) => request(`/api/v1/ledgers${buildQuery(params)}`),
  // Borrow / lend
  createBorrowLend: (body) => request("/api/v1/borrow-lend", { method: "POST", body }),
  getBorrowLendRecords: (params) => request(`/api/v1/borrow-lend${buildQuery(params)}`),
  getAllPersonBalances: () => request("/api/v1/borrow-lend/balances"),
  getPersonBalance: (name) => request(`/api/v1/borrow-lend/balances/${enc(name)}`),
  settleBorrowLend: (body) => request("/api/v1/borrow-lend/settle", { method: "POST", body }),
  freeBorrowLend: (body) => request("/api/v1/borrow-lend/free", { method: "POST", body }),
  deleteBorrowLendRecord: (id) => request(`/api/v1/borrow-lend/${enc(id)}`, { method: "DELETE" })
};
