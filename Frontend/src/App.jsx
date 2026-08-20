import { useState, useRef } from 'react';
import Canvas from './Canvas';
import './App.css';
import {
  MousePointer,
  Pencil,
  Highlighter,
  Eraser,
  Minus,
  MoveRight,
  Square,
  Circle as CircleIcon,
  Download,
  Trash2,
  RotateCcw,
  RotateCw,
  Grid,
  Sparkles,
  Layers,
  Palette
} from 'lucide-react';

const COLOR_PRESETS = [
  '#6366f1', // Electric Indigo
  '#06b6d4', // Cyan
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#f43f5e', // Rose
  '#a855f7', // Purple
  '#f8fafc', // Pure White
  '#94a3b8', // Slate Grey
  '#0f172a'  // Dark Workspace
];

function App() {
  const canvasRef = useRef(null);

  // Active Tool & Style States
  const [activeTool, setActiveTool] = useState('pen');
  const [color, setColor] = useState('#6366f1');
  const [lineWidth, setLineWidth] = useState(4);
  const [shapeFill, setShapeFill] = useState('none');
  const [bgPattern, setBgPattern] = useState('dots');

  // App & Connection States
  const [isConnected, setIsConnected] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);

  const handleClearCanvas = () => {
    canvasRef.current?.clearCanvas();
    setShowClearModal(false);
  };

  const handleExport = () => {
    canvasRef.current?.exportAsPNG();
  };

  return (
    <div className="app-container">
      {/* 1. Header Bar */}
      <header className="header">
        <div className="brand-section">
          <div className="logo-badge">
            <Sparkles size={20} />
          </div>
          <h1 className="brand-title">
            Boardly
            <span className="title-tag">Pro</span>
          </h1>
        </div>

        <div className="header-actions">
          <div className="status-pill">
            <span className={`status-dot ${isConnected ? 'connected' : 'disconnected'}`} />
            <span>{isConnected ? 'Live Sync' : 'Connecting...'}</span>
          </div>

          <button className="action-btn danger" onClick={() => setShowClearModal(true)}>
            <Trash2 size={16} />
            Clear Board
          </button>

          <button className="action-btn primary" onClick={handleExport}>
            <Download size={16} />
            Export PNG
          </button>
        </div>
      </header>

      {/* 2. Main Workspace & Canvas */}
      <div className="workspace">
        <Canvas
          ref={canvasRef}
          activeTool={activeTool}
          color={color}
          lineWidth={lineWidth}
          shapeFill={shapeFill}
          bgPattern={bgPattern}
          onSocketStatusChange={setIsConnected}
        />

        {/* 3. Top Floating Main Toolbar */}
        <div className="floating-toolbar animate-slide-up">
          <button
            className={`tool-btn ${activeTool === 'select' ? 'active' : ''}`}
            data-tooltip="Select / Pan"
            onClick={() => setActiveTool('select')}
          >
            <MousePointer size={18} />
          </button>

          <div className="toolbar-divider" />

          <button
            className={`tool-btn ${activeTool === 'pen' ? 'active' : ''}`}
            data-tooltip="Freehand Pen"
            onClick={() => setActiveTool('pen')}
          >
            <Pencil size={18} />
          </button>

          <button
            className={`tool-btn ${activeTool === 'marker' ? 'active' : ''}`}
            data-tooltip="Highlighter"
            onClick={() => setActiveTool('marker')}
          >
            <Highlighter size={18} />
          </button>

          <button
            className={`tool-btn ${activeTool === 'eraser' ? 'active' : ''}`}
            data-tooltip="Eraser"
            onClick={() => setActiveTool('eraser')}
          >
            <Eraser size={18} />
          </button>

          <div className="toolbar-divider" />

          <button
            className={`tool-btn ${activeTool === 'line' ? 'active' : ''}`}
            data-tooltip="Straight Line"
            onClick={() => setActiveTool('line')}
          >
            <Minus size={18} />
          </button>

          <button
            className={`tool-btn ${activeTool === 'arrow' ? 'active' : ''}`}
            data-tooltip="Arrow Pointer"
            onClick={() => setActiveTool('arrow')}
          >
            <MoveRight size={18} />
          </button>

          <button
            className={`tool-btn ${activeTool === 'rect' ? 'active' : ''}`}
            data-tooltip="Rectangle"
            onClick={() => setActiveTool('rect')}
          >
            <Square size={18} />
          </button>

          <button
            className={`tool-btn ${activeTool === 'circle' ? 'active' : ''}`}
            data-tooltip="Circle / Ellipse"
            onClick={() => setActiveTool('circle')}
          >
            <CircleIcon size={18} />
          </button>

          <div className="toolbar-divider" />

          <button
            className={`tool-btn ${bgPattern === 'dots' ? 'active' : ''}`}
            data-tooltip="Toggle Background Grid"
            onClick={() => setBgPattern((prev) => (prev === 'dots' ? 'grid' : prev === 'grid' ? 'none' : 'dots'))}
          >
            <Grid size={18} />
          </button>
        </div>

        {/* 4. Side Properties Dock */}
        {activeTool !== 'select' && activeTool !== 'eraser' && (
          <div className="properties-dock animate-fade-in">
            <div className="dock-section">
              <span className="dock-title">Stroke Color</span>
              <div className="color-grid">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    className={`color-swatch ${color === c ? 'active' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
                <input
                  type="color"
                  value={color}
                  className="custom-color-input"
                  onChange={(e) => setColor(e.target.value)}
                  title="Choose custom color"
                />
              </div>
            </div>

            <div className="dock-section">
              <span className="dock-title">Stroke Size</span>
              <div className="stroke-width-picker">
                {[2, 5, 10, 18].map((w) => (
                  <button
                    key={w}
                    className={`stroke-opt ${lineWidth === w ? 'active' : ''}`}
                    onClick={() => setLineWidth(w)}
                  >
                    <span
                      className="stroke-dot"
                      style={{ width: Math.max(4, w / 1.5), height: Math.max(4, w / 1.5) }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {(activeTool === 'rect' || activeTool === 'circle') && (
              <div className="dock-section">
                <span className="dock-title">Shape Fill</span>
                <div className="fill-picker">
                  <button
                    className={`fill-btn ${shapeFill === 'none' ? 'active' : ''}`}
                    onClick={() => setShapeFill('none')}
                  >
                    Outline
                  </button>
                  <button
                    className={`fill-btn ${shapeFill === 'semi' ? 'active' : ''}`}
                    onClick={() => setShapeFill('semi')}
                  >
                    Semi
                  </button>
                  <button
                    className={`fill-btn ${shapeFill === 'solid' ? 'active' : ''}`}
                    onClick={() => setShapeFill('solid')}
                  >
                    Solid
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. Bottom Floating Action Controls */}
        <div className="bottom-actions animate-slide-up">
          <button className="action-btn" onClick={() => canvasRef.current?.undo()} title="Undo stroke">
            <RotateCcw size={16} />
            Undo
          </button>

          <button className="action-btn" onClick={() => canvasRef.current?.redo()} title="Redo stroke">
            <RotateCw size={16} />
            Redo
          </button>
        </div>
      </div>

      {/* 6. Clear Confirmation Modal */}
      {showClearModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <h3 className="modal-title">Clear Canvas?</h3>
            <p className="modal-desc">
              This action will erase all drawings from the whiteboard for all connected participants. This cannot be undone.
            </p>
            <div className="modal-buttons">
              <button className="action-btn" onClick={() => setShowClearModal(false)}>
                Cancel
              </button>
              <button className="action-btn danger" onClick={handleClearCanvas}>
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;