import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";

export default function JoinLink() {
  const { code } = useParams();
  const nav = useNavigate();
  const [err, setErr] = useState("");

  useEffect(() => {
    api("/api/rooms/join", { method: "POST", body: { code } })
      .then((r) => nav(`/board/${r._id}`, { replace: true }))
      .catch((e) => setErr(e.message));
  }, [code, nav]);

  return (
    <div className="auth-page">
      <div className="card auth-card">
        {err ? (<><div className="error" role="alert">{err}</div><Link to="/">Back to boards</Link></>)
             : <p>Joining board...</p>}
      </div>
    </div>
  );
}
