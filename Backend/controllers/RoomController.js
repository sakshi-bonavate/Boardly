const crypto = require("crypto");
const mongoose = require("mongoose");
const RoomModel = require("../models/Room");
const BoardModel = require("../models/Board");

const isDatabaseReady = () => mongoose.connection.readyState === 1;

const generateShortCode = (prefix, bytes = 4) =>
    `${prefix}-${crypto.randomBytes(bytes).toString("hex").toUpperCase()}`;

const extractInviteCode = (rawInput) => {
    const trimmed = typeof rawInput === "string" ? rawInput.trim() : "";
    if (!trimmed) return "";

    try {
        if (trimmed.includes("://") || trimmed.includes("/invite/")) {
            const normalized = trimmed.startsWith("http")
                ? trimmed
                : `http://dummy/${trimmed.replace(/^\/+/, "")}`;
            const url = new URL(normalized);
            const queryInvite = url.searchParams.get("invite") || url.searchParams.get("code");
            if (queryInvite) return queryInvite.trim().toUpperCase();

            const match = url.pathname.match(/\/invite\/([^/?#]+)/i);
            if (match && match[1]) return decodeURIComponent(match[1]).trim().toUpperCase();
        }
    } catch {
        // Fallback to raw code
    }

    return trimmed.toUpperCase();
};

const getMemberRoleInRoom = (roomDoc, userId) => {
    const uid = String(userId);
    const ownerId = roomDoc.owner?._id ? String(roomDoc.owner._id) : String(roomDoc.owner);
    if (ownerId === uid) return "Owner";

    const member = (roomDoc.members || []).find((m) => {
        const mid = m.userId?._id ? String(m.userId._id) : String(m.userId);
        return mid === uid;
    });
    return member ? member.role : null;
};

const serializeRoom = (roomDoc, currentUserId) => {
    const ownerObj = roomDoc.owner && typeof roomDoc.owner === "object" && roomDoc.owner._id
        ? roomDoc.owner
        : null;
    const ownerId = ownerObj ? String(ownerObj._id) : String(roomDoc.owner);
    const ownerName = ownerObj?.username || ownerObj?.email || "Owner";
    const userRole = getMemberRoleInRoom(roomDoc, currentUserId);
    const isOwner = ownerId === String(currentUserId);

    const uniqueMemberIds = new Set([ownerId]);
    for (const m of roomDoc.members || []) {
        const mid = m.userId?._id ? String(m.userId._id) : String(m.userId);
        uniqueMemberIds.add(mid);
    }

    return {
        roomId: roomDoc.roomId,
        name: roomDoc.name,
        boardId: roomDoc.boardId,
        ownerId,
        ownerName,
        isOwner,
        userRole,
        memberCount: uniqueMemberIds.size,
        elements: Array.isArray(roomDoc.elements) ? roomDoc.elements : [],
        invitations: isOwner
            ? (roomDoc.invitations || []).map((inv) => ({
                  code: inv.code,
                  role: inv.role,
                  status: inv.status,
                  maxUses: inv.maxUses,
                  usesCount: inv.usesCount,
                  expiresAt: inv.expiresAt,
                  createdAt: inv.createdAt,
              }))
            : [],
        createdAt: roomDoc.createdAt,
        updatedAt: roomDoc.updatedAt,
    };
};

const listRoomsForUser = async (userId) => {
    const docs = await RoomModel.find({
        $or: [{ owner: userId }, { "members.userId": userId }],
    })
        .populate("owner", "username email")
        .sort({ updatedAt: -1 });

    return docs.map((doc) => serializeRoom(doc, userId));
};

const emitRoomsUpdateForUser = async (io, userId) => {
    if (!io || !userId) return;
    const rooms = await listRoomsForUser(userId);
    io.to(`user:${userId}`).emit("rooms:updated", rooms);
};

const createRoom = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }

    try {
        const cleanName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
        if (!cleanName) {
            return res.status(400).json({ message: "Room name is required", success: false });
        }

        const roomId = `room-${crypto.randomBytes(3).toString("hex").toLowerCase()}`;
        const boardId = `board-${crypto.randomBytes(4).toString("hex").toLowerCase()}`;
        const defaultInviteCode = generateShortCode("INV", 3);

        await BoardModel.create({
            boardId,
            roomId,
            title: cleanName,
            userId: req.user._id,
            elements: [],
        });

        const roomDoc = await RoomModel.create({
            roomId,
            name: cleanName,
            boardId,
            owner: req.user._id,
            members: [{ userId: req.user._id, role: "Owner" }],
            invitations: [
                {
                    code: defaultInviteCode,
                    role: "Editor",
                    createdBy: req.user._id,
                    status: "active",
                    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                },
            ],
            elements: [],
        });

        await roomDoc.populate("owner", "username email");
        const serialized = serializeRoom(roomDoc, req.user._id);
        await emitRoomsUpdateForUser(req.app.get("io"), req.user._id);

        return res.status(201).json({
            message: "Room created successfully",
            success: true,
            room: serialized,
        });
    } catch (err) {
        console.error("Create room error:", err);
        return res.status(500).json({ message: "Failed to create room", success: false });
    }
};

const getRooms = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const rooms = await listRoomsForUser(req.user._id);
        return res.status(200).json({ success: true, rooms });
    } catch (err) {
        console.error("Get rooms error:", err);
        return res.status(500).json({ message: "Failed to load rooms", success: false });
    }
};

const getRoomById = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const roomDoc = await RoomModel.findOne({ roomId: req.params.roomId }).populate(
            "owner",
            "username email"
        );
        if (!roomDoc) {
            return res.status(404).json({ message: "Room not found", success: false });
        }

        const role = getMemberRoleInRoom(roomDoc, req.user._id);
        if (!role) {
            return res.status(403).json({
                message: "You do not have access to this room. Join using a valid invitation code.",
                success: false,
            });
        }

        return res.status(200).json({
            success: true,
            room: serializeRoom(roomDoc, req.user._id),
        });
    } catch (err) {
        console.error("Get room by id error:", err);
        return res.status(500).json({ message: "Failed to load room", success: false });
    }
};

const createInvitation = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const roomDoc = await RoomModel.findOne({ roomId: req.params.roomId });
        if (!roomDoc) {
            return res.status(404).json({ message: "Room not found", success: false });
        }

        const role = getMemberRoleInRoom(roomDoc, req.user._id);
        if (role !== "Owner") {
            return res.status(403).json({
                message: "Only the room owner can generate invitations",
                success: false,
            });
        }

        const inviteRole = req.body?.role === "Viewer" ? "Viewer" : "Editor";
        const singleUse = Boolean(req.body?.singleUse);
        const expiresInHours = Number(req.body?.expiresInHours) || 168; // default 7 days
        const code = generateShortCode("INV", 3);

        const invitation = {
            code,
            role: inviteRole,
            createdBy: req.user._id,
            status: "active",
            maxUses: singleUse ? 1 : null,
            usesCount: 0,
            expiresAt: new Date(Date.now() + expiresInHours * 60 * 60 * 1000),
            createdAt: new Date(),
        };

        roomDoc.invitations.unshift(invitation);
        await roomDoc.save();
        await roomDoc.populate("owner", "username email");
        await emitRoomsUpdateForUser(req.app.get("io"), req.user._id);

        return res.status(201).json({
            success: true,
            message: "Invitation generated",
            invitation,
            room: serializeRoom(roomDoc, req.user._id),
        });
    } catch (err) {
        console.error("Create invitation error:", err);
        return res.status(500).json({ message: "Failed to generate invitation", success: false });
    }
};

const revokeInvitation = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const roomDoc = await RoomModel.findOne({ roomId: req.params.roomId });
        if (!roomDoc) {
            return res.status(404).json({ message: "Room not found", success: false });
        }

        const role = getMemberRoleInRoom(roomDoc, req.user._id);
        if (role !== "Owner") {
            return res.status(403).json({
                message: "Only the room owner can revoke invitations",
                success: false,
            });
        }

        const targetCode = String(req.params.code || "").trim().toUpperCase();
        const inv = roomDoc.invitations.find((i) => i.code === targetCode);
        if (!inv) {
            return res.status(404).json({ message: "Invitation not found", success: false });
        }

        inv.status = "revoked";
        await roomDoc.save();
        await roomDoc.populate("owner", "username email");

        return res.status(200).json({
            success: true,
            message: "Invitation revoked",
            room: serializeRoom(roomDoc, req.user._id),
        });
    } catch (err) {
        console.error("Revoke invitation error:", err);
        return res.status(500).json({ message: "Failed to revoke invitation", success: false });
    }
};

const joinRoomByInvitation = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const code = extractInviteCode(req.body?.code || req.body?.inviteLink);
        if (!code) {
            return res.status(400).json({
                message: "Please enter a valid invitation code or link.",
                success: false,
            });
        }

        const roomDoc = await RoomModel.findOne({ "invitations.code": code }).populate(
            "owner",
            "username email"
        );
        if (!roomDoc) {
            return res.status(404).json({
                message: "Invalid invitation code or link.",
                success: false,
            });
        }

        const inv = roomDoc.invitations.find((i) => i.code === code);
        if (!inv) {
            return res.status(404).json({
                message: "Invalid invitation code or link.",
                success: false,
            });
        }

        const existingRole = getMemberRoleInRoom(roomDoc, req.user._id);

        if (inv.status === "revoked") {
            return res.status(410).json({
                message: "This invitation has been revoked.",
                success: false,
            });
        }

        if (inv.expiresAt && new Date() > new Date(inv.expiresAt)) {
            return res.status(410).json({
                message: "This invitation has expired.",
                success: false,
            });
        }

        if (
            inv.status === "used" ||
            (inv.maxUses !== null && inv.usesCount >= inv.maxUses)
        ) {
            if (existingRole) {
                return res.status(200).json({
                    success: true,
                    alreadyMember: true,
                    message: "You are already a member of this room.",
                    room: serializeRoom(roomDoc, req.user._id),
                });
            }
            return res.status(410).json({
                message: "This invitation has already been used.",
                success: false,
            });
        }

        let updatedRoomDoc = roomDoc;
        if (!existingRole) {
            // Role is assigned strictly from the backend invitation record, never from frontend
            const assignedRole = inv.role === "Viewer" ? "Viewer" : "Editor";
            const nextUses = (inv.usesCount || 0) + 1;
            const reachedLimit = inv.maxUses !== null && nextUses >= inv.maxUses;

            updatedRoomDoc = await RoomModel.findOneAndUpdate(
                {
                    _id: roomDoc._id,
                    "members.userId": { $ne: req.user._id },
                    "invitations.code": code,
                },
                {
                    $push: {
                        members: {
                            userId: req.user._id,
                            role: assignedRole,
                            joinedAt: new Date(),
                        },
                    },
                    $inc: { "invitations.$.usesCount": 1 },
                    ...(reachedLimit
                        ? { $set: { "invitations.$.status": "used" } }
                        : {}),
                },
                { new: true }
            ).populate("owner", "username email");

            if (!updatedRoomDoc) {
                updatedRoomDoc = await RoomModel.findById(roomDoc._id).populate(
                    "owner",
                    "username email"
                );
            }

            const io = req.app.get("io");
            await emitRoomsUpdateForUser(io, req.user._id);
            await emitRoomsUpdateForUser(io, roomDoc.owner._id || roomDoc.owner);
        }

        return res.status(200).json({
            success: true,
            alreadyMember: Boolean(existingRole),
            message: existingRole
                ? "Opening your room..."
                : `Joined "${updatedRoomDoc.name}" as ${inv.role}`,
            room: serializeRoom(updatedRoomDoc, req.user._id),
        });
    } catch (err) {
        console.error("Join room error:", err);
        return res.status(500).json({ message: "Failed to join room", success: false });
    }
};

module.exports = {
    getMemberRoleInRoom,
    serializeRoom,
    listRoomsForUser,
    createRoom,
    getRooms,
    getRoomById,
    createInvitation,
    revokeInvitation,
    joinRoomByInvitation,
};
