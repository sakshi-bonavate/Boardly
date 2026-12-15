const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const RoomMemberSchema = new Schema(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "users",
            required: true,
        },
        role: {
            type: String,
            enum: ["Owner", "Editor", "Viewer"],
            default: "Editor",
        },
        joinedAt: {
            type: Date,
            default: Date.now,
        },
    },
    { _id: false }
);

const RoomInvitationSchema = new Schema(
    {
        code: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
        },
        role: {
            type: String,
            enum: ["Editor", "Viewer"],
            default: "Editor",
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "users",
            required: true,
        },
        status: {
            type: String,
            enum: ["active", "revoked", "used"],
            default: "active",
        },
        maxUses: {
            type: Number,
            default: null,
        },
        usesCount: {
            type: Number,
            default: 0,
        },
        expiresAt: {
            type: Date,
            default: null,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    { _id: false }
);

const RoomSchema = new Schema(
    {
        roomId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        boardId: {
            type: String,
            required: true,
            trim: true,
        },
        owner: {
            type: Schema.Types.ObjectId,
            ref: "users",
            required: true,
            index: true,
        },
        members: {
            type: [RoomMemberSchema],
            default: [],
        },
        invitations: {
            type: [RoomInvitationSchema],
            default: [],
        },
        elements: {
            type: [Schema.Types.Mixed],
            default: [],
        },
    },
    { timestamps: true }
);

RoomSchema.index({ "members.userId": 1 });
RoomSchema.index({ "invitations.code": 1 });

const RoomModel = mongoose.model("rooms", RoomSchema);
module.exports = RoomModel;
