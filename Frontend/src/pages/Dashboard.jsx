import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../AuthContext";
import { W, H, NOTE_W, NOTE_H, NOTE_COLORS } from "../canvasUtils";
import {
  Background, paintTrail, Palette, Pencil, Brush, Shapes, Easel,
  Marker, Sketchbook, Compass, Bezier,
} from "../ArtBackground";
import "../auth.css";
import "../dashboard.css";

const ACCENTS = [
  ["#6366f1", "#a855f7"], ["#06b6d4", "#10b981"], ["#f59e0b", "#f43f5e"],
  ["#f43f5e", "#a855f7"], ["#10b981", "#06b6d4"],
];
const ICONS = [Pencil, Brush, Shapes, Easel, Marker, Sketchbook, Compass, Bezier];

const INK = "#334155";
const note = (x, y, text, c = 0) => ({ type: "note", data: {
  x: Math.round(x * W), y: Math.round(y * H), text, color: NOTE_COLORS[c % NOTE_COLORS.length] } });
const shape = (kind, x1, y1, x2, y2, arrow) => ({ type: "shape", data: {
  kind, x1: x1 * W, y1: y1 * H, x2: x2 * W, y2: y2 * H, color: INK, size: 3, ...(arrow && { arrow: true }) } });
const label = (x, y, text) => ({ type: "text", data: { x: x * W, y: y * H, text, color: INK, fontSize: 28 } });
const columns = (titles) => titles.flatMap((t, i) => [
  shape("rect", 0.04 + i * 0.32, 0.12, 0.32 + i * 0.32, 0.92),
  label(0.06 + i * 0.32, 0.04, t),
  note(0.08 + i * 0.32, 0.18, "Write here", i),
]);

const TEMPLATES = [
  { name: "Daily Planner", items: columns(["Priorities", "Schedule", "Notes"]) },
  { name: "Brainstorm", items: [
    shape("ellipse", 0.38, 0.4, 0.62, 0.6), label(0.45, 0.47, "Topic"),
    note(0.08, 0.1, "Idea 1", 0), note(0.72, 0.1, "Idea 2", 1),
    note(0.08, 0.68, "Idea 3", 2), note(0.72, 0.68, "Idea 4", 3) ] },
  { name: "Flowchart", items: [
    shape("rect", 0.06, 0.42, 0.24, 0.58), label(0.11, 0.47, "Start"),
    shape("line", 0.24, 0.5, 0.4, 0.5, true),
    shape("rect", 0.4, 0.42, 0.6, 0.58), label(0.44, 0.47, "Process"),
    shape("line", 0.6, 0.5, 0.76, 0.5, true),
    shape("ellipse", 0.76, 0.42, 0.94, 0.58), label(0.82, 0.47, "Done") ] },
  { name: "Kanban", items: columns(["To Do", "In Progress", "Done"]) },
];

export default function Dashboard() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [inviteRole, setInviteRole] = useState("editor");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState("grid");
  const last = useRef(0);

  const loadRooms = async () => {
    try {
      const data = await api("/api/rooms");
      setRooms(data);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const r = await api("/api/rooms", {
        method: "POST",
        body: { name, inviteRole }
      });
      nav(`/board/${r._id}`);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const useTemplate = async (t) => {
    setErr("");
    try {
      const r = await api("/api/rooms", { method: "POST", body: { name: t.name, inviteRole } });
      nav(`/board/${r._id}`, { state: { items: t.items } });
    } catch (e) {
      setErr(e.message);
    }
  };

  const join = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const r = await api("/api/rooms/join", {
        method: "POST",
        body: { code: code.trim() }
      });
      nav(`/board/${r._id}`);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const deleteBoard = async (room) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${room.name}"? This will also delete all its board content.`
    );

    if (!confirmed) return;

    setErr("");
    setDeletingId(room._id);

    try {
      await api(`/api/rooms/${room._id}`, {
        method: "DELETE"
      });

      setRooms((current) =>
        current.filter((r) => r._id !== room._id)
      );
    } catch (e) {
      setErr(e.message);
    } finally {
      setDeletingId(null);
    }
  };

  const shown = rooms
    .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((x, y) =>
      sort === "name"
        ? x.name.localeCompare(y.name)
        : new Date(y.updatedAt) - new Date(x.updatedAt)
    );

  return (
    <div className="bd-root" onMouseMove={(e) => paintTrail(e, last)}>
      <div className="bd-bg"><Background /></div>

      <div className="bd-scroll">
        <div className="bd-wrap">
          <header className="bd-top">
            <h1 className="bd-logo"><Palette /> Boardly</h1>
            <div className="bd-grow" />
            <span className="bd-hi">Hi, {user?.name}</span>
            <div className="bd-avatar">{user?.name?.[0]?.toUpperCase() || "B"}</div>
            <button className="bd-ghost" onClick={logout}>Log out</button>
          </header>

          <div className="bd-hero">
            <h2>Hello, {user?.name}</h2>
            <p>Pick up a sketch where you left off, or start something new.</p>
          </div>

          <div className="bd-actions">
            <section className="bd-panel" style={{ "--glow": "#6366f1" }}>
              <h3><Pencil /> New board</h3>
              <form onSubmit={create} className="bd-form">
                <label>
                  Board name
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="e.g. Sprint planning"
                  />
                </label>

                <label>
                  People joining by invite can
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                  >
                    <option value="editor">Edit</option>
                    <option value="viewer">View only</option>
                  </select>
                </label>

                <button className="bd-btn">Create board</button>
              </form>
            </section>

            <section className="bd-panel" style={{ "--glow": "#f43f5e" }}>
              <h3><Shapes /> Join with a code</h3>
              <form onSubmit={join} className="bd-form">
                <label>
                  Room code
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                    placeholder="e.g. a1b2c3d4"
                  />
                </label>
                <button className="bd-btn">Join board</button>
              </form>
            </section>
          </div>

          <div className="bd-head"><h3>Start from a template</h3></div>
          <div className="bd-templates">
            {TEMPLATES.map((t) => (
              <button type="button" key={t.name} onClick={() => useTemplate(t)}>
                <svg viewBox={`0 0 ${W} ${H}`}>
                  {t.items.map(({ type, data: d }, i) =>
                    type === "note" ? <rect key={i} x={d.x} y={d.y} width={NOTE_W} height={NOTE_H} fill={d.color} />
                    : type !== "shape" ? null
                    : d.kind === "line" ? <line key={i} x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke={INK} strokeWidth="6" />
                    : <rect key={i} x={d.x1} y={d.y1} width={d.x2 - d.x1} height={d.y2 - d.y1}
                        rx={d.kind === "ellipse" ? 999 : 8} fill="none" stroke={INK} strokeWidth="6" />
                  )}
                </svg>
                {t.name}
              </button>
            ))}
          </div>

          {err && <div className="bd-err" role="alert">{err}</div>}

          <div className="bd-head">
            <h3>Your boards</h3>
            {!loading && <span className="bd-count">{rooms.length}</span>}
          </div>

          <div className="bd-tools-row">
            <input placeholder="Search boards..." aria-label="Search boards"
              value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Sort boards" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="recent">Recently updated</option>
              <option value="name">Name A–Z</option>
            </select>
            <button type="button" className="bd-ghost"
              onClick={() => setView(view === "grid" ? "list" : "grid")}>
              {view === "grid" ? "List view" : "Grid view"}
            </button>
          </div>
          {rooms.length > 0 && shown.length === 0 && <p>No boards match your search.</p>}

          {loading && (
            <div className="bd-loading"><span /><span /><span /><span /></div>
          )}

          {!loading && rooms.length === 0 && (
            <div className="bd-empty">
              <Easel />
              <p>No boards yet. Create one or join with a code.</p>
            </div>
          )}

          <ul className={`bd-grid ${view}`}>
            {shown.map((r, i) => {
              const isOwner = String(r.owner) === String(user?.id);
              const [a, b] = ACCENTS[i % ACCENTS.length];
              const Icon = ICONS[i % ICONS.length];

              return (
                <li
                  key={r._id}
                  className="bd-tile"
                  style={{ "--a": a, "--b": b, animationDelay: `${0.45 + i * 0.07}s` }}
                >
                  <Link to={`/board/${r._id}`}>
                    <div className="bd-ico"><Icon /></div>
                    <strong className="bd-name">{r.name}</strong>
                    <span className={`bd-badge ${isOwner ? "owner" : ""}`}>
                      {isOwner ? "Owner" : "Member"}
                    </span>
                    <span className="bd-meta">Code: {r.code}</span>
                    <span className="bd-meta">
                      {new Date(r.updatedAt).toLocaleDateString()}
                    </span>
                  </Link>

                  {isOwner && (
                    <button
                      type="button"
                      className="bd-del"
                      disabled={deletingId === r._id}
                      onClick={() => deleteBoard(r)}
                    >
                      {deletingId === r._id ? "Deleting..." : "Delete"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}