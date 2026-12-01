import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";

export default function Login() {
  const { token, login, register } = useAuth();
  const nav = useNavigate();
  const from = useLocation().state?.from || "/";
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to={from} replace />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      if (mode === "login") await login(f.email, f.password);
      else await register(f.name, f.email, f.password);
      nav(from, { replace: true });
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={submit}>
        <h1>Boardly</h1>
        <p className="muted">Real-time collaborative whiteboard</p>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "login"}
            className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>Log in</button>
          <button type="button" role="tab" aria-selected={mode === "register"}
            className={mode === "register" ? "on" : ""} onClick={() => setMode("register")}>Sign up</button>
        </div>
        {mode === "register" && (
          <label>Name
            <input value={f.name} onChange={set("name")} required autoComplete="name" />
          </label>
        )}
        <label>Email
          <input type="email" value={f.email} onChange={set("email")} required autoComplete="email" />
        </label>
        <label>Password
          <input type="password" value={f.password} onChange={set("password")} required minLength={6}
            autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>
    </div>
  );
}
