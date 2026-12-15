import { useState } from "react";
import { API_BASE_URL, getToken } from "../utils/auth";
import "./RoomModals.css";

function CreateRoomModal({ isOpen, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Please enter a room name.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const token = getToken();
      const response = await fetch(`${API_BASE_URL}/rooms`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: cleanName }),
      });

      const result = await response.json();
      if (response.ok && result.success && result.room) {
        setName("");
        onCreated?.(result.room);
      } else {
        setError(result.message || "Failed to create room.");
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
            <div className="room-modal-icon">
              <i className="fa-solid fa-users-rectangle"></i>
            </div>
            <div>
              <h2>Create a Room</h2>
              <p>Create a collaborative whiteboard room and invite others.</p>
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

        {error && (
          <div className="room-modal-error" role="alert">
            <i className="fa-solid fa-circle-exclamation"></i>
            <span>{error}</span>
          </div>
        )}

        <form className="room-modal-form" onSubmit={handleSubmit}>
          <label htmlFor="create-room-name">Room Name</label>
          <input
            id="create-room-name"
            type="text"
            placeholder="e.g. Design Sync Room"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError("");
            }}
            autoFocus
          />
          <span className="room-modal-hint">
            You will be the room Owner and receive a shareable invitation link.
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
              {isSubmitting ? "Creating..." : "Create Room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CreateRoomModal;
