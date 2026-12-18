
const crypto = require("crypto");
const mongoose = require("mongoose");
const Room = require("../models/Room");
const BoardElement = require("../models/BoardElement");
const Board = require("../models/Board");

exports.createRoom = async (req, res) => {
  const { name, inviteRole = "editor" } = req.body;

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Name required" });
  }

  if (!["editor", "viewer"].includes(inviteRole)) {
    return res.status(400).json({ message: "Invalid invite role" });
  }

  const room = await Room.create({
    name: name.trim(),
    inviteRole,
    owner: req.user._id,
    code: crypto.randomBytes(4).toString("hex"),
  });

  res.status(201).json(room);
};

exports.myRooms = async (req, res) => {
  const rooms = await Room.find({
    $or: [
      { owner: req.user._id },
      { "members.user": req.user._id },
    ],
  })
    .select("name code owner updatedAt")
    .sort("-updatedAt");

  if (!rooms.length) return res.json([]);

  const savedRoomIds = new Set(
    (
      await Board.distinct("roomId", {
        roomId: { $in: rooms.map((r) => r._id) },
        "elements.0": { $exists: true },
      })
    ).map(String)
  );

  res.json(rooms.filter((r) => savedRoomIds.has(String(r._id))));
};

exports.joinRoom = async (req, res) => {
  const code = req.body.code?.trim()?.toLowerCase();

  if (!code) {
    return res.status(400).json({ message: "Room code required" });
  }

  const room = await Room.findOne({ code });

  if (!room) {
    return res.status(404).json({ message: "Invalid code" });
  }

  const already =
    room.owner.equals(req.user._id) ||
    room.members.some((m) => m.user.equals(req.user._id));

  if (!already) {
    room.members.push({
      user: req.user._id,
      role: room.inviteRole,
    });

    await room.save();

    const io = req.app.get("io");
    if (io) {
      io.in(String(room._id)).emit("room:members");
    }
  }

  res.json(room);
};

// Apply a change to the live sockets of one user in this room
const forUserSockets = async (req, userId, fn) => {
  const io = req.app.get("io");

  if (!io) return;

  const sockets = await io
    .in(String(req.room._id))
    .fetchSockets();

  sockets
    .filter(
      (socket) =>
        String(socket.data.user?._id) === String(userId)
    )
    .forEach((socket) => fn(io, socket));
};

exports.getRoom = async (req, res) => {
  const room = await req.room.populate([
    { path: "members.user", select: "name" },
    { path: "owner", select: "name" },
  ]);

  res.json({
    room,
    role: req.role,
  });
};

exports.setRole = async (req, res) => {
  const { role } = req.body;
  const { userId } = req.params;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(400).json({ message: "Bad user id" });
  }

  if (!["editor", "viewer"].includes(role)) {
    return res.status(400).json({ message: "Invalid role" });
  }

  if (req.room.owner.equals(userId)) {
    return res.status(400).json({
      message: "Cannot change owner role",
    });
  }

  const member = req.room.members.find(
    (m) => m.user.equals(userId)
  );

  if (!member) {
    return res.status(404).json({ message: "Member not found" });
  }

  member.role = role;

  await req.room.save();

  await forUserSockets(req, userId, (io, socket) => {
    socket.data.role = role;
    io.to(socket.id).emit("role", role);
  });

  res.json(req.room);
};

exports.removeMember = async (req, res) => {
  const { userId } = req.params;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(400).json({ message: "Bad user id" });
  }

  if (req.room.owner.equals(userId)) {
    return res.status(400).json({
      message: "Cannot remove room owner",
    });
  }

  const exists = req.room.members.some(
    (m) => m.user.equals(userId)
  );

  if (!exists) {
    return res.status(404).json({ message: "Member not found" });
  }

  req.room.members = req.room.members.filter(
    (m) => !m.user.equals(userId)
  );

  await req.room.save();

  await forUserSockets(req, userId, (io, socket) => {
    io.to(socket.id).emit("kicked");
    socket.disconnect(true);
  });

  res.json({ ok: true });
};

const serializeBoardElement = (el) => {
  const d = el.data || {};
  return {
    id: String(el._id),
    _id: el._id,
    type: el.type,
    size: typeof el.size === "number" ? el.size : (d.size ?? d.fontSize ?? null),
    dimensions: el.dimensions && typeof el.dimensions === "object" ? el.dimensions : {},
    data: d,
  };
};

const normalizeElements = (elements) =>
  elements
    .filter((el) => el && typeof el.type === "string" && el.type.trim() && el.data && typeof el.data === "object" && !Array.isArray(el.data))
    .map((el) => {
      const rawId = el._id || el.id;
      const oid = mongoose.isValidObjectId(rawId)
        ? new mongoose.Types.ObjectId(rawId)
        : new mongoose.Types.ObjectId();
      return {
        _id: oid,
        id: String(oid),
        type: el.type.trim(),
        size: typeof el.size === "number" ? el.size : (el.data.size ?? el.data.fontSize ?? null),
        dimensions: el.dimensions && typeof el.dimensions === "object" ? el.dimensions : {},
        data: el.data,
      };
    });

exports.getBoard = async (req, res) => {
  let elements = await BoardElement.find({
    room: req.room._id,
  }).sort("createdAt");

  if (!elements.length) {
    const saved = await Board.findOne({ roomId: req.room._id });
    if (saved && saved.elements.length) {
      const docs = saved.elements.map((el) => ({
        _id: mongoose.isValidObjectId(el._id || el.id) ? (el._id || el.id) : new mongoose.Types.ObjectId(),
        room: req.room._id,
        type: el.type,
        data: el.data,
        createdBy: saved.ownerId,
      }));
      elements = await BoardElement.insertMany(docs);
    }
  }

  res.json(elements);
};

// Save or update (upsert) the room's full editable Board document in MongoDB
exports.saveBoard = async (req, res) => {
  const { title, dimensions, elements } = req.body || {};
  if (!Array.isArray(elements)) {
    return res.status(400).json({ message: "Elements array required" });
  }

  const roomId = req.room._id;
  const normalized = normalizeElements(elements);
  const dims = dimensions && typeof dimensions === "object"
    ? {
      width: Number(dimensions.width) || 1600,
      height: Number(dimensions.height) || 900,
      noteWidth: Number(dimensions.noteWidth) || 200,
      noteHeight: Number(dimensions.noteHeight) || 160,
    }
    : { width: 1600, height: 900, noteWidth: 200, noteHeight: 160 };

  const board = await Board.findOneAndUpdate(
    { roomId },
    {
      $set: {
        ownerId: req.room.owner,
        title: typeof title === "string" && title.trim() ? title.trim() : req.room.name,
        dimensions: dims,
        elements: normalized,
      },
      $setOnInsert: {
        boardId: new mongoose.Types.ObjectId(),
        roomId,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  // Sync live BoardElement collection preserving element IDs
  await BoardElement.deleteMany({ room: roomId });
  const docs = normalized.map((el) => ({
    _id: el._id,
    room: roomId,
    type: el.type,
    data: el.data,
    createdBy: req.user._id,
  }));
  const synced = docs.length ? await BoardElement.insertMany(docs) : [];

  const io = req.app.get("io");
  if (io) {
    io.in(String(roomId)).emit("board:reset", synced);
  }

  res.json({
    board,
    elements: synced.map((el, i) => ({
      ...serializeBoardElement(el),
      size: normalized[i]?.size ?? null,
      dimensions: normalized[i]?.dimensions ?? {},
    })),
  });
};

// Retrieve the saved Board document from MongoDB
exports.getSavedBoard = async (req, res) => {
  const board = await Board.findOne({ roomId: req.room._id });
  if (!board) {
    return res.status(404).json({ message: "No saved board found in MongoDB" });
  }
  res.json(board);
};

// Restore the live room elements from the saved Board document in MongoDB
exports.restoreBoard = async (req, res) => {
  const board = await Board.findOne({ roomId: req.room._id });
  if (!board) {
    return res.status(404).json({ message: "No saved board found in MongoDB" });
  }

  const roomId = req.room._id;
  await BoardElement.deleteMany({ room: roomId });

  const docs = board.elements.map((el) => ({
    _id: mongoose.isValidObjectId(el._id || el.id) ? (el._id || el.id) : new mongoose.Types.ObjectId(),
    room: roomId,
    type: el.type,
    data: el.data,
    createdBy: req.user._id,
  }));
  const restored = docs.length ? await BoardElement.insertMany(docs) : [];

  const io = req.app.get("io");
  if (io) {
    io.in(String(roomId)).emit("board:reset", restored);
  }

  res.json({ board, elements: restored });
};

exports.addElement = async (req, res) => {
  const { type, data } = req.body;

  const allowedTypes = ["stroke", "shape", "text", "note"];

  if (!allowedTypes.includes(type)) {
    return res.status(400).json({
      message: "Invalid element type",
    });
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    return res.status(400).json({
      message: "Valid type and data required",
    });
  }

  const element = await BoardElement.create({
    room: req.room._id,
    type,
    data,
    createdBy: req.user._id,
  });

  res.status(201).json(element);
};

exports.updateElement = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.elId)) {
    return res.status(400).json({
      message: "Bad element id",
    });
  }

  const { data } = req.body;

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    return res.status(400).json({
      message: "Valid data required",
    });
  }

  const element = await BoardElement.findOneAndUpdate(
    {
      _id: req.params.elId,
      room: req.room._id,
    },
    { data },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!element) {
    return res.status(404).json({
      message: "Element not found",
    });
  }

  res.json(element);
};

exports.deleteElement = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.elId)) {
    return res.status(400).json({
      message: "Bad element id",
    });
  }

  const result = await BoardElement.deleteOne({
    _id: req.params.elId,
    room: req.room._id,
  });

  if (!result.deletedCount) {
    return res.status(404).json({
      message: "Element not found",
    });
  }

  res.json({ ok: true });
};

// Delete an entire board (room)
exports.deleteRoom = async (req, res) => {
  const roomId = req.room._id;

  // Delete all saved board elements, board document, and chat messages belonging to this room
  await BoardElement.deleteMany({ room: roomId });
  await Board.deleteOne({ roomId });
  if (mongoose.models.ChatMessage) {
    await mongoose.models.ChatMessage.deleteMany({ room: String(roomId) });
  }

  // Delete the room itself
  await Room.deleteOne({ _id: roomId });

  // Notify and disconnect users currently inside this room
  const io = req.app.get("io");

  if (io) {
    const sockets = await io.in(String(roomId)).fetchSockets();

    for (const socket of sockets) {
      socket.emit("roomDeleted");
      socket.disconnect(true);
    }
  }

  res.json({
    ok: true,
    message: "Board deleted successfully",
  });
};
