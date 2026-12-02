import { useRef, useState, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
const socket = io(SOCKET_URL, { autoConnect: true });

const Canvas = forwardRef(({
  activeTool = 'pen',
  color = '#6366f1',
  lineWidth = 4,
  shapeFill = 'none',
  bgPattern = 'dots',
  onSocketStatusChange
}, ref) => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const [isDrawing, setIsDrawing] = useState(false);
  const [elements, setElements] = useState([]); // Persistent drawing history
  const [redoStack, setRedoStack] = useState([]);
  const [currentElement, setCurrentElement] = useState(null);

  // Connection status tracking
  useEffect(() => {
    const handleConnect = () => onSocketStatusChange?.(true);
    const handleDisconnect = () => onSocketStatusChange?.(false);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    if (socket.connected) {
      onSocketStatusChange?.(true);
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
    };
  }, [onSocketStatusChange]);

  // Redraw all canvas elements + grid background
  const redrawCanvas = useCallback((ctx, elementsToDraw, previewElement = null) => {
    if (!ctx) return;
    const canvas = ctx.canvas;
    const width = canvas.width / (window.devicePixelRatio || 1);
    const height = canvas.height / (window.devicePixelRatio || 1);

    // 1. Clear background
    ctx.clearRect(0, 0, width, height);

    // 2. Draw Background Pattern
    if (bgPattern === 'dots') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      const dotSpacing = 24;
      for (let x = 12; x < width; x += dotSpacing) {
        for (let y = 12; y < height; y += dotSpacing) {
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (bgPattern === 'grid') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      const gridSpacing = 30;
      for (let x = 0; x < width; x += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
    }

    // Helper to draw a single element
    const drawSingleElement = (el) => {
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.fillStyle = el.color;
      ctx.lineWidth = el.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (el.tool === 'marker') {
        ctx.globalAlpha = 0.4;
      } else {
        ctx.globalAlpha = 1.0;
      }

      if (el.tool === 'eraser') {
        ctx.strokeStyle = '#0f172a'; // Match canvas workspace bg
        ctx.lineWidth = el.width * 2.5;
      }

      if (el.tool === 'pen' || el.tool === 'marker' || el.tool === 'eraser') {
        if (el.points && el.points.length > 0) {
          ctx.beginPath();
          ctx.moveTo(el.points[0].x, el.points[0].y);

          if (el.points.length === 1) {
            ctx.arc(el.points[0].x, el.points[0].y, el.width / 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            for (let i = 1; i < el.points.length - 1; i++) {
              const xc = (el.points[i].x + el.points[i + 1].x) / 2;
              const yc = (el.points[i].y + el.points[i + 1].y) / 2;
              ctx.quadraticCurveTo(el.points[i].x, el.points[i].y, xc, yc);
            }
            // For the last line segment
            const last = el.points[el.points.length - 1];
            ctx.lineTo(last.x, last.y);
            ctx.stroke();
          }
        }
      } else if (el.tool === 'line' || el.tool === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(el.start.x, el.start.y);
        ctx.lineTo(el.end.x, el.end.y);
        ctx.stroke();

        if (el.tool === 'arrow') {
          const angle = Math.atan2(el.end.y - el.start.y, el.end.x - el.start.x);
          const headLen = Math.max(12, el.width * 2.5);
          ctx.beginPath();
          ctx.moveTo(el.end.x, el.end.y);
          ctx.lineTo(
            el.end.x - headLen * Math.cos(angle - Math.PI / 6),
            el.end.y - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.moveTo(el.end.x, el.end.y);
          ctx.lineTo(
            el.end.x - headLen * Math.cos(angle + Math.PI / 6),
            el.end.y - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.stroke();
        }
      } else if (el.tool === 'rect') {
        const x = Math.min(el.start.x, el.end.x);
        const y = Math.min(el.start.y, el.end.y);
        const w = Math.abs(el.end.x - el.start.x);
        const h = Math.abs(el.end.y - el.start.y);

        ctx.beginPath();
        ctx.rect(x, y, w, h);
        if (el.fill === 'semi') {
          ctx.globalAlpha = 0.2;
          ctx.fill();
          ctx.globalAlpha = 1.0;
        } else if (el.fill === 'solid') {
          ctx.fill();
        }
        ctx.stroke();
      } else if (el.tool === 'circle') {
        const rx = (el.end.x - el.start.x) / 2;
        const ry = (el.end.y - el.start.y) / 2;
        const cx = el.start.x + rx;
        const cy = el.start.y + ry;

        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
        if (el.fill === 'semi') {
          ctx.globalAlpha = 0.2;
          ctx.fill();
          ctx.globalAlpha = 1.0;
        } else if (el.fill === 'solid') {
          ctx.fill();
        }
        ctx.stroke();
      }

      ctx.restore();
    };

    // 3. Render all historical elements
    elementsToDraw.forEach(drawSingleElement);

    // 4. Render active preview element
    if (previewElement) {
      drawSingleElement(previewElement);
    }
  }, [bgPattern]);

  // Handle High-DPI canvas resizing
  const updateCanvasBounds = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const { width, height } = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    redrawCanvas(ctx, elements, currentElement);
  }, [elements, currentElement, redrawCanvas]);

  useEffect(() => {
    updateCanvasBounds();
    window.addEventListener('resize', updateCanvasBounds);
    return () => window.removeEventListener('resize', updateCanvasBounds);
  }, [updateCanvasBounds]);

  // Listen for socket events from other clients
  useEffect(() => {
    const handleRemoteDraw = (data) => {
      if (!data) return;

      if (data.type === 'clear') {
        setElements([]);
        return;
      }

      if (data.element) {
        setElements((prev) => [...prev, data.element]);
      }
    };

    const handleRemoteClear = () => {
      setElements([]);
      setRedoStack([]);
    };

    socket.on('draw', handleRemoteDraw);
    socket.on('clear-canvas', handleRemoteClear);

    return () => {
      socket.off('draw', handleRemoteDraw);
      socket.off('clear-canvas', handleRemoteClear);
    };
  }, []);

  // Update canvas on elements or preview changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    redrawCanvas(ctx, elements, currentElement);
  }, [elements, currentElement, redrawCanvas]);

  // Mouse / Touch Event Handlers
  const getCoordinates = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const handleMouseDown = (e) => {
    if (activeTool === 'select') return;
    const { x, y } = getCoordinates(e);
    setIsDrawing(true);

    const newElement = {
      id: Date.now().toString(),
      tool: activeTool,
      color,
      width: lineWidth,
      fill: shapeFill,
      points: [{ x, y }],
      start: { x, y },
      end: { x, y }
    };

    setCurrentElement(newElement);
  };

  const handleMouseMove = (e) => {
    if (!isDrawing || !currentElement) return;
    const { x, y } = getCoordinates(e);

    if (activeTool === 'pen' || activeTool === 'marker' || activeTool === 'eraser') {
      const updated = {
        ...currentElement,
        points: [...currentElement.points, { x, y }]
      };
      setCurrentElement(updated);
    } else {
      // Shape tools
      const updated = {
        ...currentElement,
        end: { x, y }
      };
      setCurrentElement(updated);
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentElement) return;
    setIsDrawing(false);

    const finalElement = currentElement;
    setElements((prev) => [...prev, finalElement]);
    setRedoStack([]);
    setCurrentElement(null);

    // Broadcast completed element to socket server
    socket.emit('draw', {
      type: 'element',
      element: finalElement
    });
  };

  // Exposed API via ref
  useImperativeHandle(ref, () => ({
    clearCanvas: () => {
      setElements([]);
      setRedoStack([]);
      socket.emit('clear-canvas');
    },
    undo: () => {
      setElements((prev) => {
        if (prev.length === 0) return prev;
        const last = prev[prev.length - 1];
        setRedoStack((rPrev) => [...rPrev, last]);
        return prev.slice(0, prev.length - 1);
      });
    },
    redo: () => {
      setRedoStack((rPrev) => {
        if (rPrev.length === 0) return rPrev;
        const next = rPrev[rPrev.length - 1];
        setElements((prev) => [...prev, next]);
        return rPrev.slice(0, rPrev.length - 1);
      });
    },
    exportAsPNG: () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      
      // Create temporary canvas with dark workspace background for clean export
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = canvas.width;
      tempCanvas.height = canvas.height;
      const tCtx = tempCanvas.getContext('2d');

      const dpr = window.devicePixelRatio || 1;
      tCtx.scale(dpr, dpr);

      // Fill background color
      tCtx.fillStyle = '#0f172a';
      tCtx.fillRect(0, 0, tempCanvas.width / dpr, tempCanvas.height / dpr);

      // Draw all elements without grid lines
      redrawCanvas(tCtx, elements);

      // Trigger image download
      const link = document.createElement('a');
      link.download = `boardly-whiteboard-${Date.now()}.png`;
      link.href = tempCanvas.toDataURL('image/png');
      link.click();
    },
    canUndo: elements.length > 0,
    canRedo: redoStack.length > 0
  }));

  return (
    <div ref={containerRef} className="workspace">
      <canvas
        ref={canvasRef}
        className={`whiteboard-canvas ${activeTool === 'select' ? 'pan-mode' : ''}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleMouseDown}
        onTouchMove={handleMouseMove}
        onTouchEnd={handleMouseUp}
      />
    </div>
  );
});

export default Canvas;