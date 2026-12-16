import { useEffect, useRef } from "react";
import { W, H, NOTE_W, NOTE_H, NOTE_COLORS } from "../canvasUtils";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Sticky note: drag by the header, edit text, pick a colour, delete.
export default function Note({ el, canEdit, autoFocus, onLive, onCommit, onDelete }) {
  const { x, y, text, color } = el.data;
  const drag = useRef(null);
  const before = useRef(null);
  const ta = useRef(null);

  useEffect(() => { if (autoFocus && ta.current) ta.current.focus(); }, [autoFocus]);

  const down = (e) => {
    if (!canEdit) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      sx: e.clientX, sy: e.clientY, ox: x, oy: y, before: el.data, moved: false,
      rect: e.currentTarget.closest(".stage").getBoundingClientRect(),
    };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const nx = clamp(d.ox + ((e.clientX - d.sx) * W) / d.rect.width, 0, W - NOTE_W);
    const ny = clamp(d.oy + ((e.clientY - d.sy) * H) / d.rect.height, 0, H - NOTE_H);
    d.moved = true;
    d.last = { ...d.before, x: Math.round(nx), y: Math.round(ny) };
    onLive(el._id, d.last);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) onCommit(el._id, d.before, d.last);
  };

  const recolor = (c) => onCommit(el._id, el.data, { ...el.data, color: c });

  // cream paper, lightly tinted by the chosen colour
  const paperBg = `color-mix(in srgb, ${color} 26%, #f6eedb)`;

  return (
    <div className="note" style={{
      left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`,
      width: `${(NOTE_W / W) * 100}%`, height: `${(NOTE_H / H) * 100}%`,
    }}>
      <span className="note-sheet" aria-hidden="true" />

      <span className="note-paper" aria-hidden="true" style={{ background: paperBg }}>
        <svg className="note-wash" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <filter id="note-soft" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="0.7" />
            </filter>
          </defs>
          <g filter="url(#note-soft)">
            <path d="M100 0 L70 0 C74 8 82 10 80 20 C78 28 90 30 100 34 Z" fill="#5f8f68" opacity=".7" />
            <path d="M100 26 C90 30 84 40 88 50 C80 58 74 70 80 80 C74 88 72 94 76 100 L100 100 Z" fill="#7fae7a" opacity=".6" />
            <path d="M100 18 C94 28 90 42 93 56 C86 68 84 82 90 100 L100 100 Z" fill="#9cc58a" opacity=".6" />
            <path d="M100 52 C95 60 94 72 97 82 C93 90 94 96 96 100 L100 100 Z" fill="#4f8560" opacity=".55" />
          </g>
        </svg>
      </span>

      <svg className="note-clip" viewBox="0 0 40 52" aria-hidden="true">
        <path d="M13 17 C12 3 28 3 27 17" fill="none" stroke="#b8902f" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M13 17 C12 3 28 3 27 17" fill="none" stroke="#f0d27a" strokeWidth="1.1" strokeLinecap="round" />
        <rect x="4" y="17" width="32" height="30" rx="2.5" fill="none" stroke="#b8902f" strokeWidth="2.8" />
        <rect x="4" y="17" width="32" height="30" rx="2.5" fill="none" stroke="#f0d27a" strokeWidth="1.2" />
        <rect x="10" y="23" width="20" height="24" rx="1.5" fill="none" stroke="#b8902f" strokeWidth="2.2" />
        <rect x="10" y="23" width="20" height="24" rx="1.5" fill="none" stroke="#f0d27a" strokeWidth=".9" />
      </svg>

      <div className="note-head" onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerCancel={up} style={{ cursor: canEdit ? "grab" : "default" }}>
        {canEdit && (
          <>
            <span className="note-colors">
              {NOTE_COLORS.map((c) => (
                <button key={c} aria-label={`Note colour ${c}`} style={{ background: c }}
                  onPointerDown={(e) => e.stopPropagation()} onClick={() => recolor(c)} />
              ))}
            </span>
            <button className="note-del" aria-label="Delete note"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => onDelete(el._id)}>×</button>
          </>
        )}
      </div>
      <textarea ref={ta} value={text} readOnly={!canEdit} aria-label="Sticky note text"
        placeholder={canEdit ? "Type here..." : ""}
        onFocus={() => { before.current = el.data; }}
        onChange={(e) => onLive(el._id, { ...el.data, text: e.target.value })}
        onBlur={() => {
          if (before.current && before.current.text !== el.data.text)
            onCommit(el._id, before.current, el.data);
          before.current = null;
        }} />
    </div>
  );
}