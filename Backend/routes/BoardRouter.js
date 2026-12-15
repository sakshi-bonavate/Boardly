const router = require("express").Router();
const ensureAuthenticated = require("../middleware/Auth");
const {
    getBoards,
    getBoardById,
    saveBoard,
    deleteBoard,
} = require("../controllers/BoardController");

router.get("/", ensureAuthenticated, getBoards);
router.get("/:boardId", ensureAuthenticated, getBoardById);
router.post("/save", ensureAuthenticated, saveBoard);
router.delete("/:boardId", ensureAuthenticated, deleteBoard);

module.exports = router;
