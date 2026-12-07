// Logical board units. Every client draws in these units; W x H is the area shown
// at 100% zoom, and the board carries on beyond it in every direction.
export const W = 1600;
export const H = 900;
export const NOTE_W = 200;
export const NOTE_H = 160;
export const NOTE_COLORS = ["#fff176", "#ffab91", "#a5d6a7", "#81d4fa", "#ce93d8"];

function dashFor(d) {
  const s = d.size || 2;
  if (d.dash === "dashed") return [Math.max(10, s * 3), Math.max(8, s * 2.5)];
  if (d.dash === "dotted") return [0.1, Math.max(6, s * 2.2)];
  return [];
}

export function drawElement(ctx, el) {
  const d = el.data;
  if (!d) return;
  ctx.save();
  ctx.strokeStyle = d.color;
  ctx.fillStyle = d.color;
  ctx.lineWidth = d.size || 2;
  ctx.lineCap = d.alpha ? "square" : "round";   // highlighter strokes are flat-ended
  ctx.lineJoin = "round";
  ctx.globalAlpha = d.alpha ?? 1;

  if (el.type === "stroke") {
    const p = d.points;
    if (p && p.length) {
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      if (p.length === 1) ctx.lineTo(p[0][0] + 0.01, p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.setLineDash(dashFor(d));
      ctx.stroke();
    }
  } else if (el.type === "shape") {
    const { x1, y1, x2, y2 } = d;
    const closed = d.kind === "rect" || d.kind === "ellipse";
    ctx.beginPath();
    if (d.kind === "rect") ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    else if (d.kind === "ellipse")
      ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
    else { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    if (closed && d.fill) {
      ctx.save();
      ctx.globalAlpha = d.fill === "semi" ? 0.25 : 1;
      ctx.fill();
      ctx.restore();
    }
    ctx.setLineDash(dashFor(d));
    ctx.stroke();
    if (d.arrow && !closed) {
      ctx.setLineDash([]);
      const a = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.max(14, (d.size || 2) * 4);
      ctx.beginPath();
      ctx.moveTo(x2 - len * Math.cos(a - 0.45), y2 - len * Math.sin(a - 0.45));
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 - len * Math.cos(a + 0.45), y2 - len * Math.sin(a + 0.45));
      ctx.stroke();
    }
  } else if (el.type === "text") {
    ctx.font = `${d.fontSize || 24}px sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(d.text, d.x, d.y);
  }
  ctx.restore();
}

// Sticky notes are DOM elements, so they are not drawn here.
// view maps board units to canvas pixels: pixel = unit * s + (x, y)
export function renderAll(ctx, elements, previews, view = { s: 1, x: 0, y: 0 }) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(view.s, 0, 0, view.s, view.x, view.y);
  for (const el of elements) if (el.type !== "note") drawElement(ctx, el);
  for (const p of previews) drawElement(ctx, p);
}

// The W x H area, stretched to include anything drawn outside it
function boundsOf(ctx, elements) {
  let x1 = 0, y1 = 0, x2 = W, y2 = H;
  const add = (x, y, pad = 0) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    x1 = Math.min(x1, x - pad); y1 = Math.min(y1, y - pad);
    x2 = Math.max(x2, x + pad); y2 = Math.max(y2, y + pad);
  };
  for (const { type, data: d } of elements) {
    if (!d) continue;
    const pad = (d.size || 2) * 2 + 14;
    if (type === "stroke") for (const p of d.points || []) add(p[0], p[1], pad);
    else if (type === "shape") { add(d.x1, d.y1, pad); add(d.x2, d.y2, pad); }
    else if (type === "text") {
      ctx.font = `${d.fontSize || 24}px sans-serif`;
      add(d.x, d.y);
      add(d.x + ctx.measureText(d.text).width, d.y + (d.fontSize || 24) * 1.3);
    } else if (type === "note") { add(d.x, d.y); add(d.x + NOTE_W, d.y + NOTE_H); }
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

function wrapText(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text || "").split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; }
      else line = test;
    }
    lines.push(line);
  }
  return lines;
}

// FR-11: export the board (canvas + sticky notes) as a PNG
export function exportPng(elements, name) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const b = boundsOf(ctx, elements);
  const s = Math.min(1, 8000 / Math.max(b.w, b.h));   // stay within browser canvas limits
  c.width = Math.ceil(b.w * s); c.height = Math.ceil(b.h * s);
  renderAll(ctx, elements, [], { s, x: -b.x * s, y: -b.y * s });
  for (const n of elements.filter((e) => e.type === "note")) {
    const { x, y, color, text } = n.data;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, NOTE_W, NOTE_H);
    ctx.fillStyle = "#222";
    ctx.font = "20px sans-serif";
    ctx.textBaseline = "top";
    wrapText(ctx, text, NOTE_W - 24).slice(0, 5).forEach((l, i) => ctx.fillText(l, x + 12, y + 40 + i * 24));
  }
  c.toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(name || "board").replace(/[^\w-]+/g, "_")}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}

export const colorFor = (s) => {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 70% 45%)`;
};
