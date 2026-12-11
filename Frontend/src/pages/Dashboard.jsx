
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../AuthContext";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [inviteRole, setInviteRole] = useState("editor");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const loadRooms = async () => {
    try {
      const data = await api("/api/rooms");
      setRooms(data);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const r = await api("/api/rooms", {
        method: "POST",
        body: { name, inviteRole }
      });
      nav(`/board/${r._id}`);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const join = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const r = await api("/api/rooms/join", {
        method: "POST",
        body: { code: code.trim() }
      });
      nav(`/board/${r._id}`);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const deleteBoard = async (room) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${room.name}"? This will also delete all its board content.`
    );

    if (!confirmed) return;

    setErr("");
    setDeletingId(room._id);

    try {
      await api(`/api/rooms/${room._id}`, {
        method: "DELETE"
      });

      setRooms((current) =>
        current.filter((r) => r._id !== room._id)
      );
    } catch (e) {
      setErr(e.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="page">
      <header className="topbar">
        <h1>Boardly</h1>
        <div className="grow" />
        <span className="muted">Hi, {user?.name}</span>
        <button onClick={logout}>Log out</button>
      </header>

      <main className="dash">
        <section className="card">
          <h2>New board</h2>
          <form onSubmit={create} className="stack">
            <label>
              Board name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g. Sprint planning"
              />
            </label>

            <label>
              People joining by invite can
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
              >
                <option value="editor">Edit</option>
                <option value="viewer">View only</option>
              </select>
            </label>

            <button className="primary">Create board</button>
          </form>
        </section>

        <section className="card">
          <h2>Join with a code</h2>
          <form onSubmit={join} className="stack">
            <label>
              Room code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                placeholder="e.g. a1b2c3d4"
              />
            </label>
            <button className="primary">Join board</button>
          </form>
        </section>

        {err && (
          <div className="error wide" role="alert">
            {err}
          </div>
        )}

        <section className="card wide">
          <h2>Your boards</h2>

          {loading && <p className="muted">Loading...</p>}

          {!loading && rooms.length === 0 && (
            <p className="muted">
              No boards yet. Create one or join with a code.
            </p>
          )}

          <ul className="room-list">
            {rooms.map((r) => {
              const isOwner = String(r.owner) === String(user?.id);

              return (
                <li key={r._id}>
                  <Link to={`/board/${r._id}`}>
                    <strong>{r.name}</strong>
                    <span className={`badge ${isOwner ? "owner" : ""}`}>
                      {isOwner ? "Owner" : "Member"}
                    </span>
                    <span className="muted">Code: {r.code}</span>
                    <span className="muted">
                      {new Date(r.updatedAt).toLocaleDateString()}
                    </span>
                  </Link>

                  {isOwner && (
                    <button
                      type="button"
                      className="delete-button"
                      disabled={deletingId === r._id}
                      onClick={() => deleteBoard(r)}
                    >
                      {deletingId === r._id ? "Deleting..." : "Delete"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </div>
  );
}
