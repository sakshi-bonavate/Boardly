import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { clearAuthSession } from "../utils/auth";
import "./Navbar.css";

function Navbar({
  activeTool,
  strokeColor,
  setStrokeColor,
  brushSize,
  setBrushSize,
  strokeWidth,
  setStrokeWidth,
  strokeStyle,
  setStrokeStyle,
  onClearCanvas,
  onLogout,
  currentBoard,
  drafts = [],
  isSaving = false,
  isDraftsLoading = false,
  onSaveDrawing,
  onLoadDraft,
  onDeleteDraft,
  onRefreshDrafts,
  onNewBoard,
  onOpenImage,
  theme = "light",
  setTheme,
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(true);
    const imageInputRef = useRef(null);

    const [saveModalOpen, setSaveModalOpen] = useState(false);
    const [draftTitle, setDraftTitle] = useState("");
    const [saveAsNew, setSaveAsNew] = useState(false);
    const [saveError, setSaveError] = useState("");

    const [draftsModalOpen, setDraftsModalOpen] = useState(false);

    const navigate = useNavigate();
    const presetColors = ["#000000", "#ff0000", "#0000ff", "#00aa55", "#ffaa00"];

    const handleLogout = () => {
        clearAuthSession();
        setMenuOpen(false);
        onLogout?.();
        navigate("/login", { replace: true });
    };

    const openSaveModal = () => {
        setMenuOpen(false);
        setDraftTitle(
            currentBoard?.boardId ? currentBoard.title || "" : ""
        );
        setSaveAsNew(false);
        setSaveError("");
        setSaveModalOpen(true);
    };

    const openDraftsModal = () => {
        setMenuOpen(false);
        onRefreshDrafts?.();
        setDraftsModalOpen(true);
    };

    const handleSaveSubmit = async (e) => {
        e.preventDefault();
        if (!draftTitle.trim()) {
            setSaveError("Please enter a drawing title to save.");
            return;
        }
        setSaveError("");
        const result = await onSaveDrawing?.({
            title: draftTitle,
            saveAsNew,
        });
        if (result?.success) {
            setSaveModalOpen(false);
        } else {
            setSaveError(result?.message || "Failed to save drawing.");
        }
    };

    const formatTimestamp = (iso) => {
        if (!iso) return "";
        try {
            return new Date(iso).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });
        } catch {
            return "";
        }
    };

    return (
        <>
            {/* Top bar */}
            <nav className="navbar">
                <button
                    className="menu-btn"
                    onClick={() => setMenuOpen(!menuOpen)}
                    title="Menu"
                >
                    <i className="fa-solid fa-bars"></i>
                </button>
            </nav>

            {/* Left menu */}
            {menuOpen && (
                <div className="side-menu">
                    <button
                        className="menu-item"
                        onClick={() => {
                            setMenuOpen(false);
                            navigate("/dashboard");
                        }}
                    >
                        <i className="fa-solid fa-house"></i>
                        <span>Home</span>
                    </button>

                    <button className="menu-item" onClick={openDraftsModal}>
                        <i className="fa-solid fa-layer-group"></i>
                        <span>Drafts</span>
                        {drafts.length > 0 && (
                            <span className="menu-badge">{drafts.length}</span>
                        )}
                    </button>

                    <button className="menu-item" onClick={openSaveModal}>
                        <i className="fa-solid fa-floppy-disk"></i>
                        <span>Save</span>
                    </button>

                    <button
                        className="menu-item"
                        onClick={() => imageInputRef.current?.click()}
                    >
                        <i className="fa-solid fa-folder-open"></i>
                        <span>Open</span>
                    </button>
                    <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                                onOpenImage?.(file);
                            }
                            e.target.value = "";
                            setMenuOpen(false);
                        }}
                    />

                    <button className="menu-item">
                        <i className="fa-solid fa-users"></i>
                        <span>People</span>
                    </button>

                    <button className="menu-item">
                        <i className="fa-solid fa-share-nodes"></i>
                        <span>Share</span>
                    </button>

                    <button className="menu-item">
                        <i className="fa-solid fa-link"></i>
                        <span>Embedded link</span>
                    </button>

                    <div className="menu-divider"></div>

                    <button
                        className="menu-item clear"
                        onClick={() => {
                            onClearCanvas?.();
                            setMenuOpen(false);
                        }}
                    >
                        <i className="fa-solid fa-trash"></i>
                        <span>Clear Canvas</span>
                    </button>

                    <div className="menu-divider"></div>

                    <div className="theme-section">
                        <span className="theme-title">Theme</span>
                        <div className="theme-buttons">
                            <button
                                type="button"
                                className={`theme-btn ${theme === "light" ? "active" : ""}`}
                                onClick={() => setTheme?.("light")}
                            >
                                <i className="fa-solid fa-sun"></i>
                                Light
                            </button>
                            <button
                                type="button"
                                className={`theme-btn ${theme === "dark" ? "active" : ""}`}
                                onClick={() => setTheme?.("dark")}
                            >
                                <i className="fa-solid fa-moon"></i>
                                Dark
                            </button>
                        </div>
                    </div>

                    <div className="menu-divider"></div>

                    <button className="menu-item logout" onClick={handleLogout}>
                        <i className="fa-solid fa-right-from-bracket"></i>
                        <span>Log Out</span>
                    </button>
                </div>
            )}

            {/* Save Drawing Modal */}
            {saveModalOpen && (
                <div
                    className="board-modal-backdrop"
                    onClick={() => setSaveModalOpen(false)}
                >
                    <div
                        className="board-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="board-modal-header">
                            <div>
                                <h3>Save Drawing</h3>
                                <p>Give your board a title so you can recognize it in Drafts.</p>
                            </div>
                            <button
                                type="button"
                                className="board-modal-close"
                                onClick={() => setSaveModalOpen(false)}
                                aria-label="Close"
                            >
                                <i className="fa-solid fa-xmark"></i>
                            </button>
                        </div>

                        {saveError && (
                            <div className="board-modal-error" role="alert">
                                <i className="fa-solid fa-circle-exclamation"></i>
                                <span>{saveError}</span>
                            </div>
                        )}

                        <form onSubmit={handleSaveSubmit} className="board-modal-form">
                            <label htmlFor="drawing-title-input">Drawing Title</label>
                            <input
                                id="drawing-title-input"
                                type="text"
                                placeholder="e.g. My Whiteboard"
                                value={draftTitle}
                                onChange={(e) => {
                                    setDraftTitle(e.target.value);
                                    if (saveError) setSaveError("");
                                }}
                                autoFocus
                                required
                            />

                            {currentBoard?.boardId && (
                                <label className="save-as-new-check">
                                    <input
                                        type="checkbox"
                                        checked={saveAsNew}
                                        onChange={(e) => setSaveAsNew(e.target.checked)}
                                    />
                                    <span>Save as a new draft instead of updating &ldquo;{currentBoard.title}&rdquo;</span>
                                </label>
                            )}

                            <div className="board-modal-actions">
                                <button
                                    type="button"
                                    className="board-btn-secondary"
                                    onClick={() => setSaveModalOpen(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="board-btn-primary"
                                    disabled={isSaving}
                                >
                                    {isSaving ? "Saving..." : "Save Drawing"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Drafts Modal */}
            {draftsModalOpen && (
                <div
                    className="board-modal-backdrop"
                    onClick={() => setDraftsModalOpen(false)}
                >
                    <div
                        className="board-modal drafts-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="board-modal-header">
                            <div>
                                <h3>Saved Drafts</h3>
                                <p>Select a previous drawing to open and redraw it on the board.</p>
                            </div>
                            <button
                                type="button"
                                className="board-modal-close"
                                onClick={() => setDraftsModalOpen(false)}
                                aria-label="Close"
                            >
                                <i className="fa-solid fa-xmark"></i>
                            </button>
                        </div>

                        <div className="drafts-toolbar">
                            <button
                                type="button"
                                className="board-btn-secondary"
                                onClick={() => {
                                    onNewBoard?.();
                                    setDraftsModalOpen(false);
                                }}
                            >
                                <i className="fa-solid fa-plus"></i>
                                <span>New Blank Board</span>
                            </button>
                            <button
                                type="button"
                                className="board-btn-ghost"
                                onClick={onRefreshDrafts}
                                title="Refresh drafts"
                            >
                                <i className="fa-solid fa-arrows-rotate"></i>
                            </button>
                        </div>

                        <div className="drafts-list">
                            {isDraftsLoading ? (
                                <div className="drafts-empty">Loading drafts...</div>
                            ) : drafts.length === 0 ? (
                                <div className="drafts-empty">
                                    <i className="fa-regular fa-folder-open"></i>
                                    <p>No saved drafts yet.</p>
                                    <span>Draw on the board and click Save to store your first draft.</span>
                                </div>
                            ) : (
                                drafts.map((draft) => {
                                    const isActive =
                                        currentBoard?.boardId === draft.boardId;
                                    return (
                                        <div
                                            key={draft.boardId}
                                            className={`draft-item ${isActive ? "active" : ""}`}
                                            onClick={() => {
                                                onLoadDraft?.(draft.boardId);
                                                setDraftsModalOpen(false);
                                            }}
                                        >
                                            <div className="draft-item-info">
                                                <div className="draft-item-title-row">
                                                    <span className="draft-item-title">
                                                        {draft.title}
                                                    </span>
                                                    {isActive && (
                                                        <span className="draft-active-pill">
                                                            Active
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="draft-item-meta">
                                                    <span>
                                                        {(draft.elements || []).length} elements
                                                    </span>
                                                    <span>•</span>
                                                    <span>{draft.roomId || "room01"}</span>
                                                    {draft.updatedAt && (
                                                        <>
                                                            <span>•</span>
                                                            <span>
                                                                {formatTimestamp(draft.updatedAt)}
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>

                                            <div
                                                className="draft-item-actions"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <button
                                                    type="button"
                                                    className="draft-open-btn"
                                                    onClick={() => {
                                                        onLoadDraft?.(draft.boardId);
                                                        setDraftsModalOpen(false);
                                                    }}
                                                    title="Open & Redraw"
                                                >
                                                    Open
                                                </button>
                                                <button
                                                    type="button"
                                                    className="draft-delete-btn"
                                                    onClick={() =>
                                                        onDeleteDraft?.(draft.boardId)
                                                    }
                                                    title="Delete draft"
                                                    aria-label={`Delete ${draft.title}`}
                                                >
                                                    <i className="fa-regular fa-trash-can"></i>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}

            {activeTool && (
                <div className={`side-bar ${isCollapsed ? "collapsed" : ""}`}>
                    <div className="side-bar-header">
                        <div className="side-bar-title">
                            <i className="fa-solid fa-sliders"></i>
                            {!isCollapsed && <span>Properties</span>}
                        </div>
                        <button
                            className="collapse-toggle-btn"
                            onClick={() => setIsCollapsed(!isCollapsed)}
                            title={isCollapsed ? "Expand Properties" : "Collapse Panel"}
                        >
                            <i
                                className={`fa-solid ${
                                    isCollapsed ? "fa-chevron-right" : "fa-chevron-left"
                                }`}
                            ></i>
                        </button>
                    </div>

                    {!isCollapsed ? (
                        <div className="side-bar-content">
                            <div className="row-colors">
                                <label className="title">Colors</label>
                                <ul className="options">
                                    {presetColors.map((color) => (
                                        <li
                                            key={color}
                                            className={`option ${
                                                strokeColor.toLowerCase() === color
                                                    ? "active"
                                                    : ""
                                            }`}
                                            style={{ backgroundColor: color }}
                                            onClick={() => setStrokeColor(color)}
                                            title={`Color ${color}`}
                                        ></li>
                                    ))}
                                    <li
                                        className={`option color-picker-wrapper ${
                                            !presetColors.includes(
                                                strokeColor.toLowerCase()
                                            )
                                                ? "active"
                                                : ""
                                        }`}
                                    >
                                        <label
                                            className="color-picker-label"
                                            title="Custom Color"
                                        >
                                            <i className="fa-solid fa-palette"></i>
                                            <input
                                                type="color"
                                                value={strokeColor}
                                                onChange={(e) =>
                                                    setStrokeColor(e.target.value)
                                                }
                                                className="color-picker-input"
                                            />
                                        </label>
                                    </li>
                                </ul>
                            </div>

                            <div className="stroke-section">
                                <span className="stroke-title">Stroke width</span>
                                <div className="stroke-width-options">
                                    <button
                                        className={`stroke-width-btn ${
                                            strokeWidth === 2 ? "active" : ""
                                        }`}
                                        onClick={() => setStrokeWidth(2)}
                                        title="Thin (2px)"
                                    >
                                        <span className="stroke-line thin"></span>
                                    </button>
                                    <button
                                        className={`stroke-width-btn ${
                                            strokeWidth === 5 ? "active" : ""
                                        }`}
                                        onClick={() => setStrokeWidth(5)}
                                        title="Medium (5px)"
                                    >
                                        <span className="stroke-line medium"></span>
                                    </button>
                                    <button
                                        className={`stroke-width-btn ${
                                            strokeWidth === 10 ? "active" : ""
                                        }`}
                                        onClick={() => setStrokeWidth(10)}
                                        title="Thick (10px)"
                                    >
                                        <span className="stroke-line thick"></span>
                                    </button>
                                </div>
                            </div>

                            <div className="menu-divider"></div>

                            <div className="stroke-section">
                                <span className="stroke-title">Stroke style</span>
                                <div className="stroke-style-options">
                                    <button
                                        className={`stroke-style-btn ${
                                            strokeStyle === "solid" ? "active" : ""
                                        }`}
                                        onClick={() => setStrokeStyle("solid")}
                                        title="Solid"
                                    >
                                        <span className="solid-line"></span>
                                    </button>
                                    <button
                                        className={`stroke-style-btn ${
                                            strokeStyle === "dashed" ? "active" : ""
                                        }`}
                                        onClick={() => setStrokeStyle("dashed")}
                                        title="Dashed"
                                    >
                                        <span className="dashed-line"></span>
                                    </button>
                                    <button
                                        className={`stroke-style-btn ${
                                            strokeStyle === "dotted" ? "active" : ""
                                        }`}
                                        onClick={() => setStrokeStyle("dotted")}
                                        title="Dotted"
                                    >
                                        <span className="dotted-line"></span>
                                    </button>
                                </div>
                            </div>

                            <div className="slider-option">
                                <div className="slider-title">
                                    <span>Brush Size</span>
                                    <strong>{brushSize}px</strong>
                                </div>
                                <input
                                    type="range"
                                    min="1"
                                    max="50"
                                    value={brushSize}
                                    onChange={(e) =>
                                        setBrushSize(Number(e.target.value))
                                    }
                                    title={`Brush size: ${brushSize}`}
                                />
                            </div>
                        </div>
                    ) : (
                        <div
                            className="compact-preview"
                            onClick={() => setIsCollapsed(false)}
                            title="Click to Expand Panel"
                        >
                            <div
                                className="compact-color-dot"
                                style={{ backgroundColor: strokeColor }}
                            ></div>
                            <span className="compact-size">{brushSize}px</span>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}

export default Navbar;
