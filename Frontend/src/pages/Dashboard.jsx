import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import BoardThumbnail from "../components/BoardThumbnail";
import CreateRoomModal from "../components/CreateRoomModal";
import JoinRoomModal from "../components/JoinRoomModal";
import { BOARD_TEMPLATES } from "../utils/boardTemplates";
import {
  ACTIVE_BOARD_KEY,
  API_BASE_URL,
  clearAuthSession,
  getLoggedInUser,
  getToken,
} from "../utils/auth";
import "./Dashboard.css";

const SIDEBAR_ITEMS = [
  { id: "boards", label: "My Boards", icon: "fa-solid fa-chalkboard" },
  { id: "rooms", label: "My Rooms", icon: "fa-solid fa-users-rectangle" },
  { id: "shared", label: "Shared With Me", icon: "fa-solid fa-share-from-square" },
  { id: "settings", label: "Settings", icon: "fa-solid fa-gear" },
];

function Dashboard({ onLogout }) {
  const [activeNav, setActiveNav] = useState("boards");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [boards, setBoards] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRoomsLoading, setIsRoomsLoading] = useState(true);

  const [sortBy, setSortBy] = useState("recent");
  const [viewMode, setViewMode] = useState("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [openMenuId, setOpenMenuId] = useState(null);

  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [joinRoomOpen, setJoinRoomOpen] = useState(false);

  const navigate = useNavigate();
  const user = getLoggedInUser();
  const displayName = user?.username || "User";
  const initial = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    const token = getToken();
    if (!token) return undefined;

    let cancelled = false;

    fetch(`${API_BASE_URL}/boards`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!cancelled && ok && data?.success) {
          setBoards(data.boards || []);
        }
      })
      .catch((err) => console.error("Dashboard load boards error:", err))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    fetch(`${API_BASE_URL}/rooms`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!cancelled && ok && data?.success) {
          setRooms(data.rooms || []);
        }
      })
      .catch((err) => console.error("Dashboard load rooms error:", err))
      .finally(() => {
        if (!cancelled) setIsRoomsLoading(false);
      });

    const socket = io(API_BASE_URL, { auth: { token } });
    socket.on("drafts:updated", (updatedDrafts) => {
      if (Array.isArray(updatedDrafts)) {
        setBoards(updatedDrafts);
        setIsLoading(false);
      }
    });
    socket.on("rooms:updated", (updatedRooms) => {
      if (Array.isArray(updatedRooms)) {
        setRooms(updatedRooms);
        setIsRoomsLoading(false);
      }
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, []);

  const visibleBoards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? boards.filter((b) => (b.title || "").toLowerCase().includes(q))
      : boards;

    return [...filtered].sort((a, b) => {
      if (sortBy === "name") {
        return (a.title || "").localeCompare(b.title || "");
      }
      return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    });
  }, [boards, searchQuery, sortBy]);

  const sharedRooms = useMemo(
    () => rooms.filter((r) => !r.isOwner),
    [rooms]
  );

  const handleOpenBlankBoard = () => {
    localStorage.removeItem(ACTIVE_BOARD_KEY);
    navigate("/home", { state: { blank: true } });
  };

  const handleOpenTemplate = (template) => {
    localStorage.removeItem(ACTIVE_BOARD_KEY);
    navigate("/home", {
      state: {
        template: {
          title: template.title,
          elements: template.elements,
        },
      },
    });
  };

  const handleOpenBoard = (boardId) => {
    localStorage.setItem(ACTIVE_BOARD_KEY, boardId);
    navigate("/home", { state: { boardId } });
  };

  const handleOpenRoom = (room) => {
    if (!room?.roomId) return;
    if (room.boardId) {
      localStorage.setItem(ACTIVE_BOARD_KEY, room.boardId);
    }
    navigate(`/home?room=${encodeURIComponent(room.roomId)}`);
  };

  const handleDeleteBoard = async (boardId) => {
    const token = getToken();
    setOpenMenuId(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/boards/${encodeURIComponent(boardId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok) {
        setBoards((prev) => prev.filter((b) => b.boardId !== boardId));
        if (localStorage.getItem(ACTIVE_BOARD_KEY) === boardId) {
          localStorage.removeItem(ACTIVE_BOARD_KEY);
        }
      }
    } catch (err) {
      console.error("Failed to delete board:", err);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    onLogout?.();
    navigate("/login", { replace: true });
  };

  const formatDate = (iso) => {
    if (!iso) return "Recently";
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Recently";
    }
  };

  const renderRoomsGrid = (roomList, emptyTitle, emptyDesc, showCreateBtn = true) => {
    if (isRoomsLoading) {
      return (
        <div className="dash-empty-state">
          <i className="fa-solid fa-spinner fa-spin"></i>
          <p>Loading rooms...</p>
        </div>
      );
    }

    if (roomList.length === 0) {
      return (
        <div className="dash-empty-state">
          <i className="fa-solid fa-users-rectangle"></i>
          <h3>{emptyTitle}</h3>
          <p>{emptyDesc}</p>
          <div className="dash-empty-actions">
            {showCreateBtn && (
              <button
                type="button"
                className="dash-primary-btn"
                onClick={() => setCreateRoomOpen(true)}
              >
                <i className="fa-solid fa-plus"></i>
                <span>Create Room</span>
              </button>
            )}
            <button
              type="button"
              className="dash-outline-btn"
              onClick={() => setJoinRoomOpen(true)}
            >
              <i className="fa-solid fa-door-open"></i>
              <span>Join a Room</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="dash-rooms-grid">
        {roomList.map((room) => (
          <div key={room.roomId} className="room-card">
            <div
              className="room-card-thumb"
              onClick={() => handleOpenRoom(room)}
            >
              <BoardThumbnail elements={room.elements} />
              <span
                className={`room-role-pill ${(room.userRole || "Editor").toLowerCase()}`}
              >
                {room.userRole || "Editor"}
              </span>
            </div>

            <div className="room-card-body">
              <div className="room-card-header">
                <h3 className="room-card-title">{room.name}</h3>
                <span className="room-members-badge">
                  <i className="fa-solid fa-user-group"></i>
                  <span>{room.memberCount || 1}</span>
                </span>
              </div>

              <div className="room-card-meta-list">
                <span>
                  <i className="fa-regular fa-user"></i>
                  Owner: <strong>{room.isOwner ? "You" : room.ownerName}</strong>
                </span>
                <span>
                  <i className="fa-regular fa-clock"></i>
                  Updated {formatDate(room.updatedAt)}
                </span>
              </div>

              <button
                type="button"
                className="room-open-btn"
                onClick={() => handleOpenRoom(room)}
              >
                <span>Open Room</span>
                <i className="fa-solid fa-arrow-right"></i>
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderBoardsSection = () => (
    <section className="dash-boards-section">
      <div className="dash-container">
        <div className="dash-section-head boards-head">
          <h2>Your Boards</h2>

          <div className="dash-controls">
            <div className="dash-search-wrap">
              <i className="fa-solid fa-magnifying-glass"></i>
              <input
                type="text"
                placeholder="Search boards..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="dash-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort boards"
            >
              <option value="recent">Sort by: Recently updated</option>
              <option value="name">Sort by: Title (A–Z)</option>
            </select>

            <div className="dash-view-toggle">
              <button
                type="button"
                className={viewMode === "grid" ? "active" : ""}
                onClick={() => setViewMode("grid")}
                title="Grid view"
                aria-label="Grid view"
              >
                <i className="fa-solid fa-table-cells-large"></i>
              </button>
              <button
                type="button"
                className={viewMode === "list" ? "active" : ""}
                onClick={() => setViewMode("list")}
                title="List view"
                aria-label="List view"
              >
                <i className="fa-solid fa-list"></i>
              </button>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="dash-empty-state">
            <i className="fa-solid fa-spinner fa-spin"></i>
            <p>Loading your boards...</p>
          </div>
        ) : visibleBoards.length === 0 ? (
          <div className="dash-empty-state">
            <i className="fa-regular fa-note-sticky"></i>
            <h3>
              {searchQuery ? "No matching boards found" : "No saved boards yet"}
            </h3>
            <p>
              {searchQuery
                ? "Try a different search term."
                : "Create a new board or pick a template above, then save it from the menu."}
            </p>
            {!searchQuery && (
              <button
                type="button"
                className="dash-primary-btn"
                onClick={handleOpenBlankBoard}
              >
                <i className="fa-solid fa-plus"></i>
                <span>Create your first board</span>
              </button>
            )}
          </div>
        ) : (
          <div className={`dash-boards-grid ${viewMode}`}>
            {visibleBoards.map((board) => (
              <div
                key={board.boardId}
                className="board-card"
                onClick={() => handleOpenBoard(board.boardId)}
              >
                <div className="board-card-thumb">
                  <BoardThumbnail elements={board.elements} />
                </div>

                <div className="board-card-body">
                  <div className="board-card-top">
                    <h3 className="board-card-title">{board.title}</h3>

                    <div
                      className="board-card-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="board-count-badge">
                        {(board.elements || []).length} items
                      </span>
                      <button
                        type="button"
                        className="board-more-btn"
                        onClick={() =>
                          setOpenMenuId((curr) =>
                            curr === board.boardId ? null : board.boardId
                          )
                        }
                        aria-label={`Options for ${board.title}`}
                      >
                        <i className="fa-solid fa-ellipsis-vertical"></i>
                      </button>

                      {openMenuId === board.boardId && (
                        <div className="board-card-menu">
                          <button
                            type="button"
                            onClick={() => handleOpenBoard(board.boardId)}
                          >
                            <i className="fa-regular fa-folder-open"></i>
                            <span>Open Board</span>
                          </button>
                          <button
                            type="button"
                            className="danger"
                            onClick={() => handleDeleteBoard(board.boardId)}
                          >
                            <i className="fa-regular fa-trash-can"></i>
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="board-card-meta">
                    Last updated {formatDate(board.updatedAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );

  const renderCreateBoardBand = () => (
    <section className="dash-create-band">
      <div className="dash-container">
        <div className="dash-section-head">
          <h2>Create New Board</h2>
          <button
            type="button"
            className="dash-link-btn"
            onClick={handleOpenBlankBoard}
          >
            <span>Blank Canvas</span>
            <i className="fa-solid fa-arrow-right"></i>
          </button>
        </div>

        <div className="dash-templates-grid">
          <button
            type="button"
            className="template-card new-board-card"
            onClick={handleOpenBlankBoard}
          >
            <div className="template-preview new-board-preview">
              <i className="fa-solid fa-plus"></i>
            </div>
            <span className="template-title">New Board</span>
          </button>

          {BOARD_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="template-card"
              onClick={() => handleOpenTemplate(tpl)}
            >
              <div className="template-preview">
                <BoardThumbnail elements={tpl.elements} />
              </div>
              <span className="template-title">{tpl.title}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );

  return (
    <div className="dashboard-layout" onClick={() => setOpenMenuId(null)}>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="dash-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside className={`dash-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="dash-sidebar-brand">
          <div className="dash-brand-icon">
            <i className="fa-solid fa-pen-nib"></i>
          </div>
          <span className="dash-brand-name">Dashboard</span>
        </div>

        <nav className="dash-nav" aria-label="Dashboard navigation">
          {SIDEBAR_ITEMS.map((item) => {
            const count =
              item.id === "boards"
                ? boards.length
                : item.id === "rooms"
                  ? rooms.length
                  : item.id === "shared"
                    ? sharedRooms.length
                    : null;

            return (
              <button
                key={item.id}
                type="button"
                className={`dash-nav-item ${activeNav === item.id ? "active" : ""}`}
                onClick={() => {
                  setActiveNav(item.id);
                  setSidebarOpen(false);
                }}
              >
                <i className={item.icon}></i>
                <span>{item.label}</span>
                {count !== null && count > 0 && (
                  <span className="dash-nav-badge">{count}</span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="dashboard-page">
        <header className="dash-header">
          <div className="dash-header-left">
            <button
              type="button"
              className="dash-mobile-menu-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation"
            >
              <i className="fa-solid fa-bars"></i>
            </button>
            <div className="dash-greeting">
              <h1>
                Hey, welcome <span>{displayName}</span>
              </h1>
              <p>Pick a template or jump back into your saved boards</p>
            </div>
          </div>

          <div className="dash-header-right">
            <div className="dash-user-pill">
              <span className="dash-user-name">{displayName}</span>
              <div className="dash-avatar" title={user?.email || displayName}>
                {initial}
              </div>
            </div>

            <button
              type="button"
              className="dash-logout-btn"
              onClick={handleLogout}
              title="Log Out"
            >
              <i className="fa-solid fa-right-from-bracket"></i>
              <span>Log Out</span>
            </button>
          </div>
        </header>

        {activeNav === "boards" && (
          <>
            {renderCreateBoardBand()}
            {renderBoardsSection()}
          </>
        )}

        {activeNav === "rooms" && (
          <section className="dash-boards-section">
            <div className="dash-container">
              <div className="dash-section-head">
                <div>
                  <h2>My Rooms</h2>
                  <p className="dash-section-sub">
                    Rooms you created and collaborative rooms you have joined.
                  </p>
                </div>
              </div>

              {renderRoomsGrid(
                rooms,
                "You haven't created or joined any rooms yet",
                "Create a new collaborative room or join one using an invitation code or link."
              )}

              {rooms.length > 0 && (
                <div className="dash-action-buttons" style={{ marginTop: 20 }}>
                  <button
                    type="button"
                    className="dash-action-btn primary"
                    onClick={() => setCreateRoomOpen(true)}
                  >
                    <i className="fa-solid fa-plus"></i>
                    <span>Create Room</span>
                  </button>
                  <button
                    type="button"
                    className="dash-action-btn secondary"
                    onClick={() => setJoinRoomOpen(true)}
                  >
                    <i className="fa-solid fa-door-open"></i>
                    <span>Join a Room</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {activeNav === "shared" && (
          <section className="dash-boards-section">
            <div className="dash-container">
              <div className="dash-section-head">
                <div>
                  <h2>Shared With Me</h2>
                  <p className="dash-section-sub">
                    Collaborative rooms shared with you by other Boardly members.
                  </p>
                </div>
                <button
                  type="button"
                  className="dash-action-btn primary"
                  onClick={() => setJoinRoomOpen(true)}
                >
                  <i className="fa-solid fa-door-open"></i>
                  <span>Join a Room</span>
                </button>
              </div>

              {renderRoomsGrid(
                sharedRooms,
                "No shared rooms yet",
                "Ask a teammate for a room invitation code or link, then click Join a Room.",
                false
              )}
            </div>
          </section>
        )}

        {activeNav === "settings" && (
          <section className="dash-boards-section">
            <div className="dash-container">
              <div className="dash-section-head">
                <h2>Account Settings</h2>
              </div>

              <div className="dash-settings-card">
                <div className="dash-settings-profile">
                  <div className="dash-avatar large">{initial}</div>
                  <div>
                    <h3>{displayName}</h3>
                    <p>{user?.email || "Signed-in Boardly account"}</p>
                  </div>
                </div>

                <div className="dash-settings-stats">
                  <div className="dash-stat-box">
                    <span>Saved Boards</span>
                    <strong>{boards.length}</strong>
                  </div>
                  <div className="dash-stat-box">
                    <span>My Rooms</span>
                    <strong>{rooms.length}</strong>
                  </div>
                  <div className="dash-stat-box">
                    <span>Shared With Me</span>
                    <strong>{sharedRooms.length}</strong>
                  </div>
                </div>

                <div className="dash-settings-actions">
                  <button
                    type="button"
                    className="dash-logout-btn"
                    onClick={handleLogout}
                  >
                    <i className="fa-solid fa-right-from-bracket"></i>
                    <span>Log Out</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      <CreateRoomModal
        isOpen={createRoomOpen}
        onClose={() => setCreateRoomOpen(false)}
        onCreated={(room) => {
          setCreateRoomOpen(false);
          setRooms((prev) => [room, ...prev]);
          handleOpenRoom(room);
        }}
      />

      <JoinRoomModal
        isOpen={joinRoomOpen}
        onClose={() => setJoinRoomOpen(false)}
        onJoined={(room) => {
          setJoinRoomOpen(false);
          setRooms((prev) => {
            const exists = prev.some((r) => r.roomId === room.roomId);
            return exists
              ? prev.map((r) => (r.roomId === room.roomId ? room : r))
              : [room, ...prev];
          });
          handleOpenRoom(room);
        }}
      />
    </div>
  );
}

export default Dashboard;
