import { useEffect, useRef } from "react";
import { startBoxInteraction } from "../utils/boardBox";
import "./StickyNote.css";

const NOTE_COLORS = [
  { id: "yellow", bg: "#fef08a", header: "#fde047", border: "#eab308" },
  { id: "mint", bg: "#bbf7d0", header: "#86efac", border: "#22c55e" },
  { id: "sky", bg: "#bae6fd", header: "#7dd3fc", border: "#0ea5e9" },
  { id: "pink", bg: "#fbcfe8", header: "#f9a8d4", border: "#ec4899" },
  { id: "lavender", bg: "#ddd6fe", header: "#c4b5fd", border: "#8b5cf6" },
];

const RESIZE_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

function StickyNote({
  note,
  isSelected,
  boardRef,
  panOffset = { x: 0, y: 0 },
  onSelect,
  onUpdate,
  onDelete,
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    if (note.autoFocus && textareaRef.current) {
      textareaRef.current.focus();
      onUpdate(note.id, { autoFocus: false });
    }
  }, [note.autoFocus, note.id, onUpdate]);

  const handleInteraction = (mode, handle = null) => (e) => {
    startBoxInteraction({
      event: e,
      mode,
      handle,
      item: note,
      boardRef,
      panOffset,
      minWidth: 150,
      minHeight: 120,
      onSelect,
      onUpdate,
    });
  };

  const theme = NOTE_COLORS.find((c) => c.id === note.color) || NOTE_COLORS[0];

  return (
    <div
      className={`sticky-note ${isSelected ? "selected" : ""}`}
      style={{
        left: `${note.x + (panOffset.x || 0)}px`,
        top: `${note.y + (panOffset.y || 0)}px`,
        width: `${note.width}px`,
        height: `${note.height}px`,
        zIndex: note.zIndex,
        backgroundColor: theme.bg,
        borderColor: isSelected ? "#3b82f6" : theme.border,
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect(note.id);
      }}
    >
      <div
        className="sticky-note-header"
        style={{ backgroundColor: theme.header }}
        onPointerDown={handleInteraction("move")}
        title="Drag to move"
      >
        <div className="sticky-note-grip" aria-hidden="true">
          <i className="fa-solid fa-grip-lines"></i>
        </div>

        <div
          className="sticky-note-colors"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {NOTE_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`sticky-color-dot ${note.color === c.id ? "active" : ""}`}
              style={{ backgroundColor: c.bg, borderColor: c.border }}
              onClick={() => onUpdate(note.id, { color: c.id })}
              title={`Color: ${c.id}`}
              aria-label={`Set note color ${c.id}`}
            />
          ))}
        </div>

        <button
          type="button"
          className="sticky-delete-btn"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onDelete(note.id)}
          title="Delete note"
          aria-label="Delete sticky note"
        >
          <i className="fa-solid fa-xmark"></i>
        </button>
      </div>

      <textarea
        ref={textareaRef}
        className="sticky-note-text"
        value={note.text}
        placeholder="Write a note..."
        onChange={(e) => onUpdate(note.id, { text: e.target.value })}
        onFocus={() => onSelect(note.id)}
      />

      {RESIZE_HANDLES.map((dir) => (
        <div
          key={dir}
          className={`sticky-resize-handle handle-${dir}`}
          onPointerDown={handleInteraction("resize", dir)}
          title="Drag to resize"
        />
      ))}
    </div>
  );
}

export default StickyNote;
