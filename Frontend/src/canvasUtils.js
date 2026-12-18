// Logical board units. Every client draws in these units; W x H is the area shown
// at 100% zoom, and the board carries on beyond it in every direction.
export const W = 1600;
export const H = 900;
export const NOTE_W = 200;
export const NOTE_H = 160;
export const NOTE_COLORS = ["#fff176", "#ffab91", "#a5d6a7", "#81d4fa", "#ce93d8"];
// same handwriting stack as the sticky notes (see .note textarea in the CSS)
export const NOTE_FONT = '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive';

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
    ctx.font = `${d.fontSize || 24}px ${NOTE_FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText(d.text, d.x, d.y);
  }
  ctx.restore();
}

// ---- butter-paper board: very light cream with soft polka dots ----
const PAPER = "#fbf7ea";
const DOT = "rgba(120, 105, 80, 0.22)";
const DOT_GAP = 28;   // board units between dots
const DOT_R = 1.7;    // dot radius in board units
let inkLayer = null;  // scratch canvas, only used while erasing

const isEraser = (el) =>
  el && el.type === "stroke" && el.data && String(el.data.color).toLowerCase() === "#ffffff";

function drawDots(ctx, view, cw, ch) {
  const x0 = -view.x / view.s, y0 = -view.y / view.s;
  const w = cw / view.s, h = ch / view.s;
  let gap = DOT_GAP;
  while ((w / gap) * (h / gap) > 6000) gap *= 2;   // stay fast when zoomed far out
  const r = Math.max(DOT_R, 0.9 / view.s);
  ctx.fillStyle = DOT;
  ctx.beginPath();
  for (let x = Math.floor(x0 / gap) * gap; x < x0 + w + gap; x += gap)
    for (let y = Math.floor(y0 / gap) * gap; y < y0 + h + gap; y += gap) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  ctx.fill();
}
// ---- soft rainbow wash + fine wave lines, painted on the paper ----
let washCache = null;

function buildWash(cw, ch) {
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const R = Math.max(cw, ch);

  const blob = (x, y, r, rgba) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, cw, ch);
  };
  blob(cw * 0.12, ch * 0.18, R * 0.55, "rgba(255,120,170,0.38)");
  blob(cw * 0.88, ch * 0.12, R * 0.5,  "rgba(255,210,90,0.38)");
  blob(cw * 0.85, ch * 0.88, R * 0.55, "rgba(90,200,255,0.38)");
  blob(cw * 0.15, ch * 0.9,  R * 0.5,  "rgba(130,230,170,0.38)");
  blob(cw * 0.5,  ch * 0.5,  R * 0.4,  "rgba(190,150,255,0.22)");

  const lines = (deg, rgba) => {
    g.save();
    g.translate(cw / 2, ch / 2);
    g.rotate((deg * Math.PI) / 180);
    g.strokeStyle = rgba;
    g.lineWidth = 2 * dpr;
    const span = Math.hypot(cw, ch);
    g.beginPath();
    for (let x = -span; x < span; x += 7 * dpr) { g.moveTo(x, -span); g.lineTo(x, span); }
    g.stroke();
    g.restore();
  };
  lines(10, "rgba(40,120,255,0.10)");
  lines(14, "rgba(255,140,40,0.10)");
  return c;
}

function drawWash(ctx, cw, ch) {
  if (!washCache || washCache.width !== cw || washCache.height !== ch) washCache = buildWash(cw, ch);
  ctx.drawImage(washCache, 0, 0);
}

// Sticky notes are DOM elements, so they are not drawn here.
// view maps board units to canvas pixels: pixel = unit * s + (x, y)
export function renderAll(ctx, elements, previews, view = { s: 1, x: 0, y: 0 }) {
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, cw, ch);
  drawWash(ctx, cw, ch);
  ctx.setTransform(view.s, 0, 0, view.s, view.x, view.y);
  drawDots(ctx, view, cw, ch);

  const items = elements.filter((el) => el.type !== "note").concat(previews);
  if (!items.some(isEraser)) {
    for (const el of items) drawElement(ctx, el);
    return;
  }

  // Eraser strokes are white: cut them out of the ink so the paper and dots show through
  if (!inkLayer) inkLayer = document.createElement("canvas");
  if (inkLayer.width !== cw || inkLayer.height !== ch) { inkLayer.width = cw; inkLayer.height = ch; }
  const lc = inkLayer.getContext("2d");
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.clearRect(0, 0, cw, ch);
  lc.setTransform(view.s, 0, 0, view.s, view.x, view.y);
  for (const el of items) {
    lc.globalCompositeOperation = isEraser(el) ? "destination-out" : "source-over";
    drawElement(lc, el);
  }
  lc.globalCompositeOperation = "source-over";
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(inkLayer, 0, 0);
  ctx.setTransform(view.s, 0, 0, view.s, view.x, view.y);   // exportPng relies on this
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
      ctx.font = `${d.fontSize || 24}px ${NOTE_FONT}`;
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
    ctx.font = `20px ${NOTE_FONT}`;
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