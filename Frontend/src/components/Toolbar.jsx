const TOOLS = [
  ["pen", "Pen"], ["eraser", "Eraser"], ["rect", "Rectangle"], ["ellipse", "Ellipse"],
  ["line", "Line"], ["text", "Text"], ["note", "Sticky note"],
];
const COLORS = ["#1e1e1e", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa"];

export default function Toolbar({ tool, setTool, color, setColor, size, setSize, canEdit,
  undo, redo, canUndo, canRedo, onExport }) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Drawing tools">
      <div className="group">
        {TOOLS.map(([id, label]) => (
          <button key={id} disabled={!canEdit} aria-pressed={tool === id}
            className={tool === id ? "on" : ""} onClick={() => setTool(id)} title={label}>
            {label}
          </button>
        ))}
      </div>
      <div className="group">
        {COLORS.map((c) => (
          <button key={c} disabled={!canEdit} aria-label={`Colour ${c}`} aria-pressed={color === c}
            className={`swatch ${color === c ? "on" : ""}`} style={{ background: c }}
            onClick={() => setColor(c)} />
        ))}
        <input type="color" aria-label="Custom colour" disabled={!canEdit} value={color}
          onChange={(e) => setColor(e.target.value)} />
      </div>
      <label className="group size">Size
        <input type="range" min="1" max="20" value={size} disabled={!canEdit}
          onChange={(e) => setSize(+e.target.value)} aria-label="Brush size" />
      </label>
      <div className="group">
        <button disabled={!canEdit || !canUndo} onClick={undo} title="Undo (Ctrl+Z)">Undo</button>
        <button disabled={!canEdit || !canRedo} onClick={redo} title="Redo (Ctrl+Y)">Redo</button>
        <button onClick={onExport} title="Download as PNG">Export PNG</button>
      </div>
    </div>
  );
}
