const router = require("express").Router();
const ensureAuthenticated = require("../middleware/Auth");
const {
    createRoom,
    getRooms,
    getRoomById,
    createInvitation,
    revokeInvitation,
    joinRoomByInvitation,
} = require("../controllers/RoomController");

router.get("/", ensureAuthenticated, getRooms);
router.post("/", ensureAuthenticated, createRoom);
router.post("/join", ensureAuthenticated, joinRoomByInvitation);
router.get("/:roomId", ensureAuthenticated, getRoomById);
router.post("/:roomId/invitations", ensureAuthenticated, createInvitation);
router.patch("/:roomId/invitations/:code/revoke", ensureAuthenticated, revokeInvitation);

module.exports = router;
