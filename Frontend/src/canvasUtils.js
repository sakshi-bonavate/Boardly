// Logical canvas size. Every client draws in these units, so boards look the
// same on any screen size (the <canvas> is scaled with CSS).
export const W = 1600;
export const H = 900;
export const NOTE_W = 200;
export const NOTE_H = 160;
export const NOTE_COLORS = ["#fff176", "#ffab91", "#a5d6a7", "#81d4fa", "#ce93d8"];

export function drawElement(ctx, el) {
  const d = el.data;
  if (!d) return;
  ctx.strokeStyle = d.color;
  ctx.fillStyle = d.color;
  ctx.lineWidth = d.size || 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (el.type === "stroke") {
    const p = d.points;
    if (!p || !p.length) return;
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    if (p.length === 1) ctx.lineTo(p[0][0] + 0.01, p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.stroke();
  } else if (el.type === "shape") {
    const { x1, y1, x2, y2 } = d;
    ctx.beginPath();
    if (d.kind === "rect") ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    else if (d.kind === "ellipse")
      ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
    else { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
  } else if (el.type === "text") {
    ctx.font = `${d.fontSize || 24}px sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(d.text, d.x, d.y);
  }
}

// Sticky notes are DOM elements, so they are not drawn here.
export function renderAll(ctx, elements, previews) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  for (const el of elements) if (el.type !== "note") drawElement(ctx, el);
  for (const p of previews) drawElement(ctx, p);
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
export function exportPng(canvas, elements, name) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.drawImage(canvas, 0, 0);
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
