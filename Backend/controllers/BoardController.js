const mongoose = require("mongoose");
const BoardModel = require("../models/Board");

const isDatabaseReady = () => mongoose.connection.readyState === 1;

const serializeBoard = (doc) => ({
    boardId: doc.boardId,
    roomId: doc.roomId,
    title: doc.title,
    elements: Array.isArray(doc.elements) ? doc.elements : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
});

const listUserBoards = async (userId) => {
    const docs = await BoardModel.find({ userId }).sort({ updatedAt: -1 });
    return docs.map(serializeBoard);
};

const getUserBoard = async ({ userId, boardId }) => {
    const doc = await BoardModel.findOne({ userId, boardId });
    return doc ? serializeBoard(doc) : null;
};

const saveUserBoard = async ({ userId, boardId, roomId, title, elements }) => {
    const cleanTitle = typeof title === "string" ? title.trim() : "";
    if (!cleanTitle) {
        const err = new Error("Drawing title is required");
        err.statusCode = 400;
        throw err;
    }

    const finalBoardId =
        typeof boardId === "string" && boardId.trim()
            ? boardId.trim()
            : `board-${Date.now()}`;

    const finalRoomId =
        typeof roomId === "string" && roomId.trim() ? roomId.trim() : "room01";

    const safeElements = Array.isArray(elements) ? elements : [];

    const doc = await BoardModel.findOneAndUpdate(
        { userId, boardId: finalBoardId },
        {
            $set: {
                roomId: finalRoomId,
                title: cleanTitle,
                elements: safeElements,
            },
            $setOnInsert: {
                userId,
                boardId: finalBoardId,
            },
        },
        { new: true, upsert: true }
    );

    return serializeBoard(doc);
};

const deleteUserBoard = async ({ userId, boardId }) => {
    const result = await BoardModel.deleteOne({ userId, boardId });
    return result.deletedCount > 0;
};

const emitDraftsUpdate = async (io, userId) => {
    if (!io || !userId) return;
    const drafts = await listUserBoards(userId);
    io.to(`user:${userId}`).emit("drafts:updated", drafts);
};

const getBoards = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const boards = await listUserBoards(req.user._id);
        return res.status(200).json({ success: true, boards });
    } catch (err) {
        console.error("Get boards error:", err);
        return res.status(500).json({ message: "Failed to load drafts", success: false });
    }
};

const getBoardById = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const board = await getUserBoard({
            userId: req.user._id,
            boardId: req.params.boardId,
        });
        if (!board) {
            return res.status(404).json({ message: "Draft not found", success: false });
        }
        return res.status(200).json({ success: true, board });
    } catch (err) {
        console.error("Get board error:", err);
        return res.status(500).json({ message: "Failed to load draft", success: false });
    }
};

const saveBoard = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const board = await saveUserBoard({
            userId: req.user._id,
            boardId: req.body.boardId,
            roomId: req.body.roomId,
            title: req.body.title,
            elements: req.body.elements,
        });
        await emitDraftsUpdate(req.app.get("io"), req.user._id);
        return res.status(200).json({
            message: "Drawing saved successfully",
            success: true,
            board,
        });
    } catch (err) {
        if (err.statusCode === 400) {
            return res.status(400).json({ message: err.message, success: false });
        }
        console.error("Save board error:", err);
        return res.status(500).json({ message: "Failed to save drawing", success: false });
    }
};

const deleteBoard = async (req, res) => {
    if (!isDatabaseReady()) {
        return res.status(503).json({ message: "Database is not connected", success: false });
    }
    try {
        const deleted = await deleteUserBoard({
            userId: req.user._id,
            boardId: req.params.boardId,
        });
        if (!deleted) {
            return res.status(404).json({ message: "Draft not found", success: false });
        }
        await emitDraftsUpdate(req.app.get("io"), req.user._id);
        return res.status(200).json({ message: "Draft deleted", success: true });
    } catch (err) {
        console.error("Delete board error:", err);
        return res.status(500).json({ message: "Failed to delete draft", success: false });
    }
};

module.exports = {
    listUserBoards,
    getUserBoard,
    saveUserBoard,
    deleteUserBoard,
    emitDraftsUpdate,
    getBoards,
    getBoardById,
    saveBoard,
    deleteBoard,
};
