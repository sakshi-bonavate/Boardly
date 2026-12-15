export function applyDashStyle(ctx, strokeStyle) {
  if (strokeStyle === "dashed") {
    ctx.setLineDash([10, 10]);
  } else if (strokeStyle === "dotted") {
    ctx.setLineDash([3, 6]);
  } else {
    ctx.setLineDash([]);
  }
}

export function drawArrow(ctx, fromX, fromY, toX, toY) {
  const headLength = 15;
  const dx = toX - fromX;
  const dy = toY - fromY;
  const angle = Math.atan2(dy, dx);

  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLength * Math.cos(angle - Math.PI / 6),
    toY - headLength * Math.sin(angle - Math.PI / 6)
  );
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLength * Math.cos(angle + Math.PI / 6),
    toY - headLength * Math.sin(angle + Math.PI / 6)
  );
  ctx.stroke();
}

const LIGHT_CANVAS_BG = "#ffffff";
const DARK_CANVAS_BG = "#111827";

function resolveThemeColor(rawColor, theme) {
  const color = rawColor || "#000000";
  if (theme !== "dark") return color;
  const lower = String(color).toLowerCase();
  if (lower === "#000000" || lower === "black" || lower === "#0f172a") {
    return "#f8fafc";
  }
  return color;
}

export function drawElement(ctx, el, theme = "light") {
  if (!el || !el.type) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalCompositeOperation = "source-over";
  const inkColor = resolveThemeColor(el.color, theme);

  if (el.type === "rectangle") {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = el.strokeWidth || 2;
    applyDashStyle(ctx, el.strokeStyle);
    ctx.strokeRect(el.x, el.y, el.width, el.height);
  } else if (el.type === "triangle") {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = el.strokeWidth || 2;
    applyDashStyle(ctx, el.strokeStyle);
    ctx.beginPath();
    ctx.moveTo(el.x + el.width / 2, el.y);
    ctx.lineTo(el.x + el.width, el.y + el.height);
    ctx.lineTo(el.x, el.y + el.height);
    ctx.closePath();
    ctx.stroke();
  } else if (el.type === "heart") {
    const w = el.width;
    const h = el.height;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = el.strokeWidth || 2;
    applyDashStyle(ctx, el.strokeStyle);
    ctx.beginPath();
    ctx.moveTo(el.x + w * 0.5, el.y + h * 0.28);
    ctx.bezierCurveTo(
      el.x + w * 0.35,
      el.y,
      el.x,
      el.y + h * 0.1,
      el.x,
      el.y + h * 0.38
    );
    ctx.bezierCurveTo(
      el.x,
      el.y + h * 0.65,
      el.x + w * 0.32,
      el.y + h * 0.82,
      el.x + w * 0.5,
      el.y + h * 0.95
    );
    ctx.bezierCurveTo(
      el.x + w * 0.68,
      el.y + h * 0.82,
      el.x + w,
      el.y + h * 0.65,
      el.x + w,
      el.y + h * 0.38
    );
    ctx.bezierCurveTo(
      el.x + w,
      el.y + h * 0.1,
      el.x + w * 0.65,
      el.y,
      el.x + w * 0.5,
      el.y + h * 0.28
    );
    ctx.closePath();
    ctx.stroke();
  } else if (el.type === "circle") {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = el.strokeWidth || 2;
    applyDashStyle(ctx, el.strokeStyle);
    ctx.beginPath();
    ctx.arc(el.x, el.y, el.radius || 0, 0, 2 * Math.PI);
    ctx.stroke();
  } else if (el.type === "line") {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = el.strokeWidth || 2;
    applyDashStyle(ctx, el.strokeStyle);
    ctx.beginPath();
    ctx.moveTo(el.x, el.y);
    ctx.lineTo(el.toX, el.toY);
    ctx.stroke();
  } else if (el.type === "arrow") {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = el.strokeWidth || 2;
    applyDashStyle(ctx, el.strokeStyle);
    drawArrow(ctx, el.x, el.y, el.toX, el.toY);
  } else if (el.type === "pen" || el.type === "brush" || el.type === "eraser") {
    if (Array.isArray(el.points) && el.points.length > 0) {
      ctx.strokeStyle =
        el.type === "eraser"
          ? theme === "dark"
            ? DARK_CANVAS_BG
            : LIGHT_CANVAS_BG
          : inkColor;
      ctx.lineWidth = el.strokeWidth || (el.type === "eraser" ? 12 : 2);
      applyDashStyle(ctx, el.type === "eraser" ? "solid" : el.strokeStyle);
      ctx.beginPath();
      ctx.moveTo(el.points[0].x, el.points[0].y);
      if (el.points.length === 1) {
        ctx.lineTo(el.points[0].x + 0.01, el.points[0].y + 0.01);
      } else {
        for (let i = 1; i < el.points.length; i += 1) {
          ctx.lineTo(el.points[i].x, el.points[i].y);
        }
      }
      ctx.stroke();
    }
  } else if (el.type === "text") {
    const fontSize = el.fontSize || 24;
    ctx.fillStyle = resolveThemeColor(el.color || "#0f172a", theme);
    ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
    ctx.textBaseline = "top";
    ctx.setLineDash([]);
    ctx.fillText(el.text || "", el.x, el.y);
  }

  ctx.restore();
}

export function redrawCanvas(canvas, elements, preview = null, options = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const {
    panOffset = { x: 0, y: 0 },
    selectedElementId = null,
    theme = "light",
  } = options;

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = theme === "dark" ? DARK_CANVAS_BG : LIGHT_CANVAS_BG;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  ctx.save();
  ctx.translate(panOffset.x || 0, panOffset.y || 0);

  if (Array.isArray(elements)) {
    for (const el of elements) {
      drawElement(ctx, el, theme);
    }
  }

  if (Array.isArray(preview)) {
    for (const p of preview) {
      if (p) drawElement(ctx, p, theme);
    }
  } else if (preview) {
    drawElement(ctx, preview, theme);
  }

  if (selectedElementId && Array.isArray(elements)) {
    const selected = elements.find((el) => el.id === selectedElementId);
    const bounds = selected ? getElementBounds(selected) : null;
    if (bounds) {
      const pad = 8;
      const bx = bounds.x - pad;
      const by = bounds.y - pad;
      const bw = bounds.width + pad * 2;
      const bh = bounds.height + pad * 2;

      ctx.save();
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffffff";
      const handleSize = 7;
      const corners = [
        [bx, by],
        [bx + bw, by],
        [bx, by + bh],
        [bx + bw, by + bh],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillRect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize);
        ctx.strokeRect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize);
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

export function getElementBounds(el) {
  if (!el || !el.type) return null;

  if (el.type === "rectangle" || el.type === "triangle" || el.type === "heart") {
    const minX = Math.min(el.x, el.x + el.width);
    const minY = Math.min(el.y, el.y + el.height);
    return {
      x: minX,
      y: minY,
      width: Math.abs(el.width),
      height: Math.abs(el.height),
    };
  }

  if (el.type === "circle") {
    const r = el.radius || 0;
    return { x: el.x - r, y: el.y - r, width: r * 2, height: r * 2 };
  }

  if (el.type === "arrow" || el.type === "line") {
    const minX = Math.min(el.x, el.toX);
    const minY = Math.min(el.y, el.toY);
    return {
      x: minX,
      y: minY,
      width: Math.max(8, Math.abs(el.toX - el.x)),
      height: Math.max(8, Math.abs(el.toY - el.y)),
    };
  }

  if (el.type === "text") {
    const size = el.fontSize || 24;
    const width = Math.max(40, (el.text || "").length * size * 0.6);
    return { x: el.x, y: el.y, width, height: size * 1.25 };
  }

  if (el.type === "pen" || el.type === "brush") {
    if (!Array.isArray(el.points) || el.points.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of el.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(8, maxX - minX),
      height: Math.max(8, maxY - minY),
    };
  }

  return null;
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function isPointInElement(el, px, py) {
  if (!el || !el.type) return false;
  const pad = 10;

  if (el.type === "rectangle" || el.type === "triangle" || el.type === "heart") {
    const minX = Math.min(el.x, el.x + el.width);
    const maxX = Math.max(el.x, el.x + el.width);
    const minY = Math.min(el.y, el.y + el.height);
    const maxY = Math.max(el.y, el.y + el.height);
    return (
      px >= minX - pad &&
      px <= maxX + pad &&
      py >= minY - pad &&
      py <= maxY + pad
    );
  }

  if (el.type === "circle") {
    const dist = Math.hypot(px - el.x, py - el.y);
    return dist <= (el.radius || 0) + pad;
  }

  if (el.type === "arrow" || el.type === "line") {
    return pointToSegmentDist(px, py, el.x, el.y, el.toX, el.toY) <= pad;
  }

  if (el.type === "text") {
    const size = el.fontSize || 24;
    const approxWidth = Math.max(40, (el.text || "").length * size * 0.6);
    return (
      px >= el.x - pad &&
      px <= el.x + approxWidth + pad &&
      py >= el.y - pad &&
      py <= el.y + size * 1.3 + pad
    );
  }

  if (el.type === "pen" || el.type === "brush") {
    if (!Array.isArray(el.points) || el.points.length === 0) return false;
    const hitDist = pad + Math.max(4, (el.strokeWidth || 2) / 2);
    if (el.points.length === 1) {
      return Math.hypot(px - el.points[0].x, py - el.points[0].y) <= hitDist;
    }
    for (let i = 0; i < el.points.length - 1; i += 1) {
      if (
        pointToSegmentDist(
          px,
          py,
          el.points[i].x,
          el.points[i].y,
          el.points[i + 1].x,
          el.points[i + 1].y
        ) <= hitDist
      ) {
        return true;
      }
    }
  }

  return false;
}

export function findElementAt(elements, x, y) {
  if (!Array.isArray(elements)) return null;
  for (let i = elements.length - 1; i >= 0; i -= 1) {
    if (isPointInElement(elements[i], x, y)) {
      return elements[i];
    }
  }
  return null;
}

export function translateElement(el, dx, dy) {
  if (!el) return el;
  if (el.type === "pen" || el.type === "brush" || el.type === "eraser") {
    return {
      ...el,
      points: (el.points || []).map((pt) => ({
        x: pt.x + dx,
        y: pt.y + dy,
      })),
    };
  }
  if (el.type === "arrow" || el.type === "line") {
    return {
      ...el,
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      toX: Math.round(el.toX + dx),
      toY: Math.round(el.toY + dy),
    };
  }
  return {
    ...el,
    x: Math.round(el.x + dx),
    y: Math.round(el.y + dy),
  };
}

export function serializeBoardElements(canvasElements, notes, images = []) {
  const safeCanvas = Array.isArray(canvasElements) ? canvasElements : [];
  const safeNotes = Array.isArray(notes) ? notes : [];
  const safeImages = Array.isArray(images) ? images : [];

  const noteElements = safeNotes.map((note) => ({
    id: note.id,
    type: "sticky-note",
    x: Math.round(note.x),
    y: Math.round(note.y),
    width: Math.round(note.width || 220),
    height: Math.round(note.height || 190),
    text: note.text || "",
    backgroundColor: note.color || "yellow",
  }));

  const imageElements = safeImages.map((img) => ({
    id: img.id,
    type: "image",
    x: Math.round(img.x),
    y: Math.round(img.y),
    width: Math.round(img.width || 300),
    height: Math.round(img.height || 220),
    src: img.src,
    name: img.name || "Image",
  }));

  return [...safeCanvas, ...imageElements, ...noteElements];
}

export function splitBoardElements(elements) {
  const safeElements = Array.isArray(elements) ? elements : [];
  const canvasElements = [];
  const notes = [];
  const images = [];

  for (const el of safeElements) {
    if (!el || !el.type) continue;
    if (el.type === "sticky-note") {
      notes.push({
        id:
          el.id ||
          `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        x: typeof el.x === "number" ? el.x : 100,
        y: typeof el.y === "number" ? el.y : 100,
        width: typeof el.width === "number" ? el.width : 220,
        height: typeof el.height === "number" ? el.height : 190,
        text: el.text || "",
        color: el.backgroundColor || el.color || "yellow",
        zIndex: 10 + notes.length,
        autoFocus: false,
      });
    } else if (el.type === "image" && el.src) {
      images.push({
        id:
          el.id ||
          `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        x: typeof el.x === "number" ? el.x : 120,
        y: typeof el.y === "number" ? el.y : 120,
        width: typeof el.width === "number" ? el.width : 300,
        height: typeof el.height === "number" ? el.height : 220,
        src: el.src,
        name: el.name || "Image",
        zIndex: 6 + images.length,
      });
    } else {
      canvasElements.push(el);
    }
  }

  return { canvasElements, notes, images };
}
