import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import { api, API } from "../api";
import { useAuth } from "../AuthContext";
import { W, H, NOTE_W, NOTE_H, NOTE_COLORS, renderAll, exportPng, colorFor } from "../canvasUtils";
import Toolbar from "../components/Toolbar";
import Note from "../components/Note";
import SharePanel from "../components/SharePanel";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export default function Board() {
  const { id } = useParams();
  const { user, token } = useAuth();

  const [room, setRoom] = useState(null);
  const [role, setRole] = useState(null);
  const [elements, setElements] = useState([]);
  const [presence, setPresence] = useState([]);
  const [cursors, setCursors] = useState({});
  const [status, setStatus] = useState("connecting");
  const [error, setError] = useState("");
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState("#1e1e1e");
  const [size, setSize] = useState(4);
  const [textBox, _setTextBox] = useState(null);
  const [focusNote, setFocusNote] = useState(null);
  const [panel, setPanel] = useState(false);
  const [, bump] = useState(0);

  const canEdit = role === "owner" || role === "editor";

  const canvasRef = useRef(null);
  const socketRef = useRef(null);
  const elementsRef = useRef([]);
  const liveRef = useRef({});      // other users' in-progress drawings, by socket id
  const mineRef = useRef(null);    // my in-progress drawing
  const pendingRef = useRef([]);   // my finished drawings waiting for the server ack
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const idMap = useRef({});        // id at time of action -> current id (after undo/redo re-adds)
  const rafRef = useRef(0);
  const lastLive = useRef(0);
  const lastCursor = useRef(0);
  const lastNote = useRef({});
  const sentPoints = useRef(0);
  const textRef = useRef(null);
  const latest = useRef({});

  const setTextBox = (v) => { textRef.current = v; _setTextBox(v); };

  // ---------- rendering ----------
  const draw = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const c = canvasRef.current;
      if (!c) return;
      const previews = [
        ...Object.values(liveRef.current),
        ...pendingRef.current,
        mineRef.current,
      ].filter(Boolean);
      renderAll(c.getContext("2d"), elementsRef.current, previews);
    });
  }, []);

  const setEls = useCallback((fn) => {
    const next = typeof fn === "function" ? fn(elementsRef.current) : fn;
    elementsRef.current = next;
    setElements(next);
    draw();
  }, [draw]);

  useEffect(() => { draw(); }, [room, draw]);

  // ---------- socket + initial load ----------
  useEffect(() => {
    let alive = true;
    const s = io(API, { auth: { token } });
    socketRef.current = s;

    s.on("connect", () => {
      s.emit("room:join", id, async (res) => {
        if (!alive) return;
        if (res?.error) {
          setError(res.error === "Forbidden" ? "You don't have access to this board." : res.error);
          setStatus("error");
          return;
        }
        setRole(res.role);
        try {
          const [r, b] = await Promise.all([api(`/api/rooms/${id}`), api(`/api/rooms/${id}/board`)]);
          if (!alive) return;
          setRoom(r.room);
          setEls(b);
          setStatus("live");
        } catch (e) { setError(e.message); setStatus("error"); }
      });
    });
    s.on("disconnect", () => setStatus((p) => (p === "error" ? p : "offline")));
    s.on("connect_error", (e) => { setError(e.message); setStatus("error"); });

    s.on("presence", (list) => {
      setPresence(list);
      setCursors((p) => Object.fromEntries(Object.entries(p).filter(([k]) => list.some((u) => u.id === k))));
    });

    s.on("stroke:live", (m) => {
      if (m.end) { delete liveRef.current[m.from]; draw(); return; }
      const prev = liveRef.current[m.from];
      if (m.type === "stroke" && prev && prev.type === "stroke" && !m.reset)
        prev.data.points = prev.data.points.concat(m.data.points);
      else liveRef.current[m.from] = { type: m.type, data: m.data, userId: m.userId };
      draw();
    });

    s.on("element:added", (el) => {
      for (const k of Object.keys(liveRef.current))
        if (liveRef.current[k].userId === el.createdBy) delete liveRef.current[k];
      setEls((p) => (p.some((x) => x._id === el._id) ? p : [...p, el]));
    });
    s.on("element:updated", (el) => setEls((p) => p.map((x) => (x._id === el._id ? el : x))));
    s.on("element:deleted", (eid) => setEls((p) => p.filter((x) => x._id !== eid)));

    s.on("cursor", (c) => setCursors((p) => ({ ...p, [c.id]: c })));
    s.on("cursor:left", (cid) => setCursors((p) => { const n = { ...p }; delete n[cid]; return n; }));

    s.on("role", (r) => setRole(r));
    s.on("kicked", () => { setError("You were removed from this board."); setStatus("error"); });

    return () => { alive = false; cancelAnimationFrame(rafRef.current); s.disconnect(); };
  }, [id, token, setEls, draw]);

  // ---------- element helpers (local state + server) ----------
  const emit = (ev, payload, ack) => socketRef.current?.emit(ev, payload, ack);

  const addEl = (type, data) => new Promise((resolve) => {
    const s = socketRef.current;
    if (!s) return resolve(null);
    s.timeout(5000).emit("element:add", { type, data }, (err, el) => {
      if (err || !el || !el._id) return resolve(null);
      setEls((p) => [...p.filter((x) => x._id !== el._id), el]);
      resolve(el);
    });
  });
  const updateEl = (eid, data) => {
    setEls((p) => p.map((x) => (x._id === eid ? { ...x, data } : x)));
    emit("element:update", { id: eid, data });
  };
  const deleteEl = (eid) => {
    setEls((p) => p.filter((x) => x._id !== eid));
    emit("element:delete", eid);
  };

  // ---------- undo / redo (own actions only, FR-09) ----------
  const cur = (i) => idMap.current[i] || i;
  const record = (a) => { undoRef.current.push(a); redoRef.current = []; bump((n) => n + 1); };

  const undo = async () => {
    const a = undoRef.current.pop();
    if (!a) return;
    if (a.kind === "add") deleteEl(cur(a.id));
    else if (a.kind === "remove") { const el = await addEl(a.type, a.data); if (el) idMap.current[a.id] = el._id; }
    else updateEl(cur(a.id), a.before);
    redoRef.current.push(a);
    bump((n) => n + 1);
  };
  const redo = async () => {
    const a = redoRef.current.pop();
    if (!a) return;
    if (a.kind === "add") { const el = await addEl(a.type, a.data); if (el) idMap.current[a.id] = el._id; }
    else if (a.kind === "remove") deleteEl(cur(a.id));
    else updateEl(cur(a.id), a.after);
    undoRef.current.push(a);
    bump((n) => n + 1);
  };
  latest.current = { undo, redo, canEdit };

  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || !latest.current.canEdit) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); latest.current.undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); latest.current.redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---------- sticky notes ----------
  const createNote = async (x, y) => {
    const data = {
      x: Math.round(clamp(x - NOTE_W / 2, 0, W - NOTE_W)),
      y: Math.round(clamp(y - NOTE_H / 2, 0, H - NOTE_H)),
      text: "", color: NOTE_COLORS[0],
    };
    const el = await addEl("note", data);
    if (el) { record({ kind: "add", id: el._id, type: "note", data: el.data }); setFocusNote(el._id); }
  };
  const noteLive = (eid, data) => {
    setEls((p) => p.map((x) => (x._id === eid ? { ...x, data } : x)));
    const now = performance.now();
    if (now - (lastNote.current[eid] || 0) > 60) {
      lastNote.current[eid] = now;
      emit("element:update", { id: eid, data });
    }
  };
  const noteCommit = (eid, before, after) => {
    updateEl(eid, after);
    record({ kind: "update", id: eid, before, after });
  };
  const noteDelete = (eid) => {
    const el = elementsRef.current.find((x) => x._id === eid);
    if (!el) return;
    deleteEl(eid);
    record({ kind: "remove", id: eid, type: el.type, data: el.data });
  };

  // ---------- drawing ----------
  const pt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [
      Math.round((((e.clientX - r.left) * W) / r.width) * 10) / 10,
      Math.round((((e.clientY - r.top) * H) / r.height) * 10) / 10,
    ];
  };

  const sendLive = (reset = false) => {
    const m = mineRef.current;
    if (!m) return;
    const now = performance.now();
    if (!reset && now - lastLive.current < 40) return;   // throttle (NFR-01)
    lastLive.current = now;
    if (m.type === "stroke") {
      const pts = m.data.points;
      const chunk = pts.slice(Math.max(0, sentPoints.current - 1));
      sentPoints.current = pts.length;
      emit("stroke:live", { reset, type: "stroke", data: { ...m.data, points: chunk } });
    } else emit("stroke:live", { reset, type: "shape", data: m.data });
  };

  const onDown = (e) => {
    if (!canEdit || e.target.closest(".note, .text-input")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const [x, y] = pt(e);
    if (tool === "text") return;                 // handled on pointer up
    if (tool === "note") { createNote(x, y); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === "pen" || tool === "eraser") {
      mineRef.current = {
        type: "stroke",
        data: { points: [[x, y]], color: tool === "eraser" ? "#ffffff" : color, size: tool === "eraser" ? size * 4 : size },
      };
    } else {
      mineRef.current = { type: "shape", data: { kind: tool, x1: x, y1: y, x2: x, y2: y, color, size } };
    }
    sentPoints.current = 0;
    sendLive(true);
    draw();
  };

  const onMove = (e) => {
    const p = pt(e);
    const now = performance.now();
    if (now - lastCursor.current > 40) {
      lastCursor.current = now;
      emit("cursor:move", { x: p[0], y: p[1] });
    }
    const m = mineRef.current;
    if (!m) return;
    if (m.type === "stroke") {
      const last = m.data.points[m.data.points.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5) return;
      m.data.points.push(p);
    } else { m.data.x2 = p[0]; m.data.y2 = p[1]; }
    draw();
    sendLive();
  };

  const commitText = async () => {
    const t = textRef.current;
    setTextBox(null);
    if (!t || !t.value.trim()) return;
    const el = await addEl("text", { x: t.x, y: t.y, text: t.value.trim(), color, fontSize: Math.max(16, size * 5) });
    if (el) record({ kind: "add", id: el._id, type: "text", data: el.data });
  };

  const onUp = async (e) => {
    if (tool === "text" && canEdit && e.type === "pointerup" && !e.target.closest(".note, .text-input")) {
      const [x, y] = pt(e);
      setTextBox({ x, y, value: "" });
      return;
    }
    const m = mineRef.current;
    if (!m) return;
    mineRef.current = null;
    const d = m.data;
    if (m.type === "shape" && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < 3) {
      emit("stroke:live", { end: true });
      draw();
      return;
    }
    pendingRef.current.push(m);
    const el = await addEl(m.type, d);
    pendingRef.current = pendingRef.current.filter((x) => x !== m);
    draw();
    if (el) record({ kind: "add", id: el._id, type: el.type, data: el.data });
    else setError("A change could not be saved. Check your connection.");
  };

  const notes = elements.filter((e) => e.type === "note");
  const peopleLabel = presence.length === 1 ? "1 person" : `${presence.length} people`;

  if (status === "error" && !room)
    return (
      <div className="auth-page">
        <div className="card auth-card">
          <div className="error" role="alert">{error || "Something went wrong."}</div>
          <Link to="/">Back to boards</Link>
        </div>
      </div>
    );

  return (
    <div className="board-page">
      <header className="topbar">
        <Link to="/" className="back" aria-label="Back to boards">← Boards</Link>
        <h1 className="ellipsis">{room?.name || "Loading..."}</h1>
        <span className={`status ${status}`} role="status">
          {status === "live" ? "● Live" : status === "offline" ? "● Offline, reconnecting" : status === "error" ? "● Error" : "● Connecting"}
        </span>
        <div className="grow" />
        <div className="presence" aria-label={`${peopleLabel} here`}>
          {presence.slice(0, 6).map((u) => (
            <span key={u.id} className="avatar" style={{ background: colorFor(u.name) }} title={u.name}>
              {u.name[0]?.toUpperCase()}
            </span>
          ))}
          {presence.length > 6 && <span className="avatar more">+{presence.length - 6}</span>}
        </div>
        <button onClick={() => setPanel((v) => !v)} aria-expanded={panel}>Share & members</button>
      </header>

      {!canEdit && role && (
        <div className="banner" role="status">View only: you can watch this board but not edit it.</div>
      )}
      {error && status !== "error" && <div className="banner error" role="alert">{error}</div>}
      {status === "error" && room && <div className="banner error" role="alert">{error}</div>}

      <Toolbar tool={tool} setTool={setTool} color={color} setColor={setColor} size={size} setSize={setSize}
        canEdit={canEdit} undo={undo} redo={redo}
        canUndo={undoRef.current.length > 0} canRedo={redoRef.current.length > 0}
        onExport={() => exportPng(canvasRef.current, elementsRef.current, room?.name)} />

      <div className="stage-wrap">
        <div className={`stage tool-${canEdit ? tool : "none"}`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <canvas ref={canvasRef} width={W} height={H} role="img" aria-label="Shared whiteboard canvas" />

          <div className="layer">
            {notes.map((n) => (
              <Note key={n._id} el={n} canEdit={canEdit} autoFocus={focusNote === n._id}
                onLive={noteLive} onCommit={noteCommit} onDelete={noteDelete} />
            ))}
            {textBox && (
              <input className="text-input" autoFocus aria-label="New text"
                style={{
                  left: `${(textBox.x / W) * 100}%`, top: `${(textBox.y / H) * 100}%`,
                  color, fontSize: `${(Math.max(16, size * 5) / W) * 100}cqw`,
                }}
                value={textBox.value}
                onChange={(e) => setTextBox({ ...textRef.current, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitText();
                  if (e.key === "Escape") setTextBox(null);
                }}
                onBlur={commitText} />
            )}
          </div>

          <div className="layer cursors" aria-hidden="true">
            {Object.values(cursors).map((c) => (
              <div key={c.id} className="cursor"
                style={{ left: `${(c.x / W) * 100}%`, top: `${(c.y / H) * 100}%` }}>
                <span className="dot" style={{ background: colorFor(c.name) }} />
                <span className="label" style={{ background: colorFor(c.name) }}>{c.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {panel && room && (
        <SharePanel room={room} role={role} onClose={() => setPanel(false)}
          onChanged={() => api(`/api/rooms/${id}`).then((r) => setRoom(r.room)).catch(() => {})} />
      )}
    </div>
  );
}
