import { useState } from "react";
import { API_BASE_URL, getToken } from "../utils/auth";
import "./RoomModals.css";

function JoinRoomModal({ isOpen, onClose, onJoined }) {
  const [mode, setMode] = useState("code"); // "code" | "link"
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setError(
        mode === "link"
          ? "Please paste a room invitation link."
          : "Please enter a room invitation code."
      );
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const token = getToken();
      const response = await fetch(`${API_BASE_URL}/rooms/join`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: trimmed }),
      });

      const result = await response.json();
      if (response.ok && result.success && result.room) {
        setInputValue("");
        onJoined?.(result.room);
      } else {
        setError(result.message || "Unable to join room with that invitation.");
      }
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="room-modal-backdrop" onClick={onClose}>
      <div className="room-modal" onClick={(e) => e.stopPropagation()}>
        <div className="room-modal-header">
          <div className="room-modal-title-group">
            <div className="room-modal-icon join">
              <i className="fa-solid fa-door-open"></i>
            </div>
            <div>
              <h2>Join a Room</h2>
              <p>Enter an invitation code or paste an invitation link.</p>
            </div>
          </div>
          <button
            type="button"
            className="room-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div className="room-mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "code"}
            className={`room-mode-tab ${mode === "code" ? "active" : ""}`}
            onClick={() => {
              setMode("code");
              setError("");
            }}
          >
            Invitation Code
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "link"}
            className={`room-mode-tab ${mode === "link" ? "active" : ""}`}
            onClick={() => {
              setMode("link");
              setError("");
            }}
          >
            Invitation Link
          </button>
        </div>

        {error && (
          <div className="room-modal-error" role="alert">
            <i className="fa-solid fa-circle-exclamation"></i>
            <span>{error}</span>
          </div>
        )}

        <form className="room-modal-form" onSubmit={handleSubmit}>
          <label htmlFor="join-room-input">
            {mode === "link" ? "Invitation Link" : "Room Invitation Code"}
          </label>
          <input
            id="join-room-input"
            type="text"
            placeholder={
              mode === "link"
                ? "http://localhost:5173/invite/INV-8F2A1C"
                : "e.g. INV-8F2A1C"
            }
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              if (error) setError("");
            }}
            autoFocus
          />
          <span className="room-modal-hint">
            Your role (Editor or Viewer) is assigned automatically from the invitation.
          </span>

          <div className="room-modal-actions">
            <button
              type="button"
              className="room-btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="room-btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Joining..." : "Join Room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default JoinRoomModal;
