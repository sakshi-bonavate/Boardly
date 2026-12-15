
const crypto = require("crypto");
const mongoose = require("mongoose");
const Room = require("../models/Room");
const BoardElement = require("../models/BoardElement");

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

  res.json(rooms);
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

exports.getBoard = async (req, res) => {
  const elements = await BoardElement.find({
    room: req.room._id,
  }).sort("createdAt");

  res.json(elements);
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

  // Delete all saved board elements belonging to this room
  await BoardElement.deleteMany({ room: roomId });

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
