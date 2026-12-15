const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const BoardSchema = new Schema(
    {
        boardId: {
            type: String,
            required: true,
            trim: true,
        },
        roomId: {
            type: String,
            default: "room01",
            trim: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        userId: {
            type: Schema.Types.ObjectId,
            ref: "users",
            required: true,
            index: true,
        },
        elements: {
            type: [Schema.Types.Mixed],
            default: [],
        },
    },
    { timestamps: true }
);

BoardSchema.index({ userId: 1, boardId: 1 }, { unique: true });

const BoardModel = mongoose.model("boards", BoardSchema);
module.exports = BoardModel;
