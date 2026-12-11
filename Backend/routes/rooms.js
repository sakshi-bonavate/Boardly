const r = require("express").Router();
const auth = require("../middleware/auth");
const { roomAccess } = require("../middleware/roomAccess");
const c = require("../controllers/roomController");
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

r.use(auth);
r.delete("/:id", roomAccess("owner"), wrap(c.deleteRoom));
r.post("/", wrap(c.createRoom));
r.get("/", wrap(c.myRooms));
r.post("/join", wrap(c.joinRoom));
r.get("/:id", roomAccess("viewer"), wrap(c.getRoom));
r.patch("/:id/members/:userId", roomAccess("owner"), wrap(c.setRole));
r.delete("/:id/members/:userId", roomAccess("owner"), wrap(c.removeMember));
r.get("/:id/board", roomAccess("viewer"), wrap(c.getBoard));
r.post("/:id/elements", roomAccess("editor"), wrap(c.addElement));
r.patch("/:id/elements/:elId", roomAccess("editor"), wrap(c.updateElement));
r.delete("/:id/elements/:elId", roomAccess("editor"), wrap(c.deleteElement));
module.exports = r;
