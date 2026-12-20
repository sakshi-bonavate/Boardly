import { useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import "../auth.css";

const S = { viewBox: "0 0 64 64", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" };

const Pencil = () => (<svg {...S}><path d="M12 52l4-14L42 12l10 10-26 26z" /><path d="M38 16l10 10" /><path d="M12 52l14-4" /></svg>);
const Brush = () => (<svg {...S}><path d="M44 8l12 12-20 20-12-12z" /><path d="M24 28c-8 0-12 6-12 12 0 6-4 8-6 10 10 2 22 0 24-12" /></svg>);
const Palette = () => (<svg {...S}><path d="M32 8C18 8 8 18 8 32s10 24 22 24c5 0 6-3 4-6-2-3 0-6 4-6h8c6 0 10-4 10-10C56 18 46 8 32 8z" /><circle cx="22" cy="28" r="2" /><circle cx="32" cy="20" r="2" /><circle cx="43" cy="26" r="2" /></svg>);
const Ruler = () => (<svg {...S}><rect x="4" y="22" width="56" height="20" rx="2" /><path d="M14 22v8M22 22v5M30 22v8M38 22v5M46 22v8M54 22v5" /></svg>);
const Compass = () => (<svg {...S}><circle cx="32" cy="10" r="3" /><path d="M32 13L16 54M32 13l16 41M22 36h20" /></svg>);
const SetSquare = () => (<svg {...S}><path d="M10 54V10l44 44z" /><path d="M18 46V28l18 18z" /></svg>);
const Shapes = () => (<svg {...S}><circle cx="22" cy="22" r="14" /><rect x="30" y="30" width="26" height="26" rx="3" /></svg>);
const Nib = () => (<svg {...S}><path d="M32 6l14 22-14 30L18 28z" /><circle cx="32" cy="30" r="3" /><path d="M32 33v25" /></svg>);
const Eraser = () => (<svg {...S}><rect x="8" y="26" width="48" height="22" rx="4" transform="rotate(-25 32 37)" /><path d="M30 26l-5 23" transform="rotate(-25 32 37)" /></svg>);
const Easel = () => (<svg {...S}><path d="M32 6v8M14 14h36v26H14zM32 40v18M20 58l12-18 12 18" /></svg>);
const Roller = () => (<svg {...S}><rect x="8" y="8" width="40" height="14" rx="3" /><path d="M48 15h8v14H32v8" /><rect x="28" y="37" width="8" height="20" rx="2" /></svg>);
const Spray = () => (<svg {...S}><rect x="20" y="22" width="24" height="36" rx="4" /><path d="M26 22v-8h12v8M30 14v-6h4v6M12 12l-4-2M12 18H6M12 24l-4 2" /></svg>);
const Marker = () => (<svg {...S}><path d="M18 46L42 10l8 6-24 36z" /><path d="M18 46l-6 8 12-2" /></svg>);
const Sketchbook = () => (<svg {...S}><rect x="12" y="8" width="40" height="48" rx="3" /><path d="M20 8v48M28 20h16M28 28h16M28 36h10" /></svg>);
const Drop = () => (<svg {...S}><path d="M32 8C22 24 16 32 16 40a16 16 0 0032 0c0-8-6-16-16-32z" /></svg>);
const Bezier = () => (<svg {...S}><path d="M8 50C20 10 44 10 56 50" /><circle cx="8" cy="50" r="4" /><circle cx="56" cy="50" r="4" /><path d="M8 50l12-24M56 50L44 26" /></svg>);
const Sparkle = () => (<svg {...S}><path d="M32 6l5 20 20 6-20 6-5 20-5-20-20-6 20-6z" /></svg>);

// [Icon, x%, y%, size, rotation, delay, move-depth, color]
const TOOLS = [
  [Pencil,    8, 12, 90, "-18deg", "0.3s", 26, "#fcd34d"],
  [Ruler,    80,  9, 120, "14deg", "0.5s", 18, "#e2e8f0"],
  [Compass,   6, 62, 90, "10deg", "0.7s", 32, "#67e8f9"],
  [Palette,  86, 70, 100, "-12deg", "0.9s", 24, "#fda4af"],
  [SetSquare,20, 40, 64, "20deg", "1.1s", 40, "#c4b5fd"],
  [Brush,    78, 42, 72, "-8deg", "1.3s", 36, "#86efac"],
  [Shapes,   42,  5, 54, "8deg", "1.5s", 44, "#fdba74"],
  [Nib,      36, 90, 60, "-16deg", "1.7s", 30, "#e2e8f0"],
  [Eraser,   17, 84, 74, "12deg", "1.9s", 28, "#f9a8d4"],
  [Easel,    90, 26, 80, "6deg", "2.1s", 20, "#a5b4fc"],
  [Roller,    3, 36, 84, "-10deg", "2.3s", 22, "#5eead4"],
  [Spray,    68, 88, 72, "14deg", "2.5s", 34, "#fde68a"],
  [Marker,   25, 14, 64, "-22deg", "2.7s", 38, "#fca5a5"],
  [Sketchbook,92, 50, 80, "-6deg", "2.9s", 16, "#e2e8f0"],
  [Bezier,   28, 68, 76, "4deg", "3.1s", 42, "#93c5fd"],
  [Drop,     60,  8, 50, "0deg", "3.3s", 46, "#67e8f9"],
  [Sparkle,  12, 26, 40, "10deg", "3.5s", 50, "#fde047"],
  [Sparkle,  88, 88, 46, "-10deg", "3.7s", 48, "#f0abfc"],
];

const STARS = [[10,20,0],[25,8,.6],[48,18,1.2],[70,14,1.8],[94,16,.3],[6,48,2.1],[34,32,.9],[62,30,1.5],
  [88,58,2.4],[16,74,.4],[44,78,1.1],[78,80,1.9],[56,94,2.6],[96,84,.8],[30,52,1.4]];
const SPLASHES = [[18,30,"#f43f5e","0s"],[82,60,"#06b6d4","1.4s"],[30,78,"#f59e0b","2.8s"],[72,16,"#a855f7","4s"]];
const PAINT = ["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#f43f5e", "#a855f7"];

function Background() {
  return (
    <>
      <div className="bl-blob b1" /><div className="bl-blob b2" />
      <div className="bl-blob b3" /><div className="bl-blob b4" />

      <svg className="bl-strokes" viewBox="0 0 1000 600" preserveAspectRatio="none">
        <path pathLength="1" d="M-20 430 C150 330 260 560 420 450 S700 330 1020 470" />
        <path pathLength="1" d="M-20 140 C160 60 300 230 480 130 S800 40 1020 150" />
        <path pathLength="1" d="M-20 520 C200 480 380 590 560 540 S860 500 1020 560" />
        <path pathLength="1" d="M-20 300 C120 380 280 220 460 320 S800 400 1020 290" />
      </svg>

      {STARS.map(([x, y, d], i) => (
        <span key={i} className="bl-star" style={{ left: x + "%", top: y + "%", animationDelay: d + "s" }} />
      ))}
      {SPLASHES.map(([x, y, c, d], i) => (
        <span key={i} className="bl-splash" style={{ left: x + "%", top: y + "%", "--c": c, animationDelay: d }} />
      ))}

      <div className="bl-tools">
        {TOOLS.map(([Icon, x, y, s, r, d, k, c], i) => (
          <div key={i} className="bl-tool" style={{ "--x": x, "--y": y, "--s": s, "--k": k }}>
            <div className="bl-tool-in" style={{ "--r": r, "--d": d, "--c": c }}><Icon /></div>
          </div>
        ))}
      </div>
    </>
  );
}

export default function AuthPage({ mode }) {
  const { token, login, register } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const rawFrom = loc.state?.from || (() => {
    try { return sessionStorage.getItem("boardly_redirect_after_auth"); } catch { return null; }
  })() || "/";
  const from = typeof rawFrom === "string" && rawFrom.startsWith("/") ? rawFrom : "/";
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const last = useRef(0);

  if (token) return <Navigate to={from} replace />;

  const isRegister = mode === "register";
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const onMove = (e) => {
    const page = e.currentTarget;
    page.style.setProperty("--mx", (e.clientX / window.innerWidth - 0.5) * 2);
    page.style.setProperty("--my", (e.clientY / window.innerHeight - 0.5) * 2);
    const now = Date.now();
    if (now - last.current < 45) return;
    last.current = now;
    const dot = document.createElement("span");
    dot.className = "bl-trail";
    dot.style.left = e.clientX + "px";
    dot.style.top = e.clientY + "px";
    dot.style.background = PAINT[Math.floor(Math.random() * PAINT.length)];
    page.appendChild(dot);
    setTimeout(() => dot.remove(), 900);
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
     if (isRegister) {
        await register(f.name, f.email, f.password);
        setF({ name: "", email: f.email, password: "" });
        nav("/login", { state: { from, registered: true } });
      } else {
        await login(f.email, f.password);
        try { sessionStorage.removeItem("boardly_redirect_after_auth"); } catch { /* ignore */ }
        nav(from, { replace: true });
      }
    } catch (e2) {
      setErr(e2.message || "Authentication failed");
    }
    setBusy(false);
  };

  return (
    <div className="bl-page" onMouseMove={onMove}>
      <Background />
      <div className="bl-logo"><Palette /> Boardly</div>

      <form className="bl-card" key={mode} onSubmit={submit}>
        <div className="bl-steps">
          <span className={isRegister ? "on" : ""} />
          <span className={!isRegister ? "on" : ""} />
        </div>
        <h1>{isRegister ? "Create Account" : "Login Here"}</h1>
        <p className="bl-sub">
          {isRegister ? "Join Boardly and start sketching together" : "Welcome back, continue to your boards"}
        </p>

        {isRegister && (
          <label>Name
            <input placeholder="Your name" value={f.name} onChange={set("name")} required autoComplete="name" />
          </label>
        )}
        <label>Email
          <input type="email" placeholder="you@example.com" value={f.email} onChange={set("email")} required autoComplete="email" />
        </label>
        <label>Password
          <input type="password" placeholder="At least 6 characters" value={f.password} onChange={set("password")} required minLength={6}
            autoComplete={isRegister ? "new-password" : "current-password"} />
        </label>

        {err && <div className="error" role="alert">{err}</div>}
        {!isRegister && loc.state?.registered && (
          <div className="bl-ok">Account created! Please log in.</div>
        )}
        <button className="bl-btn" disabled={busy}>
          {busy ? "Please wait..." : isRegister ? "Create account" : "Log in"}
        </button>

        <div className="bl-switch">
          {isRegister ? "Already have an account? " : "New here? "}
          <button type="button" onClick={() => nav(isRegister ? "/login" : "/register", { state: { from } })}>
            {isRegister ? "Log in" : "Create account"}
          </button>
        </div>

        <div className="bl-dots"><span /><span /><span /><span /><span /></div>
        <div className="bl-icons">
          <div><Pencil /></div><div><Brush /></div><div><Shapes /></div><div><Palette /></div>
        </div>
      </form>
    </div>
  );
}