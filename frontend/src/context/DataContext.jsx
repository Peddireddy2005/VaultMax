import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { getCurrentISTMonthKey } from "../lib/config.js";
import { useToast } from "./ToastContext.jsx";

const DataContext = createContext(null);

const EMPTY_LOANS = { totalLend: 0, totalBorrow: 0, balance: 0 };
const DEFAULT_TXN_FILTERS = { accountId: "", category: "", paymentMethod: "", month: "", q: "", page: 1, limit: 15 };
const DEFAULT_LEDGER_FILTERS = { accountId: "", type: "", page: 1, limit: 15 };

/**
 * Everything the dashboard, loans and modals share. The (filtered, paginated) transaction and ledger
 * lists live in their own pages and re-fetch whenever `version` changes.
 * Mounted with key={user.id}, so a different login always starts from a clean slate.
 */
export function DataProvider({ children }) {
  const toast = useToast();
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [version, setVersion] = useState(0);

  const [accounts, setAccounts] = useState([]);
  const [totalBalance, setTotalBalance] = useState(0);
  const [monthlyHistory, setMonthlyHistory] = useState([]);
  const [currentMonth, setCurrentMonth] = useState(getCurrentISTMonthKey());
  const [selectedMonth, setSelectedMonthState] = useState(getCurrentISTMonthKey());
  const [summary, setSummary] = useState(null);
  const [budgets, setBudgets] = useState([]);
  const [budgetMonth, setBudgetMonth] = useState(getCurrentISTMonthKey());
  const [recent, setRecent] = useState([]);
  const [personBalances, setPersonBalances] = useState([]);
  const [loanOverall, setLoanOverall] = useState(EMPTY_LOANS);
  const [loanRecords, setLoanRecords] = useState([]);
  const [txnFilters, setTxnFiltersState] = useState(DEFAULT_TXN_FILTERS);
  const [ledgerFilters, setLedgerFiltersState] = useState(DEFAULT_LEDGER_FILTERS);

  const selectedRef = useRef(selectedMonth);
  const txnMonthRef = useRef("");
  txnMonthRef.current = txnFilters.month;

  const loadMonthScoped = useCallback(async (month, current) => {
    const budgetFor = month === "all" ? current : month;
    const [sum, bud, rec] = await Promise.all([
      api.getTransactionSummary({ month }),
      api.getBudgets({ month: budgetFor }),
      api.getTransactions({ ...(month !== "all" ? { month } : {}), page: 1, limit: 6 })
    ]);
    setSummary(sum.summary || null);
    setBudgets(bud.budgets || []);
    setBudgetMonth(bud.month || budgetFor);
    setRecent(rec.transactions || []);
  }, []);

  const loadAll = useCallback(
    async ({ silent = true } = {}) => {
      setSyncing(true);
      try {
        const hist = await api.getMonthlyHistory();
        const current = hist.currentMonth || getCurrentISTMonthKey();
        const months = hist.months || [];
        let month = selectedRef.current;
        if (month !== "all" && !months.some((m) => m.month === month)) month = current;
        selectedRef.current = month;

        const [acc, bal, recs] = await Promise.all([
          api.getAccounts(),
          api.getAllPersonBalances(),
          api.getBorrowLendRecords(),
          loadMonthScoped(month, current)
        ]);

        setCurrentMonth(current);
        setMonthlyHistory(months);
        setSelectedMonthState(month);
        setAccounts(acc.accounts || []);
        setTotalBalance(acc.totalBalance || 0);
        setPersonBalances(bal.balances || []);
        setLoanOverall(bal.overall || EMPTY_LOANS);
        setLoanRecords(recs.records || []);
        if (txnMonthRef.current && !months.some((m) => m.month === txnMonthRef.current)) {
          setTxnFiltersState((f) => ({ ...f, month: "" }));
        }
        setLoadError("");
        setVersion((v) => v + 1);
        if (!silent) toast.success("Everything is up to date.", "Synced");
      } catch (err) {
        if (err.status !== 401) {
          setLoadError(err.message || "Couldn't load your data.");
          if (!silent) toast.error(err.message || "Couldn't sync your data.");
        }
      } finally {
        setSyncing(false);
        setReady(true);
      }
    },
    [loadMonthScoped, toast]
  );

  useEffect(() => {
    loadAll({ silent: true });
  }, [loadAll]);

  const selectMonth = useCallback(
    async (month) => {
      selectedRef.current = month;
      setSelectedMonthState(month);
      try {
        await loadMonthScoped(month, currentMonth);
      } catch (err) {
        if (err.status !== 401) toast.error(err.message);
      }
    },
    [currentMonth, loadMonthScoped, toast]
  );

  // Budgets change on their own (set / remove) without needing the full reload
  const reloadBudgets = useCallback(async () => {
    const month = selectedRef.current === "all" ? currentMonth : selectedRef.current;
    const res = await api.getBudgets({ month });
    setBudgets(res.budgets || []);
    setBudgetMonth(res.month || month);
  }, [currentMonth]);

  const setTxnFilters = useCallback((patch) => {
    setTxnFiltersState((f) => ({ ...f, page: 1, ...patch }));
  }, []);
  const setTxnPage = useCallback((page) => setTxnFiltersState((f) => ({ ...f, page })), []);
  const resetTxnFilters = useCallback(() => setTxnFiltersState(DEFAULT_TXN_FILTERS), []);

  const setLedgerFilters = useCallback((patch) => {
    setLedgerFiltersState((f) => ({ ...f, page: 1, ...patch }));
  }, []);
  const setLedgerPage = useCallback((page) => setLedgerFiltersState((f) => ({ ...f, page })), []);

  const accountName = useCallback(
    (id) => accounts.find((a) => a.id === id)?.name || "Deleted source",
    [accounts]
  );

  const value = useMemo(
    () => ({
      ready,
      loadError,
      syncing,
      version,
      refresh: loadAll,
      accounts,
      totalBalance,
      accountName,
      monthlyHistory,
      currentMonth,
      selectedMonth,
      selectMonth,
      summary,
      budgets,
      budgetMonth,
      reloadBudgets,
      recent,
      personBalances,
      loanOverall,
      loanRecords,
      txnFilters,
      setTxnFilters,
      setTxnPage,
      resetTxnFilters,
      ledgerFilters,
      setLedgerFilters,
      setLedgerPage
    }),
    [
      ready, loadError, syncing, version, loadAll, accounts, totalBalance, accountName, monthlyHistory,
      currentMonth, selectedMonth, selectMonth, summary, budgets, budgetMonth, reloadBudgets, recent,
      personBalances, loanOverall, loanRecords, txnFilters, setTxnFilters, setTxnPage, resetTxnFilters,
      ledgerFilters, setLedgerFilters, setLedgerPage
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
