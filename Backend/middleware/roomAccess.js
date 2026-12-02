const mongoose = require("mongoose");
const Room = require("../models/Room");
const rank = { viewer: 1, editor: 2, owner: 3 };

const getRole = (room, userId) => {
  if (room.owner.equals(userId)) return "owner";
  return room.members.find((m) => m.user.equals(userId))?.role || null;
};

const roomAccess = (min) => async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Bad room id" });
    const room = await Room.findById(id);
    if (!room) return res.status(404).json({ message: "Room not found" });
    const role = getRole(room, req.user._id);
    if (!role || rank[role] < rank[min])
      return res.status(403).json({ message: "Insufficient permission" });
    req.room = room; req.role = role;
    next();
  } catch (e) { next(e); }
};
module.exports = { roomAccess, getRole };
