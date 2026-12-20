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
const note = (x, y, text, c = 0) => ({
  type: "note", data: {
    x: Math.round(x * W), y: Math.round(y * H), text, color: NOTE_COLORS[c % NOTE_COLORS.length]
  }
});
const shape = (kind, x1, y1, x2, y2, arrow) => ({
  type: "shape", data: {
    kind, x1: x1 * W, y1: y1 * H, x2: x2 * W, y2: y2 * H, color: INK, size: 3, ...(arrow && { arrow: true })
  }
});
const label = (x, y, text) => ({ type: "text", data: { x: x * W, y: y * H, text, color: INK, fontSize: 28 } });
const columns = (titles) => titles.flatMap((t, i) => [
  shape("rect", 0.04 + i * 0.32, 0.12, 0.32 + i * 0.32, 0.92),
  label(0.06 + i * 0.32, 0.04, t),
  note(0.08 + i * 0.32, 0.18, "Write here", i),
]);

const TEMPLATES = [
  { name: "Daily Planner", items: columns(["Priorities", "Schedule", "Notes"]) },
  {
    name: "Brainstorm", items: [
      shape("ellipse", 0.38, 0.4, 0.62, 0.6), label(0.45, 0.47, "Topic"),
      note(0.08, 0.1, "Idea 1", 0), note(0.72, 0.1, "Idea 2", 1),
      note(0.08, 0.68, "Idea 3", 2), note(0.72, 0.68, "Idea 4", 3)]
  },
  {
    name: "Flowchart", items: [
      shape("rect", 0.06, 0.42, 0.24, 0.58), label(0.11, 0.47, "Start"),
      shape("line", 0.24, 0.5, 0.4, 0.5, true),
      shape("rect", 0.4, 0.42, 0.6, 0.58), label(0.44, 0.47, "Process"),
      shape("line", 0.6, 0.5, 0.76, 0.5, true),
      shape("ellipse", 0.76, 0.42, 0.94, 0.58), label(0.82, 0.47, "Done")]
  },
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
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState("grid");
  const [modal, setModal] = useState(null); // "create" | "join" | null
  const [showTemplates, setShowTemplates] = useState(true);
  const [openMenuId, setOpenMenuId] = useState(null);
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

  useEffect(() => {
    if (!modal && !openMenuId) return;
    const onKey = (e) => {
      if (e.key === "Escape") { setModal(null); setOpenMenuId(null); }
    };
    const onDown = (e) => {
      if (openMenuId && !e.target.closest(".bd-more-wrap")) setOpenMenuId(null);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [modal, openMenuId]);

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

  const extractToken = (value) => {
    const trimmed = value.trim();
    const match = trimmed.match(/\/join\/([^/?#\s]+)/i);
    return match ? match[1] : trimmed;
  };

  const join = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const token = extractToken(code);
      const r = await api("/api/rooms/join", {
        method: "POST",
        body: { token }
      });
      if (r?.pending && r.roomId) {
        nav(`/join/${encodeURIComponent(token)}`);
      } else {
        nav(`/board/${r._id}`);
      }
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const deleteBoard = async (room) => {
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

  const uid = user?.id || user?._id;
  const shown = rooms
    .filter((r) => ownerFilter === "all" || String(r.owner) === String(uid))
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

          <div className="bd-head bd-head-create">
            <h3>Create New Board</h3>
            <div className="bd-grow" />
            <button type="button" className="bd-ghost" onClick={() => { setErr(""); setModal("join"); }}>
              Join with invite link
            </button>
            <button type="button" className="bd-head-link" onClick={() => setShowTemplates((v) => !v)}>
              {showTemplates ? "Hide Templates" : "All Templates"} {showTemplates ? "▴" : "▾"}
            </button>
          </div>

          <div className="bd-create-row">
            <button type="button" className="bd-new-tile" onClick={() => { setErr(""); setModal("create"); }}>
              <span className="bd-new-box">+</span>
              <span className="bd-tile-label">New Board</span>
            </button>

            {showTemplates && TEMPLATES.map((t) => (
              <button type="button" className="bd-tpl-card" key={t.name} onClick={() => useTemplate(t)}>
                <span className="bd-tpl-thumb">
                  <svg viewBox={`0 0 ${W} ${H}`}>
                    {t.items.map(({ type, data: d }, i) =>
                      type === "note" ? <rect key={i} x={d.x} y={d.y} width={NOTE_W} height={NOTE_H} fill={d.color} />
                        : type !== "shape" ? null
                          : d.kind === "line" ? <line key={i} x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke={INK} strokeWidth="6" />
                            : <rect key={i} x={d.x1} y={d.y1} width={d.x2 - d.x1} height={d.y2 - d.y1}
                              rx={d.kind === "ellipse" ? 999 : 8} fill="none" stroke={INK} strokeWidth="6" />
                    )}
                  </svg>
                </span>
                <span className="bd-tile-label">{t.name}</span>
              </button>
            ))}
          </div>

          {err && <div className="bd-err" role="alert">{err}</div>}

          <div className="bd-head bd-head-boards">
            <h3>Your Boards</h3>
            {!loading && <span className="bd-count">{rooms.length}</span>}
            <div className="bd-grow" />
            <div className="bd-head-controls">
              {(shown[0] || rooms[0]) && (
                <button
                  type="button"
                  className="bd-open"
                  onClick={() => nav(`/board/${(shown[0] || rooms[0])._id}`)}
                >
                  Open board →
                </button>
              )}
              <select aria-label="Filter boards" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
                <option value="all">All boards</option>
                <option value="mine">Owned by me</option>
              </select>
              <select aria-label="Sort boards" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recent">Recently updated</option>
                <option value="name">Name A–Z</option>
              </select>
              <button type="button" className="bd-ghost"
                onClick={() => setView(view === "grid" ? "list" : "grid")}>
                {view === "grid" ? "List view" : "Grid view"}
              </button>
            </div>
          </div>

          <div className="bd-tools-row">
            <input placeholder="Search boards..." aria-label="Search boards"
              value={search} onChange={(e) => setSearch(e.target.value)} />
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
              const isOwner = String(r.owner) === String(uid);
              const [a, b] = ACCENTS[i % ACCENTS.length];
              const Icon = ICONS[i % ICONS.length];
              const menuOpen = openMenuId === r._id;

              return (
                <li
                  key={r._id}
                  className={`bd-tile ${menuOpen ? "menu-open" : ""}`}
                  style={{ "--a": a, "--b": b, animationDelay: `${0.45 + i * 0.07}s` }}
                >
                  <Link to={`/board/${r._id}`}>
                    <div className="bd-preview">
                      <div className="bd-ico"><Icon /></div>
                    </div>
                    <div className="bd-tile-foot">
                      <div className="bd-tile-top">
                        <strong className="bd-name">{r.name}</strong>
                        <span className={`bd-badge ${isOwner ? "owner" : ""}`}>
                          {isOwner ? "Owner" : "Member"}
                        </span>
                      </div>
                      <div className="bd-tile-sub">
                        <span className="bd-meta">Code: {r.code}</span>
                        <span className="bd-meta">
                          {new Date(r.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </Link>

                  <div className="bd-more-wrap">
                    <button
                      type="button"
                      className="bd-more"
                      aria-label={`Options for ${r.name}`}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      onClick={() => setOpenMenuId(menuOpen ? null : r._id)}
                    >
                      ⋮
                    </button>

                    {menuOpen && (
                      <div className="bd-tile-menu" role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setOpenMenuId(null); nav(`/board/${r._id}`); }}
                        >
                          Open
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            role="menuitem"
                            className="danger"
                            disabled={deletingId === r._id}
                            onClick={() => { setOpenMenuId(null); deleteBoard(r); }}
                          >
                            {deletingId === r._id ? "Deleting..." : "Delete"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {modal && (
        <div className="bd-modal-bg" onClick={() => setModal(null)}>
          <div className="bd-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-tabs">
              <button type="button" className={modal === "create" ? "on" : ""} onClick={() => { setErr(""); setModal("create"); }}>
                <Pencil /> New board
              </button>
              <button type="button" className={modal === "join" ? "on" : ""} onClick={() => { setErr(""); setModal("join"); }}>
                <Shapes /> Join with invite link
              </button>
              <button type="button" className="bd-modal-x" onClick={() => setModal(null)} aria-label="Close">×</button>
            </div>

            {modal === "create" ? (
              <form onSubmit={create} className="bd-form">
                <label>
                  Board name
                  <input
                    autoFocus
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
            ) : (
              <form onSubmit={join} className="bd-form">
                <label>
                  Invitation token or link
                  <input
                    autoFocus
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                    placeholder="Paste invitation link or token"
                  />
                </label>
                {err && <div className="bd-err" role="alert">{err}</div>}
                <button className="bd-btn">Join board</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}