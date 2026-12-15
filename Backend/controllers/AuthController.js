const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const UserModel = require("../models/User");

const ensureDatabaseConnected = (res) => {
    if (mongoose.connection.readyState !== 1) {
        res.status(503).json({
            message: "Database is not connected yet. Please try again in a moment.",
            success: false,
        });
        return false;
    }
    return true;
};

const signup = async (req, res) => {
    if (!ensureDatabaseConnected(res)) return;
    try {
        const { username, email, password } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await UserModel.findOne({ email: normalizedEmail });
        if (existingUser) {
            return res.status(409).json({
                message: "User already exists, please login instead",
                success: false,
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const userModel = new UserModel({
            username: username.trim(),
            email: normalizedEmail,
            password: hashedPassword,
        });

        await userModel.save();
        return res.status(201).json({
            message: "Signup successful",
            success: true,
        });
    } catch (err) {
        console.error("Signup error:", err);
        return res.status(500).json({
            message: "Internal server error",
            success: false,
        });
    }
};

const login = async (req, res) => {
    if (!ensureDatabaseConnected(res)) return;
    try {
        const { email, password } = req.body;
        const normalizedEmail = email.trim().toLowerCase();
        const errorMsg = "Auth failed: email or password is wrong";

        const user = await UserModel.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(403).json({
                message: errorMsg,
                success: false,
            });
        }

        const isPassEqual = await bcrypt.compare(password, user.password);
        if (!isPassEqual) {
            return res.status(403).json({
                message: errorMsg,
                success: false,
            });
        }

        const jwtSecret = process.env.JWT_SECRET;
        if (!jwtSecret) {
            console.error("JWT_SECRET is not configured in environment");
            return res.status(500).json({
                message: "Server authentication configuration error",
                success: false,
            });
        }

        const jwtToken = jwt.sign(
            { email: user.email, _id: user._id, username: user.username },
            jwtSecret,
            { expiresIn: "24h" }
        );

        return res.status(200).json({
            message: "Login successful",
            success: true,
            jwtToken,
            email: user.email,
            username: user.username,
        });
    } catch (err) {
        console.error("Login error:", err);
        return res.status(500).json({
            message: "Internal server error",
            success: false,
        });
    }
};

module.exports = {
    signup,
    login,
};
