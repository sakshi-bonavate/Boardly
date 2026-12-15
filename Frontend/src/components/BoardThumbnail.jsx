import { useEffect, useRef } from "react";
import { drawElement } from "../utils/canvasElements";

const NOTE_BG = {
  yellow: "#fef08a",
  mint: "#bbf7d0",
  sky: "#bae6fd",
  pink: "#fbcfe8",
  lavender: "#ddd6fe",
};

function BoardThumbnail({ elements = [] }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let cancelled = false;

    const renderAll = (loadedImages = {}) => {
      if (cancelled) return;
      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);

      if (!Array.isArray(elements) || elements.length === 0) {
        return;
      }

      const scaleX = w / 1280;
      const scaleY = h / 760;
      const scale = Math.min(scaleX, scaleY);

      ctx.save();
      ctx.scale(scale, scale);

      for (const el of elements) {
        if (!el || !el.type) continue;
        if (el.type === "image" && el.src) {
          const ix = el.x ?? 120;
          const iy = el.y ?? 120;
          const iw = el.width ?? 300;
          const ih = el.height ?? 220;
          const imgObj = loadedImages[el.id || el.src];
          if (imgObj) {
            ctx.drawImage(imgObj, ix, iy, iw, ih);
          } else {
            ctx.save();
            ctx.fillStyle = "#f1f5f9";
            ctx.strokeStyle = "#cbd5e1";
            ctx.lineWidth = 4;
            ctx.fillRect(ix, iy, iw, ih);
            ctx.strokeRect(ix, iy, iw, ih);
            ctx.restore();
          }
        } else if (el.type === "sticky-note") {
          const nx = el.x ?? 100;
          const ny = el.y ?? 100;
          const nw = el.width ?? 220;
          const nh = el.height ?? 190;
          ctx.save();
          ctx.fillStyle = NOTE_BG[el.backgroundColor || el.color] || NOTE_BG.yellow;
          ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
          ctx.lineWidth = 4;
          ctx.fillRect(nx, ny, nw, nh);
          ctx.strokeRect(nx, ny, nw, nh);
          if (el.text) {
            ctx.fillStyle = "#1e293b";
            ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
            ctx.textBaseline = "top";
            ctx.fillText(String(el.text).slice(0, 18), nx + 16, ny + 22);
          }
          ctx.restore();
        } else {
          drawElement(ctx, el);
        }
      }

      ctx.restore();
    };

    renderAll();

    const imageEls = Array.isArray(elements)
      ? elements.filter((el) => el && el.type === "image" && el.src)
      : [];

    if (imageEls.length > 0) {
      const loadedMap = {};
      for (const el of imageEls) {
        const img = new Image();
        img.onload = () => {
          if (cancelled) return;
          loadedMap[el.id || el.src] = img;
          renderAll(loadedMap);
        };
        img.src = el.src;
      }
    }

    return () => {
      cancelled = true;
    };
  }, [elements]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={180}
      className="board-thumb-canvas"
    />
  );
}

export default BoardThumbnail;
