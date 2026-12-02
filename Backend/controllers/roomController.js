const crypto = require("crypto");
const mongoose = require("mongoose");
const Room = require("../models/Room");
const BoardElement = require("../models/BoardElement");

exports.createRoom = async (req, res) => {
  const { name, inviteRole } = req.body;
  if (!name) return res.status(400).json({ message: "Name required" });
  const room = await Room.create({
    name, inviteRole, owner: req.user._id,
    code: crypto.randomBytes(4).toString("hex"),
  });
  res.status(201).json(room);
};

exports.myRooms = async (req, res) => {
  const rooms = await Room.find({
    $or: [{ owner: req.user._id }, { "members.user": req.user._id }],
  }).select("name code owner updatedAt").sort("-updatedAt");
  res.json(rooms);
};

exports.joinRoom = async (req, res) => {
  const room = await Room.findOne({ code: req.body.code });
  if (!room) return res.status(404).json({ message: "Invalid code" });
  const already = room.owner.equals(req.user._id) ||
    room.members.some((m) => m.user.equals(req.user._id));
  if (!already) {
    room.members.push({ user: req.user._id, role: room.inviteRole });
    await room.save();
  }
  res.json(room);
};

// Apply a change to the live sockets of one user in this room (role change / removal)
const forUserSockets = async (req, userId, fn) => {
  const io = req.app.get("io");
  if (!io) return;
  const socks = await io.in(String(req.room._id)).fetchSockets();
  socks.filter((s) => String(s.data.user?._id) === String(userId)).forEach((s) => fn(io, s));
};

exports.getRoom = async (req, res) =>
  res.json({
    room: await req.room.populate([
      { path: "members.user", select: "name" },
      { path: "owner", select: "name" },
    ]),
    role: req.role,
  });

exports.setRole = async (req, res) => {
  const { role } = req.body;
  if (!mongoose.isValidObjectId(req.params.userId))
    return res.status(400).json({ message: "Bad user id" });
  if (!["editor", "viewer"].includes(role))
    return res.status(400).json({ message: "Invalid role" });
  const m = req.room.members.find((x) => x.user.equals(req.params.userId));
  if (!m) return res.status(404).json({ message: "Member not found" });
  m.role = role;
  await req.room.save();
  // Take effect immediately for anyone currently connected (AC-06)
  await forUserSockets(req, req.params.userId, (io, s) => {
    s.data.role = role;
    io.to(s.id).emit("role", role);
  });
  res.json(req.room);
};

exports.removeMember = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId))
    return res.status(400).json({ message: "Bad user id" });
  req.room.members = req.room.members.filter((m) => !m.user.equals(req.params.userId));
  await req.room.save();
  await forUserSockets(req, req.params.userId, (io, s) => {
    io.to(s.id).emit("kicked");
    s.disconnect(true);
  });
  res.json({ ok: true });
};

exports.getBoard = async (req, res) =>
  res.json(await BoardElement.find({ room: req.room._id }).sort("createdAt"));

exports.addElement = async (req, res) => {
  const { type, data } = req.body;
  const el = await BoardElement.create({
    room: req.room._id, type, data, createdBy: req.user._id,
  });
  res.status(201).json(el);
};

exports.updateElement = async (req, res) => {
  const el = await BoardElement.findOneAndUpdate(
    { _id: req.params.elId, room: req.room._id },
    { data: req.body.data }, { new: true });
  el ? res.json(el) : res.status(404).json({ message: "Not found" });
};

exports.deleteElement = async (req, res) => {
  await BoardElement.deleteOne({ _id: req.params.elId, room: req.room._id });
  res.json({ ok: true });
};
