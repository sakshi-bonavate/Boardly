const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const UserModel = require("../models/User");
const RoomModel = require("../models/Room");
const BoardModel = require("../models/Board");
const {
    listUserBoards,
    getUserBoard,
    saveUserBoard,
    deleteUserBoard,
    emitDraftsUpdate,
} = require("../controllers/BoardController");
const { getMemberRoleInRoom } = require("../controllers/RoomController");

const PARTICIPANT_COLORS = [
    "#3b82f6",
    "#ec4899",
    "#10b981",
    "#f59e0b",
    "#8b5cf6",
    "#ef4444",
    "#06b6d4",
];

// In-memory state for active collaborative live sessions: roomId -> { elements, notes, participants, colorIndex, saveTimer }
const liveRooms = new Map();

const getOrCreateRoom = (roomId) => {
    if (!liveRooms.has(roomId)) {
        liveRooms.set(roomId, {
            elements: [],
            notes: [],
            images: [],
            participants: new Map(),
            colorIndex: 0,
            saveTimer: null,
        });
    }
    return liveRooms.get(roomId);
};

const upsertById = (arr, item) => {
    if (!item || !item.id) return arr;
    const idx = arr.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
        const next = [...arr];
        next[idx] = item;
        return next;
    }
    return [...arr, item];
};

const splitElementsAndNotes = (mixed = []) => {
    const elements = [];
    const notes = [];
    const images = [];
    for (const el of mixed) {
        if (!el || !el.type) continue;
        if (el.type === "sticky-note") {
            notes.push({
                id: el.id || `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                x: typeof el.x === "number" ? el.x : 100,
                y: typeof el.y === "number" ? el.y : 100,
                width: typeof el.width === "number" ? el.width : 220,
                height: typeof el.height === "number" ? el.height : 190,
                text: el.text || "",
                color: el.backgroundColor || el.color || "yellow",
                zIndex: 10 + notes.length,
                autoFocus: false,
            });
        } else if (el.type === "image" && el.src) {
            images.push({
                id: el.id || `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                x: typeof el.x === "number" ? el.x : 120,
                y: typeof el.y === "number" ? el.y : 120,
                width: typeof el.width === "number" ? el.width : 300,
                height: typeof el.height === "number" ? el.height : 220,
                src: el.src,
                name: el.name || "Image",
                zIndex: 6 + images.length,
            });
        } else {
            elements.push(el);
        }
    }
    return { elements, notes, images };
};

const combineElementsAndNotes = (elements = [], notes = [], images = []) => [
    ...elements,
    ...images.map((img) => ({
        id: img.id,
        type: "image",
        x: Math.round(img.x),
        y: Math.round(img.y),
        width: Math.round(img.width || 300),
        height: Math.round(img.height || 220),
        src: img.src,
        name: img.name || "Image",
    })),
    ...notes.map((n) => ({
        id: n.id,
        type: "sticky-note",
        x: Math.round(n.x),
        y: Math.round(n.y),
        width: Math.round(n.width || 220),
        height: Math.round(n.height || 190),
        text: n.text || "",
        backgroundColor: n.color || "yellow",
    })),
];

const schedulePersistRoomElements = (roomId, room) => {
    if (mongoose.connection.readyState !== 1) return;
    if (room.saveTimer) clearTimeout(room.saveTimer);
    room.saveTimer = setTimeout(async () => {
        try {
            const combined = combineElementsAndNotes(room.elements, room.notes, room.images);
            const updatedRoom = await RoomModel.findOneAndUpdate(
                { roomId },
                { $set: { elements: combined } },
                { new: true }
            );
            if (updatedRoom?.boardId) {
                await BoardModel.updateOne(
                    { boardId: updatedRoom.boardId },
                    { $set: { elements: combined } }
                );
            }
        } catch (err) {
            console.error("Persist room elements error:", err);
        }
    }, 350);
};

const getParticipantsList = (room) => Array.from(room.participants.values());

const setupBoardSocket = (io) => {
    io.use((socket, next) => {
        const token = socket.handshake.auth?.token;
        if (!token) {
            return next(new Error("Authentication token required"));
        }

        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            socket.user = decoded;
            next();
        } catch {
            next(new Error("Invalid or expired token"));
        }
    });

    io.on("connection", (socket) => {
        const userId = socket.user._id;
        socket.join(`user:${userId}`);

        let username =
            socket.user.username ||
            socket.handshake.auth?.username ||
            socket.user.email ||
            "User";

        const usernameReady =
            !socket.user.username &&
            !socket.handshake.auth?.username &&
            mongoose.connection.readyState === 1
                ? UserModel.findById(userId)
                      .select("username email")
                      .then((userDoc) => {
                          if (userDoc?.username || userDoc?.email) {
                              username = userDoc.username || userDoc.email;
                          }
                      })
                      .catch(() => {})
                : Promise.resolve();

        const respondError = (ack, message) => {
            if (typeof ack === "function") {
                ack({ success: false, message });
            }
        };

        const canEditInRoom = (roomId) => {
            const room = liveRooms.get(roomId);
            const participant = room?.participants.get(socket.id);
            if (!participant) return false;
            if (participant.role === "Viewer") {
                socket.emit("live:permission-denied", {
                    message: "View-only mode: you do not have edit permissions in this room.",
                });
                return false;
            }
            return true;
        };

        const leaveCurrentLiveRoom = () => {
            const roomId = socket.currentLiveRoom;
            if (!roomId) return;

            socket.leave(`live:${roomId}`);
            socket.currentLiveRoom = null;

            const room = liveRooms.get(roomId);
            if (!room) return;

            room.participants.delete(socket.id);
            io.to(`live:${roomId}`).emit("live:cursor-remove", {
                socketId: socket.id,
            });
            io.to(`live:${roomId}`).emit(
                "live:participants",
                getParticipantsList(room)
            );

            if (room.participants.size === 0) {
                if (room.saveTimer) {
                    clearTimeout(room.saveTimer);
                    room.saveTimer = null;
                }
                liveRooms.delete(roomId);
            }
        };

        // =========================
        // DRAFTS EVENTS (registered synchronously before any async work)
        // =========================

        socket.on("drafts:list", async (ack) => {
            if (mongoose.connection.readyState !== 1) {
                return respondError(ack, "Database is not connected");
            }
            try {
                const drafts = await listUserBoards(userId);
                if (typeof ack === "function") ack({ success: true, drafts });
            } catch (err) {
                console.error("Socket drafts:list error:", err);
                respondError(ack, "Failed to load drafts");
            }
        });

        socket.on("draft:save", async (payload, ack) => {
            if (mongoose.connection.readyState !== 1) {
                return respondError(ack, "Database is not connected");
            }
            try {
                const board = await saveUserBoard({
                    userId,
                    boardId: payload?.boardId,
                    roomId: payload?.roomId,
                    title: payload?.title,
                    elements: payload?.elements,
                });
                await emitDraftsUpdate(io, userId);
                if (typeof ack === "function") ack({ success: true, board });
            } catch (err) {
                console.error("Socket draft:save error:", err);
                respondError(ack, err.message || "Failed to save draft");
            }
        });

        socket.on("draft:load", async ({ boardId } = {}, ack) => {
            if (mongoose.connection.readyState !== 1) {
                return respondError(ack, "Database is not connected");
            }
            try {
                const board = await getUserBoard({ userId, boardId });
                if (!board) return respondError(ack, "Draft not found");
                if (typeof ack === "function") ack({ success: true, board });
            } catch (err) {
                console.error("Socket draft:load error:", err);
                respondError(ack, "Failed to load draft");
            }
        });

        socket.on("draft:delete", async ({ boardId } = {}, ack) => {
            if (mongoose.connection.readyState !== 1) {
                return respondError(ack, "Database is not connected");
            }
            try {
                const deleted = await deleteUserBoard({ userId, boardId });
                if (!deleted) return respondError(ack, "Draft not found");
                await emitDraftsUpdate(io, userId);
                if (typeof ack === "function") ack({ success: true });
            } catch (err) {
                console.error("Socket draft:delete error:", err);
                respondError(ack, "Failed to delete draft");
            }
        });

        // =========================
        // LIVE COLLABORATION EVENTS
        // =========================

        socket.on("live:join", async ({ roomId, initialElements, initialNotes, initialImages } = {}, ack) => {
            await usernameReady;
            const cleanRoomId = typeof roomId === "string" ? roomId.trim() : "";
            if (!cleanRoomId) {
                return respondError(ack, "Room ID is required");
            }

            let roomRole = "Editor";
            let persistedRoom = null;

            if (mongoose.connection.readyState === 1) {
                try {
                    persistedRoom = await RoomModel.findOne({ roomId: cleanRoomId });
                    if (persistedRoom) {
                        const memberRole = getMemberRoleInRoom(persistedRoom, userId);
                        if (!memberRole) {
                            return respondError(
                                ack,
                                "You do not have access to this room. Please join using a valid invitation code."
                            );
                        }
                        roomRole = memberRole;
                    }
                } catch (err) {
                    console.error("Socket live:join room lookup error:", err);
                }
            }

            if (socket.currentLiveRoom && socket.currentLiveRoom !== cleanRoomId) {
                leaveCurrentLiveRoom();
            }

            const room = getOrCreateRoom(cleanRoomId);

            if (
                room.participants.size === 0 &&
                room.elements.length === 0 &&
                room.notes.length === 0 &&
                room.images.length === 0
            ) {
                if (persistedRoom && Array.isArray(persistedRoom.elements)) {
                    const split = splitElementsAndNotes(persistedRoom.elements);
                    room.elements = split.elements;
                    room.notes = split.notes;
                    room.images = split.images;
                } else {
                    if (Array.isArray(initialElements)) room.elements = [...initialElements];
                    if (Array.isArray(initialNotes)) room.notes = [...initialNotes];
                    if (Array.isArray(initialImages)) room.images = [...initialImages];
                }
            }

            const existingParticipant = room.participants.get(socket.id);
            const color =
                existingParticipant?.color ||
                PARTICIPANT_COLORS[room.colorIndex++ % PARTICIPANT_COLORS.length];

            room.participants.set(socket.id, {
                socketId: socket.id,
                userId: String(userId),
                username,
                color,
                role: roomRole,
            });

            socket.currentLiveRoom = cleanRoomId;
            socket.join(`live:${cleanRoomId}`);

            const participants = getParticipantsList(room);
            io.to(`live:${cleanRoomId}`).emit("live:participants", participants);

            if (typeof ack === "function") {
                ack({
                    success: true,
                    roomId: cleanRoomId,
                    role: roomRole,
                    roomName: persistedRoom?.name || null,
                    boardId: persistedRoom?.boardId || null,
                    elements: room.elements,
                    notes: room.notes,
                    images: room.images,
                    participants,
                });
            }
        });

        socket.on("live:leave", (ack) => {
            leaveCurrentLiveRoom();
            if (typeof ack === "function") ack({ success: true });
        });

        socket.on("live:draw-preview", ({ roomId, element } = {}) => {
            if (!roomId || !element || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            socket.to(`live:${roomId}`).emit("live:draw-preview", {
                socketId: socket.id,
                element,
            });
        });

        socket.on("live:draw-preview-clear", ({ roomId } = {}) => {
            if (!roomId || socket.currentLiveRoom !== roomId) return;
            socket.to(`live:${roomId}`).emit("live:draw-preview-clear", {
                socketId: socket.id,
            });
        });

        socket.on("live:element-add", ({ roomId, element } = {}) => {
            if (!roomId || !element || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.elements = upsertById(room.elements, element);
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:element-add", { element });
        });

        socket.on("live:element-move", ({ roomId, element } = {}) => {
            if (!roomId || !element || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.elements = upsertById(room.elements, element);
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:element-move", { element });
        });

        socket.on("live:elements-sync", ({ roomId, elements, notes, images } = {}) => {
            if (!roomId || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            if (Array.isArray(elements)) room.elements = elements;
            if (Array.isArray(notes)) room.notes = notes;
            if (Array.isArray(images)) room.images = images;
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:elements-sync", {
                elements: room.elements,
                notes: room.notes,
                images: room.images,
            });
        });

        socket.on("live:image-add", ({ roomId, image } = {}) => {
            if (!roomId || !image || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.images = upsertById(room.images, image);
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:image-add", { image });
        });

        socket.on("live:image-update", ({ roomId, id, patch } = {}) => {
            if (!roomId || !id || !patch || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.images = room.images.map((img) =>
                img.id === id ? { ...img, ...patch } : img
            );
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:image-update", { id, patch });
        });

        socket.on("live:image-delete", ({ roomId, id } = {}) => {
            if (!roomId || !id || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.images = room.images.filter((img) => img.id !== id);
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:image-delete", { id });
        });

        socket.on("live:note-add", ({ roomId, note } = {}) => {
            if (!roomId || !note || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.notes = upsertById(room.notes, note);
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:note-add", { note });
        });

        socket.on("live:note-update", ({ roomId, id, patch } = {}) => {
            if (!roomId || !id || !patch || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.notes = room.notes.map((n) => (n.id === id ? { ...n, ...patch } : n));
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:note-update", { id, patch });
        });

        socket.on("live:note-delete", ({ roomId, id } = {}) => {
            if (!roomId || !id || socket.currentLiveRoom !== roomId) return;
            if (!canEditInRoom(roomId)) return;
            const room = liveRooms.get(roomId);
            if (!room) return;
            room.notes = room.notes.filter((n) => n.id !== id);
            schedulePersistRoomElements(roomId, room);
            socket.to(`live:${roomId}`).emit("live:note-delete", { id });
        });

        socket.on("live:cursor-move", ({ roomId, x, y } = {}) => {
            if (!roomId || socket.currentLiveRoom !== roomId) return;
            const room = liveRooms.get(roomId);
            const participant = room?.participants.get(socket.id);
            if (!participant) return;
            socket.to(`live:${roomId}`).emit("live:cursor-move", {
                socketId: socket.id,
                username: participant.username,
                color: participant.color,
                x,
                y,
            });
        });

        socket.on("disconnect", () => {
            leaveCurrentLiveRoom();
        });

        // Emit initial drafts asynchronously after all listeners are attached
        if (mongoose.connection.readyState === 1) {
            listUserBoards(userId)
                .then((drafts) => {
                    socket.emit("drafts:updated", drafts);
                })
                .catch((err) => {
                    console.error("Initial drafts emit error:", err);
                });
        }
    });
};

module.exports = setupBoardSocket;
