const jwt = require("jsonwebtoken");
const User = require("./models/User");
const Room = require("./models/Room");
const BoardElement = require("./models/BoardElement");
const { getRole } = require("./middleware/roomAccess");

const TYPES = ["stroke", "shape", "text", "note"];
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

module.exports = (io) => {
  // Authenticate every socket with the same JWT used by REST
  io.use(async (socket, next) => {
    try {
      const { id } = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET);
      const user = await User.findById(id).select("name");
      if (!user) throw new Error();
      socket.data.user = user;
      next();
    } catch { next(new Error("Unauthorized")); }
  });

  const sendPresence = async (roomId) => {
    const socks = await io.in(roomId).fetchSockets();
    io.to(roomId).emit("presence", socks.map((s) => ({ id: s.id, name: s.data.user.name })));
  };

  io.on("connection", (socket) => {
    const canEdit = () =>
      socket.data.roomId && ["owner", "editor"].includes(socket.data.role);

    socket.on("room:join", async (roomId, ack) => {
      try {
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
      } catch { ack?.({ error: "Failed" }); }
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
        if (!canEdit() || !isObj(payload) || !TYPES.includes(payload.type) || !isObj(payload.data))
          return ack?.(null);
        const el = await BoardElement.create({
          room: socket.data.roomId, type: payload.type, data: payload.data,
          createdBy: socket.data.user._id,
        });
        socket.to(socket.data.roomId).emit("element:added", el);
        ack?.(el);
      } catch (e) { console.error(e.message); ack?.(null); }
    });

    socket.on("element:update", async ({ id, data } = {}) => {
      try {
        if (!canEdit() || !isObj(data)) return;
        const el = await BoardElement.findOneAndUpdate(
          { _id: id, room: socket.data.roomId }, { data }, { new: true });
        if (el) socket.to(socket.data.roomId).emit("element:updated", el);
      } catch (e) { console.error(e.message); }
    });

    socket.on("element:delete", async (id) => {
      try {
        if (!canEdit()) return;
        await BoardElement.deleteOne({ _id: id, room: socket.data.roomId });
        socket.to(socket.data.roomId).emit("element:deleted", id);
      } catch (e) { console.error(e.message); }
    });

    // Cursor position + display name (FR-07): volatile, throttled on the client
    socket.on("cursor:move", ({ x, y } = {}) => {
      if (socket.data.roomId)
        socket.volatile.to(socket.data.roomId).emit("cursor", {
          id: socket.id, name: socket.data.user.name, x, y });
    });

    socket.on("disconnect", () => {
      const rid = socket.data.roomId;
      if (!rid) return;
      socket.to(rid).emit("cursor:left", socket.id);
      sendPresence(rid);
    });
  });
};
