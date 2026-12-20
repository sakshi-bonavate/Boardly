import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";

export default function JoinLink() {
  const { code } = useParams();
  const nav = useNavigate();
  const [err, setErr] = useState("");
  const [pendingRoom, setPendingRoom] = useState(null);

  useEffect(() => {
    let active = true;
    const token = (code || "").trim();
    if (!token) {
      setErr("Invalid invitation link.");
      return;
    }

    api("/api/rooms/join", { method: "POST", body: { token } })
      .then((r) => {
        if (!active) return;
        if (r?.pending && r.roomId) {
          setPendingRoom({ id: r.roomId, name: r.roomName });
        } else {
          nav(`/board/${r._id}`, { replace: true });
        }
      })
      .catch((e) => {
        if (active) setErr(e.message || "Unable to join board with this invitation.");
      });

    return () => {
      active = false;
    };
  }, [code, nav]);

  useEffect(() => {
    if (!pendingRoom?.id) return;
    let active = true;
    const poll = setInterval(async () => {
      try {
        const res = await api(`/api/rooms/${pendingRoom.id}/join-status`);
        if (!active) return;
        if (res.status === "approved") {
          clearInterval(poll);
          nav(`/board/${pendingRoom.id}`, { replace: true });
        } else if (res.status === "blocked" || res.status === "denied") {
          clearInterval(poll);
          setPendingRoom(null);
          setErr(res.message || "Access denied by board owner.");
        }
      } catch (e) {
        if (active) {
          clearInterval(poll);
          setPendingRoom(null);
          setErr(e.message || "Unable to check approval status.");
        }
      }
    }, 2500);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [pendingRoom, nav]);

  return (
    <div className="auth-page">
      <div className="card auth-card">
        {err ? (
          <>
            <div className="error" role="alert">{err}</div>
            <Link to="/">Back to boards</Link>
          </>
        ) : pendingRoom ? (
          <>
            <h3>Waiting for owner approval</h3>
            <p className="muted">
              Your request to join <strong>{pendingRoom.name || "this board"}</strong> is pending.
              You will enter automatically once the board owner approves.
            </p>
            <Link to="/">Back to boards</Link>
          </>
        ) : (
          <p>Validating invitation and joining board...</p>
        )}
      </div>
    </div>
  );
}
