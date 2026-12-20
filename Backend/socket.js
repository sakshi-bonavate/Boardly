const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("./models/User");
const Room = require("./models/Room");
const BoardElement = require("./models/BoardElement");
const { getRole } = require("./middleware/roomAccess");

const ChatMessage =
  mongoose.models.ChatMessage ||
  mongoose.model(
    "ChatMessage",
    new mongoose.Schema({
      room: { type: String, index: true },
      userId: String,
      user: String,
      text: String,
      time: Number,
    })
  );

const TYPES = ["stroke", "shape", "text", "note"];
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

module.exports = (io) => {
  // Authenticate every socket with the same JWT used by REST
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== "string" || !token) throw new Error();
      const { id } = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(id).select("name email");
      if (!user) throw new Error();
      socket.data.user = user;
      next();
    } catch { next(new Error("Unauthorized")); }
  });

  const sendPresence = async (roomId) => {
    const socks = await io.in(roomId).fetchSockets();
    io.to(roomId).emit(
      "presence",
      socks.map((s) => ({
        id: s.id,
        userId: String(s.data.user._id),
        name: s.data.user.name,
      }))
    );
  };

  const sendChatHistory = async (socket, roomId) => {
    try {
      const list = await ChatMessage.find({ room: roomId }).sort({ time: -1 }).limit(100).lean();
      const me = String(socket.data.user._id);
      socket.emit(
        "chat:history",
        list.reverse().map((m) => ({
          sid: m.userId === me ? socket.id : m.userId,
          user: m.user,
          text: m.text,
          time: m.time,
        }))
      );
    } catch (e) { console.error(e.message); }
  };

  io.on("connection", (socket) => {
    const canEdit = () =>
      socket.data.roomId &&
      socket.rooms.has(socket.data.roomId) &&
      ["owner", "editor"].includes(socket.data.role);

    const verifyMember = async (allowedRoles = null) => {
      const rid = socket.data.roomId;
      if (!rid || !socket.rooms.has(rid)) return null;
      const room = await Room.findById(rid).select("owner members");
      const role = room && getRole(room, socket.data.user._id);
      if (!role) {
        socket.leave(rid);
        socket.data.roomId = null;
        socket.data.role = null;
        return null;
      }
      socket.data.role = role;
      if (allowedRoles && !allowedRoles.includes(role)) return null;
      return role;
    };

    socket.on("room:join", async (roomId, ack) => {
      try {
        if (!mongoose.isValidObjectId(roomId)) return ack?.({ error: "Invalid room" });
        const room = await Room.findById(roomId);
        const role = room && getRole(room, socket.data.user._id);
        if (!role) return ack?.({ error: "Forbidden" });
        const rid = String(room._id);
        if (socket.data.roomId && socket.data.roomId !== rid) socket.leave(socket.data.roomId);
        socket.join(rid);
        socket.data.roomId = rid;
        socket.data.role = role;
        await sendPresence(rid);
        ack?.({ role });
        await sendChatHistory(socket, rid);
      } catch { ack?.({ error: "Failed" }); }
    });

    socket.on("room:leave", async (ack) => {
      const rid = socket.data.roomId;
      if (!rid) return ack?.({ ok: true });
      socket.leave(rid);
      socket.data.roomId = null;
      socket.data.role = null;
      socket.to(rid).emit("cursor:left", socket.id);
      await sendPresence(rid);
      ack?.({ ok: true });
    });

    // Live preview while drawing: not saved, may be dropped under load
    socket.on("stroke:live", (d) => {
      if (!canEdit() || !isObj(d)) return;
      if (d.end) return socket.to(socket.data.roomId).emit("stroke:live", { end: true, from: socket.id });
      socket.volatile.to(socket.data.roomId).emit("stroke:live", {
        ...d, from: socket.id, userId: String(socket.data.user._id),
      });
    });

    // Final element: saved to DB (NFR-04), acknowledged to sender, broadcast to the rest
    socket.on("element:add", async (payload, ack) => {
      try {
        if (!(await verifyMember(["owner", "editor"]))) return ack?.({ error: "Forbidden" });
        if (!isObj(payload) || !TYPES.includes(payload.type) || !isObj(payload.data))
          return ack?.({ error: "Invalid element" });
        const el = await BoardElement.create({
          room: socket.data.roomId, type: payload.type, data: payload.data,
          createdBy: socket.data.user._id,
        });
        socket.to(socket.data.roomId).emit("element:added", el);
        ack?.(el);
      } catch (e) { console.error(e.message); ack?.(null); }
    });

    socket.on("element:update", async ({ id, data } = {}, ack) => {
      try {
        if (!(await verifyMember(["owner", "editor"]))) return ack?.({ error: "Forbidden" });
        if (!mongoose.isValidObjectId(id) || !isObj(data)) return ack?.({ error: "Invalid element" });
        const el = await BoardElement.findOneAndUpdate(
          { _id: id, room: socket.data.roomId }, { data }, { new: true });
        if (el) socket.to(socket.data.roomId).emit("element:updated", el);
        ack?.({ ok: Boolean(el) });
      } catch (e) { console.error(e.message); ack?.({ error: "Failed" }); }
    });

    socket.on("element:delete", async (id, ack) => {
      try {
        if (!(await verifyMember(["owner", "editor"]))) return ack?.({ error: "Forbidden" });
        if (!mongoose.isValidObjectId(id)) return ack?.({ error: "Invalid element" });
        const res = await BoardElement.deleteOne({ _id: id, room: socket.data.roomId });
        if (res.deletedCount) socket.to(socket.data.roomId).emit("element:deleted", id);
        ack?.({ ok: Boolean(res.deletedCount) });
      } catch (e) { console.error(e.message); ack?.({ error: "Failed" }); }
    });

    // Cursor position + display name (FR-07): volatile, throttled on the client
    socket.on("cursor:move", ({ x, y } = {}) => {
      if (socket.data.roomId && socket.rooms.has(socket.data.roomId))
        socket.volatile.to(socket.data.roomId).emit("cursor", {
          id: socket.id, name: socket.data.user.name, x, y });
    });

    let lastChat = 0;
    socket.on("chat:send", async ({ text } = {}) => {
      if (!socket.data.roomId || !socket.rooms.has(socket.data.roomId) || typeof text !== "string") return;
      if (!(await verifyMember())) return;
      const roomId = socket.data.roomId;
      const socks = await io.in(roomId).fetchSockets();
      if (socks.length < 2) return;
      const t = text.trim().slice(0, 500);
      const now = Date.now();
      if (!t || now - lastChat < 300) return;
      lastChat = now;
      const msg = { user: socket.data.user.name, text: t, time: now };
      io.to(roomId).emit("chat:message", { sid: socket.id, ...msg });
      try {
        await ChatMessage.create({ room: roomId, userId: String(socket.data.user._id), ...msg });
      } catch (e) { console.error(e.message); }
    });

    let lastReact = 0;
    socket.on("reaction:send", ({ kind, emoji } = {}) => {
      if (!socket.data.roomId || !socket.rooms.has(socket.data.roomId)) return;
      if (kind !== "emoji" && kind !== "confetti") return;
      const now = Date.now();
      if (now - lastReact < 200) return;
      lastReact = now;
      const e = typeof emoji === "string" ? emoji.slice(0, 8) : "";
      socket.to(socket.data.roomId).emit("reaction", { kind, emoji: e, from: socket.data.user.name });
    });

    socket.on("disconnect", () => {
      const rid = socket.data.roomId;
      if (!rid) return;
      socket.to(rid).emit("cursor:left", socket.id);
      sendPresence(rid);
    });
  });
};
