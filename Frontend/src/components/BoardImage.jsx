import { startBoxInteraction } from "../utils/boardBox";
import "./BoardImage.css";

const RESIZE_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

function BoardImage({
  item,
  isSelected,
  boardRef,
  panOffset = { x: 0, y: 0 },
  readOnly = false,
  onSelect,
  onUpdate,
  onDelete,
}) {
  const handleStart = (mode, handle = null) => (e) => {
    if (readOnly) return;
    startBoxInteraction({
      event: e,
      mode,
      handle,
      item,
      boardRef,
      panOffset,
      minWidth: 80,
      minHeight: 80,
      onSelect,
      onUpdate,
    });
  };

  return (
    <div
      className={`board-image-item ${isSelected ? "selected" : ""}`}
      style={{
        left: `${item.x + (panOffset.x || 0)}px`,
        top: `${item.y + (panOffset.y || 0)}px`,
        width: `${item.width}px`,
        height: `${item.height}px`,
        zIndex: item.zIndex || 8,
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect?.(item.id);
        handleStart("move")(e);
      }}
    >
      <img
        src={item.src}
        alt={item.name || "Board image"}
        className="board-image-el"
        draggable={false}
      />

      {!readOnly && (
        <>
          <button
            type="button"
            className="board-image-delete"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDelete?.(item.id);
            }}
            title="Remove image"
            aria-label="Remove image"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>

          {RESIZE_HANDLES.map((dir) => (
            <div
              key={dir}
              className={`sticky-resize-handle handle-${dir}`}
              onPointerDown={handleStart("resize", dir)}
              title="Drag to resize"
            />
          ))}
        </>
      )}
    </div>
  );
}

export default BoardImage;
