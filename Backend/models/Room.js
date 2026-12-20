const mongoose = require("mongoose");
const roomSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  code: { type: String, unique: true, index: true },
  inviteRole: { type: String, enum: ["editor", "viewer"], default: "editor" },
  members: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    role: { type: String, enum: ["editor", "viewer"], default: "editor" },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Invitation", default: null },
  }],
  blockedUsers: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: String,
    email: String,
    blockedAt: { type: Date, default: Date.now },
  }],
  joinRequests: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: String,
    email: String,
    invitation: { type: mongoose.Schema.Types.ObjectId, ref: "Invitation", required: true },
    role: { type: String, enum: ["editor", "viewer"], default: "editor" },
    requestedAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true });
module.exports = mongoose.model("Room", roomSchema);
