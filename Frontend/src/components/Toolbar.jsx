import { useEffect, useState } from "react";
import {
  Maximize, Hand, Pencil, Highlighter, Minus, MoveRight, Square, Circle, Type, StickyNote, Eraser,
  RotateCcw, RotateCw, Download, SlidersHorizontal, ChevronLeft, ChevronRight, ZoomIn, ZoomOut,
  Timer, Smile, Eye, EyeOff, Expand, MessageSquare, Share2, Grid3x3, PartyPopper, HelpCircle,
} from "lucide-react";
import "./Toolbar.css";

// ids must match Board.jsx (arrow and marker are handled there)
const TOOLS = [
  { id: "hand", label: "Hand (pan)", hot: "g", Icon: Hand },
  { id: "pen", label: "Pen", hot: "p", Icon: Pencil },
  { id: "marker", label: "Highlighter", hot: "h", Icon: Highlighter },
  { id: "line", label: "Line", hot: "l", Icon: Minus },
  { id: "arrow", label: "Arrow", hot: "a", Icon: MoveRight },
  { id: "rect", label: "Rectangle", hot: "r", Icon: Square },
  { id: "ellipse", label: "Ellipse", hot: "o", Icon: Circle },
  { id: "text", label: "Text", hot: "t", Icon: Type },
  { id: "note", label: "Sticky note", hot: "n", Icon: StickyNote },
  { id: "eraser", label: "Eraser", hot: "e", Icon: Eraser },
];
const GAP_BEFORE = new Set(["line", "text", "eraser"]);
const FILLABLE = new Set(["rect", "ellipse"]);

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

export default function Toolbar({ tool, setTool, color, setColor, size, setSize, dash, setDash, fill, setFill,
  canEdit, undo, redo, canUndo, canRedo, onExport,
  zoom, onZoomIn, onZoomOut, onZoomReset, onFitContent }) {
  const [showProps, setShowProps] = useState(true);
  const [menu, setMenu] = useState(null);      // "timer" | "react" | null
  const [seconds, setSeconds] = useState(0);
  const [focus, setFocus] = useState(false);
  const [floating, setFloating] = useState([]);

  // countdown timer
  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  const toggleMenu = (name) => setMenu((m) => (m === name ? null : name));
  const react = (emoji) =>
    setFloating((f) => [...f, { key: Date.now() + Math.random(), emoji }]);
  const fullScreen = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();

  // single-letter shortcuts
  useEffect(() => {
    if (!canEdit) return;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return;
      const hit = TOOLS.find((x) => x.hot === e.key.toLowerCase());
      if (hit) setTool(hit.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, setTool]);

  const pct = ((size - 1) / 29) * 100;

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
        <button className="rb-btn" title="Confetti" aria-label="Confetti"
          onClick={() => ["🎉", "✨", "🎊"].forEach((e, i) => setTimeout(() => react(e), i * 150))}>
          <PartyPopper size={18} />
        </button>
        <button className="rb-btn" title="Shortcuts" aria-label="Shortcuts"
          onClick={() => alert(TOOLS.map((t) => `${t.hot.toUpperCase()}: ${t.label}`).join("\n"))}>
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
              onClick={() => setTool(id)}>
              <Icon size={18} />
              <span className="rb-hot" aria-hidden="true">{hot.toUpperCase()}</span>
            </button>
          </span>
        ))}
      </div>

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