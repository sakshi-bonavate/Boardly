import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AuthDoodles from "../components/AuthDoodles";
import { ACTIVE_BOARD_KEY, API_BASE_URL, getToken } from "../utils/auth";
import "./Auth.css";

const inFlightInvites = new Map();

function redeemInviteOnce(code, token) {
  const key = `${token}:${code}`;
  if (inFlightInvites.has(key)) {
    return inFlightInvites.get(key);
  }

  const promise = fetch(`${API_BASE_URL}/rooms/join`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code }),
  })
    .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
    .finally(() => {
      setTimeout(() => inFlightInvites.delete(key), 1500);
    });

  inFlightInvites.set(key, promise);
  return promise;
}

function InviteJoin() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [statusMessage, setStatusMessage] = useState("Validating your invitation...");
  const [error, setError] = useState("");

  useEffect(() => {
    const token = getToken();
    if (!token || !code) return;

    let cancelled = false;

    redeemInviteOnce(code, token)
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (ok && data?.success && data.room) {
          setStatusMessage(`Joining "${data.room.name}"...`);
          if (data.room.boardId) {
            localStorage.setItem(ACTIVE_BOARD_KEY, data.room.boardId);
          }
          navigate(`/home?room=${encodeURIComponent(data.room.roomId)}`, {
            replace: true,
          });
        } else {
          setError(data?.message || "This invitation link is invalid or unavailable.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Unable to reach the server to validate this invitation.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, navigate]);

  return (
    <div className="auth-page">
      <AuthDoodles />
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-brand-pill">
            <span className="auth-brand-dot"></span>
            <span>Boardly Room Invitation</span>
          </div>
          <div className="auth-logo">
            <i className={`fa-solid ${error ? "fa-triangle-exclamation" : "fa-door-open"}`}></i>
          </div>
          <h1>{error ? "Invitation Unavailable" : "Joining Room"}</h1>
          <p>{error ? "We couldn't complete this invitation." : statusMessage}</p>
        </div>

        {error ? (
          <>
            <div className="auth-alert error" role="alert">
              <i className="fa-solid fa-circle-exclamation"></i>
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="auth-submit-btn"
              style={{ width: "100%" }}
              onClick={() => navigate("/dashboard", { replace: true })}
            >
              <span>Go to Dashboard</span>
              <i className="fa-solid fa-arrow-right"></i>
            </button>
          </>
        ) : (
          <div style={{ textAlign: "center", padding: "12px 0", color: "#475569" }}>
            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: 22 }}></i>
          </div>
        )}
      </div>
    </div>
  );
}

export default InviteJoin;
