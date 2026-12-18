import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Menu, Home, Users, Save, Folder, Share2, Link2, Trash2, Sun, Moon, LogOut } from "lucide-react";
import "./Toolbar.css";

export default function BoardMenu({ theme, setTheme, canEdit, onPeople, onSave, onOpen, onShare, onEmbed, onClear, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const run = (fn) => () => { setOpen(false); fn(); };

  return (
    <div className="rb-menuwrap" ref={ref}>
      <button className={`rb-menubtn ${open ? "rb-on" : ""}`} aria-haspopup="menu" aria-expanded={open}
        aria-label="Menu" onClick={() => setOpen((v) => !v)}>
        <Menu size={18} />
      </button>
      {open && (
        <div className="rb-menu" role="menu">
          <Link role="menuitem" to="/" className="rb-item" onClick={() => setOpen(false)}><Home size={16} />Home</Link>
          <button role="menuitem" className="rb-item" onClick={run(onPeople)}><Users size={16} />People</button>
          {canEdit && <button role="menuitem" className="rb-item" onClick={run(onSave)}><Save size={16} />Save</button>}
          {canEdit && <button role="menuitem" className="rb-item" onClick={run(onOpen)}><Folder size={16} />Open</button>}
          <button role="menuitem" className="rb-item" onClick={run(onShare)}><Share2 size={16} />Share</button>
          <button role="menuitem" className="rb-item" onClick={run(onEmbed)}><Link2 size={16} />Embedded link</button>
          {canEdit && (
            <>
              <div className="rb-divider" />
              <button role="menuitem" className="rb-item rb-warn" onClick={run(onClear)}><Trash2 size={16} />Clear Canvas</button>
            </>
          )}
          <div className="rb-divider" />
          <div className="rb-theme">
            <span className="rb-title">Theme</span>
            <div className="rb-themerow">
              <button className={`rb-themebtn ${theme === "light" ? "rb-on" : ""}`} onClick={() => setTheme("light")}>
                <Sun size={14} /><span>Light</span>
              </button>
              <button className={`rb-themebtn ${theme === "dark" ? "rb-on" : ""}`} onClick={() => setTheme("dark")}>
                <Moon size={14} /><span>Dark</span>
              </button>
            </div>
          </div>
          <div className="rb-divider" />
          <button role="menuitem" className="rb-item" onClick={run(onLogout)}><LogOut size={16} />Log Out</button>
        </div>
      )}
    </div>
  );
}
