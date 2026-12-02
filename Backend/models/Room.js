const mongoose = require("mongoose");
const roomSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  code: { type: String, unique: true, index: true },
  inviteRole: { type: String, enum: ["editor", "viewer"], default: "editor" },
  members: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    role: { type: String, enum: ["editor", "viewer"], default: "editor" },
  }],
}, { timestamps: true });
module.exports = mongoose.model("Room", roomSchema);
