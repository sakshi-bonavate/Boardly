import { useState } from "react";
import { api } from "../api";

export default function SharePanel({ room, role, presence = [], onChanged, onShared, onClose }) {
  const [msg, setMsg] = useState("");
  const link = `${window.location.origin}/join/${room.code}`;
  const isOwner = role === "owner";
  const liveIds = new Set(presence.map((p) => String(p.userId || "")));

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setMsg("Copied!"); onShared?.(); }
    catch { setMsg("Copy failed, select and copy manually"); }
    setTimeout(() => setMsg(""), 2000);
  };
  const setRole = async (uid, r) => {
    try { await api(`/api/rooms/${room._id}/members/${uid}`, { method: "PATCH", body: { role: r } }); onChanged(); }
    catch (e) { setMsg(e.message); }
  };
  const remove = async (uid) => {
    try { await api(`/api/rooms/${room._id}/members/${uid}`, { method: "DELETE" }); onChanged(); }
    catch (e) { setMsg(e.message); }
  };

  return (
    <aside className="panel" aria-label="Share and members">
      <div className="panel-head">
        <h2>Share & members</h2>
        <button onClick={onClose} aria-label="Close panel">×</button>
      </div>
      <p className="muted">Room code</p>
      <div className="copy-row">
        <code>{room.code}</code>
        <button onClick={() => copy(room.code)}>Copy</button>
      </div>
      <p className="muted">Invite link</p>
      <div className="copy-row">
        <code className="ellipsis">{link}</code>
        <button onClick={() => copy(link)}>Copy</button>
      </div>
      <p className="muted">New joiners get: <strong>{room.inviteRole === "viewer" ? "view only" : "edit"}</strong></p>
      {msg && <div className="note-msg" role="status">{msg}</div>}

      <h3>Members</h3>
      <ul className="members">
        <li>
          <span>
            {room.owner?.name || "Owner"}
            {liveIds.has(String(room.owner?._id || room.owner)) && <span className="live-pill">● Live</span>}
          </span>
          <span className="badge owner">Owner</span>
        </li>
        {room.members.map((m) => {
          const uid = String(m.user?._id || m.user || "");
          const isOnline = liveIds.has(uid);
          return (
            <li key={m.user?._id || m._id}>
              <span>
                {m.user?.name || "Unknown"}
                {isOnline && <span className="live-pill">● Live</span>}
              </span>
              {isOwner ? (
                <span className="row">
                  <select value={m.role} aria-label={`Role for ${m.user?.name}`}
                    onChange={(e) => setRole(m.user._id, e.target.value)}>
                    <option value="editor">Edit</option>
                    <option value="viewer">View only</option>
                  </select>
                  <button onClick={() => remove(m.user._id)} aria-label={`Remove ${m.user?.name}`}>Remove</button>
                </span>
              ) : <span className="badge">{m.role === "viewer" ? "View only" : "Edit"}</span>}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
