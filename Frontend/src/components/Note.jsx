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

  return (
    <div className="note" style={{
      left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`,
      width: `${(NOTE_W / W) * 100}%`, height: `${(NOTE_H / H) * 100}%`, background: color,
    }}>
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
