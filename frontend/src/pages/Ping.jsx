import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { api, getApiBase } from "../lib/api.js";
import { Button, KV } from "../components/ui.jsx";

export default function Ping() {
  const [state, setState] = useState({ status: "wait", message: "Waking up the backend…", date: "", ms: null });

  const run = useCallback(async () => {
    setState({ status: "wait", message: "Calling the backend…", date: "", ms: null });
    const t0 = performance.now();
    try {
      const res = await api.ping();
      setState({ status: "ok", message: res.message || "Backend is live", date: res.pingdate ? new Date(res.pingdate).toLocaleString() : "", ms: Math.round(performance.now() - t0) });
    } catch (err) {
      setState({ status: "fail", message: err.message || "Can't reach the backend", date: "", ms: Math.round(performance.now() - t0) });
    }
  }, []);

  useEffect(() => { run(); }, [run]);

  const label = { wait: "Checking…", ok: "Online", fail: "Unreachable" }[state.status];

  return (
    <div className="ping">
      <div className="card">
        <div className="card-head"><div><h2>Backend status</h2><p>Free hosts can take up to a minute to wake up.</p></div></div>
        <p style={{ fontWeight: 800, fontSize: 20, marginBottom: 16 }}><span className={`status-dot ${state.status}`} />{label}</p>
        <div className="kv-list">
          <KV label="Address"><span className="num" style={{ fontSize: 12.5 }}>{getApiBase()}/</span></KV>
          <KV label="Message">{state.message}</KV>
          <KV label="Server time">{state.date || "—"}</KV>
          <KV label="Response time">{state.ms == null ? "—" : `${state.ms} ms`}</KV>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Button variant="secondary" style={{ flex: 1 }} icon={RefreshCw} loading={state.status === "wait"} onClick={run}>Check again</Button>
          <Link to="/" className="btn btn-primary btn-md" style={{ flex: 1, textDecoration: "none" }}>Open app</Link>
        </div>
      </div>
    </div>
  );
}
