const mongoose = require("mongoose");
const elSchema = new mongoose.Schema({
  room: { type: mongoose.Schema.Types.ObjectId, ref: "Room", index: true, required: true },
  type: { type: String, enum: ["stroke", "shape", "text", "note"], required: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  elementId: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
}, { timestamps: true });
module.exports = mongoose.model("BoardElement", elSchema);
