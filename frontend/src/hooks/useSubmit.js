import { useCallback, useState } from "react";
import { useToast } from "../context/ToastContext.jsx";

/** Runs an async action with a busy flag; shows the server's error message and returns undefined on failure. */
export function useSubmit() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn) => {
      setBusy(true);
      try {
        return await fn();
      } catch (err) {
        if (err.status !== 401) toast.error(err.message || "Something went wrong.");
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast]
  );
  return [busy, run];
}
