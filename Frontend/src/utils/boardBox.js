export function startBoxInteraction({
  event,
  mode,
  handle = null,
  item,
  boardRef,
  panOffset = { x: 0, y: 0 },
  minWidth = 100,
  minHeight = 80,
  onSelect,
  onUpdate,
}) {
  event.stopPropagation();
  event.preventDefault();
  onSelect?.(item.id);

  const startX = event.clientX;
  const startY = event.clientY;
  const originX = item.x;
  const originY = item.y;
  const originW = item.width;
  const originH = item.height;

  const getBoardBounds = () => {
    const board = boardRef.current;
    if (!board) return { width: window.innerWidth, height: window.innerHeight };
    return { width: board.clientWidth, height: board.clientHeight };
  };

  const handlePointerMove = (moveEvent) => {
    const dx = moveEvent.clientX - startX;
    const dy = moveEvent.clientY - startY;
    const bounds = getBoardBounds();

    if (mode === "move") {
      const minX = -panOffset.x;
      const maxX = Math.max(minX, bounds.width - originW - panOffset.x);
      const minY = -panOffset.y;
      const maxY = Math.max(minY, bounds.height - originH - panOffset.y);
      onUpdate(item.id, {
        x: Math.round(Math.max(minX, Math.min(originX + dx, maxX))),
        y: Math.round(Math.max(minY, Math.min(originY + dy, maxY))),
      });
      return;
    }

    if (mode === "resize" && handle) {
      let nextX = originX;
      let nextY = originY;
      let nextW = originW;
      let nextH = originH;

      if (handle.includes("e")) {
        nextW = Math.max(
          minWidth,
          Math.min(originW + dx, bounds.width - originX - panOffset.x)
        );
      }
      if (handle.includes("s")) {
        nextH = Math.max(
          minHeight,
          Math.min(originH + dy, bounds.height - originY - panOffset.y)
        );
      }
      if (handle.includes("w")) {
        const maxLeft = originX + originW - minWidth;
        nextX = Math.max(-panOffset.x, Math.min(originX + dx, maxLeft));
        nextW = originX + originW - nextX;
      }
      if (handle.includes("n")) {
        const maxTop = originY + originH - minHeight;
        nextY = Math.max(-panOffset.y, Math.min(originY + dy, maxTop));
        nextH = originY + originH - nextY;
      }

      onUpdate(item.id, {
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: Math.round(nextW),
        height: Math.round(nextH),
      });
    }
  };

  const handlePointerUp = () => {
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
  };

  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
}
