import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import { api, API } from "../api";
import { useAuth } from "../AuthContext";
import { W, H, NOTE_W, NOTE_H, NOTE_COLORS, renderAll, exportPng, colorFor } from "../canvasUtils";
import Toolbar from "../components/Toolbar";
import Note from "../components/Note";
import SharePanel from "../components/SharePanel";
import BoardMenu from "../components/BoardMenu";
import ChatPanel from "../components/ChatPanel";
import useTheme from "../useTheme";
import "../boardlight.css";
import "../animations.css";
import "../topbar.css";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Zoom is relative to "fit": 1 means the whole W x H area fits the window.
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 8;
// Where the board sits on screen: screen = world * s + (x, y)
const camera = (view, box) => {
  const s = (Math.min(box.w / W, box.h / H) || 1) * view.zoom;
  return { s, x: box.w / 2 - view.cx * s, y: box.h / 2 - view.cy * s, zoom: view.zoom };
};

export default function Board() {
  const { id } = useParams();
  const { user, token, logout } = useAuth();

  const [room, setRoom] = useState(null);
  const [role, setRole] = useState(null);
  const [elements, setElements] = useState([]);
  const [presence, setPresence] = useState([]);
  const [cursors, setCursors] = useState({});
  const [status, setStatus] = useState("connecting");
  const [error, setError] = useState("");
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState("#000000");
  const [size, setSize] = useState(5);
  const [textBox, _setTextBox] = useState(null);
  const [focusNote, setFocusNote] = useState(null);
  const [panel, setPanel] = useState(false);
  const [dash, setDash] = useState("solid");
  const [fill, setFill] = useState("none");
  const [confirmClear, setConfirmClear] = useState(false);
  const [theme, setTheme] = useTheme();
  const [toast, setToast] = useState("");
  const [sock, setSock] = useState(null);   // socket for the chat panel
  const fileInputRef = useRef(null);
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
  const wrapRef = useRef(null);
  const viewRef = useRef({ zoom: 1, cx: W / 2, cy: H / 2 });   // my own zoom/pan, not shared
  const boxRef = useRef({ w: 0, h: 0 });
  const panRef = useRef(null);       // mouse drag that is moving the view
  const touchesRef = useRef(new Map());
  const pinchRef = useRef(false);
  const tapRef = useRef(null);       // pointer that will place a text box or note
  const spaceRef = useRef(false);
  const overRef = useRef(false);
  const [cam, setCam] = useState(() => camera({ zoom: 1, cx: W / 2, cy: H / 2 }, { w: W, h: H }));
  const [spaceDown, setSpaceDown] = useState(false);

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
      const v = camera(viewRef.current, boxRef.current);
      const dpr = window.devicePixelRatio || 1;
      renderAll(c.getContext("2d"), elementsRef.current, previews, { s: v.s * dpr, x: v.x * dpr, y: v.y * dpr });
    });
  }, []);

  const setEls = useCallback((fn) => {
    const next = typeof fn === "function" ? fn(elementsRef.current) : fn;
    elementsRef.current = next;
    setElements(next);
    draw();
  }, [draw]);

  useEffect(() => { draw(); }, [room, draw]);

  // ---------- zoom + pan ----------
  const applyView = useCallback((next) => {
    viewRef.current = {
      zoom: clamp(next.zoom, MIN_ZOOM, MAX_ZOOM),
      cx: clamp(next.cx, -W, 2 * W),
      cy: clamp(next.cy, -H, 2 * H),
    };
    setCam(camera(viewRef.current, boxRef.current));
    draw();
  }, [draw]);

  // zoom while keeping the point under (px, py) still; defaults to the screen centre
  const zoomAt = useCallback((factor, px, py) => {
    const v = viewRef.current, box = boxRef.current, c = camera(v, box);
    const sx = px ?? box.w / 2, sy = py ?? box.h / 2;
    const zoom = clamp(v.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const s = (c.s * zoom) / v.zoom;
    applyView({ zoom, cx: (sx - c.x) / c.s + (box.w / 2 - sx) / s, cy: (sy - c.y) / c.s + (box.h / 2 - sy) / s });
  }, [applyView]);

  const panBy = useCallback((dx, dy) => {
    const v = viewRef.current, { s } = camera(v, boxRef.current);
    applyView({ ...v, cx: v.cx - dx / s, cy: v.cy - dy / s });
  }, [applyView]);

  const resetView = useCallback(() => applyView({ zoom: 1, cx: W / 2, cy: H / 2 }), [applyView]);

  // zoom to the bounding box of everything on the board
  const fitContent = useCallback(() => {
    const els = elementsRef.current;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    const add = (x, y, pad = 0) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      x1 = Math.min(x1, x - pad); y1 = Math.min(y1, y - pad);
      x2 = Math.max(x2, x + pad); y2 = Math.max(y2, y + pad);
    };
    for (const el of els) {
      const d = el.data || {};
      const pad = (d.size || 4) / 2;
      if (el.type === "stroke") (d.points || []).forEach(([x, y]) => add(x, y, pad));
      else if (el.type === "shape") { add(d.x1, d.y1, pad); add(d.x2, d.y2, pad); }
      else if (el.type === "text") {
        const fs = d.fontSize || 20;
        add(d.x, d.y); add(d.x + (d.text || "").length * fs * 0.6, d.y + fs * 1.3);
      } else if (el.type === "note") { add(d.x, d.y); add(d.x + NOTE_W, d.y + NOTE_H); }
    }
    if (!Number.isFinite(x1)) return resetView();   // empty board: fit to screen
    const box = boxRef.current;
    const base = Math.min(box.w / W, box.h / H) || 1;
    const bw = Math.max(x2 - x1, 60), bh = Math.max(y2 - y1, 60);
    const target = Math.min((box.w * 0.75) / bw, (box.h * 0.75) / bh);
    applyView({ zoom: target / base, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 });
  }, [applyView, resetView]);

  // keep the canvas at the window's real pixel size, so zoomed lines stay sharp
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const resize = () => {
      const c = canvasRef.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      boxRef.current = { w: el.clientWidth, h: el.clientHeight };
      c.width = Math.round(el.clientWidth * dpr);
      c.height = Math.round(el.clientHeight * dpr);
      applyView(viewRef.current);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    return () => ro.disconnect();
  }, [applyView]);

  // Ctrl/Cmd + wheel (or trackpad pinch) zooms, plain wheel scrolls the board
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : 1;
      const dx = e.deltaX * unit, dy = e.deltaY * unit;
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        zoomAt(Math.exp(-clamp(dy, -50, 50) * 0.005), e.clientX - r.left, e.clientY - r.top);
      } else if (e.shiftKey && !dx) panBy(-dy, 0);
      else panBy(-dx, -dy);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, panBy]);

  // Ctrl/Cmd +, -, 0 zoom the board; holding Space lets you drag it around
  useEffect(() => {
    const typing = (t) => /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable;
    const onDownKey = (e) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "=" || e.key === "+") { e.preventDefault(); zoomAt(1.25); }
        else if (e.key === "-") { e.preventDefault(); zoomAt(0.8); }
        else if (e.key === "0") { e.preventDefault(); resetView(); }
      } else if (e.code === "Space" && !typing(e.target) && overRef.current) {
        e.preventDefault();
        spaceRef.current = true;
        setSpaceDown(true);
      }
    };
    const release = () => { spaceRef.current = false; setSpaceDown(false); };
    const onUpKey = (e) => {
      if (e.code !== "Space" || !spaceRef.current) return;
      e.preventDefault();
      release();
    };
    window.addEventListener("keydown", onDownKey);
    window.addEventListener("keyup", onUpKey);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onDownKey);
      window.removeEventListener("keyup", onUpKey);
      window.removeEventListener("blur", release);
    };
  }, [zoomAt, resetView]);

  // ---------- socket + initial load ----------
  useEffect(() => {
    let alive = true;
    const s = io(API, { auth: { token } });
    socketRef.current = s;
    setSock(s);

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
      //if (err || !el || !el._id) return resolve(null);
      if (err || !el || !el._id) console.log("SAVE FAILED:", err, el);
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
      x: Math.round(x - NOTE_W / 2),
      y: Math.round(y - NOTE_H / 2),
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
  const local = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const pt = (e) => {              // screen -> board coordinates
    const [sx, sy] = local(e);
    const c = camera(viewRef.current, boxRef.current);
    return [Math.round(((sx - c.x) / c.s) * 10) / 10, Math.round(((sy - c.y) / c.s) * 10) / 10];
  };
  // smallest movement worth recording; gets finer as you zoom in
  const detail = (units) => units / Math.max(1, camera(viewRef.current, boxRef.current).s);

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

  const cancelDrawing = () => {
    tapRef.current = null;
    if (!mineRef.current) return;
    mineRef.current = null;
    emit("stroke:live", { end: true });
    draw();
  };

  const onDown = (e) => {
    if (e.pointerType === "touch") {
      touchesRef.current.set(e.pointerId, local(e));
      if (touchesRef.current.size > 1) {         // two fingers: zoom/pan, not draw
        pinchRef.current = true;
        cancelDrawing();
        return;
      }
    }
    // middle mouse, Space + drag, or the Hand tool: move the view
    if (e.button === 1 || (e.button === 0 && (spaceRef.current || tool === "hand"))) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      panRef.current = { id: e.pointerId, at: local(e) };
      return;
    }
    if (!canEdit || e.target.closest(".note, .text-input")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const [x, y] = pt(e);
    if (tool === "text" || tool === "note") { tapRef.current = e.pointerId; return; }   // placed on pointer up
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === "pen" || tool === "eraser" || tool === "marker") {
      const data = { points: [[x, y]], color: tool === "eraser" ? "#ffffff" : color, size: tool === "eraser" ? size * 4 : size };
      if (tool === "pen" && dash !== "solid") data.dash = dash;
      if (tool === "marker") { data.size = Math.max(14, size * 3); data.alpha = 0.35; }
      mineRef.current = { type: "stroke", data };
    } else {
      // an arrow is stored as a line with arrow: true, so the server only sees known kinds
      const data = { kind: tool === "arrow" ? "line" : tool, x1: x, y1: y, x2: x, y2: y, color, size };
      if (tool === "arrow") data.arrow = true;
      if (dash !== "solid") data.dash = dash;
      if (fill !== "none" && (tool === "rect" || tool === "ellipse")) data.fill = fill;
      mineRef.current = { type: "shape", data };
    }
    sentPoints.current = 0;
    sendLive(true);
    draw();
  };

  const onMove = (e) => {
    const touches = touchesRef.current;
    if (touches.has(e.pointerId)) {
      const [a0, b0] = [...touches.values()];
      touches.set(e.pointerId, local(e));
      if (pinchRef.current) {
        if (!b0) return;
        const [a1, b1] = [...touches.values()];
        const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        const m0 = mid(a0, b0), m1 = mid(a1, b1);
        panBy(m1[0] - m0[0], m1[1] - m0[1]);
        zoomAt(dist(a1, b1) / dist(a0, b0), m1[0], m1[1]);
        return;
      }
    }
    const pan = panRef.current;
    if (pan && pan.id === e.pointerId) {
      const at = local(e);
      panBy(at[0] - pan.at[0], at[1] - pan.at[1]);
      pan.at = at;
      return;
    }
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
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < detail(1.5)) return;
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
    touchesRef.current.delete(e.pointerId);
    if (pinchRef.current) {
      if (!touchesRef.current.size) pinchRef.current = false;
      return;
    }
    if (panRef.current?.id === e.pointerId) { panRef.current = null; return; }
    if (tapRef.current === e.pointerId) {
      tapRef.current = null;
      if (!canEdit || e.type !== "pointerup") return;
      const [x, y] = pt(e);
      if (tool === "text") setTextBox({ x, y, value: "" });
      else if (tool === "note") createNote(x, y);
      return;
    }
    const m = mineRef.current;
    if (!m) return;
    mineRef.current = null;
    const d = m.data;
    if (m.type === "shape" && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < detail(3)) {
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

  const doExport = () => exportPng(elementsRef.current, room?.name);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 2200);
  };

  const saveBoard = () => {
    const els = elementsRef.current.map(({ type, data }) => ({ type, data }));
    const blob = new Blob([JSON.stringify({ app: "boardly", version: 1, elements: els }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(room?.name || "board").replace(/[^\w-]+/g, "_")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast("Board saved as JSON");
  };

  // Open adds the file's items to this board (it does not replace what is there).
  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !canEdit) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const list = Array.isArray(parsed) ? parsed : parsed.elements;
        const ok = (Array.isArray(list) ? list : []).filter(
          (x) => x && ["stroke", "shape", "text", "note"].includes(x.type) && x.data && typeof x.data === "object");
        if (!ok.length) return showToast("Invalid board file");
        if (ok.length > 1000) return showToast("File has too many items (max 1000)");
        let added = 0;
        for (const x of ok) if (await addEl(x.type, x.data)) added++;
        showToast(`Added ${added} items to the board`);
      } catch { showToast("Could not read board file"); }
    };
    reader.readAsText(file);
  };

  const shareBoard = async () => {
    const url = room?.code ? `${window.location.origin}/join/${room.code}` : window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: room?.name || "Boardly board", url }); return; }
      catch { /* cancelled or unsupported: fall back to copying */ }
    }
    try { await navigator.clipboard.writeText(url); showToast("Share link copied"); }
    catch { showToast("Could not copy link"); }
  };

  const embedBoard = async () => {
    const code = `<iframe src="${window.location.href}" width="100%" height="600" style="border:0;" allowfullscreen></iframe>`;
    try { await navigator.clipboard.writeText(code); showToast("Embed link copied"); }
    catch { showToast("Could not copy embed link"); }
  };

  // Clears every element through the existing element:delete event (no server change needed).
  const clearBoard = () => {
    elementsRef.current.forEach((el) => emit("element:delete", el._id));
    setEls([]);
    undoRef.current = []; redoRef.current = [];
    bump((n) => n + 1);
    setConfirmClear(false);
  };

  useEffect(() => {
    if (!confirmClear) return;
    const onKey = (e) => { if (e.key === "Escape") setConfirmClear(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmClear]);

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
        <div className="tb-left">
          <BoardMenu theme={theme} setTheme={setTheme} canEdit={canEdit}
            onPeople={() => setPanel(true)} onSave={saveBoard} onOpen={() => fileInputRef.current?.click()}
            onShare={shareBoard} onEmbed={embedBoard}
            onClear={() => setConfirmClear(true)} onLogout={logout} />
          <span className="brand">Boardly</span>
          <h1 className="ellipsis">{room?.name || "Loading..."}</h1>
          <span className={`status ${status}`} role="status">
            {status === "live" ? "● Live" : status === "offline" ? "● Offline, reconnecting" : status === "error" ? "● Error" : "● Connecting"}
          </span>
        </div>
        <div className="tb-right">
          <div className="presence" aria-label={`${peopleLabel} here`}>
            {presence.slice(0, 6).map((u) => (
              <span key={u.id} className="avatar" style={{ background: colorFor(u.name) }} title={u.name}>
                {u.name[0]?.toUpperCase()}
              </span>
            ))}
            {presence.length > 6 && <span className="avatar more">+{presence.length - 6}</span>}
          </div>
          <button className="tb-share" onClick={() => setPanel((v) => !v)} aria-expanded={panel}>Share & members</button>
        </div>
      </header>

      {!canEdit && role && (
        <div className="banner" role="status">View only: you can watch this board but not edit it.</div>
      )}
      {error && status !== "error" && <div className="banner error" role="alert">{error}</div>}
      {status === "error" && room && <div className="banner error" role="alert">{error}</div>}

      <Toolbar tool={tool} setTool={setTool} color={color} setColor={setColor} size={size} setSize={setSize}
        dash={dash} setDash={setDash} fill={fill} setFill={setFill}
        canEdit={canEdit} undo={undo} redo={redo}
        canUndo={undoRef.current.length > 0} canRedo={redoRef.current.length > 0}
        onExport={doExport}
        zoom={cam.zoom} onZoomIn={() => zoomAt(1.25)} onZoomOut={() => zoomAt(0.8)} onZoomReset={resetView}
        onFitContent={fitContent} />

      {/* the canvas fills the window; .stage is the W x H area that notes, text and cursors are placed in */}
      <div ref={wrapRef} className={`stage-wrap tool-${canEdit ? tool : "none"}${spaceDown ? " panning" : ""}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onPointerEnter={() => { overRef.current = true; }} onPointerLeave={() => { overRef.current = false; }}>
        <canvas ref={canvasRef} className="board-canvas" role="img" aria-label="Shared whiteboard canvas" />

        <div className="stage" style={{ left: cam.x, top: cam.y, width: W * cam.s, height: H * cam.s }}>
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

      <input ref={fileInputRef} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={onFile} />
      {toast && <div className="rb-toast" role="status">{toast}</div>}

      {confirmClear && (
        <div className="rb-modal-overlay" onClick={() => setConfirmClear(false)}>
          <div className="rb-modal" role="dialog" aria-modal="true" aria-labelledby="rb-clear-title"
            onClick={(e) => e.stopPropagation()}>
            <h3 id="rb-clear-title">Clear Canvas?</h3>
            <p>This will erase all drawings and sticky notes from the board for everyone connected. This cannot be undone.</p>
            <div className="rb-modal-actions">
              <button autoFocus onClick={() => setConfirmClear(false)}>Cancel</button>
              <button className="rb-danger" onClick={clearBoard}>Yes, Clear All</button>
            </div>
          </div>
        </div>
      )}

      {panel && room && (
        <SharePanel room={room} role={role} onClose={() => setPanel(false)}
          onChanged={() => api(`/api/rooms/${id}`).then((r) => setRoom(r.room)).catch(() => {})} />
      )}

      {sock && <ChatPanel socket={sock} />}
    </div>
  );
}