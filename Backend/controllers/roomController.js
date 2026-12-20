
const crypto = require("crypto");
const mongoose = require("mongoose");
const Room = require("../models/Room");
const User = require("../models/User");
const BoardElement = require("../models/BoardElement");
const Board = require("../models/Board");
const Invitation = require("../models/Invitation");

const hashToken = (raw) =>
  crypto.createHash("sha256").update(String(raw)).digest("hex");

const resolveExpiry = ({ expiresIn, customExpiresAt, customMinutes } = {}) => {
  const now = Date.now();
  const maxFuture = now + 365 * 24 * 60 * 60 * 1000;
  if (expiresIn === "1h") return new Date(now + 60 * 60 * 1000);
  if (expiresIn === "24h") return new Date(now + 24 * 60 * 60 * 1000);
  if (expiresIn === "7d") return new Date(now + 7 * 24 * 60 * 60 * 1000);
  if (expiresIn === "custom") {
    if (customExpiresAt) {
      const dt = new Date(customExpiresAt);
      if (!Number.isNaN(dt.getTime()) && dt.getTime() > now && dt.getTime() <= maxFuture) {
        return dt;
      }
      return null;
    }
    const mins = Number(customMinutes);
    if (Number.isFinite(mins) && mins >= 1 && mins <= 365 * 24 * 60) {
      return new Date(now + mins * 60 * 1000);
    }
    return null;
  }
  return null;
};

const resolveMaxUses = (maxUses) => {
  if (maxUses === null || maxUses === undefined || maxUses === "" || maxUses === "unlimited") {
    return null;
  }
  const n = Number(maxUses);
  if (!Number.isInteger(n) || n < 1 || n > 100000) return NaN;
  return n;
};

const invitationStatus = (inv) => {
  if (inv.revokedAt) return "revoked";
  if (inv.expiresAt <= new Date()) return "expired";
  if (inv.maxUses !== null && inv.usedCount >= inv.maxUses) return "exhausted";
  return "active";
};

const formatInvitation = (inv) => ({
  _id: inv._id,
  room: inv.room,
  role: inv.role,
  expiresAt: inv.expiresAt,
  maxUses: inv.maxUses,
  usedCount: inv.usedCount,
  allowedEmail: inv.allowedEmail,
  requireApproval: Boolean(inv.requireApproval),
  revokedAt: inv.revokedAt,
  createdAt: inv.createdAt,
  uses: Array.isArray(inv.uses) ? inv.uses : [],
  status: invitationStatus(inv),
});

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

exports.createInvitation = async (req, res) => {
  const { role = "editor", expiresIn = "24h", customExpiresAt, customMinutes, maxUses = null, allowedEmail, requireApproval = false } = req.body || {};

  if (!["editor", "viewer"].includes(role)) {
    return res.status(400).json({ message: "Role must be editor or viewer" });
  }

  const expiresAt = resolveExpiry({ expiresIn, customExpiresAt, customMinutes });
  if (!expiresAt) {
    return res.status(400).json({ message: "Valid future expiration required" });
  }

  const parsedMaxUses = resolveMaxUses(maxUses);
  if (Number.isNaN(parsedMaxUses)) {
    return res.status(400).json({ message: "Max uses must be a positive integer or unlimited" });
  }

  let normalizedEmail = null;
  if (typeof allowedEmail === "string" && allowedEmail.trim()) {
    normalizedEmail = allowedEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: "Invalid allowed email format" });
    }
  }

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);

  const invitation = await Invitation.create({
    room: req.room._id,
    createdBy: req.user._id,
    tokenHash,
    role,
    expiresAt,
    maxUses: parsedMaxUses,
    allowedEmail: normalizedEmail,
    requireApproval: Boolean(requireApproval),
  });

  res.status(201).json({
    invitation: formatInvitation(invitation),
    token: rawToken,
    invitePath: `/join/${rawToken}`,
  });
};

exports.listInvitations = async (req, res) => {
  const list = await Invitation.find({ room: req.room._id })
    .sort("-createdAt")
    .limit(50);

  res.json(list.map(formatInvitation));
};

exports.revokeInvitation = async (req, res) => {
  const { inviteId } = req.params;
  if (!mongoose.isValidObjectId(inviteId)) {
    return res.status(400).json({ message: "Bad invitation id" });
  }

  const invitation = await Invitation.findOne({
    _id: inviteId,
    room: req.room._id,
  });

  if (!invitation) {
    return res.status(404).json({ message: "Invitation not found" });
  }

  if (!invitation.revokedAt) {
    invitation.revokedAt = new Date();
    invitation.revokedBy = req.user._id;
    await invitation.save();
  }

  res.json({ invitation: formatInvitation(invitation) });
};

exports.joinRoom = async (req, res) => {
  const raw = typeof req.body?.token === "string" ? req.body.token : req.body?.code;
  const token = typeof raw === "string" ? raw.trim() : "";

  if (!token || token.length < 16) {
    return res.status(400).json({ message: "Valid invitation token required" });
  }

  const tokenHash = hashToken(token);
  const invitation = await Invitation.findOne({ tokenHash });

  if (!invitation) {
    return res.status(404).json({ message: "Invalid invitation link." });
  }

  if (invitation.revokedAt) {
    return res.status(410).json({ message: "This invitation has been revoked." });
  }

  if (invitation.expiresAt <= new Date()) {
    return res.status(410).json({ message: "This invitation has expired." });
  }

  if (invitation.blockedUsers?.some((id) => id.equals(req.user._id))) {
    return res.status(410).json({
      message: "This invitation link has expired for your account.",
    });
  }

  if (
    invitation.allowedEmail &&
    invitation.allowedEmail !== String(req.user.email || "").toLowerCase()
  ) {
    return res.status(403).json({
      message: "This invitation is restricted to a different email address.",
    });
  }

  const room = await Room.findById(invitation.room);
  if (!room) {
    return res.status(404).json({ message: "Board no longer exists." });
  }

  const already =
    room.owner.equals(req.user._id) ||
    room.members.some((m) => m.user.equals(req.user._id));

  if (already) {
    return res.json(room);
  }

  if (room.blockedUsers?.some((b) => b.user.equals(req.user._id))) {
    return res.status(403).json({
      message: "You have been blocked from joining this board.",
    });
  }

  if (invitation.maxUses !== null && invitation.usedCount >= invitation.maxUses) {
    return res.status(410).json({
      message: "This invitation has reached its maximum usage limit.",
    });
  }

  if (invitation.requireApproval) {
    await Room.updateOne(
      {
        _id: room._id,
        owner: { $ne: req.user._id },
        "members.user": { $ne: req.user._id },
        "blockedUsers.user": { $ne: req.user._id },
        "joinRequests.user": { $ne: req.user._id },
      },
      {
        $push: {
          joinRequests: {
            user: req.user._id,
            name: req.user.name,
            email: req.user.email,
            invitation: invitation._id,
            role: invitation.role,
            requestedAt: new Date(),
          },
        },
      }
    );

    const io = req.app.get("io");
    if (io) {
      io.in(String(room._id)).emit("room:join_request", {
        userId: String(req.user._id),
        name: req.user.name,
        email: req.user.email,
        role: invitation.role,
      });
      io.in(String(room._id)).emit("room:members");
    }

    return res.status(202).json({
      pending: true,
      roomId: room._id,
      roomName: room.name,
      message: "Waiting for board owner approval.",
    });
  }

  const useId = new mongoose.Types.ObjectId();
  const claimed = await Invitation.findOneAndUpdate(
    {
      _id: invitation._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
      blockedUsers: { $ne: req.user._id },
      $or: [
        { maxUses: null },
        { $expr: { $lt: ["$usedCount", "$maxUses"] } },
      ],
    },
    {
      $inc: { usedCount: 1 },
      $push: {
        uses: {
          $each: [
            {
              _id: useId,
              user: req.user._id,
              name: req.user.name,
              email: req.user.email,
              usedAt: new Date(),
            },
          ],
          $slice: -25,
        },
      },
    },
    { returnDocument: "after" }
  );

  if (!claimed) {
    return res.status(410).json({
      message: "This invitation is no longer valid or has reached its usage limit.",
    });
  }

  const addResult = await Room.updateOne(
    {
      _id: room._id,
      owner: { $ne: req.user._id },
      "members.user": { $ne: req.user._id },
      "blockedUsers.user": { $ne: req.user._id },
    },
    {
      $push: {
        members: {
          user: req.user._id,
          role: claimed.role,
          invitedBy: claimed._id,
        },
      },
    }
  );

  if (addResult.modifiedCount === 0) {
    await Invitation.updateOne(
      { _id: claimed._id, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 }, $pull: { uses: { _id: useId } } }
    );
    const currentRoom = await Room.findById(room._id);
    return res.json(currentRoom);
  }

  const io = req.app.get("io");
  if (io) {
    io.in(String(room._id)).emit("room:members");
    io.in(String(room._id)).emit("room:member_joined", {
      name: req.user.name,
      email: req.user.email,
      role: claimed.role,
    });
  }

  const updatedRoom = await Room.findById(room._id);
  res.json(updatedRoom);
};

const expireInvitationForUser = async (roomId, userId, explicitInviteId = null) => {
  const orFilters = [{ "uses.user": userId }];
  if (explicitInviteId) orFilters.push({ _id: explicitInviteId });
  await Invitation.updateMany(
    { room: roomId, $or: orFilters },
    { $addToSet: { blockedUsers: userId } }
  );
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
  const selectFields = req.role === "owner" ? "name email" : "name";
  const room = await req.room.populate([
    { path: "members.user", select: selectFields },
    { path: "owner", select: selectFields },
  ]);

  const out = room.toObject();
  if (req.role !== "owner") {
    delete out.blockedUsers;
    delete out.joinRequests;
  }

  res.json({
    room: out,
    role: req.role,
  });
};

exports.getJoinStatus = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Bad room id" });
  }
  const room = await Room.findById(id).select("owner members blockedUsers joinRequests");
  if (!room) {
    return res.status(404).json({ message: "Board no longer exists." });
  }
  if (room.owner.equals(req.user._id) || room.members.some((m) => m.user.equals(req.user._id))) {
    return res.json({ status: "approved", roomId: room._id });
  }
  if (room.blockedUsers?.some((b) => b.user.equals(req.user._id))) {
    return res.json({
      status: "blocked",
      message: "Your request was denied and you were blocked from this board.",
    });
  }
  if (room.joinRequests?.some((q) => q.user.equals(req.user._id))) {
    return res.json({ status: "pending" });
  }
  return res.json({
    status: "denied",
    message: "Your join request was declined by the board owner.",
  });
};

exports.approveJoinRequest = async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.isValidObjectId(userId)) {
    return res.status(400).json({ message: "Bad user id" });
  }

  const reqEntry = req.room.joinRequests?.find((q) => q.user.equals(userId));
  if (!reqEntry) {
    return res.status(404).json({ message: "Pending join request not found" });
  }

  if (req.room.members.some((m) => m.user.equals(reqEntry.user))) {
    await Room.updateOne({ _id: req.room._id }, { $pull: { joinRequests: { user: reqEntry.user } } });
    return res.json({ ok: true });
  }

  const useId = new mongoose.Types.ObjectId();
  const claimed = await Invitation.findOneAndUpdate(
    {
      _id: reqEntry.invitation,
      room: req.room._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
      blockedUsers: { $ne: reqEntry.user },
      $or: [
        { maxUses: null },
        { $expr: { $lt: ["$usedCount", "$maxUses"] } },
      ],
    },
    {
      $inc: { usedCount: 1 },
      $push: {
        uses: {
          $each: [
            {
              _id: useId,
              user: reqEntry.user,
              name: reqEntry.name,
              email: reqEntry.email,
              usedAt: new Date(),
            },
          ],
          $slice: -25,
        },
      },
    },
    { returnDocument: "after" }
  );

  if (!claimed) {
    await Room.updateOne(
      { _id: req.room._id },
      { $pull: { joinRequests: { user: reqEntry.user } } }
    );
    return res.status(410).json({
      message: "Invitation expired, revoked, or reached its usage limit.",
    });
  }

  await Room.updateOne(
    { _id: req.room._id },
    {
      $pull: { joinRequests: { user: reqEntry.user } },
      $push: {
        members: {
          user: reqEntry.user,
          role: claimed.role,
          invitedBy: claimed._id,
        },
      },
    }
  );

  const io = req.app.get("io");
  if (io) {
    io.in(String(req.room._id)).emit("room:members");
  }

  res.json({ ok: true });
};

exports.rejectJoinRequest = async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.isValidObjectId(userId)) {
    return res.status(400).json({ message: "Bad user id" });
  }

  const reqEntry = req.room.joinRequests?.find((q) => q.user.equals(userId));
  if (!reqEntry) {
    return res.status(404).json({ message: "Pending join request not found" });
  }

  if (req.room.members.some((m) => m.user.equals(reqEntry.user))) {
    await Room.updateOne({ _id: req.room._id }, { $pull: { joinRequests: { user: reqEntry.user } } });
    return res.json({ ok: true });
  }

  const shouldBlock = req.body?.block !== false;
  req.room.joinRequests = req.room.joinRequests.filter((q) => !q.user.equals(userId));
  if (shouldBlock && !req.room.blockedUsers?.some((b) => b.user.equals(userId))) {
    req.room.blockedUsers.push({
      user: reqEntry.user,
      name: reqEntry.name,
      email: reqEntry.email,
      blockedAt: new Date(),
    });
  }
  await req.room.save();
  if (shouldBlock) {
    await expireInvitationForUser(req.room._id, userId, reqEntry.invitation);
  }

  res.json({ ok: true });
};

exports.unblockUser = async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.isValidObjectId(userId)) {
    return res.status(400).json({ message: "Bad user id" });
  }

  req.room.blockedUsers = (req.room.blockedUsers || []).filter(
    (b) => !b.user.equals(userId)
  );
  await req.room.save();

  res.json({ ok: true });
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

  const memberEntry = req.room.members.find(
    (m) => m.user.equals(userId)
  );

  if (!memberEntry) {
    return res.status(404).json({ message: "Member not found" });
  }

  req.room.members = req.room.members.filter(
    (m) => !m.user.equals(userId)
  );

  const shouldBlock = req.query.block !== "false";
  if (shouldBlock && !req.room.blockedUsers?.some((b) => b.user.equals(userId))) {
    const targetUser = await User.findById(userId).select("name email").lean();
    req.room.blockedUsers.push({
      user: userId,
      name: targetUser?.name || "Blocked user",
      email: targetUser?.email || "",
      blockedAt: new Date(),
    });
  }

  await req.room.save();
  if (shouldBlock) {
    await expireInvitationForUser(req.room._id, userId, memberEntry.invitedBy);
  }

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

  // Delete all saved board elements, board document, invitations, and chat messages belonging to this room
  await BoardElement.deleteMany({ room: roomId });
  await Board.deleteOne({ roomId });
  await Invitation.deleteMany({ room: roomId });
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
