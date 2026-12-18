import { useEffect, useRef, useState } from "react";
import {
  Maximize, Hand, Pencil, Highlighter, Minus, MoveRight, Square, Circle, Type, StickyNote, Eraser,
  RotateCcw, RotateCw, Download, SlidersHorizontal, ChevronLeft, ChevronRight, ZoomIn, ZoomOut,
  Timer, Smile, Eye, EyeOff, Expand, MessageSquare, Share2, Grid3x3, PartyPopper, HelpCircle,
  MousePointer2, Shapes,
} from "lucide-react";
import "./Toolbar.css";

// ids must match Board.jsx (arrow, marker, select and poly:* are handled there)
const TOOLS = [
  { id: "select", label: "Select / Move", hot: "v", Icon: MousePointer2 },
  { id: "hand", label: "Hand (pan)", hot: "g", Icon: Hand },
  { id: "pen", label: "Pen", hot: "p", Icon: Pencil },
  { id: "marker", label: "Highlighter", hot: "h", Icon: Highlighter },
  { id: "line", label: "Line", hot: "l", Icon: Minus },
  { id: "arrow", label: "Arrow", hot: "a", Icon: MoveRight },
  { id: "text", label: "Text", hot: "t", Icon: Type },
  { id: "note", label: "Sticky note", hot: "n", Icon: StickyNote },
  { id: "eraser", label: "Eraser", hot: "e", Icon: Eraser },
];
const GAP_BEFORE = new Set(["line", "text", "eraser"]);
const FILLABLE = new Set(["rect", "ellipse"]);

// everything inside the Shapes menu
const SHAPE_ITEMS = [
  { id: "rect", label: "Rectangle", hot: "r", Icon: Square },
  { id: "ellipse", label: "Circle", hot: "o", Icon: Circle },
  { id: "poly:triangle", label: "Triangle", glyph: "△" },
  { id: "poly:diamond", label: "Diamond", glyph: "◇" },
  { id: "poly:pentagon", label: "Pentagon", glyph: "⬠" },
  { id: "poly:hexagon", label: "Hexagon", glyph: "⬡" },
  { id: "poly:star", label: "Star", glyph: "☆" },
  { id: "poly:heart", label: "Heart", glyph: "♡" },
  { id: "poly:rightArrow", label: "Block arrow", glyph: "➔" },
  { id: "poly:plus", label: "Plus", glyph: "✚" },
  { id: "poly:parallelogram", label: "Parallelogram", glyph: "▱" },
  { id: "poly:trapezoid", label: "Trapezoid", glyph: "⏢" },
];

//  Properties panel values
const COLORS = ["#000000", "#f472b6", "#fb923c", "#facc15", "#4ade80", "#22d3ee", "#60a5fa", "#818cf8", "#c084fc"];
const WIDTHS = [
  { value: 2, bar: 1.5, label: "Thin (2px)" },
  { value: 5, bar: 3, label: "Medium (5px)" },
  { value: 10, bar: 5, label: "Thick (10px)" },
];
const STYLES = [
  { id: "solid", label: "Solid", dash: undefined },
  { id: "dashed", label: "Dashed", dash: "5 4" },
  { id: "dotted", label: "Dotted", dash: "1.5 4" },
];
const FILLS = [{ id: "none", label: "Outline" }, { id: "semi", label: "Semi" }, { id: "solid", label: "Solid" }];
const EMOJIS = ["👍", "❤️", "🎉", "😂", "🔥"];
const CONFETTI = ["🎉", "✨", "🎊"];

export default function Toolbar({ tool, setTool, color, setColor, size, setSize, dash, setDash, fill, setFill,
  canEdit, undo, redo, canUndo, canRedo, onExport,
  zoom, onZoomIn, onZoomOut, onZoomReset, onFitContent, onReact }) {
  const [showProps, setShowProps] = useState(true);
  const [menu, setMenu] = useState(null);      // "timer" | "react" | null
  const [seconds, setSeconds] = useState(0);
  const [focus, setFocus] = useState(false);
  const [floating, setFloating] = useState([]);
  const [shapeOpen, setShapeOpen] = useState(false);
  const [shapePos, setShapePos] = useState({ left: 90, top: 100 });
  const shapeBtnRef = useRef(null);
  const shapeMenuRef = useRef(null);

  // countdown timer
  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  const toggleMenu = (name) => setMenu((m) => (m === name ? null : name));

  // just shows a floating emoji on this screen
  const showReaction = (emoji) =>
    setFloating((f) => [...f, { key: Date.now() + Math.random(), emoji }]);
  const showConfetti = () =>
    CONFETTI.forEach((e, i) => setTimeout(() => showReaction(e), i * 150));

  // my own reaction: show it here and tell everyone else on the board
  const react = (emoji) => {
    showReaction(emoji);
    onReact?.({ kind: "emoji", emoji });
  };
  const confetti = () => {
    showConfetti();
    onReact?.({ kind: "confetti" });
  };

  // reactions from other people (Board.jsx forwards them as a window event)
  useEffect(() => {
    const onRemote = (ev) => {
      const r = ev.detail || {};
      if (r.kind === "confetti") showConfetti();
      else if (r.emoji) showReaction(r.emoji);
    };
    window.addEventListener("boardly:reaction", onRemote);
    return () => window.removeEventListener("boardly:reaction", onRemote);
  }, []);

  const fullScreen = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();

  const openShapes = () => {
    const r = shapeBtnRef.current?.getBoundingClientRect();
    if (r) setShapePos({ left: r.right + 12, top: Math.max(70, Math.min(r.top - 8, window.innerHeight - 250)) });
    setShapeOpen((v) => !v);
  };

  // close the Shapes menu when clicking anywhere else
  useEffect(() => {
    if (!shapeOpen) return;
    const away = (e) => {
      if (shapeMenuRef.current?.contains(e.target) || shapeBtnRef.current?.contains(e.target)) return;
      setShapeOpen(false);
    };
    window.addEventListener("mousedown", away);
    return () => window.removeEventListener("mousedown", away);
  }, [shapeOpen]);

  // single-letter shortcuts
  useEffect(() => {
    if (!canEdit) return;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return;
      const k = e.key.toLowerCase();
      const hit = [...TOOLS, ...SHAPE_ITEMS].find((x) => x.hot === k);
      if (hit) setTool(hit.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, setTool]);

  const pct = ((size - 1) / 29) * 100;
  const shapeActive = tool === "rect" || tool === "ellipse" || tool.startsWith("poly:");
  const currentShape = SHAPE_ITEMS.find((s) => s.id === tool);

  return (
    <div className="rb-root">
      <div className="rb-extra">
        <button className="rb-btn" title="Chat" aria-label="Chat"
          onClick={() => document.querySelector(".chat-fab")?.click()}>
          <MessageSquare size={18} />
        </button>
        <button className="rb-btn" title="Share" aria-label="Share"
          onClick={() => document.querySelector(".tb-share")?.click()}>
          <Share2 size={18} />
        </button>
        <button className="rb-btn" title="Grid" aria-label="Grid"
          onClick={() => document.documentElement.classList.toggle("rb-grid")}>
          <Grid3x3 size={18} />
        </button>
        <button className="rb-btn" title="Confetti" aria-label="Confetti" onClick={confetti}>
          <PartyPopper size={18} />
        </button>
        <button className="rb-btn" title="Shortcuts" aria-label="Shortcuts"
          onClick={() => alert([...TOOLS, ...SHAPE_ITEMS].filter((t) => t.hot).map((t) => `${t.hot.toUpperCase()}: ${t.label}`).join("\n"))}>
          <HelpCircle size={18} />
        </button>
        <button className="rb-btn" title="Timer" aria-label="Timer" onClick={() => toggleMenu("timer")}>
          <Timer size={18} />
        </button>
        {seconds > 0 && (
          <button className="rb-time" title="Stop timer" onClick={() => setSeconds(0)}>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </button>
        )}
        <button className="rb-btn" title="Reactions" aria-label="Reactions" onClick={() => toggleMenu("react")}>
          <Smile size={18} />
        </button>
        <button className={`rb-btn ${focus ? "rb-on" : ""}`} title="Focus mode" aria-label="Focus mode"
          onClick={() => setFocus((v) => !v)}>
          {focus ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <button className="rb-btn" title="Full screen" aria-label="Full screen" onClick={fullScreen}>
          <Expand size={18} />
        </button>
      </div>

      {menu && (
        <div className="rb-drop">
          {menu === "timer"
            ? [1, 3, 5].map((m) => (
                <button key={m} className="rb-btn"
                  onClick={() => { setSeconds(m * 60); setMenu(null); }}>{m}m</button>
              ))
            : EMOJIS.map((e) => (
                <button key={e} className="rb-btn" onClick={() => react(e)}>{e}</button>
              ))}
        </div>
      )}

      {floating.map(({ key, emoji }) => (
        <span key={key} className="rb-float"
          onAnimationEnd={() => setFloating((f) => f.filter((x) => x.key !== key))}>
          {emoji}
        </span>
      ))}

      <div className="rb-bar" role="toolbar" aria-label="Drawing tools">
        {TOOLS.map(({ id, label, hot, Icon }) => (
          <span key={id} className="rb-slot">
            {GAP_BEFORE.has(id) && <span className="rb-sep" aria-hidden="true" />}
            <button className={`rb-btn ${tool === id ? "rb-on" : ""}`} disabled={!canEdit}
              aria-pressed={tool === id} aria-label={label} title={`${label} (${hot.toUpperCase()})`}
              onClick={() => { setTool(id); setShapeOpen(false); }}>
              <Icon size={18} />
              <span className="rb-hot" aria-hidden="true">{hot.toUpperCase()}</span>
            </button>
            {id === "arrow" && (
              <button ref={shapeBtnRef} className={`rb-btn ${shapeActive ? "rb-on" : ""}`} disabled={!canEdit}
                aria-label="Shapes" aria-expanded={shapeOpen} title="Shapes" onClick={openShapes}>
                {currentShape?.glyph
                  ? <span style={{ fontSize: 20, lineHeight: 1 }}>{currentShape.glyph}</span>
                  : currentShape?.Icon ? <currentShape.Icon size={18} /> : <Shapes size={18} />}
              </button>
            )}
          </span>
        ))}
      </div>

      {shapeOpen && canEdit && (
        <div ref={shapeMenuRef} role="menu" aria-label="Shapes"
          style={{
            position: "fixed", left: shapePos.left, top: shapePos.top, zIndex: 40, width: 214,
            display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, padding: 8,
            background: "var(--rb-card)", border: "1px solid var(--rb-line)", borderRadius: 14,
            boxShadow: "var(--rb-shadow-2)",
          }}>
          {SHAPE_ITEMS.map(({ id, label, Icon, glyph }) => (
            <button key={id} role="menuitem" title={label} aria-label={label}
              className={`rb-btn ${tool === id ? "rb-on" : ""}`}
              style={{ width: "100%", height: 42 }}
              onClick={() => { setTool(id); setShapeOpen(false); }}>
              {Icon ? <Icon size={19} /> : <span style={{ fontSize: 22, lineHeight: 1 }}>{glyph}</span>}
            </button>
          ))}
        </div>
      )}

      {canEdit && !focus && (
        <div className="rb-palette" role="group" aria-label="Colors">
          {COLORS.map((c) => (
            <button key={c} className={`rb-swatch ${color.toLowerCase() === c ? "rb-on" : ""}`}
              aria-label={`Color ${c}`} aria-pressed={color.toLowerCase() === c} onClick={() => setColor(c)}>
              <span className="rb-dot" style={{ background: c }} />
            </button>
          ))}
          <label className="rb-rainbow" title="Custom color">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)}
              aria-label="Choose custom color" />
          </label>
        </div>
      )}

      {canEdit && !focus && (showProps ? (
        <aside className="rb-panel" aria-label="Tool properties">
          <div className="rb-phead">
            <div className="rb-ptitle-wrap">
              <SlidersHorizontal size={14} className="rb-picon" />
              <span className="rb-ptitle">Properties</span>
            </div>
            <button className="rb-collapse" onClick={() => setShowProps(false)}
              aria-label="Collapse properties" title="Collapse properties"><ChevronLeft size={14} /></button>
          </div>

          <div className="rb-section">
            <span className="rb-title">Stroke width</span>
            <div className="rb-presets">
              {WIDTHS.map((w) => (
                <button key={w.value} className={`rb-preset ${size === w.value ? "rb-on" : ""}`}
                  aria-pressed={size === w.value} title={w.label} aria-label={w.label} onClick={() => setSize(w.value)}>
                  <span className="rb-linepreview" style={{ height: `${w.bar}px` }} />
                </button>
              ))}
            </div>
          </div>

          <div className="rb-section">
            <span className="rb-title">Stroke style</span>
            <div className="rb-presets">
              {STYLES.map((s) => (
                <button key={s.id} className={`rb-preset ${dash === s.id ? "rb-on" : ""}`}
                  aria-pressed={dash === s.id} title={s.label} aria-label={s.label} onClick={() => setDash(s.id)}>
                  <svg width="26" height="6" viewBox="0 0 26 6" aria-hidden="true">
                    <line x1="2" y1="3" x2="24" y2="3" stroke="currentColor" strokeWidth="2.2"
                      strokeLinecap="round" strokeDasharray={s.dash} />
                  </svg>
                </button>
              ))}
            </div>
          </div>

          <div className="rb-section">
            <div className="rb-brushhead">
              <span className="rb-title">Brush size</span>
              <span className="rb-badge">{size}px</span>
            </div>
            <input type="range" min="1" max="30" value={size} className="rb-slider" aria-label="Brush size"
              onChange={(e) => setSize(Number(e.target.value))}
              style={{ background: `linear-gradient(to right, #2563eb ${pct}%, var(--rb-track) ${pct}%)` }} />
          </div>

          {FILLABLE.has(tool) && (
            <div className="rb-section">
              <span className="rb-title">Shape fill</span>
              <div className="rb-presets">
                {FILLS.map((f) => (
                  <button key={f.id} className={`rb-fill ${fill === f.id ? "rb-on" : ""}`}
                    aria-pressed={fill === f.id} onClick={() => setFill(f.id)}>{f.label}</button>
                ))}
              </div>
            </div>
          )}
        </aside>
      ) : (
        <button className="rb-expand" onClick={() => setShowProps(true)}
          aria-label="Expand properties" title="Show properties">
          <SlidersHorizontal size={15} /><ChevronRight size={14} />
        </button>
      ))}

      <div className="rb-corner rb-zoom" role="group" aria-label="Zoom">
        <button className="rb-btn rb-zstep" onClick={onZoomOut} aria-label="Zoom out" title="Zoom out (Ctrl -)">
          <ZoomOut size={17} />
        </button>
        <button className="rb-btn rb-zlevel" onClick={onZoomReset} title="Fit board to screen (Ctrl 0)">
          {Math.round(zoom * 100)}%
        </button>
        <button className="rb-btn rb-zstep" onClick={onZoomIn} aria-label="Zoom in" title="Zoom in (Ctrl +)">
          <ZoomIn size={17} />
        </button>
        <button className="rb-btn" onClick={onFitContent} aria-label="Fit to content" title="Fit to content">
          <Maximize size={17} />
        </button>
      </div>

      <div className="rb-corner rb-left">
        <button className="rb-btn" disabled={!canEdit || !canUndo} onClick={undo}
          aria-label="Undo" title="Undo (Ctrl+Z)"><RotateCcw size={17} /></button>
        <button className="rb-btn" disabled={!canEdit || !canRedo} onClick={redo}
          aria-label="Redo" title="Redo (Ctrl+Y)"><RotateCw size={17} /></button>
      </div>

      <div className="rb-corner rb-right">
        <button className="rb-btn" onClick={onExport} aria-label="Export PNG" title="Export as PNG">
          <Download size={17} />
        </button>
      </div>
    </div>
  );
}