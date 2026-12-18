const mongoose = require("mongoose");

const boardElementItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: { type: String, required: true, trim: true },
    size: { type: Number, default: null },
    dimensions: { type: mongoose.Schema.Types.Mixed, default: {} },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { _id: true }
);

const boardSchema = new mongoose.Schema(
  {
    boardId: {
      type: mongoose.Schema.Types.ObjectId,
      default: () => new mongoose.Types.ObjectId(),
      unique: true,
    },
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      unique: true,
      required: true,
      index: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: { type: String, default: "" },
    dimensions: {
      width: { type: Number, default: 1600 },
      height: { type: Number, default: 900 },
      noteWidth: { type: Number, default: 200 },
      noteHeight: { type: Number, default: 160 },
    },
    elements: [boardElementItemSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Board", boardSchema);
