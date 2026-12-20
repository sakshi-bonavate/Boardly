import { useCallback, useEffect, useState } from "react";
import { api } from "../api";

const STATUS_LABELS = {
  active: "Active",
  revoked: "Revoked",
  expired: "Expired",
  exhausted: "Limit reached",
};

export default function SharePanel({ room, role, presence = [], onChanged, onShared, onClose }) {
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [inviteRole, setInviteRole] = useState("editor");
  const [expiresIn, setExpiresIn] = useState("24h");
  const [customExpiresAt, setCustomExpiresAt] = useState("");
  const [maxUses, setMaxUses] = useState("5");
  const [allowedEmail, setAllowedEmail] = useState("");
  const [requireApproval, setRequireApproval] = useState(false);
  const [invitations, setInvitations] = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [latestLink, setLatestLink] = useState("");
  const [sessionLinks, setSessionLinks] = useState({});

  const isOwner = role === "owner";
  const liveIds = new Set(presence.map((p) => String(p.userId || "")));
  const pendingRequests = isOwner && Array.isArray(room.joinRequests) ? room.joinRequests : [];
  const blockedUsers = isOwner && Array.isArray(room.blockedUsers) ? room.blockedUsers : [];

  const showMsg = (text) => {
    setErr("");
    setMsg(text);
    setTimeout(() => setMsg((cur) => (cur === text ? "" : cur)), 2400);
  };

  const loadInvitations = useCallback(async () => {
    if (!isOwner) return;
    setLoadingInvites(true);
    try {
      const list = await api(`/api/rooms/${room._id}/invitations`);
      setInvitations(Array.isArray(list) ? list : []);
    } catch (e) {
      setErr(e.message || "Could not load invitations");
    } finally {
      setLoadingInvites(false);
    }
  }, [isOwner, room._id]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      showMsg("Invitation link copied!");
      onShared?.();
    } catch {
      setErr("Copy failed, select and copy manually");
    }
  };

  const createInvitation = async (e) => {
    e.preventDefault();
    setErr("");
    setCreating(true);
    try {
      const payload = {
        role: inviteRole,
        expiresIn,
        maxUses: maxUses === "unlimited" ? null : Number(maxUses),
        requireApproval,
        ...(expiresIn === "custom" ? { customExpiresAt: new Date(customExpiresAt).toISOString() } : {}),
        ...(allowedEmail.trim() ? { allowedEmail: allowedEmail.trim() } : {}),
      };
      const res = await api(`/api/rooms/${room._id}/invitations`, {
        method: "POST",
        body: payload,
      });
      const fullLink = `${window.location.origin}${res.invitePath}`;
      setLatestLink(fullLink);
      setSessionLinks((prev) => ({ ...prev, [res.invitation._id]: fullLink }));
      setInvitations((prev) => [res.invitation, ...prev]);
      setAllowedEmail("");
      onShared?.();
      showMsg("Invitation link generated");
    } catch (e2) {
      setErr(e2.message || "Failed to generate invitation");
    } finally {
      setCreating(false);
    }
  };

  const revokeInvitation = async (inviteId) => {
    setErr("");
    setRevokingId(inviteId);
    try {
      const res = await api(`/api/rooms/${room._id}/invitations/${inviteId}/revoke`, {
        method: "POST",
      });
      setInvitations((prev) =>
        prev.map((inv) => (inv._id === inviteId ? res.invitation : inv))
      );
      if (sessionLinks[inviteId] === latestLink) {
        setLatestLink("");
      }
      showMsg("Invitation revoked");
    } catch (e) {
      setErr(e.message || "Could not revoke invitation");
    } finally {
      setRevokingId(null);
    }
  };

  const approveRequest = async (uid) => {
    setErr("");
    try {
      await api(`/api/rooms/${room._id}/requests/${uid}/approve`, { method: "POST" });
      onChanged();
      loadInvitations();
      showMsg("Member approved");
    } catch (e) {
      setErr(e.message);
      onChanged();
    }
  };

  const rejectRequest = async (uid) => {
    setErr("");
    try {
      await api(`/api/rooms/${room._id}/requests/${uid}/reject`, {
        method: "POST",
        body: { block: true },
      });
      onChanged();
      showMsg("Request denied and user blocked");
    } catch (e) {
      setErr(e.message);
    }
  };

  const unblock = async (uid) => {
    setErr("");
    try {
      await api(`/api/rooms/${room._id}/blocked/${uid}`, { method: "DELETE" });
      onChanged();
      showMsg("User unblocked");
    } catch (e) {
      setErr(e.message);
    }
  };

  const setRole = async (uid, r) => {
    try {
      await api(`/api/rooms/${room._id}/members/${uid}`, { method: "PATCH", body: { role: r } });
      onChanged();
    } catch (e) {
      setErr(e.message);
    }
  };

  const remove = async (uid) => {
    try {
      await api(`/api/rooms/${room._id}/members/${uid}`, { method: "DELETE" });
      onChanged();
      showMsg("Member removed and blocked from re-joining");
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <aside className="panel" aria-label="Share and members">
      <div className="panel-head">
        <h2>Share & members</h2>
        <button onClick={onClose} aria-label="Close panel">×</button>
      </div>

      {isOwner ? (
        <form className="invite-form" onSubmit={createInvitation}>
          <h3>Create invitation link</h3>
          <div className="invite-grid">
            <label>
              Role
              <select aria-label="Invitation role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                <option value="editor">Editor</option>
                <option value="viewer">Viewer (view only)</option>
              </select>
            </label>
            <label>
              Expires in
              <select aria-label="Invitation expiration" value={expiresIn} onChange={(e) => setExpiresIn(e.target.value)}>
                <option value="1h">1 hour</option>
                <option value="24h">24 hours</option>
                <option value="7d">7 days</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <label>
              Max uses
              <select aria-label="Maximum uses" value={maxUses} onChange={(e) => setMaxUses(e.target.value)}>
                <option value="1">1 use</option>
                <option value="5">5 uses</option>
                <option value="10">10 uses</option>
                <option value="unlimited">Unlimited</option>
              </select>
            </label>
            <label>
              Email (optional)
              <input
                type="email"
                aria-label="Restrict to email"
                placeholder="Any user"
                value={allowedEmail}
                onChange={(e) => setAllowedEmail(e.target.value)}
              />
            </label>
          </div>

          <label className="invite-check">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
            />
            <span>Require owner approval before entering</span>
          </label>

          {expiresIn === "custom" && (
            <label>
              Custom expiration date & time
              <input
                type="datetime-local"
                aria-label="Custom expiration"
                required
                value={customExpiresAt}
                onChange={(e) => setCustomExpiresAt(e.target.value)}
              />
            </label>
          )}

          <button type="submit" className="primary" disabled={creating}>
            {creating ? "Generating..." : "Generate invite link"}
          </button>

          {latestLink && (
            <div className="invite-generated">
              <p className="muted">New link (copy now — token is not stored in DB):</p>
              <div className="copy-row">
                <code className="ellipsis">{latestLink}</code>
                <button type="button" onClick={() => copy(latestLink)}>Copy</button>
              </div>
            </div>
          )}
        </form>
      ) : (
        <p className="muted">Only the board owner can generate or revoke invitation links.</p>
      )}

      {msg && <div className="note-msg" role="status">{msg}</div>}
      {err && <div className="error" role="alert">{err}</div>}

      {isOwner && pendingRequests.length > 0 && (
        <>
          <h3>Pending join requests ({pendingRequests.length})</h3>
          <ul className="invites">
            {pendingRequests.map((reqItem) => {
              const uid = String(reqItem.user?._id || reqItem.user || "");
              return (
                <li key={uid} className="invite-item">
                  <div className="invite-top">
                    <strong>{reqItem.name || "User"}</strong>
                    <span className="badge">{reqItem.role === "viewer" ? "Viewer" : "Editor"}</span>
                  </div>
                  {reqItem.email && <div className="invite-meta muted">{reqItem.email}</div>}
                  <div className="invite-actions">
                    <button type="button" className="primary" onClick={() => approveRequest(uid)}>Approve</button>
                    <button type="button" className="invite-revoke" onClick={() => rejectRequest(uid)}>Deny & Block</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {isOwner && (
        <>
          <h3>Invitations</h3>
          {loadingInvites ? (
            <p className="muted">Loading invitations...</p>
          ) : invitations.length === 0 ? (
            <p className="muted">No invitations created yet.</p>
          ) : (
            <ul className="invites">
              {invitations.map((inv) => {
                const status = inv.status || (inv.revokedAt ? "revoked" : "active");
                const isActive = status === "active";
                const link = sessionLinks[inv._id];
                return (
                  <li key={inv._id} className={`invite-item ${status}`}>
                    <div className="invite-top">
                      <span className={`invite-status ${status}`}>
                        {STATUS_LABELS[status] || status}
                      </span>
                      <span className="badge">{inv.role === "viewer" ? "Viewer" : "Editor"}</span>
                      {inv.requireApproval && <span className="badge">Approval</span>}
                      <span className="muted invite-uses">
                        {inv.usedCount}/{inv.maxUses ?? "∞"} uses
                      </span>
                    </div>
                    <div className="invite-meta muted">
                      Expires: {new Date(inv.expiresAt).toLocaleString()}
                      {inv.allowedEmail ? ` · Only: ${inv.allowedEmail}` : ""}
                    </div>
                    {Array.isArray(inv.uses) && inv.uses.length > 0 && (
                      <div className="invite-uses-log muted">
                        Used by: {inv.uses.map((u) => `${u.name || "User"}${u.email ? ` (${u.email})` : ""}`).join(", ")}
                      </div>
                    )}
                    <div className="invite-actions">
                      {isActive && link && (
                        <button type="button" onClick={() => copy(link)}>Copy link</button>
                      )}
                      {isActive && (
                        <button
                          type="button"
                          className="invite-revoke"
                          disabled={revokingId === inv._id}
                          onClick={() => revokeInvitation(inv._id)}
                        >
                          {revokingId === inv._id ? "Revoking..." : "Revoke"}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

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
              <span className="member-info">
                <span>
                  {m.user?.name || "Unknown"}
                  {isOnline && <span className="live-pill">● Live</span>}
                </span>
                {isOwner && m.user?.email && (
                  <small className="muted member-email">{m.user.email}</small>
                )}
              </span>
              {isOwner ? (
                <span className="row">
                  <select value={m.role} aria-label={`Role for ${m.user?.name}`}
                    onChange={(e) => setRole(m.user._id, e.target.value)}>
                    <option value="editor">Edit</option>
                    <option value="viewer">View only</option>
                  </select>
                  <button
                    onClick={() => remove(m.user._id)}
                    title="Remove and permanently block from re-joining"
                    aria-label={`Remove and block ${m.user?.name}`}
                  >
                    Block
                  </button>
                </span>
              ) : <span className="badge">{m.role === "viewer" ? "View only" : "Edit"}</span>}
            </li>
          );
        })}
      </ul>

      {isOwner && blockedUsers.length > 0 && (
        <>
          <h3>Blocked users ({blockedUsers.length})</h3>
          <ul className="members">
            {blockedUsers.map((b) => {
              const uid = String(b.user?._id || b.user || "");
              return (
                <li key={uid}>
                  <span className="member-info">
                    <span>{b.name || "Blocked user"}</span>
                    {b.email && <small className="muted member-email">{b.email}</small>}
                  </span>
                  <button type="button" onClick={() => unblock(uid)}>Unblock</button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </aside>
  );
}
