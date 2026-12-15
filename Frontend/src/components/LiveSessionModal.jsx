import { useState } from "react";
import { API_BASE_URL, getToken } from "../utils/auth";
import "./LiveSessionModal.css";

function parseRoomInput(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.includes("://") || trimmed.includes("room=")) {
      const url = new URL(
        trimmed.startsWith("http")
          ? trimmed
          : `http://dummy/${trimmed.replace(/^\/+/, "")}`
      );
      const roomParam = url.searchParams.get("room");
      if (roomParam) return roomParam.trim();
    }
  } catch {
    // Fallback to raw trimmed string
  }
  return trimmed;
}

function LiveSessionModal({
  isOpen,
  onClose,
  liveRoomId,
  roomDetails,
  roomRole,
  participants = [],
  mySocketId,
  onStartLive,
  onJoinLive,
  onLeaveLive,
  onRoomUpdated,
}) {
  const [roomInput, setRoomInput] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [error, setError] = useState("");
  const [inviteRole, setInviteRole] = useState("Editor");
  const [isGenerating, setIsGenerating] = useState(false);

  if (!isOpen) return null;

  const isPersistentRoom = Boolean(roomDetails);
  const isOwner = roomRole === "Owner";
  const activeInvitations = (roomDetails?.invitations || []).filter(
    (i) => i.status === "active"
  );
  const latestInvite = activeInvitations[0] || null;

  const inviteUrl = isPersistentRoom && latestInvite
    ? `${window.location.origin}/invite/${encodeURIComponent(latestInvite.code)}`
    : liveRoomId
      ? `${window.location.origin}/home?room=${encodeURIComponent(liveRoomId)}`
      : "";

  const handleCopy = async (text, key) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      setError("Could not copy automatically. Copy the text manually.");
    }
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    const cleanRoom = parseRoomInput(roomInput);
    if (!cleanRoom) {
      setError("Enter a room code, invite code, or paste a link.");
      return;
    }
    setError("");
    const res = await onJoinLive(cleanRoom);
    if (res?.success) {
      setRoomInput("");
    } else if (res?.message) {
      setError(res.message);
    }
  };

  const handleGenerateInvite = async () => {
    if (!liveRoomId) return;
    setIsGenerating(true);
    setError("");
    try {
      const res = await fetch(
        `${API_BASE_URL}/rooms/${encodeURIComponent(liveRoomId)}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({ role: inviteRole }),
        }
      );
      const data = await res.json();
      if (res.ok && data.success && data.room) {
        onRoomUpdated?.(data.room);
      } else {
        setError(data.message || "Could not generate invitation.");
      }
    } catch {
      setError("Failed to generate invitation.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRevokeInvite = async (code) => {
    if (!liveRoomId || !code) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/rooms/${encodeURIComponent(liveRoomId)}/invitations/${encodeURIComponent(code)}/revoke`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${getToken()}` },
        }
      );
      const data = await res.json();
      if (res.ok && data.success && data.room) {
        onRoomUpdated?.(data.room);
      }
    } catch {
      setError("Failed to revoke invitation.");
    }
  };

  return (
    <div className="live-modal-backdrop" onClick={onClose}>
      <div className="live-modal" onClick={(e) => e.stopPropagation()}>
        <div className="live-modal-header">
          <div className="live-modal-title-wrap">
            <div className={`live-status-dot ${liveRoomId ? "online" : ""}`}></div>
            <div>
              <h3>
                {liveRoomId
                  ? roomDetails?.name || "Live Session Active"
                  : "Start or Join Live Session"}
              </h3>
              <p>
                {liveRoomId
                  ? `Your role: ${roomRole || "Editor"} • Real-time sync enabled`
                  : "Collaborate on the same board simultaneously with Socket.IO."}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="live-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {error && (
          <div className="live-modal-error" role="alert">
            <i className="fa-solid fa-circle-exclamation"></i>
            <span>{error}</span>
          </div>
        )}

        {liveRoomId ? (
          <div className="live-active-body">
            <div className="live-room-box">
              <div>
                <span className="live-box-label">
                  {isPersistentRoom && latestInvite ? "Invitation Code" : "Room Code"}
                </span>
                <div className="live-room-code">
                  {isPersistentRoom && latestInvite ? latestInvite.code : liveRoomId}
                </div>
              </div>
              <div className="live-copy-group">
                {isPersistentRoom && latestInvite && (
                  <button
                    type="button"
                    className="live-copy-btn"
                    onClick={() => handleCopy(latestInvite.code, "code")}
                  >
                    <i
                      className={`fa-solid ${
                        copiedKey === "code" ? "fa-check" : "fa-copy"
                      }`}
                    ></i>
                    <span>{copiedKey === "code" ? "Copied!" : "Copy Code"}</span>
                  </button>
                )}
                {inviteUrl && (
                  <button
                    type="button"
                    className="live-copy-btn"
                    onClick={() => handleCopy(inviteUrl, "link")}
                  >
                    <i
                      className={`fa-solid ${
                        copiedKey === "link" ? "fa-check" : "fa-link"
                      }`}
                    ></i>
                    <span>{copiedKey === "link" ? "Copied!" : "Copy Invite Link"}</span>
                  </button>
                )}
              </div>
            </div>

            {isPersistentRoom && isOwner && (
              <div className="live-invite-admin">
                <div className="live-invite-controls">
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    aria-label="Invitation role"
                  >
                    <option value="Editor">Role: Editor</option>
                    <option value="Viewer">Role: Viewer</option>
                  </select>
                  <button
                    type="button"
                    className="live-gen-invite-btn"
                    onClick={handleGenerateInvite}
                    disabled={isGenerating}
                  >
                    {isGenerating ? "Generating..." : "New Invite"}
                  </button>
                </div>

                {activeInvitations.length > 0 && (
                  <div className="live-invite-list">
                    {activeInvitations.slice(0, 3).map((inv) => (
                      <div key={inv.code} className="live-invite-row">
                        <span className="live-invite-code">{inv.code}</span>
                        <span className="live-invite-role">{inv.role}</span>
                        <button
                          type="button"
                          className="live-revoke-btn"
                          onClick={() => handleRevokeInvite(inv.code)}
                          title="Revoke invitation"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="live-participants-section">
              <div className="live-participants-head">
                <span>Connected Participants</span>
                <span className="live-count-pill">{participants.length}</span>
              </div>

              <ul className="live-participants-list">
                {participants.map((p) => {
                  const isMe = p.socketId === mySocketId;
                  const initial = (p.username || "U").charAt(0).toUpperCase();
                  return (
                    <li key={p.socketId} className="live-participant-item">
                      <span
                        className="live-participant-avatar"
                        style={{ backgroundColor: p.color || "#3b82f6" }}
                      >
                        {initial}
                      </span>
                      <span className="live-participant-name">
                        {p.username}
                        {isMe && <span className="live-you-tag"> (You)</span>}
                      </span>
                      {p.role && (
                        <span className="live-participant-role">{p.role}</span>
                      )}
                      <span
                        className="live-participant-dot"
                        style={{ backgroundColor: p.color || "#10b981" }}
                      ></span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="live-modal-footer">
              <button
                type="button"
                className="live-leave-btn"
                onClick={() => {
                  onLeaveLive();
                  onClose();
                }}
              >
                <i className="fa-solid fa-right-from-bracket"></i>
                <span>Leave Session</span>
              </button>
              <button
                type="button"
                className="live-done-btn"
                onClick={onClose}
              >
                Back to Board
              </button>
            </div>
          </div>
        ) : (
          <div className="live-setup-body">
            <button
              type="button"
              className="live-start-btn"
              onClick={async () => {
                setError("");
                const res = await onStartLive();
                if (!res?.success && res?.message) {
                  setError(res.message);
                }
              }}
            >
              <i className="fa-solid fa-video"></i>
              <span>Start Live Session Now</span>
            </button>

            <div className="live-divider">
              <span>or join with a room code</span>
            </div>

            <form className="live-join-form" onSubmit={handleJoinSubmit}>
              <input
                type="text"
                placeholder="Paste room code or invite link"
                value={roomInput}
                onChange={(e) => {
                  setRoomInput(e.target.value);
                  if (error) setError("");
                }}
              />
              <button type="submit" className="live-join-btn">
                Join
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default LiveSessionModal;
